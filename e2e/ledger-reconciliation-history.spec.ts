import { expect, test, type Route } from "@playwright/test";

import type { LedgerReconciliationHistory, LedgerStatementLine } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

// The ledger-account reconciliation is frozen (audit A16): its tab shows the
// recorded lines read-only, with a notice, and offers nothing that writes.

const NOW = "2026-02-10T09:00:00Z";

function line(id: string, date: string, amountMinor: number, description: string, matched: boolean): LedgerStatementLine {
  return {
    id,
    org_id: "o1",
    account_code: "cash",
    transaction_date: date,
    description,
    amount_minor: amountMinor,
    external_reference: id === "l-deposit" ? "TXN-9" : null,
    matched_ledger_entry_id: matched ? "le-1" : null,
    matched_at: matched ? "2026-02-06T10:00:00Z" : null,
    matched_by: null,
    created_at: NOW,
  };
}

const LINES = [
  line("l-fee", "2026-02-03", -1_500_00, "Bank charge", false),
  line("l-paid", "2026-02-05", -250_000_00, "Payment to vendor", true),
  line("l-deposit", "2026-02-09", 40_000_00, "Unidentified deposit", false),
];

const HISTORY: LedgerReconciliationHistory = {
  frozen: true,
  notice: "Ledger-account bank reconciliation is closed to new work.",
  accounts: [
    {
      account_code: "cash",
      line_count: 3,
      matched_count: 1,
      unmatched_count: 2,
      unmatched_amount_minor: 38_500_00,
      first_transaction_date: "2026-02-03",
      last_transaction_date: "2026-02-09",
    },
  ],
};

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

test("old ledger-account reconciliation lines are shown read-only with a notice", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const lineQueries: string[] = [];
  const writes: string[] = [];

  await installMockApi(context, freshStore("admin"));
  await context.route("**/api/v1/company-bank-accounts", (route) => json(route, []));
  await context.route("**/api/v1/chart-of-accounts", (route) =>
    json(route, [
      {
        id: "a-cash", org_id: "o1", code: "cash", account_number: "1000", category: "cash_and_bank",
        category_label: "Cash and bank", statement: "balance_sheet", name: "Cash at Bank", type: "asset",
        is_system: true, is_active: true, created_at: NOW,
      },
    ]),
  );
  await context.route("**/api/v1/bank-reconciliation/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") {
      writes.push(`${request.method()} ${url.pathname}`);
      return route.fulfill({ status: 410, contentType: "application/json", body: JSON.stringify({ detail: "frozen" }) });
    }
    if (url.pathname.endsWith("/bank-reconciliation/history")) return json(route, HISTORY);
    if (url.pathname.endsWith("/bank-reconciliation/statement-lines")) {
      lineQueries.push(url.search);
      const code = url.searchParams.get("account_code");
      const unmatchedOnly = url.searchParams.get("unmatched_only") === "true";
      return json(
        route,
        LINES.filter((item) => (!code || item.account_code === code) && (!unmatchedOnly || !item.matched_ledger_entry_id)),
      );
    }
    return route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ detail: "not mocked" }) });
  });

  await page.goto("/bank-reconciliation");
  await page.getByRole("tab", { name: "By Ledger Account (read-only)" }).click();
  const panel = page.getByRole("tabpanel");

  await expect(panel.getByRole("note")).toContainText("Reconciliation by ledger account is now read-only.");
  await expect(panel.getByRole("note")).toContainText("By Bank Account tab");

  const summary = panel.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Accounts With Recorded Lines" }) });
  const summaryRow = summary.getByRole("row").filter({ hasText: "1000 · Cash at Bank" });
  await expect(summaryRow).toContainText("₦38,500.00");
  await expect(summaryRow.getByRole("cell")).toHaveText(["1000 · Cash at Bank", "3", "1", "2", "₦38,500.00", /3 Feb 2026.*9 Feb 2026/]);

  // Unmatched lines by default: the ones still to re-enter.
  const linesCard = panel.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Recorded Statement Lines" }) });
  await expect(linesCard.getByText("Bank charge")).toBeVisible();
  await expect(linesCard.getByText("Unidentified deposit")).toBeVisible();
  await expect(linesCard.getByText("Payment to vendor")).toBeHidden();
  await expect(linesCard.getByText("TXN-9")).toBeVisible();
  await expect(linesCard.getByText("₦-1,500.00")).toBeVisible();
  expect(lineQueries[0]).toBe("?unmatched_only=true");

  await linesCard.getByLabel("Unmatched only").uncheck();
  const paidRow = linesCard.getByRole("row").filter({ hasText: "Payment to vendor" });
  await expect(paidRow).toContainText("Matched");
  await expect(paidRow).toContainText("6 Feb 2026");
  await expect(linesCard.getByText("Unmatched", { exact: true })).toHaveCount(2);

  await linesCard.getByLabel("Account").selectOption("cash");
  await expect.poll(() => lineQueries.at(-1)).toBe("?account_code=cash");

  // Nothing on the tab can change the old lines.
  for (const name of [/import/i, /match/i, /auto-match/i]) {
    await expect(panel.getByRole("button", { name })).toHaveCount(0);
  }
  expect(writes).toEqual([]);
  errors.expectNone();
});
