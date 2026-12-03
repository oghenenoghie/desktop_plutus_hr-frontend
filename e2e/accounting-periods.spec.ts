import { expect, test, type Route } from "@playwright/test";

import type { AccountingPeriod, AccountingSettings } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const NOW = "2026-12-01T09:00:00Z";
const SETTINGS: AccountingSettings = {
  post_statutory_remittances: false,
  lock_date: null,
  updated_at: null,
  updated_by: null,
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

function yearOf(fiscalYear: number): AccountingPeriod[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, "0");
    const lastDay = new Date(Date.UTC(fiscalYear, index + 1, 0)).getUTCDate();
    return {
      id: `p${fiscalYear}-${month}`,
      org_id: "o1",
      fiscal_year: fiscalYear,
      period_number: index + 1,
      name: `${fiscalYear}-${month}`,
      start_date: `${fiscalYear}-${month}-01`,
      end_date: `${fiscalYear}-${month}-${lastDay}`,
      status: "open",
      closed_at: null,
      closed_by: null,
      reopened_at: null,
      reopened_by: null,
      reopen_reason: null,
      created_at: NOW,
      updated_at: NOW,
    };
  });
}

// The accounting-periods API, kept in memory for one test.
async function mockPeriods(context: Parameters<typeof installMockApi>[0], periods: AccountingPeriod[]) {
  await context.route("**/api/v1/accounting-settings", (route) => json(route, 200, SETTINGS));
  await context.route("**/api/v1/posting-account-mappings", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/v1/, "");
    const body = request.postData() ? (JSON.parse(request.postData()!) as Record<string, unknown>) : {};
    if (request.method() === "GET" && path === "/accounting-periods") return json(route, 200, periods);
    if (request.method() === "POST" && path === "/accounting-periods/generate") {
      const created = yearOf(Number(body.fiscal_year));
      periods.push(...created);
      return json(route, 201, created);
    }
    const action = path.match(/^\/accounting-periods\/([^/]+)\/(close|reopen)$/);
    const period = action ? periods.find((item) => item.id === action[1]) : undefined;
    if (!action || !period) return json(route, 404, { detail: "accounting period not found" });
    if (action[2] === "close") {
      Object.assign(period, { status: "closed", closed_at: NOW, closed_by: "acc1" });
    } else {
      Object.assign(period, { status: "open", reopened_at: NOW, reopened_by: "acc1", reopen_reason: body.reason });
    }
    return json(route, 200, period);
  });
}

const periodsCard = (page: import("@playwright/test").Page) =>
  page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Accounting periods" }) });

test("an accountant sets up a fiscal year, closes a month and reopens it with a reason", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const periods: AccountingPeriod[] = [];
  await installMockApi(context, freshStore("accountant"));
  await mockPeriods(context, periods);

  await page.goto("/accounting-settings");
  const card = periodsCard(page);
  await expect(card.getByText("No accounting periods yet.", { exact: false })).toBeVisible();

  await card.getByRole("button", { name: "Set up a fiscal year" }).click();
  const setup = page.getByRole("dialog", { name: "Set up a fiscal year" });
  await setup.getByLabel("Fiscal year").fill("2026");
  await setup.getByRole("button", { name: "Set up year" }).click();
  await expect(setup).toBeHidden();
  await expect(card.getByRole("row", { name: /2026-12/ })).toBeVisible();
  await expect(card.getByText("0 of 12 periods closed")).toBeVisible();

  const january = card.getByRole("row", { name: /2026-01/ });
  await january.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Close period" }).click();
  await expect(january.getByText("Closed", { exact: true })).toBeVisible();
  await expect(card.getByText("1 of 12 periods closed")).toBeVisible();

  await january.getByRole("button", { name: "Reopen" }).click();
  const reopen = page.getByRole("dialog", { name: "Reopen 2026-01" });
  await expect(reopen.getByRole("button", { name: "Reopen period" })).toBeDisabled();
  await reopen.getByLabel("Reason").fill("Late supplier invoice");
  await reopen.getByRole("button", { name: "Reopen period" }).click();
  await expect(reopen).toBeHidden();
  await expect(january.getByText("Open", { exact: true })).toBeVisible();
  await expect(january.getByText("Late supplier invoice", { exact: false })).toBeVisible();

  errors.expectNone();
});

test("an auditor sees the periods but cannot change them", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  await installMockApi(context, freshStore("auditor"));
  await mockPeriods(context, yearOf(2026));

  await page.goto("/accounting-settings");
  const card = periodsCard(page);
  await expect(card.getByRole("row", { name: /2026-06/ })).toBeVisible();
  await expect(card.getByRole("button", { name: "Set up a fiscal year" })).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Close" })).toHaveCount(0);
  await expect(card.getByText("Only an admin or an accountant can close or reopen periods.")).toBeVisible();

  errors.expectNone();
});
