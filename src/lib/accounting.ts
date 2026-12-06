import type { AccountCategory, AccountNumberRange, AccountType, ChartAccount, Role } from "@/lib/types";

// Mirrors the backend's require_roles() on POST /customers, POST /vendors and
// POST /chart-of-accounts (app/api/v1/customers.py, vendors.py,
// chart_accounts.py). The API is the real
// check; this only decides whether a form elsewhere (an invoice, a bill, a
// purchase order) offers "+ New Customer" / "+ New Vendor", so nobody fills
// one in only to have it refused. The same roles add accounts to the chart
// ("+ New Account" on an invoice or a bill).
const COUNTERPARTY_WRITERS: Role[] = ["admin", "payroll_manager", "accountant"];

export function canCreateCounterparties(role: Role | undefined): boolean {
  return role !== undefined && COUNTERPARTY_WRITERS.includes(role);
}

// The chart's default number ranges, as the backend defines them
// (app/domain/accounting/numbering.py): balance sheet 1000–3999, profit and
// loss 4000–7999, with sales, cost of sales and overheads in their own ranges.
// An organisation can move them in the accounting settings; use rangeFor()
// with its ranges wherever a number is shown or checked.
export const ACCOUNT_CATEGORIES: { value: AccountCategory; label: string; type: AccountType; from: number; to: number }[] = [
  { value: "current_asset", label: "Current assets", type: "asset", from: 1000, to: 1499 },
  { value: "non_current_asset", label: "Fixed (non-current) assets", type: "asset", from: 1500, to: 1999 },
  { value: "current_liability", label: "Current liabilities", type: "liability", from: 2000, to: 2499 },
  { value: "non_current_liability", label: "Non-current liabilities", type: "liability", from: 2500, to: 2999 },
  { value: "equity", label: "Capital and reserves", type: "equity", from: 3000, to: 3999 },
  { value: "revenue", label: "Sales / revenue", type: "revenue", from: 4000, to: 4799 },
  { value: "other_income", label: "Other income", type: "revenue", from: 4800, to: 4999 },
  { value: "cost_of_sales", label: "Cost of sales", type: "expense", from: 5000, to: 5999 },
  { value: "operating_expense", label: "Overheads", type: "expense", from: 6000, to: 7999 },
];

export function categoryInfo(category: AccountCategory) {
  return ACCOUNT_CATEGORIES.find((entry) => entry.value === category)!;
}

// The organisation's range for a category, or the default while its ranges
// are loading or couldn't be read.
export function rangeFor(
  category: AccountCategory,
  ranges: AccountNumberRange[] | null | undefined,
): { from: number; to: number } {
  const own = ranges?.find((entry) => entry.category === category);
  if (own) return { from: own.range_from, to: own.range_to };
  const fallback = categoryInfo(category);
  return { from: fallback.from, to: fallback.to };
}

export function isInRange(number: string, range: { from: number; to: number }): boolean {
  return /^\d{4}$/.test(number) && Number(number) >= range.from && Number(number) <= range.to;
}

// Why a number can't be given to an account, or null when it can: the same
// checks the API makes (four digits, inside the category's range, not
// already used by another account), so the form can say so before saving.
export function accountNumberProblem(
  number: string,
  range: { from: number; to: number },
  label: string,
  usedBy?: ChartAccount,
): string | null {
  const value = number.trim();
  if (!value) return null;
  if (!/^\d{4}$/.test(value)) return "Account numbers are four digits.";
  if (!isInRange(value, range)) {
    return `${label} accounts are numbered ${range.from}–${range.to}; ${value} isn't in that range.`;
  }
  if (usedBy) return `${value} is already used by ${usedBy.name}.`;
  return null;
}

// How an account appears wherever one is picked: "4000 · Revenue".
export function accountLabel(account: Pick<ChartAccount, "account_number" | "name">): string {
  return account.account_number ? `${account.account_number} · ${account.name}` : account.name;
}

export function byNumber(a: ChartAccount, b: ChartAccount): number {
  return (a.account_number ?? "").localeCompare(b.account_number ?? "");
}
