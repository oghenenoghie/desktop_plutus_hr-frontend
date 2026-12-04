import { expect, test, type Route } from "@playwright/test";

import type { AuditLogEntry } from "@/lib/types";

import { trackPageErrors } from "./support/dialogs";
import { freshStore, installMockApi } from "./support/mock-api";

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

function event(index: number, accountId: string | null): AuditLogEntry {
  return {
    id: `ev${index}`,
    account_id: accountId,
    role: "accountant",
    action: `bill.approve.${index}`,
    entity_type: "bill",
    entity_id: null,
    event_metadata: {},
    created_at: "2026-11-20T09:00:00Z",
  };
}

test("the audit trail filters by actor and date and pages through results", async ({ context, page }) => {
  const errors = trackPageErrors(page);
  const queries: URLSearchParams[] = [];

  await installMockApi(context, freshStore("auditor"));
  await context.route("**/api/v1/employees", (route) =>
    json(route, [
      { id: "e1", full_name: "Ada Obi", account_id: "acc-ada" },
      { id: "e2", full_name: "Bayo Ade", account_id: "acc-bayo" },
    ]),
  );
  await context.route("**/api/v1/audit-log**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    queries.push(params);
    const limit = Number(params.get("limit") ?? 100);
    const offset = Number(params.get("offset") ?? 0);
    // 120 events in all: a full first page, then a short last one.
    const total = 120;
    const count = Math.max(0, Math.min(limit, total - offset));
    return json(
      route,
      Array.from({ length: count }, (_, i) => event(offset + i, params.get("account_id") ?? "acc-ada")),
    );
  });

  await page.goto("/audit-log");
  await expect(page.getByText("Showing events 1–100")).toBeVisible();

  await page.getByRole("button", { name: "Older" }).click();
  await expect(page.getByText("Showing events 101–120")).toBeVisible();
  expect(queries.at(-1)?.get("offset")).toBe("100");
  await expect(page.getByRole("button", { name: "Older" })).toBeDisabled();

  await page.getByLabel("Actor", { exact: true }).selectOption({ label: "Bayo Ade" });
  await page.getByLabel("From", { exact: true }).fill("2026-11-01");
  await page.getByLabel("To", { exact: true }).fill("2026-11-30");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Showing events 1–100")).toBeVisible();
  const applied = queries.at(-1)!;
  expect(applied.get("account_id")).toBe("acc-bayo");
  expect(applied.get("from_date")).toBe("2026-11-01");
  expect(applied.get("to_date")).toBe("2026-11-30");
  expect(applied.get("offset")).toBeNull();

  // An end date before the start date is flagged and never sent.
  const sent = queries.length;
  await page.getByLabel("To", { exact: true }).fill("2026-10-01");
  await expect(page.getByRole("alert").filter({ hasText: "The end date is before the start date." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apply" })).toBeDisabled();
  expect(queries.length).toBe(sent);
  errors.expectNone();
});
