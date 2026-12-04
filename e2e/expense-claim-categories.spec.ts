import { expect, test, type BrowserContext } from "@playwright/test";

import { installMockApi, freshStore } from "./support/mock-api";

const CATEGORIES = [
  { id: "cat-meals", code: "MEALS", name: "Meals" },
  { id: "cat-travel", code: "TRAVEL", name: "Travel" },
];

function json(data: unknown, status = 200) {
  return { status, contentType: "application/json", body: JSON.stringify(data) };
}

async function routeCategories(context: BrowserContext) {
  await context.route("**/api/v1/expenses/categories", (route) => route.fulfill(json(CATEGORIES)));
}

test("an employee files a claim under one of the organisation's expense categories", async ({ context, page }) => {
  const store = freshStore("employee");
  const writes: Record<string, unknown>[] = [];
  const claims: Record<string, unknown>[] = [];

  await installMockApi(context, store);
  await routeCategories(context);
  await context.route("**/api/v1/expenses/me", async (route) => {
    if (route.request().method() !== "POST") return route.fulfill(json(claims));
    const body = route.request().postDataJSON() as Record<string, unknown>;
    writes.push(body);
    const chosen = CATEGORIES.find((category) => category.id === body.accounting_category_id);
    const claim = {
      id: "expense-1",
      employee_id: "employee-1",
      ...body,
      category: chosen?.name ?? body.category,
      status: "pending",
      created_at: "2026-11-29T00:00:00Z",
      decided_at: null,
      reimbursed_at: null,
    };
    claims.push(claim);
    return route.fulfill(json(claim, 201));
  });

  await page.goto("/me");
  const category = page.getByRole("combobox", { name: "Category" });
  await expect(category).toBeVisible();
  await expect(category.locator("option")).toHaveText(["Select a category", "Meals", "Travel"]);
  const submit = page.getByRole("button", { name: "Submit Expense Claim" });
  await page.getByLabel("Description").fill("Lunch with a client");
  await page.locator("#expense-amount").fill("42.50");
  await page.getByLabel("Expense date").fill("2026-11-28");
  // A category has to be chosen from the list.
  await expect(submit).toBeDisabled();
  await category.selectOption({ label: "Meals" });
  await submit.click();

  await expect(page.getByText("Expense claim submitted for approval.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Meals" })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    accounting_category_id: "cat-meals",
    description: "Lunch with a client",
    amount_minor: 4250,
    expense_date: "2026-11-28",
  });
  expect(writes[0]).not.toHaveProperty("category");
});

test("a payroll manager sets and removes a category's policy limit", async ({ context, page }) => {
  const store = freshStore("payroll_manager");
  const limits: Record<string, unknown>[] = [];
  const limitWrites: { method: string; path: string; body: unknown }[] = [];

  await installMockApi(context, store);
  await routeCategories(context);
  await context.route("**/api/v1/expenses", (route) => route.fulfill(json([])));
  await context.route("**/api/v1/expenses/policy-limits", (route) => route.fulfill(json(limits)));
  await context.route("**/api/v1/expenses/policy-limits/categories/*", async (route) => {
    const request = route.request();
    const categoryId = new URL(request.url()).pathname.split("/").pop()!;
    const body = request.postData() ? request.postDataJSON() : null;
    limitWrites.push({ method: request.method(), path: `/expenses/policy-limits/categories/${categoryId}`, body });
    const index = limits.findIndex((limit) => limit.accounting_category_id === categoryId);
    if (request.method() === "DELETE") {
      limits.splice(index, 1);
      return route.fulfill({ status: 204, body: "" });
    }
    const limit = {
      id: "limit-1",
      category: CATEGORIES.find((category) => category.id === categoryId)!.name,
      accounting_category_id: categoryId,
      max_amount_minor: (body as { max_amount_minor: number }).max_amount_minor,
      created_at: "2026-11-29T00:00:00Z",
    };
    if (index >= 0) limits[index] = limit;
    else limits.push(limit);
    return route.fulfill(json(limit));
  });

  await page.goto("/expenses");
  await expect(page.getByText("No policy limits: claims in every category can be any amount.")).toBeVisible();

  await page.getByRole("button", { name: "Set a limit" }).click();
  const dialog = page.getByRole("dialog", { name: "Set a policy limit" });
  await dialog.getByLabel("Category").selectOption({ label: "Travel" });
  await dialog.getByLabel("Limit per claim (₦)").fill("2500");
  await dialog.getByRole("button", { name: "Save limit" }).click();

  await expect(page.getByText("Policy limit saved.")).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("cell", { name: "Travel" })).toBeVisible();
  expect(limitWrites).toEqual([
    { method: "PUT", path: "/expenses/policy-limits/categories/cat-travel", body: { max_amount_minor: 250000 } },
  ]);

  await page.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog", { name: "Remove this policy limit?" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Policy limit removed.")).toBeVisible();
  await expect(page.getByText("No policy limits: claims in every category can be any amount.")).toBeVisible();
  expect(limitWrites.at(-1)).toEqual({
    method: "DELETE",
    path: "/expenses/policy-limits/categories/cat-travel",
    body: null,
  });
});
