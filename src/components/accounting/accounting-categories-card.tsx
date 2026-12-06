"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingCategoriesApi, chartAccountsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { AccountingCategoryCreateBody } from "@/lib/types";

function errorText(error: unknown): string {
  return error instanceof ApiError ? String(error.detail ?? error.message) : "Unable to save accounting category.";
}

const CHANGERS = ["admin", "accountant"];

export function AccountingCategoriesCard({ canChange }: { canChange: boolean }) {
  const categories = useApiResource(() => accountingCategoriesApi.list());
  const accounts = useApiResource(() => chartAccountsApi.list());
  const { showToast } = useToast();
  const [categoryType, setCategoryType] = useState<"income" | "expenditure">("expenditure");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [chartAccountId, setChartAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const requiredAccountType = categoryType === "income" ? "revenue" : "expense";
  const eligibleAccounts = (accounts.data ?? []).filter(
    (account) => account.is_active && account.is_posting && account.type === requiredAccountType,
  );

  async function createCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chartAccountId) {
      showToast("Select an active posting account for this category.", "bad");
      return;
    }
    const body: AccountingCategoryCreateBody = {
      category_type: categoryType,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      description: description.trim() || null,
      chart_account_id: chartAccountId,
    };
    setSaving(true);
    try {
      await accountingCategoriesApi.create(body);
      showToast("Accounting category created.", "good");
      setCode("");
      setName("");
      setDescription("");
      setChartAccountId("");
      await categories.reload();
    } catch (error) {
      showToast(errorText(error), "bad");
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategory(id: string, isActive: boolean) {
    setUpdatingId(id);
    try {
      await accountingCategoriesApi.update(id, { is_active: !isActive });
      showToast(isActive ? "Category deactivated." : "Category reactivated.", "good");
      await categories.reload();
    } catch (error) {
      showToast(errorText(error), "bad");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <Card>
      <CardHeader
        title="Income and expenditure categories"
        subtitle="Maintain organisation-specific classification codes and map each category to an active posting account. These categories are available on bills and invoices."
      />
      {categories.loading && !categories.data ? <LoadingState /> : null}
      {categories.error ? <ErrorState message={categories.error} /> : null}
      {accounts.error ? <ErrorState message={accounts.error} /> : null}

      {canChange ? (
        <form onSubmit={createCategory} className="grid gap-3 border-b border-line pb-5 sm:grid-cols-2">
          <div>
            <Label htmlFor="accounting-category-type">Category type</Label>
            <select
              id="accounting-category-type"
              className="mt-1 h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink"
              value={categoryType}
              onChange={(event) => {
                setCategoryType(event.target.value as "income" | "expenditure");
                setChartAccountId("");
              }}
            >
              <option value="expenditure">Expenditure</option>
              <option value="income">Income</option>
            </select>
          </div>
          <div>
            <Label htmlFor="accounting-category-code">Code</Label>
            <Input
              id="accounting-category-code"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder={categoryType === "income" ? "INC-SERVICE" : "EXP-UTILITIES"}
              minLength={2}
              maxLength={32}
              pattern="[A-Z0-9][A-Z0-9_-]*"
              required
            />
          </div>
          <div>
            <Label htmlFor="accounting-category-name">Category name</Label>
            <Input
              id="accounting-category-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={categoryType === "income" ? "Service income" : "Utilities"}
              maxLength={120}
              required
            />
          </div>
          <div>
            <Label htmlFor="accounting-category-account">Mapped chart account</Label>
            <select
              id="accounting-category-account"
              className="mt-1 h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink"
              value={chartAccountId}
              onChange={(event) => setChartAccountId(event.target.value)}
              required
            >
              <option value="">Select {requiredAccountType} account</option>
              {eligibleAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.account_number} · {account.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="accounting-category-description">Description (optional)</Label>
            <Input
              id="accounting-category-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              placeholder="When this category should be used"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={saving || !chartAccountId}>
              {saving ? "Creating…" : "Create category"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="border-b border-line pb-4 text-[13px] text-ink-soft">
          Only an admin or accountant can create, activate or deactivate categories.
        </p>
      )}

      {categories.data ? (
        <div className="divide-y divide-line">
          {categories.data.map((category) => (
            <div key={category.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{category.code} · {category.name}</span>
                  <Badge tone={category.is_active ? "good" : "neutral"}>
                    {category.is_active ? "Active" : "Inactive"}
                  </Badge>
                  <Badge tone="neutral">{category.category_type}</Badge>
                </div>
                <p className="mt-1 text-xs text-ink-soft">
                  {category.chart_account_number} · {category.chart_account_name}
                  {category.description ? ` · ${category.description}` : ""}
                </p>
              </div>
              {canChange ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={updatingId === category.id}
                  onClick={() => toggleCategory(category.id, category.is_active)}
                >
                  {updatingId === category.id ? "Saving…" : category.is_active ? "Deactivate" : "Reactivate"}
                </Button>
              ) : null}
            </div>
          ))}
          {categories.data.length === 0 ? (
            <p className="py-4 text-sm text-ink-soft">No income or expenditure categories have been created yet.</p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
