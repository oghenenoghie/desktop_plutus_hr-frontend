import { expect, test, type Route } from "@playwright/test";

import type {
  BankStatementLine,
  CompanyBankAccount,
  PayrollReconciliationException,
  PayrollReconciliationExceptionSummary,
} from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const NOW = "2026-12-01T09:00:00Z";
const ACCOUNT: CompanyBankAccount = {
  id: "ba1",
  org_id: "o1",
  bank_name: "Plutus Bank",
  account_number: "0123456789",
  account_name: "Operations",
  chart_account_code: "cash",
  created_at: NOW,
};

function statementLine(id: string, statementDate: string, amountMinor: number): BankStatementLine {
  return {
    id,
    org_id: "o1",
    bank_account_id: ACCOUNT.id,
    statement_date: statementDate,
    description: `Salary batch ${id}`,
    amount_minor: amountMinor,
    matched_ledger_entry_id: null,
    is_payroll: true,
    created_at: NOW,
  };
}

function exception(id: string, statementLineId: string, description: string, amountMinor: number): PayrollReconciliationException {
  return {
    id,
    org_id: "o1",
    bank_account_id: ACCOUNT.id,
    statement_line_id: statementLineId,
    exception_type: "unallocated_statement_balance",
    description,
    amount_minor: amountMinor,
    status: "open",
    resolution_note: null,
    resolved_by: null,
    resolved_at: null,
    // Both raised on the same day: the filter must go by statement date.
    created_at: NOW,
    updated_at: NOW,
  };
}

function summaryOf(exceptions: PayrollReconciliationException[]): PayrollReconciliationExceptionSummary {
  const exposure = exceptions.reduce((total, item) => total + item.amount_minor, 0);
  return {
    total_count: exceptions.length,
    open_count: exceptions.length,
    resolved_count: 0,
    open_exposure_minor: exposure,
    resolved_amount_minor: 0,
    exception_type_counts: exceptions.length ? { unallocated_statement_balance: exceptions.length } : {},
    payroll_statement_line_count: exceptions.length,
    unmatched_statement_line_count: exceptions.length,
    allocation_count: 0,
    allocated_minor: 0,
    unallocated_minor: exposure,
    partial_settlement_count: 0,
    overallocated_exception_count: 0,
  };
}

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

test("payroll exceptions can be filtered by statement date, with a matching summary", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const lines = [statementLine("l-oct", "2026-10-31", -250000), statementLine("l-nov", "2026-11-30", -400000)];
  const exceptions = [
    exception("e-oct", "l-oct", "October salary batch not fully allocated", 250000),
    exception("e-nov", "l-nov", "November salary batch not fully allocated", 400000),
  ];
  const summaryQueries: string[] = [];

  await installMockApi(context, freshStore("admin"));
  await context.route("**/api/v1/company-bank-accounts", (route) => json(route, [ACCOUNT]));
  await context.route("**/api/v1/company-bank-accounts/ba1/statement-lines", (route) => json(route, lines));
  await context.route("**/api/v1/company-bank-accounts/ba1/payroll-reconciliation", (route) =>
    json(route, { bank_account_id: ACCOUNT.id, statement_line_count: 2, payroll_statement_line_count: 2, allocated_minor: 0, unallocated_minor: 650000, lines: [] }),
  );
  await context.route("**/api/v1/company-bank-accounts/ba1/payroll-exceptions/refresh", (route) => json(route, exceptions));
  await context.route("**/api/v1/company-bank-accounts/ba1/payroll-exceptions/summary**", (route) => {
    const url = new URL(route.request().url());
    summaryQueries.push(url.search);
    const start = url.searchParams.get("start_date");
    const end = url.searchParams.get("end_date");
    const inRange = exceptions.filter((item) => {
      const date = lines.find((line) => line.id === item.statement_line_id)!.statement_date;
      return (!start || date >= start) && (!end || date <= end);
    });
    return json(route, summaryOf(inRange));
  });
  await context.route("**/api/v1/company-bank-accounts/ba1/payroll-operational-report**", (route) =>
    json(route, {
      bank_account_id: ACCOUNT.id, start_date: "2026-11-01", end_date: "2026-11-30", statement_line_count: 0,
      fully_settled_line_count: 0, partially_settled_line_count: 0, unmatched_line_count: 0, statement_amount_minor: 0,
      allocated_minor: 0, unallocated_minor: 0, open_exception_count: 0, open_exception_amount_minor: 0,
      open_session_count: 0, completed_session_count: 0, lines: [], sessions: [],
    }),
  );
  await context.route("**/api/v1/company-bank-accounts/ba1/payroll-operations-report", (route) =>
    json(route, {
      bank_account_id: ACCOUNT.id, generated_at: NOW, sessions_total: 0, sessions_open: 0, sessions_completed: 0,
      payroll_statement_line_count: 0, payroll_debit_minor: 0, allocated_minor: 0, outstanding_minor: 0,
      open_exception_count: 0, open_exception_exposure_minor: 0, resolved_exception_count: 0, resolved_exception_amount_minor: 0,
    }),
  );

  await page.goto("/bank-reconciliation");
  await page.getByRole("tab", { name: "Payroll" }).click();

  const queue = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Payroll reconciliation exceptions" }) });
  const card = (label: string) => queue.locator("div.rounded-panel").filter({ has: page.getByText(label, { exact: true }) });

  await expect(queue.getByText("October salary batch not fully allocated")).toBeVisible();
  await expect(queue.getByText("November salary batch not fully allocated")).toBeVisible();
  await expect(card("Total exceptions")).toContainText("2");
  expect(summaryQueries[0]).toBe("");

  await page.getByLabel("Exception report start date").fill("2026-11-01");

  await expect(queue.getByText("October salary batch not fully allocated")).toBeHidden();
  await expect(queue.getByText("November salary batch not fully allocated")).toBeVisible();
  await expect(card("Total exceptions")).toContainText("1");
  expect(summaryQueries).toContain("?start_date=2026-11-01");
  await expect(queue.getByRole("button", { name: "Export filtered CSV" })).toBeEnabled();

  await page.getByLabel("Exception report end date").fill("2026-10-15");
  await expect(queue.getByText("The start date must be on or before the end date.")).toBeVisible();
  await expect(queue.getByRole("button", { name: "Export filtered CSV" })).toBeDisabled();
  expect(summaryQueries).not.toContain("?start_date=2026-11-01&end_date=2026-10-15");

  await queue.getByRole("button", { name: "Clear dates" }).click();
  await expect(queue.getByText("October salary batch not fully allocated")).toBeVisible();
  await expect(queue.getByRole("button", { name: "Export CSV" })).toBeVisible();

  errors.expectNone();
});
