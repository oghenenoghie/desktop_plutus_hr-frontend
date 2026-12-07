import { expect, test, type BrowserContext } from "@playwright/test";

import { installMockApi, freshStore } from "./support/mock-api";

// Only admin and accountant hold accounting.settings.manage, which the API
// requires to add or change income and expenditure categories. Every other
// accounting role reads the catalogue, so the page must not offer them
// controls the API would refuse.

const CATEGORY = {
  id: "cat-office",
  org_id: "o1",
  category_type: "expenditure",
  code: "EXP-001",
  name: "Office supplies",
  description: null,
  chart_account_id: "a2",
  chart_account_code: "6000",
  chart_account_number: "6000",
  chart_account_name: "Office expense",
  is_active: true,
  created_by: null,
  created_at: "2026-11-01T00:00:00Z",
  updated_at: "2026-11-01T00:00:00Z",
};

function json(data: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(data) };
}

async function mockCategories(context: BrowserContext): Promise<string[]> {
  const writes: string[] = [];
  await context.route(
    (url) => url.pathname.includes("/api/v1/accounting-categories"),
    (route) => {
      const method = route.request().method();
      if (method === "GET") return route.fulfill(json([CATEGORY]));
      writes.push(`${method} ${new URL(route.request().url()).pathname}`);
      return route.fulfill(json({ detail: "unexpected write in test" }, 500));
    },
  );
  return writes;
}

test("an accountant can add and deactivate categories", async ({ context, page }) => {
  await installMockApi(context, freshStore("accountant"));
  await mockCategories(context);

  await page.goto("/general-ledger/categories");
  await expect(page.getByText("Office supplies")).toBeVisible();
  await expect(page.getByRole("button", { name: "Deactivate" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create category" })).toBeVisible();
  await expect(page.getByText("Only admins and accountants can add or change categories.")).toHaveCount(0);
});

test("a payroll manager sees the catalogue read-only", async ({ context, page }) => {
  await installMockApi(context, freshStore("payroll_manager"));
  const writes = await mockCategories(context);

  await page.goto("/general-ledger/categories");
  await expect(page.getByText("Office supplies")).toBeVisible();
  await expect(page.getByText("Only admins and accountants can add or change categories.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Deactivate" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create category" })).toHaveCount(0);
  await expect(page.getByLabel("Category code")).toHaveCount(0);
  expect(writes).toEqual([]);
});
