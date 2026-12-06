import { expect, test, type Route } from "@playwright/test";

import type { SegregationOfDutiesFinding, SegregationOfDutiesReport } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

function finding(overrides: Partial<SegregationOfDutiesFinding>): SegregationOfDutiesFinding {
  return {
    rule: "bill_entered_and_approved",
    rule_label: "Vendor bill entered and approved by the same person",
    entity_type: "bill",
    entity_id: "b1",
    reference: "BILL-0042",
    account_id: "acc-ada",
    account_email: "ada@example.com",
    first_step: "entered the bill",
    first_step_at: "2026-11-03T09:00:00Z",
    second_step: "approved it",
    second_step_at: "2026-11-03T10:00:00Z",
    ...overrides,
  };
}

function report(findings: SegregationOfDutiesFinding[]): SegregationOfDutiesReport {
  const count = (rule: string) => findings.filter((f) => f.rule === rule).length;
  return {
    from_date: null,
    to_date: null,
    findings,
    checks: [
      {
        rule: "bill_entered_and_approved",
        label: "Vendor bill entered and approved by the same person",
        source: "records and audit log",
        finding_count: count("bill_entered_and_approved"),
      },
      {
        rule: "expense_approved_by_claimant",
        label: "Expense claim approved by the employee who made it",
        source: "records",
        finding_count: count("expense_approved_by_claimant"),
      },
    ],
    not_detectable: ["Direct expenditures created before maker-checker approval was introduced were posted in one step and have no separate approval actor to compare."],
  };
}

test("the segregation of duties report lists findings, filters them and exports CSV", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const queries: URLSearchParams[] = [];
  const exports: URLSearchParams[] = [];

  await installMockApi(context, freshStore("auditor"));
  // One route for the report and its export: the dates arrive as a query
  // string on both.
  await context.route("**/api/v1/reports/segregation-of-duties**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/export")) {
      exports.push(url.searchParams);
      return route.fulfill({
        status: 200,
        contentType: "text/csv; charset=utf-8",
        headers: { "Content-Disposition": 'attachment; filename="segregation-of-duties.csv"' },
        body: "Segregation of duties\n",
      });
    }
    queries.push(url.searchParams);
    if (!url.searchParams.get("from_date")) return json(route, report([finding({})]));
    return json(
      route,
      report([
        finding({}),
        finding({
          rule: "expense_approved_by_claimant",
          rule_label: "Expense claim approved by the employee who made it",
          entity_type: "expense",
          entity_id: "x1",
          reference: "Ada Obi: Airport taxi (12,500.00)",
          first_step: "made the claim",
          second_step: "approved it",
          account_email: null,
        }),
      ]),
    );
  });

  await page.goto("/reports/segregation-of-duties");
  await expect(page.getByRole("link", { name: "Segregation of Duties" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Segregation of Duties" })).toBeVisible();
  await expect(page.getByText("BILL-0042")).toBeVisible();
  await expect(page.getByText("ada@example.com")).toBeVisible();
  await expect(page.getByText("Direct expenditures created before maker-checker approval was introduced were posted in one step and have no separate approval actor to compare.")).toBeVisible();
  expect(queries.at(-1)?.get("from_date")).toBeNull();

  await page.getByLabel("From", { exact: true }).fill("2026-11-01");
  await page.getByLabel("To", { exact: true }).fill("2026-11-30");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Airport taxi", { exact: false })).toBeVisible();
  expect(queries.at(-1)?.get("from_date")).toBe("2026-11-01");
  expect(queries.at(-1)?.get("to_date")).toBe("2026-11-30");
  await expect(page.getByText("No longer a member")).toBeVisible();

  // The check filter narrows the list without another request.
  const sent = queries.length;
  await page.getByLabel("Check", { exact: true }).selectOption("expense_approved_by_claimant");
  await expect(page.getByText("BILL-0042")).toHaveCount(0);
  await expect(page.getByText("1 transaction,", { exact: false })).toBeVisible();
  expect(queries.length).toBe(sent);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("segregation-of-duties.csv");
  expect(exports.at(-1)?.get("from_date")).toBe("2026-11-01");
  expect(exports.at(-1)?.get("to_date")).toBe("2026-11-30");

  // A backwards range is flagged and not sent.
  await page.getByLabel("To", { exact: true }).fill("2026-10-01");
  await expect(page.getByRole("alert").filter({ hasText: "The end date is before the start date." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toBeDisabled();
  errors.expectNone();
});

test("an empty report says so and still lists what it can't see", async ({ context, page }) => {
  await installMockApi(context, freshStore("accountant"));
  await context.route("**/api/v1/reports/segregation-of-duties**", (route) => json(route, report([])));

  await page.goto("/reports/segregation-of-duties");
  await expect(page.getByText("No transaction in this range had both steps taken by the same login.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What this report can't see" })).toBeVisible();
});
