import { expect, test, type Route } from "@playwright/test";

import type { AccountType, TrialBalanceLine, TrialBalanceReport } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

function line(account: string, name: string, type: AccountType, debit: number, credit: number): TrialBalanceLine {
  return {
    account,
    account_name: name,
    account_type: type,
    total_debit_minor: debit,
    total_credit_minor: credit,
    balance_minor: debit - credit,
  };
}

// Grouped the way the API groups them: by type, in chart order.
function reportOf(asOf: string | null, lines: TrialBalanceLine[]): TrialBalanceReport {
  const order: AccountType[] = ["asset", "liability", "equity", "revenue", "expense"];
  const groups = order
    .map((type) => lines.filter((item) => item.account_type === type))
    .filter((items) => items.length > 0)
    .map((items) => ({
      account_type: items[0]!.account_type,
      lines: items,
      total_debit_minor: items.reduce((sum, item) => sum + item.total_debit_minor, 0),
      total_credit_minor: items.reduce((sum, item) => sum + item.total_credit_minor, 0),
    }));
  const debit = lines.reduce((sum, item) => sum + item.total_debit_minor, 0);
  const credit = lines.reduce((sum, item) => sum + item.total_credit_minor, 0);
  return {
    as_of: asOf,
    groups,
    total_debit_minor: debit,
    total_credit_minor: credit,
    difference_minor: debit - credit,
    balanced: debit === credit,
  };
}

async function openLedger(
  context: Parameters<typeof installMockApi>[0],
  answer: (asOf: string | null) => TrialBalanceReport,
): Promise<string[]> {
  const queries: string[] = [];
  await installMockApi(context, freshStore("admin"));
  await context.route("**/api/v1/departments", (route) => json(route, []));
  await context.route("**/api/v1/general-ledger/entries**", (route) => json(route, []));
  await context.route("**/api/v1/general-ledger/journal-drafts", (route) => json(route, []));
  await context.route("**/api/v1/general-ledger/trial-balance/report**", (route) => {
    const url = new URL(route.request().url());
    queries.push(url.search);
    return json(route, answer(url.searchParams.get("as_of")));
  });
  return queries;
}

test("the trial balance can be shown as at a date, grouped by account type with totals", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const january = [line("cash", "Cash and Bank", "asset", 100_000_00, 0), line("revenue", "Revenue", "revenue", 0, 100_000_00)];
  const everything = [
    line("cash", "Cash and Bank", "asset", 150_000_00, 0),
    line("contractor_expense", "Contractor Expense", "expense", 20_000_00, 0),
    line("revenue", "Revenue", "revenue", 0, 170_000_00),
  ];
  const queries = await openLedger(context, (asOf) => (asOf ? reportOf(asOf, january) : reportOf(null, everything)));

  await page.goto("/general-ledger");
  const card = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Trial Balance", exact: true }) });
  const row = (label: string) => card.locator("tr").filter({ has: page.getByText(label, { exact: true }) });

  await expect(row("Assets")).toBeVisible();
  await expect(row("Expenses")).toBeVisible();
  await expect(row("Total expenses")).toContainText("₦20,000");
  await expect(row("Total")).toContainText("₦170,000");
  await expect(row("Total")).toContainText("Balanced");
  await expect(page.getByText("Debits equal credits")).toBeVisible();
  expect(queries[0]).toBe("");

  await card.getByLabel("As at").fill("2026-01-31");

  await expect(row("Expenses")).toBeHidden();
  await expect(row("Total assets")).toContainText("₦100,000");
  await expect(row("Total")).toContainText("₦100,000");
  expect(queries).toContain("?as_of=2026-01-31");
  await expect(page.getByText("Control totals from the trial balance as at", { exact: false })).toBeVisible();

  await card.getByRole("button", { name: "Show everything" }).click();
  await expect(row("Expenses")).toBeVisible();
  await expect(card.getByLabel("As at")).toHaveValue("");

  errors.expectNone();
});

test("a trial balance whose debits and credits differ is flagged", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  // Not something the ledger should ever produce, which is why it's flagged.
  const unbalanced = reportOf(null, [line("cash", "Cash and Bank", "asset", 100_000_00, 0), line("revenue", "Revenue", "revenue", 0, 90_000_00)]);
  await openLedger(context, () => unbalanced);

  await page.goto("/general-ledger");
  const card = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Trial Balance", exact: true }) });

  await expect(card.getByRole("alert")).toContainText("Out of balance");
  await expect(card.getByRole("alert")).toContainText("₦10,000");
  await expect(page.getByText("Review imbalance")).toBeVisible();

  errors.expectNone();
});
