"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { expensesApi } from "@/lib/api/endpoints";
import { currencyLabel, formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { ExpenseCategoryOption, ExpensePolicyLimit } from "@/lib/types";

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : fallback;
}

// The most a single claim may be in each expense category. A limit is set
// for one of the organisation's expense categories; one that has none sets
// limits by typed category, as before categories existed.
export function ExpensePolicyLimitsCard({ canManage }: { canManage: boolean }) {
  const limits = useApiResource(() => expensesApi.policyLimits());
  const categories = useApiResource(() => expensesApi.categories());
  const { showToast } = useToast();
  const [editing, setEditing] = useState<ExpensePolicyLimit | "new" | null>(null);

  const options = categories.data ?? [];
  const usesCategories = options.length > 0;
  const byId = new Map(options.map((option) => [option.id, option]));

  function label(limit: ExpensePolicyLimit): { name: string; note: string | null } {
    if (!limit.accounting_category_id) {
      return { name: limit.category, note: usesCategories ? "Not linked to a category" : null };
    }
    const category = byId.get(limit.accounting_category_id);
    return category ? { name: category.name, note: null } : { name: limit.category, note: "Inactive category" };
  }

  // A linked limit is changed through its (active) category; an unlinked
  // one only by its text, which the server accepts once categories exist
  // only if that text names one.
  function canEdit(limit: ExpensePolicyLimit): boolean {
    if (limit.accounting_category_id) return byId.has(limit.accounting_category_id);
    return !usesCategories;
  }

  async function remove(limit: ExpensePolicyLimit) {
    try {
      if (limit.accounting_category_id) await expensesApi.removeCategoryLimit(limit.accounting_category_id);
      else await expensesApi.removeTextLimit(limit.category);
      showToast("Policy limit removed.", "good");
      limits.reload();
    } catch (err) {
      showToast(errorText(err, "Could not remove the policy limit."), "bad");
    }
  }

  const unlimitedCategories = options.filter(
    (option) => !(limits.data ?? []).some((limit) => limit.accounting_category_id === option.id),
  );

  return (
    <Card className="mb-5">
      <CardHeader
        title="Expense policy limits"
        subtitle="The most a single claim may be in a category. Claims over the limit are refused when submitted."
        action={
          canManage ? (
            <Button
              type="button"
              size="md"
              variant="secondary"
              onClick={() => setEditing("new")}
              disabled={categories.loading || (usesCategories && unlimitedCategories.length === 0)}
            >
              Set a limit
            </Button>
          ) : undefined
        }
      />
      {limits.loading ? <LoadingState /> : null}
      {limits.error ? <ErrorState message={limits.error} /> : null}
      {limits.data && limits.data.length === 0 ? (
        <EmptyState label="No policy limits: claims in every category can be any amount." />
      ) : null}
      {limits.data && limits.data.length > 0 ? (
        <Table>
          <Thead>
            <tr>
              <Th>Category</Th>
              <Th align="right">Limit per claim</Th>
              {canManage ? <Th align="right">Actions</Th> : null}
            </tr>
          </Thead>
          <tbody>
            {limits.data.map((limit) => {
              const { name, note } = label(limit);
              return (
                <tr key={limit.id}>
                  <Td>
                    <div className="flex flex-wrap items-center gap-2">
                      <span>{name}</span>
                      {note ? <Badge tone="warn">{note}</Badge> : null}
                    </div>
                  </Td>
                  <Td align="right">{formatMoney(limit.max_amount_minor)}</Td>
                  {canManage ? (
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        {canEdit(limit) ? (
                          <Button type="button" size="md" variant="secondary" onClick={() => setEditing(limit)}>
                            Edit
                          </Button>
                        ) : null}
                        <ConfirmActionButton
                          action={() => remove(limit)}
                          label="Remove"
                          confirmTitle="Remove this policy limit?"
                          confirmMessage={`${name} claims will no longer be capped at ${formatMoney(limit.max_amount_minor)}.`}
                          confirmLabel="Remove"
                        />
                      </div>
                    </Td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </Table>
      ) : null}
      {editing ? (
        <PolicyLimitModal
          limit={editing === "new" ? null : editing}
          options={editing === "new" ? unlimitedCategories : options}
          usesCategories={usesCategories}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            limits.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

function PolicyLimitModal({
  limit,
  options,
  usesCategories,
  onClose,
  onSaved,
}: {
  limit: ExpensePolicyLimit | null;
  options: ExpenseCategoryOption[];
  usesCategories: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [categoryId, setCategoryId] = useState(limit?.accounting_category_id ?? "");
  const [text, setText] = useState(limit?.category ?? "");
  const [amount, setAmount] = useState(limit ? String(fromMinorUnits(limit.max_amount_minor)) : "");
  const [saving, setSaving] = useState(false);
  const editingCategory = limit?.accounting_category_id
    ? options.find((option) => option.id === limit.accounting_category_id)
    : undefined;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = toMinorUnits(amount);
    if (!Number.isFinite(Number(amount)) || amountMinor <= 0) {
      showToast("Enter a limit greater than zero.", "bad");
      return;
    }
    setSaving(true);
    try {
      if (usesCategories) await expensesApi.setCategoryLimit(categoryId, amountMinor);
      else await expensesApi.setTextLimit(text.trim(), amountMinor);
      showToast("Policy limit saved.", "good");
      onSaved();
    } catch (err) {
      showToast(errorText(err, "Could not save the policy limit."), "bad");
    } finally {
      setSaving(false);
    }
  }

  const ready = (usesCategories ? Boolean(categoryId) : Boolean(text.trim())) && Boolean(amount);

  return (
    <Modal title={limit ? "Edit policy limit" : "Set a policy limit"} onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="policy-limit-category">Category</Label>
          {usesCategories ? (
            limit ? (
              <Input id="policy-limit-category" value={editingCategory?.name ?? limit.category} disabled />
            ) : (
              <Select
                id="policy-limit-category"
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                required
              >
                <option value="">Select a category</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name}
                  </option>
                ))}
              </Select>
            )
          ) : (
            <>
              <Input
                id="policy-limit-category"
                value={text}
                onChange={(event) => setText(event.target.value)}
                disabled={Boolean(limit)}
                placeholder="e.g. Travel"
                maxLength={120}
                required
              />
              <p className="mt-1 text-[11px] text-ink-soft">
                Caps claims filed with exactly this category. Set up expense categories in accounting to choose from a list.
              </p>
            </>
          )}
        </div>
        <div>
          <Label htmlFor="policy-limit-amount">Limit per claim ({currencyLabel()})</Label>
          <Input
            id="policy-limit-amount"
            type="number"
            min={fromMinorUnits(1)}
            step={fromMinorUnits(1)}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </div>
        <div className="mt-auto flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !ready}>
            {saving ? "Saving…" : "Save limit"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
