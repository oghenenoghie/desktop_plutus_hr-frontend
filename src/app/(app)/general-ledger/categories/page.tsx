"use client";

import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { accountingCategoriesApi, chartAccountsApi } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { useApiResource } from "@/lib/hooks";

// The catalogue is accounting configuration: the API lets admin and
// accountant (accounting.settings.manage) add or change categories, and the
// other accounting roles read them.
const CHANGERS = ["admin", "accountant"];

export default function AccountingCategoriesPage() {
  const { user } = useAuth();
  const canChange = user?.role !== undefined && CHANGERS.includes(user.role);
  const [categoryType, setCategoryType] = useState<"income" | "expenditure">("expenditure");
  const categories = useApiResource(() => accountingCategoriesApi.list(categoryType), [categoryType]);
  const accounts = useApiResource(() => chartAccountsApi.list());
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [chartAccountId, setChartAccountId] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const eligibleAccounts = (accounts.data ?? []).filter(
    (account) =>
      account.is_active &&
      account.is_posting &&
      account.type === (categoryType === "income" ? "revenue" : "expense"),
  );

  async function createCategory() {
    setSaving(true);
    setFormError(null);
    try {
      await accountingCategoriesApi.create({
        category_type: categoryType,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        description: description.trim() || null,
        chart_account_id: chartAccountId,
      });
      setCode("");
      setName("");
      setDescription("");
      setChartAccountId("");
      categories.reload();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to create category.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(id: string, isActive: boolean) {
    setMutationError(null);
    try {
      await accountingCategoriesApi.update(id, { is_active: !isActive });
      categories.reload();
    } catch (error) {
      setMutationError(error instanceof Error ? error.message : "Unable to update category.");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Income and Expenditure Categories"
        subtitle="Classify financial activity and map each category to its general-ledger control account."
        action={<Link href="/general-ledger"><Button variant="secondary">Back to General Ledger</Button></Link>}
      />

      <Card>
        <CardHeader
          title="Category catalogue"
          subtitle={
            canChange
              ? "Income categories map to revenue accounts; expenditure categories map to expense accounts."
              : "Income categories map to revenue accounts; expenditure categories map to expense accounts. Only admins and accountants can add or change categories."
          }
          action={
            <div className="w-full sm:w-56">
              <Select aria-label="Category type" value={categoryType} onChange={(event) => setCategoryType(event.target.value as "income" | "expenditure")}>
                <option value="expenditure">Expenditure</option>
                <option value="income">Income</option>
              </Select>
            </div>
          }
        />
        {categories.loading || accounts.loading ? <LoadingState /> : null}
        {categories.error ? <ErrorState message={categories.error} /> : null}
        {accounts.error ? <ErrorState message={accounts.error} /> : null}
        {mutationError ? <ErrorState message={mutationError} /> : null}
        {categories.data && categories.data.length === 0 ? <EmptyState label={`No ${categoryType} categories have been created yet.`} /> : null}
        {categories.data && categories.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Code</Th>
                <Th>Category</Th>
                <Th>Mapped account</Th>
                <Th>Status</Th>
                {canChange ? <Th align="right">Action</Th> : null}
              </tr>
            </Thead>
            <tbody>
              {categories.data.map((category) => (
                <tr key={category.id}>
                  <Td className="font-semibold">{category.code}</Td>
                  <Td>
                    <div className="font-semibold">{category.name}</div>
                    {category.description ? <div className="text-xs text-ink-soft">{category.description}</div> : null}
                  </Td>
                  <Td>
                    <div>{category.chart_account_number} · {category.chart_account_name}</div>
                    <div className="text-xs text-ink-soft">{category.chart_account_code}</div>
                  </Td>
                  <Td><Badge tone={category.is_active ? "good" : "neutral"}>{category.is_active ? "Active" : "Inactive"}</Badge></Td>
                  {canChange ? (
                    <Td align="right">
                      <Button size="sm" variant="secondary" onClick={() => toggleActive(category.id, category.is_active)}>
                        {category.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    </Td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>

      {canChange ? (
        <Card>
          <CardHeader title={`Create ${categoryType} category`} subtitle="Choose a posting account with the matching financial statement type." />
          <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="category-code">Category code</Label>
              <Input id="category-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder={categoryType === "income" ? "INC-001" : "EXP-001"} maxLength={7} />
              <p className="mt-1 text-xs text-ink-soft">Use {categoryType === "income" ? "INC" : "EXP"}-001 through {categoryType === "income" ? "INC" : "EXP"}-999.</p>
            </div>
            <div>
              <Label htmlFor="category-name">Category name</Label>
              <Input id="category-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={categoryType === "income" ? "Service fees" : "Office supplies"} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="category-description">Description (optional)</Label>
              <Input id="category-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe what belongs in this category" />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="category-account">Mapped chart account</Label>
              <Select id="category-account" value={chartAccountId} onChange={(event) => setChartAccountId(event.target.value)}>
                <option value="">Select a {categoryType === "income" ? "revenue" : "expense"} account</option>
                {eligibleAccounts.map((account) => (
                  <option key={account.id} value={account.id}>{account.account_number} · {account.name}</option>
                ))}
              </Select>
            </div>
            {formError ? <div className="sm:col-span-2"><ErrorState message={formError} /></div> : null}
            <div className="sm:col-span-2">
              <Button
                disabled={saving || !/^(INC|EXP)-[0-9]{3}$/.test(code.trim().toUpperCase()) || (categoryType === "income" ? !code.trim().toUpperCase().startsWith("INC-") : !code.trim().toUpperCase().startsWith("EXP-")) || !name.trim() || !chartAccountId}
                onClick={createCategory}
              >
                {saving ? "Saving…" : "Create category"}
              </Button>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
