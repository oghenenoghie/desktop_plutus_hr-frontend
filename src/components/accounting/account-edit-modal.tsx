"use client";

import { useState } from "react";

import { AccountNumberField } from "@/components/accounting/account-number-field";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ACCOUNT_CATEGORIES, accountNumberProblem, categoryInfo, rangeFor } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import { chartAccountsApi } from "@/lib/api/endpoints";
import type { AccountCategory, AccountNumberRange, ChartAccount, ChartAccountUpdateBody } from "@/lib/types";

// Rename or renumber an account. The code ledger lines post to never
// changes, so renumbering leaves history alone. Only a number or category
// that changes is checked against the organisation's range: an account
// numbered before its range moved can still be renamed as it is.
export function AccountEditModal({
  account,
  accounts,
  ranges,
  onClose,
  onSaved,
}: {
  account: ChartAccount;
  accounts: ChartAccount[];
  ranges: AccountNumberRange[] | null;
  onClose: () => void;
  onSaved: (account: ChartAccount) => void;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(account.name);
  const [category, setCategory] = useState<AccountCategory>(account.category);
  const [number, setNumber] = useState(account.account_number);
  const [submitting, setSubmitting] = useState(false);
  const info = categoryInfo(category);
  const range = rangeFor(category, ranges);
  const numberChanged = number.trim() !== account.account_number;
  const changesNumbering = numberChanged || category !== account.category;
  const problem = changesNumbering
    ? !number.trim()
      ? "Enter the account's number."
      : accountNumberProblem(
          number,
          range,
          info.label,
          accounts.find((other) => other.id !== account.id && other.account_number === number.trim()),
        )
    : null;
  const outsideNow = !changesNumbering && accountNumberProblem(account.account_number, range, info.label) !== null;
  const unchanged = !changesNumbering && name.trim() === account.name;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (problem || unchanged) return;
    const body: ChartAccountUpdateBody = {};
    if (name.trim() !== account.name) body.name = name.trim();
    if (numberChanged) body.account_number = number.trim();
    if (category !== account.category) body.category = category;
    setSubmitting(true);
    try {
      const saved = await chartAccountsApi.update(account.id, body);
      showToast(`Account ${saved.account_number} saved`, "good");
      onSaved(saved);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Edit ${account.account_number} · ${account.name}`} onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="edit-account-name">Name</Label>
          <Input id="edit-account-name" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div>
          <Label htmlFor="edit-account-category">Category</Label>
          <Select
            id="edit-account-category"
            value={category}
            onChange={(event) => setCategory(event.target.value as AccountCategory)}
          >
            {ACCOUNT_CATEGORIES.filter((entry) => entry.type === account.type).map((entry) => {
              const own = rangeFor(entry.value, ranges);
              return (
                <option key={entry.value} value={entry.value}>
                  {entry.label} ({own.from}–{own.to})
                </option>
              );
            })}
          </Select>
        </div>
        <AccountNumberField id="edit-account-number" value={number} onChange={setNumber} range={range} problem={problem} />
        {outsideNow ? (
          <p className="rounded-panel bg-warn-tint px-3 py-2 text-[12px] text-warn-ink">
            {account.account_number} is outside the {info.label.toLowerCase()} range ({range.from}–{range.to}), which
            changed after it was numbered. It keeps working as it is; a new number must be in the range.
          </p>
        ) : null}
        <p className="text-[11px] text-ink-soft">
          Ledger lines post to the account&apos;s code, <span className="font-mono">{account.code}</span>, which
          never changes: renumbering doesn&apos;t touch past entries.
        </p>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || problem !== null || unchanged || !name.trim()}>
            {submitting ? "Saving…" : "Save"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
