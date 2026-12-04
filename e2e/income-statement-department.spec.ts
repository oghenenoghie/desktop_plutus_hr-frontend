import { expect, test, type Route } from "@playwright/test";

import type { Department, IncomeStatement, StatementSection } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

const DEPARTMENTS: Department[] = [
  { id: "d-ops", org_id: "o1", name: "Operations", manager_id: null, created_at: "2026-11-01T00:00:00Z" },
  { id: "d-sales", org_id: "o1", name: "Sales", manager_id: null, created_at: "2026-11-01T00:00:00Z" },
];

function section(category: string, label: string, lines: [string, string, number][]): StatementSection {
  return {
    category,
    label,
    lines: lines.map(([account, account_name, balance_minor]) => ({ account, account_name, balance_minor })),
    total_minor: lines.reduce((sum, [, , balance]) => sum + balance, 0),
  };
}

// The statement the API would give: payroll for one department, or the
// whole organisation's sales and payroll.
function statementFor(departmentId: string | null): IncomeStatement {
  const department = DEPARTMENTS.find((item) => item.id === departmentId) ?? null;
  const sales = section("revenue", "Sales", department ? [] : [["revenue", "Sales Revenue", 500_000_00]]);
  const overheads = section(
    "operating_expense",
    "Overheads",
    [["payroll_expense_gross", "Payroll Expense — Gross Pay", department?.id === "d-ops" ? 120_000_00 : department ? 80_000_00 : 200_000_00]],
  );
  const empty = section("cost_of_sales", "Cost of sales", []);
  return {
    from_date: null,
    to_date: null,
    department_id: department?.id ?? null,
    department_name: department?.name ?? null,
    sales,
    cost_of_sales: empty,
    gross_profit_minor: sales.total_minor,
    other_income: section("other_income", "Other income", []),
    overheads,
    revenue: sales.lines,
    total_revenue_minor: sales.total_minor,
    expenses: overheads.lines,
    total_expenses_minor: overheads.total_minor,
    net_income_minor: sales.total_minor - overheads.total_minor,
    // Whatever the count, a department's statement doesn't show the reminder.
    assets_awaiting_depreciation: 1,
  };
}

test("the profit and loss account can be shown, downloaded and emailed for one department", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const requests: string[] = [];
  await installMockApi(context, freshStore("admin"));
  await context.route("**/api/v1/departments", (route) => json(route, DEPARTMENTS));
  await context.route("**/api/v1/financial-statements/income-statement**", (route) => {
    const url = new URL(route.request().url());
    requests.push(`${route.request().method()} ${url.pathname.replace(/^.*\/api\/v1/, "")}${url.search}`);
    if (url.pathname.endsWith("/email")) return route.fulfill({ status: 204 });
    if (url.pathname.endsWith("/pdf")) {
      return route.fulfill({ status: 200, contentType: "application/pdf", body: "%PDF-1.4\n%%EOF\n" });
    }
    return json(route, statementFor(url.searchParams.get("department_id")));
  });

  await page.goto("/financial-statements");
  const card = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Profit and Loss Account", exact: true }) });

  // The whole organisation: sales, payroll, and the depreciation reminder.
  await expect(card.getByText("Sales Revenue")).toBeVisible();
  await expect(card.getByText("1 fixed asset has", { exact: false })).toBeVisible();
  await expect(card.getByText("only.", { exact: false })).toHaveCount(0);

  await card.getByLabel("Department").selectOption({ label: "Operations" });

  await expect(card.getByText("Operations only.")).toBeVisible();
  await expect(card.getByText("Sales Revenue")).toHaveCount(0);
  await expect(card.getByText("₦120,000").first()).toBeVisible();
  // Depreciation carries no department, so its reminder doesn't apply here.
  await expect(card.getByText("1 fixed asset has", { exact: false })).toHaveCount(0);
  expect(requests).toContain("GET /financial-statements/income-statement?department_id=d-ops");

  await card.getByRole("button", { name: "PDF" }).click();
  await expect.poll(() => requests).toContain("GET /financial-statements/income-statement/pdf?department_id=d-ops");

  await card.getByRole("button", { name: "Email" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Recipient Email").fill("finance@example.com");
  await dialog.getByRole("button", { name: "Send" }).click();
  await expect(dialog).toBeHidden();
  expect(requests).toContain("POST /financial-statements/income-statement/email?department_id=d-ops");

  await card.getByLabel("Department").selectOption({ label: "All departments" });
  await expect(card.getByText("Sales Revenue")).toBeVisible();
  await expect(card.getByText("Operations only.")).toHaveCount(0);

  errors.expectNone();
});
