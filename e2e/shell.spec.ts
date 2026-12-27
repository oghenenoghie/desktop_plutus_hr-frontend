import { expect, test, type BrowserContext, type Page } from "@playwright/test";

// The application shell: sidebar, phone menu, account menu, breadcrumbs and
// the shared list controls. Every API call is answered here, so it needs no
// backend. The same file runs in both editions (Cloud: e2e-preview, Desktop:
// e2e); change them together.

type Role = "admin" | "hr_manager" | "auditor" | "employee";

const EMPLOYEES = Array.from({ length: 30 }, (_, index) => {
  const n = String(index + 1).padStart(2, "0");
  return {
    id: `00000000-0000-4000-8000-0000000000${n}`,
    org_id: "org-shell",
    account_id: null,
    employee_number: `EMP-${n}`,
    full_name: `Person ${n}`,
    state_of_residence: "Lagos",
    employment_type: "permanent",
    lifecycle_state: "active",
    lifecycle_stage: "active",
    date_of_joining: "2025-01-01",
    job_title: "Analyst",
    photo_url: null,
    department_id: null,
    job_grade_id: null,
    shift_id: null,
    tin: index === 0 ? null : `TIN-${n}`,
    basic_minor: (index + 1) * 100_000_00,
    housing_minor: 0,
    transport_minor: 0,
    other_earnings_minor: 0,
    pay_frequency: "monthly",
    salary_masked: false,
    created_at: "2025-01-01T00:00:00Z",
  };
});

async function signIn(context: BrowserContext, role: Role): Promise<void> {
  await context.addInitScript(() => {
    if (window.sessionStorage.getItem("shell-e2e")) return;
    window.sessionStorage.setItem("shell-e2e", "1");
    window.localStorage.setItem("plutus.access_token", "shell-e2e-access");
    window.localStorage.setItem("plutus.refresh_token", "shell-e2e-refresh");
  });
  await context.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1/, "");
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path === "/auth/me") {
      return json({
        account_id: "account-shell",
        org_id: "org-shell",
        role,
        org_name: "Shell Test Organisation",
        email: "ada@example.com",
        display_name: "Ada Obi",
        mfa_enabled: false,
        country_code: "NG",
        country_name: "Nigeria",
        currency: "NGN",
        payroll_available: true,
      });
    }
    if (path === "/notifications/me/unread-count") return json({ unread_count: 2 });
    if (path === "/employees") return json(EMPLOYEES);
    if (route.request().method() === "GET") return json([]);
    return json({ detail: "not mocked" }, 404);
  });
}

const sidebar = (page: Page) => page.getByRole("complementary", { name: "Sidebar" });

test.describe("sidebar on a desktop", () => {
  test("shows the page's section open, and remembers what was opened", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    const nav = sidebar(page);
    await expect(nav.getByRole("link", { name: "Employees", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);

    const stock = nav.getByRole("button", { name: "Stock", exact: true });
    await expect(stock).toHaveAttribute("aria-expanded", "false");
    await stock.click();
    await expect(nav.getByRole("link", { name: "Stock on Hand" })).toBeVisible();
    await page.reload();
    await expect(stock).toHaveAttribute("aria-expanded", "true");
  });

  test("collapses to icons, stays collapsed, and still reaches every section", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    const nav = sidebar(page);
    const main = page.getByRole("main");
    const wide = (await main.boundingBox())!.width;

    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("aria-expanded", "false");
    await expect(nav.getByText("Workforce")).toHaveCount(0);
    await expect.poll(async () => (await nav.boundingBox())!.width).toBeLessThan(80);
    await expect.poll(async () => (await main.boundingBox())!.width).toBeGreaterThan(wide + 150);

    await page.reload();
    await expect(page.getByRole("button", { name: "Expand sidebar" })).toBeVisible();

    // Names appear for the keyboard as well as the mouse.
    await nav.getByRole("link", { name: "Overview" }).focus();
    await expect(page.getByRole("tooltip", { name: "Overview" })).toBeVisible();
    await nav.getByRole("button", { name: "Company Info" }).hover();
    await expect(page.getByRole("tooltip", { name: "Company Info" })).toBeVisible();

    // A section opens beside its icon and works from the keyboard.
    await nav.getByRole("button", { name: "HR: Workforce, contains the current page" }).focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: "Departments" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await nav.getByRole("button", { name: "HR: Workforce, contains the current page" }).click();
    await menu.getByRole("menuitem", { name: "Departments" }).click();
    await expect(page).toHaveURL(/\/departments$/);
    await expect(nav.getByRole("button", { name: "Sign out" })).toBeVisible();
  });

  test("lists only what the role can open", async ({ context, page }) => {
    await signIn(context, "hr_manager");
    await page.goto("/employees");
    const nav = sidebar(page);
    await expect(nav.getByRole("link", { name: "Employees", exact: true })).toBeVisible();
    await expect(nav.getByText("Inventory", { exact: true })).toHaveCount(0);
    await expect(nav.getByRole("button", { name: "Financial Information" })).toHaveCount(0);

    await page.getByRole("button", { name: "Account menu for Ada Obi" }).click();
    await expect(page.getByRole("menuitem", { name: "Company settings" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  });

  test("signs out, clearing the session", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    await sidebar(page).getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(await page.evaluate(() => window.localStorage.getItem("plutus.access_token"))).toBeNull();
  });
});

test("breadcrumbs show the section and lead back to the list", async ({ context, page }) => {
  await signIn(context, "admin");
  await page.goto("/employees/new");
  const trail = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(trail).toContainText("HR");
  await expect(trail.locator('[aria-current="page"]')).toHaveText("New");
  await trail.getByRole("link", { name: "Employees" }).click();
  await expect(page).toHaveURL(/\/employees$/);
});

test("the account menu opens settings, and notifications close on Escape", async ({ context, page }) => {
  await signIn(context, "admin");
  await page.goto("/employees");
  const bell = page.getByRole("button", { name: "Notifications, 2 unread" });
  await bell.click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeHidden();
  await expect(bell).toBeFocused();

  await page.getByRole("button", { name: "Account menu for Ada Obi" }).click();
  await page.getByRole("menuitem", { name: "Company settings" }).click();
  await expect(page).toHaveURL(/\/setup$/);
});

test("Contact us shows the developer's phone and email, signed in or not", async ({ context, page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Contact us" }).click();
  await expect(page).toHaveURL(/\/contact$/);
  await expect(page.getByRole("link", { name: "info@plutusng.com" })).toHaveAttribute("href", "mailto:info@plutusng.com");
  await expect(page.locator('a[href^="tel:+"]')).toHaveCount(3);
  await expect(page.getByRole("link", { name: "Back to sign in" })).toBeVisible();

  await signIn(context, "employee");
  await page.goto("/me");
  await page.getByRole("button", { name: "Account menu for Ada Obi" }).click();
  await page.getByRole("menuitem", { name: "Contact us" }).click();
  await expect(page.getByRole("heading", { name: "Contact Plutus Technologies" })).toBeVisible();
  await page.getByRole("link", { name: "Back to Plutus" }).click();
  await expect(page).toHaveURL(/\/me$/);
});

test("an employee's own page has an account menu and no admin menu", async ({ context, page }) => {
  await signIn(context, "employee");
  await page.goto("/me");
  await expect(page.getByRole("button", { name: "Account menu for Ada Obi" })).toBeVisible();
  await expect(sidebar(page)).toHaveCount(0);
});

test("a screen that fails to draw leaves the menu working", async ({ context, page }) => {
  await signIn(context, "admin");
  // Not a list: the page can't draw this.
  await context.route("**/api/v1/employees", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: '[{"id":"broken"}]' }),
  );
  await page.goto("/employees");
  await expect(page.getByRole("heading", { name: "This page couldn’t be shown" })).toBeVisible();
  await sidebar(page).getByRole("link", { name: "Notifications" }).click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
});

test.describe("employee list", () => {
  test("sorts, pages, hides columns and keeps pay out of the export", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(25);
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(rows).toHaveCount(5);

    // Sorting starts again from the first page, and covers every page.
    await page.getByRole("button", { name: "Gross / Period" }).click();
    await page.getByRole("button", { name: "Gross / Period" }).click();
    await expect(page.getByRole("columnheader", { name: "Gross / Period" })).toHaveAttribute("aria-sort", "descending");
    await expect(rows.first()).toContainText("Person 30");

    await page.getByRole("button", { name: "Columns" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Shift" }).click();
    await page.getByRole("menuitemcheckbox", { name: "State" }).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("columnheader", { name: "Shift" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "State" })).toHaveCount(0);

    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export CSV" }).click();
    const chunks: Buffer[] = [];
    for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
    const csv = Buffer.concat(chunks).toString("utf8");
    expect(csv.trim().split("\r\n")).toHaveLength(31);
    expect(csv).not.toContain("TIN-02");
    expect(csv).not.toMatch(/gross|100,?000/i);
  });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the menu is a drawer that holds focus and closes after a choice", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    const opener = page.getByRole("button", { name: "Open main navigation" });
    const drawer = page.getByRole("dialog", { name: "Menu" });

    // Closed, nothing in it can be reached.
    await expect(drawer).toHaveCount(0);
    await opener.click();
    await expect(drawer).toBeVisible();
    expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 40; i++) await page.keyboard.press("Tab");
    expect(await drawer.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    await expect(drawer.getByRole("button", { name: "Sign out" })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(opener).toBeFocused();

    await opener.click();
    await drawer.getByRole("link", { name: "Departments" }).click();
    await expect(page).toHaveURL(/\/departments$/);
    await expect(drawer).toHaveCount(0);
  });

  test("employees are cards, with nothing off the side of the page", async ({ context, page }) => {
    await signIn(context, "admin");
    await page.goto("/employees");
    await expect(page.getByText("Person 01")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole("button", { name: "More actions for Person 01" }).click();
    await expect(page.getByRole("menuitem", { name: "Bank Account" })).toBeVisible();
  });
});
