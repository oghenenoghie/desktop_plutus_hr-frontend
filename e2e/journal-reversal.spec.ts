import { expect, test, type Route } from "@playwright/test";

import type { AccountLedgerEntry, AccountLedgerResponse, JournalEntry } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const NOW = "2026-12-01T09:00:00Z";

function ledgerLine(overrides: Partial<AccountLedgerEntry>): AccountLedgerEntry {
  return {
    id: "l1",
    journal_entry_id: "j1",
    entry_date: "2026-12-01",
    source_type: "manual_journal",
    source_event: "manual_journal.approved",
    reference: null,
    description: "Owner capital",
    debit_minor: 25000000,
    credit_minor: 0,
    running_balance_minor: 25000000,
    created_at: NOW,
    reversal_of_id: null,
    reversed_by_id: null,
    ...overrides,
  };
}

function journal(overrides: Partial<JournalEntry>): JournalEntry {
  return {
    id: "j1",
    entry_date: "2026-12-01",
    source_type: "manual_journal",
    source_id: "d1",
    source_event: "manual_journal.approved",
    reference: null,
    description: "Owner capital",
    currency: "NGN",
    reversal_of_id: null,
    reversal_reason: null,
    reversed_by_id: null,
    created_by: "acc2",
    created_at: NOW,
    lines: [
      { id: "l1", org_id: "o1", journal_entry_id: "j1", pay_run_id: null, employee_id: null, department_id: null, account: "cash", account_name: "Cash", debit_minor: 25000000, credit_minor: 0, description: null, created_at: NOW },
      { id: "l2", org_id: "o1", journal_entry_id: "j1", pay_run_id: null, employee_id: null, department_id: null, account: "owner_capital", account_name: "Owner Capital", debit_minor: 0, credit_minor: 25000000, description: null, created_at: NOW },
    ],
    ...overrides,
  };
}

function ledgerOf(entries: AccountLedgerEntry[]): AccountLedgerResponse {
  return {
    account: "cash",
    account_name: "Cash",
    account_number: "1000",
    account_type: "asset",
    from_date: null,
    to_date: null,
    opening_balance_minor: 0,
    closing_balance_minor: entries.length ? entries[entries.length - 1].running_balance_minor : 0,
    entries,
    truncated: false,
  };
}

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

test("a manual journal is reversed from the account ledger with a reason", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  let reversed = false;
  const reversal = journal({
    id: "r1",
    source_type: "reversal",
    source_id: null,
    source_event: "journal.reversed",
    description: "Reversal of: Owner capital",
    reversal_of_id: "j1",
    reversal_reason: "Posted to the wrong account",
  });
  const reverseBodies: unknown[] = [];

  await installMockApi(context, freshStore("accountant"));
  await context.route("**/api/v1/general-ledger/accounts/cash/ledger**", (route) =>
    json(
      route,
      ledgerOf(
        reversed
          ? [
              ledgerLine({ reversed_by_id: "r1" }),
              ledgerLine({ id: "l3", journal_entry_id: "r1", source_type: "reversal", source_event: "journal.reversed", debit_minor: 0, credit_minor: 25000000, running_balance_minor: 0, reversal_of_id: "j1" }),
            ]
          : [ledgerLine({})],
      ),
    ),
  );
  await context.route("**/api/v1/general-ledger/journals/j1", (route) =>
    json(route, journal({ reversed_by_id: reversed ? "r1" : null })),
  );
  await context.route("**/api/v1/general-ledger/journals/r1", (route) => json(route, reversal));
  await context.route("**/api/v1/general-ledger/journal-entries/j1/reverse", (route) => {
    reverseBodies.push(JSON.parse(route.request().postData() ?? "{}"));
    reversed = true;
    return json(route, reversal);
  });

  await page.goto("/general-ledger/accounts/cash");
  await page.getByRole("button", { name: "manual journal", exact: true }).click();

  const dialog = page.getByRole("dialog", { name: "Journal" });
  await expect(dialog.getByText("Owner Capital", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Reverse journal" }).click();
  const submit = dialog.getByRole("button", { name: "Reverse journal" });
  await expect(submit).toBeDisabled();
  await dialog.getByLabel("Reason").fill("Posted to the wrong account");
  await submit.click();

  await expect(page.getByText("Journal reversed")).toBeVisible();
  expect(reverseBodies).toHaveLength(1);
  expect(reverseBodies[0]).toMatchObject({ reason: "Posted to the wrong account" });
  // The modal moves to the reversal, which links back to the original.
  await expect(dialog.getByText("Reversal of: Owner capital")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "the original journal" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Reverse journal" })).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open the reversing journal" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open the original journal" })).toBeVisible();
  errors.expectNone();
});

test("a journal posted by a document offers no reversal", async ({ context, page }) => {
  await installMockApi(context, freshStore("accountant"));
  await context.route("**/api/v1/general-ledger/accounts/cash/ledger**", (route) =>
    json(route, ledgerOf([ledgerLine({ journal_entry_id: "b1", source_type: "bill", source_event: "bill.approved" })])),
  );
  await context.route("**/api/v1/general-ledger/journals/b1", (route) =>
    json(route, journal({ id: "b1", source_type: "bill", source_event: "bill.approved", description: "Bill BILL-1" })),
  );

  await page.goto("/general-ledger/accounts/cash");
  await page.getByRole("button", { name: "bill", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Journal" });
  await expect(dialog.getByText("Bill BILL-1")).toBeVisible();
  await expect(dialog.getByText(/posted by a document/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Reverse journal" })).toHaveCount(0);
});
