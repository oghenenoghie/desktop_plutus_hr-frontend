import { expect, test } from "@playwright/test";

import { installMockApi, freshStore } from "./support/mock-api";

const INCOME_CATEGORY = {
  id: "cat-interest",
  org_id: "o1",
  category_type: "income",
  code: "INTEREST",
  name: "Interest income",
  description: null,
  chart_account_id: "a1",
  chart_account_code: "4000",
  chart_account_number: "4000",
  chart_account_name: "Sales Revenue",
  is_active: true,
  created_by: null,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

function json(data: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(data) };
}

test("an accountant records a receipt with VAT and then cancels it", async ({ context, page }) => {
  const store = freshStore("accountant");
  const receipts: Record<string, unknown>[] = [];
  const writes: { path: string; body: Record<string, unknown> }[] = [];

  await installMockApi(context, store);
  await context.route(
    (url) => url.pathname.endsWith("/api/v1/accounting-categories"),
    (route) => route.fulfill(json([INCOME_CATEGORY])),
  );
  await context.route("**/api/v1/company-bank-accounts", (route) => route.fulfill(json([])));
  await context.route("**/api/v1/direct-receipts", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json(receipts));
    const body = route.request().postDataJSON() as Record<string, unknown>;
    writes.push({ path: "/direct-receipts", body });
    const receipt = {
      id: "receipt-1",
      category: INCOME_CATEGORY.name,
      revenue_account_id: "a1",
      revenue_account_code: "4000",
      payment_account_code: "cash",
      total_minor: Number(body.amount_minor) + Number(body.vat_minor ?? 0),
      journal_entry_id: "je-1",
      status: "posted",
      cancelled_at: null,
      cancelled_by: null,
      cancellation_reason: null,
      reversal_journal_entry_id: null,
      created_by: "acc1",
      created_at: "2026-11-30T00:00:00Z",
      ...body,
    };
    receipts.unshift(receipt);
    return route.fulfill(json(receipt, 201));
  });
  await context.route("**/api/v1/direct-receipts/*/cancel", async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    writes.push({ path: new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/, ""), body });
    Object.assign(receipts[0]!, {
      status: "cancelled",
      cancelled_at: "2026-12-01T00:00:00Z",
      cancellation_reason: body.reason,
      reversal_journal_entry_id: "je-2",
    });
    return route.fulfill(json(receipts[0]));
  });

  await page.goto("/direct-receipts");
  await expect(page.getByText("No direct receipts recorded yet.")).toBeVisible();

  await page.getByRole("button", { name: "Record receipt" }).click();
  const dialog = page.getByRole("dialog", { name: "Record a direct receipt" });
  await dialog.getByLabel("Income category").selectOption({ label: "Interest income" });
  await expect(dialog.getByText("Posts to 4000 · Sales Revenue")).toBeVisible();
  await dialog.getByLabel("Date received").fill("2026-11-30");
  await dialog.getByLabel("Amount excluding VAT (₦)").fill("1000");
  await dialog.getByLabel("Output VAT (optional, ₦)").fill("75");
  await dialog.getByLabel("Received from (optional)").fill("Test Bank");
  await dialog.getByLabel("Description").fill("November interest");
  await expect(dialog.getByText(/Total received:\s*₦1,075/)).toBeVisible();
  await dialog.getByRole("button", { name: "Record receipt" }).click();

  await expect(page.getByText("Receipt recorded and journal posted.")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: "Interest income" })).toBeVisible();
  expect(writes[0]).toEqual({
    path: "/direct-receipts",
    body: {
      income_category_id: "cat-interest",
      payment_method: "cash",
      bank_account_id: null,
      description: "November interest",
      payer: "Test Bank",
      reference: null,
      amount_minor: 100000,
      vat_minor: 7500,
      receipt_date: "2026-11-30",
    },
  });

  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const cancel = page.getByRole("dialog", { name: "Cancel this receipt?" });
  const confirm = cancel.getByRole("button", { name: "Cancel receipt" });
  await expect(confirm).toBeDisabled();
  await cancel.getByLabel("Reason").fill("Recorded twice");
  await confirm.click();

  await expect(page.getByText("Receipt cancelled and its journal reversed.")).toBeVisible();
  await expect(page.getByText("Cancelled: Recorded twice")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toHaveCount(0);
  expect(writes[1]).toEqual({ path: "/direct-receipts/receipt-1/cancel", body: { reason: "Recorded twice" } });
});
