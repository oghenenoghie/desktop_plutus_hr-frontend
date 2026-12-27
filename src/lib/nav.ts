import type { Role } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon:
    | "dashboard"
    | "employees"
    | "orgChart"
    | "departments"
    | "branches"
    | "jobGrades"
    | "policies"
    | "shifts"
    | "shiftRoster"
    | "attendance"
    | "overtime"
    | "compliance"
    | "countryCompliance"
    | "taxSettings"
    | "payeCalculator"
    | "setup"
    | "notifications"
    | "myTeam"
    | "featureMap"
    | "recruitment"
    | "performance"
    | "learning"
    | "employeeRelations"
    | "unionDues"
    | "integrations"
    | "generalLedger"
    | "bills"
    | "invoices"
    | "directReceipts"
    | "financialStatements"
    | "fixedAssets"
    | "budgets"
    | "bankReconciliation"
    | "payroll"
    | "leave"
    | "expenses"
    | "loans"
    | "benefits"
    | "contractors"
    | "reports"
    | "settlement"
    | "simulation"
    | "approvalWorkflows"
    | "auditLog"
    | "segregationOfDuties"
    | "payrollReports"
    | "documentGeneration"
    | "permissions"
    | "subscription"
    | "tasks"
    | "calendar"
    | "publicHolidays"
    | "balanceSheet"
    | "vatReport"
    | "security"
    | "inventory"
    | "inventoryItems"
    | "warehouses"
    | "stockOnHand"
    | "stockMovements"
    | "stockAdjustments"
    | "purchaseOrders"
    | "goodsReceipts"
    | "stockIssues"
    | "stockTransfers"
    | "inventorySettings"
    | "stocktakes"
    | "reorder"
    | "inventoryReports"
    | "accountingSettings"
    | "taxCodes"
    | "analyticsOverview"
    | "analyticsWorkforce"
    | "analyticsPayroll"
    | "analyticsAttendance"
    | "analyticsLeave"
    | "analyticsRecruitment"
    | "analyticsPerformance"
    | "analyticsCompliance"
    | "analyticsFinancial"
    | "analyticsReports";
  roles: Role[];
  // Needs the organisation's country to have approved statutory rules
  // (payroll, PAYE, statutory contributions, withholding). Hidden, and the
  // screen replaced by a notice, where payroll isn't available yet.
  payrollOnly?: boolean;
  // Runs on Nigeria's own rule versions (its PAYE, pension, NHF and
  // withholding tables), which the API serves only for Nigeria. Hidden, and
  // the screen replaced by a notice, in every other country.
  nigeriaOnly?: boolean;
  // Only for a country on the country rule engine (every country but
  // Nigeria): its Tax Settings.
  engineOnly?: boolean;
}

// A group is either a flat list of items, or split into subgroups when it's
// big enough that a flat list would be a wall of items (e.g. everything
// under Accounts). Never both on the same group.
export interface NavSubgroup {
  heading: string;
  items: NavItem[];
}

export interface NavGroup {
  heading: string;
  items?: NavItem[];
  subgroups?: NavSubgroup[];
}

// Roles allowed to view each item — mirrors the backend's require_roles()
// gates where they exist (dashboard is admin/payroll_manager only server-side),
// otherwise a sensible admin/payroll_manager/manager split for HR-facing screens.
//
// Grouped by domain rather than one flat list: everything accounting- and
// finance-related lives under "Accounts" (split into its own subgroups,
// since that's the biggest section), separate from HR/workforce and the
// admin-only "Company Info" items.
export const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Overview",
    items: [
      {
        href: "/dashboard",
        label: "Overview",
        icon: "dashboard",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "manager", "department_manager", "auditor"],
      },
      {
        href: "/notifications",
        label: "Notifications",
        icon: "notifications",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "manager", "department_manager", "auditor"],
      },
      {
        href: "/my-team",
        label: "My Team",
        icon: "myTeam",
        roles: ["manager", "department_manager"],
      },
    ],
  },
  {
    // Gated server-side by the analytics.* permissions (each role's default
    // set mirrors what its source modules already let it read; overrides
    // can widen it). The roles here are those defaults; each page also asks
    // the API what the member may see.
    heading: "Analytics & Insights",
    items: [
      {
        href: "/analytics",
        label: "Executive Overview",
        icon: "analyticsOverview",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "department_manager", "auditor"],
      },
      {
        href: "/analytics/workforce",
        label: "Workforce Analytics",
        icon: "analyticsWorkforce",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "department_manager", "auditor"],
      },
      {
        href: "/analytics/payroll",
        label: "Payroll Analytics",
        icon: "analyticsPayroll",
        roles: ["admin", "payroll_manager", "accountant", "auditor"],
      },
      {
        href: "/analytics/attendance",
        label: "Attendance Analytics",
        icon: "analyticsAttendance",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "auditor"],
      },
      {
        href: "/analytics/leave",
        label: "Leave Analytics",
        icon: "analyticsLeave",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "department_manager", "auditor"],
      },
      {
        href: "/analytics/recruitment",
        label: "Recruitment Analytics",
        icon: "analyticsRecruitment",
        roles: ["admin", "payroll_manager", "accountant", "auditor"],
      },
      {
        href: "/analytics/performance",
        label: "Performance Analytics",
        icon: "analyticsPerformance",
        roles: ["admin", "payroll_manager", "accountant", "auditor"],
      },
      {
        href: "/analytics/compliance",
        label: "Compliance Analytics",
        icon: "analyticsCompliance",
        roles: ["admin", "payroll_manager", "accountant", "auditor"],
      },
      {
        href: "/analytics/financial",
        label: "Financial Analytics",
        icon: "analyticsFinancial",
        roles: ["admin", "payroll_manager", "accountant"],
      },
      {
        href: "/analytics/reports",
        label: "Custom Reports",
        icon: "analyticsReports",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager", "auditor"],
      },
    ],
  },
  {
    heading: "HR",
    subgroups: [
      {
        heading: "Workforce",
        items: [
          {
            href: "/employees",
            label: "Employees",
            icon: "employees",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "department_manager", "auditor"],
          },
          // Also under Accounts → Payroll: people look for payroll beside
          // the employees it pays.
          {
            href: "/payroll",
            label: "Payroll Runs",
            icon: "payroll",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
          },
          {
            href: "/org-chart",
            label: "Org Chart",
            icon: "orgChart",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "department_manager", "auditor"],
          },
          {
            href: "/departments",
            label: "Departments",
            icon: "departments",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/branches",
            label: "Branches",
            icon: "branches",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/job-grades",
            label: "Job Grades",
            icon: "jobGrades",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/recruitment",
            label: "Recruitment",
            icon: "recruitment",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/employee-relations",
            label: "Employee Relations",
            icon: "employeeRelations",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
        ],
      },
      {
        heading: "Requests & Time",
        items: [
          {
            href: "/leave",
            label: "Leave",
            icon: "leave",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "department_manager", "auditor"],
          },
          {
            href: "/expenses",
            label: "Expenses",
            icon: "expenses",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/loans",
            label: "Loans & Advances",
            icon: "loans",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/benefits",
            label: "Benefits",
            icon: "benefits",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/attendance",
            label: "Attendance",
            icon: "attendance",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "department_manager", "auditor"],
          },
          {
            href: "/overtime",
            label: "Overtime",
            icon: "overtime",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/tasks",
            label: "Tasks",
            icon: "tasks",
            roles: [
              "admin",
              "payroll_manager",
              "manager",
              "accountant",
              "hr_manager",
              "department_manager",
              "auditor",
            ],
          },
          {
            href: "/calendar",
            label: "Calendar",
            icon: "calendar",
            roles: [
              "admin",
              "payroll_manager",
              "manager",
              "accountant",
              "hr_manager",
              "department_manager",
              "auditor",
            ],
          },
          {
            href: "/shift-roster",
            label: "Shift Roster",
            icon: "shiftRoster",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/shifts",
            label: "Shifts",
            icon: "shifts",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
          {
            href: "/union-dues",
            label: "Union Dues",
            icon: "unionDues",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
        ],
      },
      {
        heading: "Company",
        items: [
          {
            href: "/policies",
            label: "Policies",
            icon: "policies",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/learning",
            label: "Learning and Development",
            icon: "learning",
            roles: ["admin", "payroll_manager", "manager", "accountant", "hr_manager", "auditor"],
          },
          {
            href: "/performance",
            label: "Performance",
            icon: "performance",
            roles: ["admin", "payroll_manager", "manager", "accountant", "auditor"],
          },
        ],
      },
    ],
  },
  {
    heading: "Accounts",
    subgroups: [
      {
        heading: "Payroll",
        items: [
          {
            href: "/payroll",
            label: "Payroll Runs",
            icon: "payroll",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
          },
          {
            href: "/compliance",
            label: "Compliance Engine",
            icon: "compliance",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
            nigeriaOnly: true,
          },
          {
            href: "/tax-settings",
            label: "Tax Settings",
            icon: "taxSettings",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            engineOnly: true,
          },
          {
            href: "/compliance/countries",
            label: "Country Compliance",
            icon: "countryCompliance",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/calculator",
            label: "PAYE Calculator",
            icon: "payeCalculator",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
            nigeriaOnly: true,
          },
          {
            href: "/payroll-reports",
            label: "Payroll Reports",
            icon: "payrollReports",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
          },
          {
            href: "/settlement",
            label: "Final Settlement",
            icon: "settlement",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
          },
          {
            href: "/simulation",
            label: "Simulation",
            icon: "simulation",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
            nigeriaOnly: true,
          },
          {
            href: "/contractors",
            label: "Contractors",
            icon: "contractors",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
            payrollOnly: true,
            nigeriaOnly: true,
          },
        ],
      },
      {
        heading: "Payables & Receivables",
        items: [
          {
            href: "/bills",
            label: "Vendors",
            icon: "bills",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/invoices",
            label: "Customers",
            icon: "invoices",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            // Income received without an invoice. The same roles as direct
            // expenditure, which the API admits (auditors are refused).
            href: "/direct-receipts",
            label: "Direct Receipts",
            icon: "directReceipts",
            roles: ["admin", "payroll_manager", "accountant"],
          },
        ],
      },
      {
        heading: "Financial Information",
        items: [
          {
            href: "/reports",
            label: "Financial Reports",
            icon: "reports",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/general-ledger",
            label: "General Ledger",
            icon: "generalLedger",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/financial-statements",
            label: "Profit and Loss Account",
            icon: "financialStatements",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/balance-sheet",
            label: "Balance Sheet",
            icon: "balanceSheet",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/vat-report",
            label: "VAT Report",
            icon: "vatReport",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/bank-reconciliation",
            label: "Bank Reconciliation",
            icon: "bankReconciliation",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/audit-log",
            label: "Audit Trail",
            icon: "auditLog",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            // Read-only control report: transactions where one login did
            // two steps that should be split between two people.
            href: "/reports/segregation-of-duties",
            label: "Segregation of Duties",
            icon: "segregationOfDuties",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            // The accounting lock date (D13) and automatic-posting switches.
            // Read by these roles; changed by admin and accountant only.
            href: "/accounting-settings",
            label: "Accounting Settings",
            icon: "accountingSettings",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            // VAT and withholding tax codes (audit Phase 10). Read by the
            // accounting roles; created and deactivated by admin only
            // (tax.settings.manage). A code's rate comes from the rules.
            href: "/tax-codes",
            label: "Tax Codes",
            icon: "taxCodes",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/fixed-assets",
            label: "Fixed Assets",
            icon: "fixedAssets",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/budgets",
            label: "Budgets",
            icon: "budgets",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
        ],
      },
    ],
  },
  {
    // Gated server-side by the inventory.* permissions (inventory.view for
    // every page here, inventory.manage for settings and master data,
    // inventory.adjust for adjustments, and inventory.purchase/receive/
    // issue/transfer for the operations documents). These roles mirror the
    // default grants; a per-membership override still works, the API being
    // the real check. Department managers hold inventory.request only, so
    // they see Stock Issues — limited to requests for their departments.
    heading: "Inventory",
    subgroups: [
      {
        heading: "Stock",
        items: [
          {
            href: "/inventory",
            label: "Inventory Overview",
            icon: "inventory",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/items",
            label: "Items",
            icon: "inventoryItems",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/stock",
            label: "Stock on Hand",
            icon: "stockOnHand",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/movements",
            label: "Stock Movements",
            icon: "stockMovements",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/warehouses",
            label: "Warehouses",
            icon: "warehouses",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
        ],
      },
      {
        heading: "Operations",
        items: [
          {
            href: "/inventory/purchase-orders",
            label: "Purchase Orders",
            icon: "purchaseOrders",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/goods-receipts",
            label: "Goods Receipts",
            icon: "goodsReceipts",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/issues",
            label: "Stock Issues",
            icon: "stockIssues",
            roles: ["admin", "payroll_manager", "accountant", "auditor", "department_manager"],
          },
          {
            href: "/inventory/transfers",
            label: "Stock Transfers",
            icon: "stockTransfers",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/adjustments",
            label: "Stock Adjustments",
            icon: "stockAdjustments",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
        ],
      },
      {
        heading: "Stock Control",
        items: [
          {
            href: "/inventory/stocktakes",
            label: "Stocktakes",
            icon: "stocktakes",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/reorder",
            label: "Reorder",
            icon: "reorder",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
          {
            href: "/inventory/reports",
            label: "Inventory Reports",
            icon: "inventoryReports",
            roles: ["admin", "payroll_manager", "accountant", "auditor"],
          },
        ],
      },
      {
        heading: "Setup",
        items: [
          {
            href: "/inventory/settings",
            label: "Inventory Settings",
            icon: "inventorySettings",
            roles: ["admin", "payroll_manager", "accountant"],
          },
        ],
      },
    ],
  },
  {
    heading: "Company Info",
    items: [
      {
        href: "/setup",
        label: "Company Information",
        icon: "setup",
        roles: ["admin"],
      },
      {
        href: "/integrations",
        label: "Integrations",
        icon: "integrations",
        roles: ["admin"],
      },
      {
        href: "/approval-workflows",
        label: "Approval Workflows",
        icon: "approvalWorkflows",
        roles: ["admin"],
      },
      {
        href: "/document-generation",
        label: "Documents",
        icon: "documentGeneration",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager"],
      },
      {
        href: "/permissions",
        label: "Permissions",
        icon: "permissions",
        roles: ["admin"],
      },
      {
        href: "/security",
        label: "Security",
        icon: "security",
        roles: ["admin", "payroll_manager", "accountant"],
      },
      {
        href: "/public-holidays",
        label: "Public Holidays",
        icon: "publicHolidays",
        roles: ["admin", "payroll_manager", "accountant", "hr_manager"],
      },
      {
        href: "/subscription",
        label: "Subscription",
        icon: "subscription",
        roles: ["admin"],
      },
      {
        href: "/feature-map",
        label: "Full Feature Map",
        icon: "featureMap",
        roles: [
          "admin",
          "payroll_manager",
          "accountant",
          "hr_manager",
          "manager",
          "department_manager",
          "auditor",
        ],
      },
    ],
  },
];

// What the organisation's country allows: payroll at all, and which of
// Nigeria's own screens or the engine's Tax Settings apply.
export interface CountryAccess {
  payrollAvailable: boolean;
  isNigeria: boolean;
}

const NIGERIAN_PAYROLL: CountryAccess = { payrollAvailable: true, isNigeria: true };

function itemAllowed(item: NavItem, access: CountryAccess): boolean {
  if (item.payrollOnly && !access.payrollAvailable) return false;
  if (item.nigeriaOnly && !access.isNigeria) return false;
  if (item.engineOnly && access.isNigeria) return false;
  return true;
}

function filterItems(items: NavItem[], role: Role, access: CountryAccess): NavItem[] {
  return items.filter((item) => item.roles.includes(role) && itemAllowed(item, access));
}

// Filters every group/subgroup down to what this role can see, dropping
// anything left empty rather than rendering a heading with nothing under it.
// Payroll-only items go too while the organisation's country has no
// approved rules, and so do the screens for another country's rules.
export function navGroupsForRole(role: Role, access: CountryAccess = NIGERIAN_PAYROLL): NavGroup[] {
  return NAV_GROUPS.map((group) => {
    if (group.subgroups) {
      const subgroups = group.subgroups
        .map((subgroup) => ({
          ...subgroup,
          items: filterItems(subgroup.items, role, access),
        }))
        .filter((subgroup) => subgroup.items.length > 0);
      return { heading: group.heading, subgroups };
    }
    return {
      heading: group.heading,
      items: filterItems(group.items ?? [], role, access),
    };
  }).filter((group) =>
    group.subgroups
      ? group.subgroups.length > 0
      : (group.items?.length ?? 0) > 0,
  );
}

// One openable part of the menu: a group with its own items, or one of a
// group's subgroups. The sidebar, its collapsed form and the breadcrumbs all
// work from these, so the three can't disagree about where a page lives.
export interface NavSection {
  key: string;
  label: string;
  // The group above it, when the section is one of several subgroups.
  parent: string | null;
  items: NavItem[];
}

export function navSections(groups: NavGroup[]): NavSection[] {
  return groups.flatMap((group): NavSection[] =>
    group.subgroups
      ? group.subgroups.map((subgroup) => ({
          key: `${group.heading}/${subgroup.heading}`,
          label: subgroup.heading,
          parent: group.heading,
          items: subgroup.items,
        }))
      : [{ key: group.heading, label: group.heading, parent: null, items: group.items ?? [] }],
  );
}

// Where a path sits in the menu: the most specific item it falls under, so
// /inventory/items is "Items" and not also the /inventory overview. A page
// listed in two sections (Payroll Runs) resolves to the later, more specific
// one, so only one entry is ever marked as current.
export function locateInNav(
  sections: NavSection[],
  pathname: string,
): { section: NavSection; item: NavItem } | null {
  let best: { section: NavSection; item: NavItem } | null = null;
  for (const section of sections) {
    for (const item of section.items) {
      const under = pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (under && (best === null || item.href.length >= best.item.href.length)) best = { section, item };
    }
  }
  return best;
}

// Flat list of every item a role can see, in the same order they appear in
// NAV_GROUPS — used wherever the grouping itself doesn't matter (e.g. route
// guards, "what can this role reach" checks).
export function navForRole(role: Role): NavItem[] {
  return navGroupsForRole(role).flatMap((group) =>
    group.subgroups
      ? group.subgroups.flatMap((subgroup) => subgroup.items)
      : (group.items ?? []),
  );
}

// The most specific nav item a path falls under: "/compliance" for Nigeria's
// rules, "/compliance/countries" for the catalogue.
function itemForPath(pathname: string): NavItem | undefined {
  const items = NAV_GROUPS.flatMap((group) =>
    group.subgroups ? group.subgroups.flatMap((subgroup) => subgroup.items) : (group.items ?? []),
  );
  return items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

// Why the organisation's country can't use the screen at a path, if it
// can't: no payroll yet, a screen for Nigeria's own rules, or the engine's
// Tax Settings in Nigeria.
export function lockedReason(
  pathname: string,
  access: CountryAccess,
): "payroll" | "nigeria" | "engine" | null {
  const item = itemForPath(pathname);
  if (!item) return null;
  if (item.payrollOnly && !access.payrollAvailable) return "payroll";
  if (item.nigeriaOnly && !access.isNigeria) return "nigeria";
  if (item.engineOnly && access.isNigeria) return "engine";
  return null;
}

export function isPayrollOnlyPath(pathname: string): boolean {
  return Boolean(itemForPath(pathname)?.payrollOnly);
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Super Admin",
  payroll_manager: "Payroll Manager",
  accountant: "Accountant",
  hr_manager: "HR Manager",
  manager: "Manager",
  department_manager: "Department Manager",
  auditor: "Auditor",
  employee: "Employee",
};
