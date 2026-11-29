import { expect, test } from "@playwright/test";

import { installMockApi, freshStore } from "./support/mock-api";

test("an employee can submit an expense claim with a receipt and payment method", async ({ context, page }) => {
  const store = freshStore("employee");
  const writes: Record<string, unknown>[] = [];
  const expenses: Record<string, unknown>[] = [];

  await installMockApi(context, store);
  await context.route("**/api/v1/expenses/me", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      writes.push(body);
      const expense = {
        id: "expense-1",
        employee_id: "employee-1",
        ...body,
        status: "pending",
        created_at: "2026-11-29T00:00:00Z",
        decided_at: null,
        reimbursed_at: null,
      };
      expenses.push(expense);
      return route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify(expense),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(expenses),
    });
  });

  await page.goto("/me");
  await page.getByLabel("Category").fill("Travel");
  await page.getByLabel("Description").fill("Taxi to client meeting");
  await page.locator("#expense-amount").fill("75.50");
  await page.getByLabel("Expense date").fill("2026-11-28");
  await page.getByLabel("Receipt URL (optional)").fill("https://receipts.example.test/taxi.jpg");
  await page.getByLabel("Payment method").selectOption("direct_payment");
  await page.getByRole("button", { name: "Submit Expense Claim" }).click();

  await expect(page.getByText("Expense claim submitted for approval.")).toBeVisible();
  await expect(page.getByText("Travel")).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    category: "Travel",
    description: "Taxi to client meeting",
    amount_minor: 7550,
    expense_date: "2026-11-28",
    receipt_url: "https://receipts.example.test/taxi.jpg",
    payment_method: "direct_payment",
  });
});
