"use client";

import { useEffect, useState } from "react";

import { AccountNumberField, type NumberSuggestion } from "@/components/accounting/account-number-field";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ACCOUNT_CATEGORIES, accountNumberProblem, categoryInfo, rangeFor } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import { accountingSettingsApi, chartAccountsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { AccountCategory, ChartAccount, NextAccountNumber } from "@/lib/types";

// A new account in the chart, numbered in the organisation's range for its
// category (set in the accounting settings): the next free number is filled
// in, next to the parent when there is one, and can be changed to any free
// one in range. Opened from the chart itself, or from an invoice (sales
// accounts) or a bill (cost of sales and overheads) when the account isn't
// there yet.
export function AccountCreateModal({
  categories,
  onClose,
  onCreated,
}: {
  categories?: AccountCategory[];
  onClose: () => void;
  onCreated: (account: ChartAccount) => void;
}) {
  const { showToast } = useToast();
  const options = ACCOUNT_CATEGORIES.filter((entry) => !categories || categories.includes(entry.value));
  const [category, setCategory] = useState<AccountCategory>(options[0]!.value);
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [accounts, setAccounts] = useState<ChartAccount[]>([]);
  const [parentId, setParentId] = useState("");
  const [isPosting, setIsPosting] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // The last next-number answer, for the category and parent it was asked for.
  const [lookup, setLookup] = useState<{ key: string; next: NextAccountNumber | null; error: string } | null>(null);
  const lookupKey = `${category}|${parentId}`;
  const next = lookup?.key === lookupKey ? lookup.next : null;
  const suggestion: NumberSuggestion =
    lookup?.key !== lookupKey
      ? { state: "loading" }
      : lookup.next
        ? { state: "ready", number: lookup.next.account_number }
        : { state: "error", message: lookup.error };
  // The organisation's ranges; the defaults stand in while they load or if
  // they can't be read, and the API checks the number either way.
  const ranges = useApiResource(() => accountingSettingsApi.accountNumberRanges());
  const info = categoryInfo(category);
  const range = next ? { from: next.range_from, to: next.range_to } : rangeFor(category, ranges.data);
  const problem = accountNumberProblem(
    number,
    range,
    info.label,
    accounts.find((account) => account.account_number === number.trim()),
  );

  useEffect(() => {
    let cancelled = false;
    chartAccountsApi.list().then((rows) => {
      if (!cancelled) setAccounts(rows);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  // The suggestion follows the category and the parent; choosing either
  // again replaces whatever number was typed with the new suggestion.
  useEffect(() => {
    let cancelled = false;
    const key = `${category}|${parentId}`;
    chartAccountsApi
      .nextNumber(category, parentId || undefined)
      .then((result) => {
        if (cancelled) return;
        setLookup({ key, next: result, error: "" });
        setNumber(result.account_number);
      })
      .catch((err) => {
        if (cancelled) return;
        setLookup({ key, next: null, error: err instanceof ApiError ? String(err.detail ?? err.message) : "no response" });
        setNumber("");
      });
    return () => {
      cancelled = true;
    };
  }, [category, parentId]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (problem) return;
    setSubmitting(true);
    try {
      const account = await chartAccountsApi.create({
        name,
        type: info.type,
        category,
        account_number: number.trim() || undefined,
        parent_id: parentId || undefined,
        is_posting: isPosting,
      });
      showToast(`Account ${account.account_number} created`, "good");
      onCreated(account);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Account" onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="new-account-category">Category</Label>
          <Select
            id="new-account-category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value as AccountCategory);
              setParentId("");
            }}
          >
            {options.map((entry) => {
              const own = rangeFor(entry.value, ranges.data);
              return (
                <option key={entry.value} value={entry.value}>
                  {entry.label} ({own.from}–{own.to})
                </option>
              );
            })}
          </Select>
        </div>
        <div>
          <Label htmlFor="new-account-parent">Parent Account</Label>
          <Select
            id="new-account-parent"
            value={parentId}
            onChange={(event) => setParentId(event.target.value)}
          >
            <option value="">Top-level account</option>
            {accounts
              .filter((account) => !account.is_posting && account.is_active && account.type === info.type)
              .map((account) => (
                <option key={account.id} value={account.id}>
                  {account.account_number} · {account.name}
                </option>
              ))}
          </Select>
          <p className="mt-1 text-[11px] text-ink-soft">
            Optional. Only a header account of the same type can be a parent.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={isPosting}
            onChange={(event) => setIsPosting(event.target.checked)}
          />
          Posting account (can receive journal entries)
        </label>
        <AccountNumberField
          id="new-account-number"
          value={number}
          onChange={setNumber}
          range={range}
          problem={problem}
          suggestion={suggestion}
        />
        <div>
          <Label htmlFor="new-account-name">Name</Label>
          <Input
            id="new-account-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={info.type === "revenue" ? "e.g. Consulting Fees" : info.type === "expense" ? "e.g. Office Rent" : "e.g. Petty Cash"}
            required
          />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || problem !== null}>
            {submitting ? "Creating…" : "Create Account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
