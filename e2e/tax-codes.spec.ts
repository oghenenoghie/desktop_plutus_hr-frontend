import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";

import type { TaxCode, TaxCodeAccount, TaxCodeCreateBody, TaxCodeOptions, TaxCodeRate } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

// The Tax Codes screen (audit Phase 10): codes hold no rate. Each shows the
// rate the API resolved from the rules for the organisation's country, with
// its source, or "No sourced rate" and the reason. The rates below stand in
// for what the API returns; the screen only displays them.

const OPTIONS: TaxCodeOptions = {
  country_code: "NG",
  vat_treatments: ["standard", "zero_rated", "exempt", "out_of_scope"],
  wht_categories: ["goods", "services"],
};

const VAT_SOURCED: TaxCodeRate = {
  country_code: "NG",
  on: "2026-12-06",
  status: "sourced",
  rate_ppm: 75_000,
  components: [{ code: "VAT", name: "VAT", rate_ppm: 75_000, compound_on_previous: false }],
  source: "standard_vat_rates",
  rule_set_id: null,
  reference: "Standard VAT rate: Value Added Tax Act as amended by the Finance Act 2019",
};

const UNAVAILABLE: TaxCodeRate = {
  country_code: "NG",
  on: "2026-12-06",
  status: "unavailable",
  rate_ppm: null,
  components: [],
  source: null,
  rule_set_id: "NG-2026.1",
  reference: "Rule version NG-2026.1 has no withholding tax rate for rent.",
};

function account(role: string, code: string | null, number: string | null, name: string | null): TaxCodeAccount {
  return { role, mapped: code !== null, chart_account_id: code ? `acc-${code}` : null, account_code: code, account_number: number, account_name: name };
}

function taxCode(changes: Partial<TaxCode>): TaxCode {
  return {
    id: "tc-1",
    org_id: "o1",
    code: "VAT-STD",
    name: "VAT standard",
    kind: "vat",
    treatment: "standard",
    rule_category: null,
    description: null,
    purchase_account: account("VAT_INPUT", "vat_receivable", "1300", "VAT Receivable"),
    sales_account: account("VAT_OUTPUT", "vat_payable", "2100", "VAT Payable"),
    is_active: true,
    created_by: null,
    created_at: "2026-12-06T08:00:00Z",
    updated_at: "2026-12-06T08:00:00Z",
    deactivated_at: null,
    current_rate: VAT_SOURCED,
    ...changes,
  };
}

const json = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });

// The tax codes API for one test, kept in memory: a POST adds a code with
// the rate the "server" resolved, a deactivate flips it to inactive.
async function mockTaxCodes(context: BrowserContext, codes: TaxCode[]) {
  const posts: TaxCodeCreateBody[] = [];
  const deactivated: string[] = [];
  await context.route("**/api/v1/tax-codes/options", (route) => json(route, 200, OPTIONS));
  await context.route("**/api/v1/tax-codes/*/deactivate", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
    const code = codes.find((item) => item.id === id)!;
    Object.assign(code, { is_active: false, deactivated_at: "2026-12-06T09:00:00Z" });
    deactivated.push(id);
    return json(route, 200, code);
  });
  await context.route("**/api/v1/tax-codes", (route) => {
    if (route.request().method() !== "POST") return json(route, 200, codes);
    const body = route.request().postDataJSON() as TaxCodeCreateBody;
    posts.push(body);
    const created = taxCode({ ...body, id: `tc-${codes.length + 1}`, treatment: body.treatment ?? null });
    codes.push(created);
    return json(route, 201, created);
  });
  return { posts, deactivated };
}

const codesCard = (page: Page) =>
  page.locator("div.rounded-card").filter({ has: page.getByRole("heading", { name: "Codes" }) });

test("an admin adds a VAT code without entering a rate and sees the rate the rules give", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  await installMockApi(context, freshStore("admin"));
  const api = await mockTaxCodes(context, []);

  await page.goto("/tax-codes");
  await expect(page.getByText("No tax codes yet. Add one with New Tax Code.")).toBeVisible();

  await page.getByRole("button", { name: "New Tax Code" }).click();
  const dialog = page.getByRole("dialog", { name: "New Tax Code" });
  await expect(dialog).toBeVisible();
  // No rate field anywhere on the form.
  await expect(dialog.getByLabel(/rate/i)).toHaveCount(0);
  await dialog.getByLabel("Code").fill("vat-std");
  await expect(dialog.getByLabel("Code")).toHaveValue("VAT-STD");
  await dialog.getByLabel("Name").fill("VAT standard");
  await expect(dialog.getByLabel("Treatment").locator("option")).toHaveText([
    "Standard rate",
    "Zero-rated",
    "Exempt",
    "Out of scope",
  ]);
  await dialog.getByRole("button", { name: "Create Tax Code" }).click();

  await expect(dialog).toHaveCount(0);
  expect(api.posts).toEqual([{ code: "VAT-STD", name: "VAT standard", kind: "vat", treatment: "standard" }]);
  const row = codesCard(page).getByRole("row", { name: /VAT-STD/ });
  await expect(row.getByText("7.50%")).toBeVisible();
  await expect(row.getByText(/Value Added Tax Act/)).toBeVisible();
  await expect(row.getByText("Purchases: 1300 · VAT Receivable")).toBeVisible();
  await expect(row.getByText("Sales: 2100 · VAT Payable")).toBeVisible();
  errors.expectNone();
});

test("a withholding tax code is created from the rules' categories", async ({ context, page }) => {
  await installMockApi(context, freshStore("admin"));
  const api = await mockTaxCodes(context, []);

  await page.goto("/tax-codes");
  await page.getByRole("button", { name: "New Tax Code" }).click();
  const dialog = page.getByRole("dialog", { name: "New Tax Code" });
  await dialog.getByLabel("Code").fill("WHT-SVC");
  await dialog.getByLabel("Name").fill("WHT on services");
  await dialog.getByLabel("Kind").selectOption({ label: "Withholding tax" });
  await expect(dialog.getByLabel("Category").locator("option")).toHaveText(["Goods", "Services"]);
  await dialog.getByLabel("Category").selectOption({ label: "Services" });
  await dialog.getByRole("button", { name: "Create Tax Code" }).click();

  await expect(dialog).toHaveCount(0);
  expect(api.posts).toEqual([{ code: "WHT-SVC", name: "WHT on services", kind: "wht", rule_category: "services" }]);
});

test("a code without a sourced rate says so, and an admin deactivates it", async ({ context, page }) => {
  await installMockApi(context, freshStore("admin"));
  const rent = taxCode({
    id: "tc-rent",
    code: "WHT-RENT",
    name: "WHT on rent",
    kind: "wht",
    treatment: null,
    rule_category: "rent",
    purchase_account: account("WHT_PAYABLE", "wht_payable", "2200", "WHT Payable"),
    sales_account: account("WHT_RECEIVABLE", null, null, null),
    current_rate: UNAVAILABLE,
  });
  const api = await mockTaxCodes(context, [rent]);

  await page.goto("/tax-codes");
  const row = codesCard(page).getByRole("row", { name: /WHT-RENT/ });
  await expect(row.getByText("No sourced rate")).toBeVisible();
  await expect(row.getByText("Rule version NG-2026.1 has no withholding tax rate for rent.")).toBeVisible();
  await expect(row.getByText("Sales: Not mapped")).toBeVisible();

  await row.getByRole("button", { name: "Deactivate" }).click();
  const confirm = page.getByRole("dialog", { name: "Deactivate WHT-RENT?" });
  await confirm.getByRole("button", { name: "Deactivate" }).click();
  await expect(row.getByText("Inactive")).toBeVisible();
  await expect(row.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
  expect(api.deactivated).toEqual(["tc-rent"]);
});

test("an accountant reads the codes but isn't offered changes", async ({ context, page }) => {
  await installMockApi(context, freshStore("accountant"));
  await mockTaxCodes(context, [taxCode({})]);

  await page.goto("/tax-codes");
  await expect(codesCard(page).getByRole("row", { name: /VAT-STD/ }).getByText("7.50%")).toBeVisible();
  await expect(page.getByText("Only an admin can add or deactivate tax codes.")).toBeVisible();
  await expect(page.getByRole("button", { name: "New Tax Code" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
});

test("a failed load shows the API's error", async ({ context, page }) => {
  await installMockApi(context, freshStore("admin"));
  await context.route("**/api/v1/tax-codes", (route) => json(route, 500, { detail: "tax codes are unavailable" }));

  await page.goto("/tax-codes");
  await expect(page.getByText("tax codes are unavailable")).toBeVisible();
});
