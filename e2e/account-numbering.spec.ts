import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";

import type { AccountNumberRange, AccountingSettings, ChartTemplate } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { DEFAULT_RANGES, freshStore, installMockApi } from "./support/mock-api";

const SETTINGS: AccountingSettings = {
  post_statutory_remittances: false,
  lock_date: null,
  updated_at: null,
  updated_by: null,
};

const TEMPLATE: ChartTemplate = {
  review_status: "pending_accountant_review",
  review_note:
    "This template hasn't been reviewed by a qualified accountant yet (audit A27). It is shown for reference only and is never applied to your chart automatically.",
  accounts: [
    {
      account_number: "1000",
      name: "Cash on Hand",
      type: "asset",
      category: "current_asset",
      category_label: "Current assets",
      is_posting: true,
      code: "cash",
      kind: "system",
      note: null,
      in_chart: true,
      number_in_use_by: null,
      in_range: true,
    },
    {
      account_number: "6200",
      name: "Rent",
      type: "expense",
      category: "operating_expense",
      category_label: "Overheads",
      is_posting: true,
      code: "rent_expense",
      kind: "optional",
      note: null,
      in_chart: false,
      number_in_use_by: null,
      in_range: true,
    },
  ],
};

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

// Every API write the page makes, whichever handler answers it.
function trackWrites(page: Page): { method: string; path: string; body: unknown }[] {
  const writes: { method: string; path: string; body: unknown }[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!url.pathname.includes("/api/v1/") || request.method() === "GET") return;
    const raw = request.postData();
    writes.push({
      method: request.method(),
      path: url.pathname.replace(/^.*\/api\/v1/, ""),
      body: raw ? (JSON.parse(raw) as unknown) : null,
    });
  });
  return writes;
}

// The ranges API kept in memory for one test, like the backend: a PUT
// moves only the categories sent and renumbers nothing.
async function mockRanges(context: BrowserContext, ranges: AccountNumberRange[], outsideAfterMove = 0) {
  const puts: unknown[] = [];
  await context.route("**/api/v1/accounting-settings/account-number-ranges", (route) => {
    const request = route.request();
    if (request.method() === "PUT") {
      const body = JSON.parse(request.postData()!) as {
        ranges: { category: string; range_from: number; range_to: number }[];
      };
      puts.push(body);
      for (const entry of body.ranges) {
        const range = ranges.find((item) => item.category === entry.category)!;
        Object.assign(range, {
          range_from: entry.range_from,
          range_to: entry.range_to,
          is_default: entry.range_from === range.default_from && entry.range_to === range.default_to,
        });
      }
      ranges.find((item) => item.category === "revenue")!.accounts_outside = outsideAfterMove;
    }
    return json(route, 200, ranges);
  });
  return puts;
}

async function mockSettingsPage(context: BrowserContext) {
  await context.route("**/api/v1/accounting-settings", (route) => json(route, 200, SETTINGS));
  await context.route("**/api/v1/posting-account-mappings", (route) => json(route, 200, []));
  await context.route("**/api/v1/accounting-periods**", (route) => json(route, 200, []));
}

const numberingCard = (page: Page) =>
  page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Account numbering" }) });

function freshRanges(): AccountNumberRange[] {
  return DEFAULT_RANGES.map((entry) => ({ ...entry }));
}

test("an accountant moves the revenue range; the account left outside keeps its number", async ({
  context,
  page,
}) => {
  const errors = trackPageErrors(page);
  await installMockApi(context, freshStore("accountant"));
  await mockSettingsPage(context);
  const puts = await mockRanges(context, freshRanges(), 1);

  await page.goto("/accounting-settings");
  const card = numberingCard(page);
  await expect(card.getByText("Default ranges")).toBeVisible();
  await expect(card.getByLabel("Revenue from")).toHaveValue("4000");

  // Overlapping ranges are flagged before anything is sent.
  await card.getByLabel("Revenue to").fill("4899");
  await expect(card.getByRole("alert")).toContainText("Revenue and Other income overlap");
  await expect(card.getByRole("button", { name: "Save ranges" })).toBeDisabled();
  await card.getByLabel("Other income from").fill("49");
  await expect(card.getByRole("alert")).toContainText("Use four-digit numbers.");

  await card.getByLabel("Revenue to").fill("4499");
  await card.getByLabel("Other income from").fill("4500");
  await expect(card.getByRole("alert")).toHaveCount(0);
  await card.getByRole("button", { name: "Save ranges" }).click();
  await expect(page.getByText("Account number ranges saved")).toBeVisible();
  expect(puts).toEqual([
    {
      ranges: [
        { category: "revenue", range_from: 4000, range_to: 4499 },
        { category: "other_income", range_from: 4500, range_to: 4999 },
      ],
    },
  ]);

  await expect(card.getByText("Custom ranges")).toBeVisible();
  await expect(
    card.getByText("1 account is numbered outside this range. It keeps its number and keeps working."),
  ).toBeVisible();
  await expect(card.getByText("Changing a range never renumbers an account.", { exact: false })).toBeVisible();
  errors.expectNone();
});

test("an auditor sees the ranges read-only", async ({ context, page }) => {
  await installMockApi(context, freshStore("auditor"));
  await mockSettingsPage(context);
  await mockRanges(context, freshRanges());

  await page.goto("/accounting-settings");
  const card = numberingCard(page);
  await expect(card.getByText("Only an admin or an accountant can change the ranges.")).toBeVisible();
  await expect(card.getByLabel("Revenue from")).toHaveCount(0);
  await expect(card.getByRole("button", { name: "Save ranges" })).toHaveCount(0);
});

test("the proposed chart is a preview labelled pending accountant review, not applied", async ({
  context,
  page,
}) => {
  const errors = trackPageErrors(page);
  const writes = trackWrites(page);
  await installMockApi(context, freshStore("admin"));
  await mockSettingsPage(context);
  await mockRanges(context, freshRanges());
  await context.route("**/api/v1/chart-of-accounts/template", (route) => json(route, 200, TEMPLATE));

  await page.goto("/accounting-settings");
  const card = page
    .locator("div.rounded-card")
    .filter({ has: page.getByRole("heading", { name: "Proposed default chart of accounts" }) });
  await expect(card.getByText("Pending accountant review", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: "Preview template" }).click();

  const dialog = page.getByRole("dialog", { name: /pending accountant review, not applied/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("Not applied", { exact: true })).toBeVisible();
  await expect(dialog.getByText("never applied to your chart automatically", { exact: false })).toBeVisible();
  await expect(dialog.getByRole("row", { name: /1000 Cash on Hand/ }).getByText("In your chart")).toBeVisible();
  await expect(dialog.getByRole("row", { name: /6200 Rent/ }).getByText("Not in your chart")).toBeVisible();
  // There is nothing to apply: no button does it, and nothing was written.
  await expect(dialog.getByRole("button", { name: /apply/i })).toHaveCount(0);
  expect(writes).toEqual([]);
  errors.expectNone();
});

test("the new-account form suggests the next number and flags one outside the range", async ({
  context,
  page,
}) => {
  const errors = trackPageErrors(page);
  const writes = trackWrites(page);
  await installMockApi(context, freshStore("accountant"));
  const ranges = freshRanges();
  Object.assign(ranges.find((entry) => entry.category === "revenue")!, {
    range_from: 4100,
    range_to: 4499,
    is_default: false,
    accounts_outside: 1,
  });
  await mockRanges(context, ranges, 1);
  await context.route("**/api/v1/chart-of-accounts/next-number**", (route) => {
    const category = new URL(route.request().url()).searchParams.get("category");
    const range = ranges.find((entry) => entry.category === category)!;
    return json(route, 200, {
      category,
      account_number: String(range.range_from + 10),
      range_from: range.range_from,
      range_to: range.range_to,
    });
  });
  await context.route("**/api/v1/chart-of-accounts/a1", (route) => {
    const body = JSON.parse(route.request().postData()!) as Record<string, unknown>;
    return json(route, 200, {
      id: "a1",
      org_id: "o1",
      parent_id: null,
      level: 1,
      is_posting: true,
      code: "4000",
      account_number: "4000",
      category: "revenue",
      category_label: "Revenue",
      statement: "profit_and_loss",
      name: "Sales Revenue",
      type: "revenue",
      is_system: true,
      is_active: true,
      created_at: "2026-12-01T09:00:00Z",
      ...body,
    });
  });

  await page.goto("/general-ledger/chart-of-accounts");
  // The group headings show the organisation's ranges, and an account
  // numbered before its range moved is flagged but left alone.
  await expect(page.getByText("Sales / revenue · 4100–4499")).toBeVisible();
  const sales = page.getByRole("row", { name: /4000.*Sales Revenue/ });
  await expect(sales.getByText("Outside range")).toBeVisible();

  // Renaming it doesn't send its number, so the range doesn't stand in the way.
  await sales.getByRole("button", { name: "Edit" }).click();
  const edit = page.getByRole("dialog", { name: /Edit 4000/ });
  await expect(edit.getByText("It keeps working as it is", { exact: false })).toBeVisible();
  await edit.getByLabel("Name").fill("Product Sales");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toHaveCount(0);
  expect(writes).toEqual([{ method: "PATCH", path: "/chart-of-accounts/a1", body: { name: "Product Sales" } }]);

  await page.getByRole("button", { name: "New Account" }).click();
  const dialog = page.getByRole("dialog", { name: "New Account" });
  const number = dialog.getByLabel("Account Number");
  await expect(number).toHaveValue("1010");
  await expect(dialog.getByText("This is the next free number.")).toBeVisible();

  await number.fill("1600");
  await expect(dialog.getByRole("alert")).toHaveText(
    "Current assets accounts are numbered 1000–1499; 1600 isn't in that range.",
  );
  await expect(dialog.getByRole("button", { name: "Create Account" })).toBeDisabled();

  await dialog.getByRole("button", { name: "Use 1010" }).click();
  await expect(number).toHaveValue("1010");
  await expect(dialog.getByRole("alert")).toHaveCount(0);

  // The organisation's range follows the category.
  await dialog.getByLabel("Category").selectOption("revenue");
  await expect(number).toHaveValue("4110");
  await expect(dialog.getByText("Any free number from 4100 to 4499.")).toBeVisible();
  await number.fill("4000");
  await expect(dialog.getByRole("alert")).toContainText("4100–4499");
  errors.expectNone();
});
