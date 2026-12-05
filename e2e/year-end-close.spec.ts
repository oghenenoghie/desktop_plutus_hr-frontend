import { expect, test, type Route } from "@playwright/test";

import type { AccountingSettings, FiscalYearClose, FiscalYearStatus } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const SETTINGS: AccountingSettings = {
  post_statutory_remittances: false,
  lock_date: null,
  updated_at: null,
  updated_by: null,
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

function yearStatus(fiscalYear: number, closed: boolean, closedPeriods = 12): FiscalYearStatus {
  return {
    fiscal_year: fiscalYear,
    start_date: `${fiscalYear}-01-01`,
    end_date: `${fiscalYear}-12-31`,
    period_count: 12,
    closed_period_count: closedPeriods,
    closed,
    closing_journal_id: closed ? "j-close" : null,
  };
}

test("an accountant closes a fiscal year and reopens it with a reason", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const years: Record<number, FiscalYearStatus> = {
    2023: yearStatus(2023, false, 11),
    2025: yearStatus(2025, false),
  };
  const writes: { path: string; body: unknown }[] = [];

  await installMockApi(context, freshStore("accountant"));
  await context.route("**/api/v1/accounting-settings", (route) => json(route, 200, SETTINGS));
  await context.route("**/api/v1/posting-account-mappings", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods/fiscal-years/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    const [, yearText, action] = path.match(/^\/accounting-periods\/fiscal-years\/(\d+)(?:\/(close|reopen))?$/) ?? [];
    const year = Number(yearText);
    if (!years[year]) {
      return json(route, 404, { detail: `fiscal year ${year} has no accounting periods: generate them first` });
    }
    if (request.method() === "POST") writes.push({ path, body: request.postData() ? JSON.parse(request.postData()!) : null });
    if (action === "close" && years[year].closed_period_count < 12) {
      return json(route, 409, { detail: `close every period of fiscal year ${year} first; still open: ${year}-12` });
    }
    if (action === "close") {
      years[year] = yearStatus(year, true);
      const result: FiscalYearClose = { ...years[year], profit_minor: 600_000_00 };
      return json(route, 200, result);
    }
    if (action === "reopen") {
      years[year] = yearStatus(year, false);
      return json(route, 200, years[year]);
    }
    return json(route, 200, years[year]);
  });

  await page.goto("/accounting-settings");
  const card = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Year-end close" }) });

  await card.getByLabel("Fiscal year").fill("2024");
  await expect(card.getByText("fiscal year 2024 has no accounting periods: generate them first")).toBeVisible();

  // A year with a period still open can't be closed yet: the card says so,
  // and the API's refusal is shown if the close is tried anyway.
  await card.getByLabel("Fiscal year").fill("2023");
  await expect(card.getByText("11 of 12 periods closed", { exact: false })).toBeVisible();
  await expect(card.getByText("Every period of the year must be closed first: 1 still open.")).toBeVisible();
  await card.getByRole("button", { name: "Close fiscal year" }).click();
  await page.getByRole("button", { name: "Close year" }).click();
  await expect(page.getByText("close every period of fiscal year 2023 first; still open: 2023-12")).toBeVisible();
  await expect(card.getByRole("button", { name: "Close fiscal year" })).toBeEnabled();

  await card.getByLabel("Fiscal year").fill("2025");
  await expect(card.getByText("12 of 12 periods closed", { exact: false })).toBeVisible();
  await expect(card.getByText("still open", { exact: false })).toHaveCount(0);
  await card.getByRole("button", { name: "Close fiscal year" }).click();
  await page.getByRole("button", { name: "Close year" }).click();
  await expect(page.getByText("Fiscal year 2025 closed: a profit of", { exact: false })).toBeVisible();
  await expect(card.getByText("12 of 12 periods closed · closing journal posted", { exact: false })).toBeVisible();

  await card.getByRole("button", { name: "Reopen fiscal year" }).click();
  const reopen = page.getByRole("dialog", { name: "Reopen fiscal year 2025" });
  await expect(reopen.getByRole("button", { name: "Reopen year" })).toBeDisabled();
  await reopen.getByLabel("Reason").fill("Auditor adjustment to December");
  await reopen.getByRole("button", { name: "Reopen year" }).click();
  await expect(reopen).toBeHidden();
  await expect(card.getByRole("button", { name: "Close fiscal year" })).toBeEnabled();
  await expect(card.getByText("closing journal posted", { exact: false })).toHaveCount(0);

  expect(writes).toEqual([
    { path: "/accounting-periods/fiscal-years/2023/close", body: null },
    { path: "/accounting-periods/fiscal-years/2025/close", body: null },
    { path: "/accounting-periods/fiscal-years/2025/reopen", body: { reason: "Auditor adjustment to December" } },
  ]);
  errors.expectNone();
});

test("an auditor sees the year-end state but cannot close or reopen", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  await installMockApi(context, freshStore("auditor"));
  await context.route("**/api/v1/accounting-settings", (route) => json(route, 200, SETTINGS));
  await context.route("**/api/v1/posting-account-mappings", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods/fiscal-years/**", (route) => json(route, 200, yearStatus(2025, true)));

  await page.goto("/accounting-settings");
  const card = page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Year-end close" }) });
  await card.getByLabel("Fiscal year").fill("2025");
  await expect(card.getByText("12 of 12 periods closed", { exact: false })).toBeVisible();
  await expect(card.getByRole("button", { name: "Reopen fiscal year" })).toHaveCount(0);
  await expect(card.getByText("Only an admin or an accountant can close or reopen a fiscal year.")).toBeVisible();

  errors.expectNone();
});
