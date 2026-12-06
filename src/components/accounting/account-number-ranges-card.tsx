"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input } from "@/components/ui/input";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingSettingsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { AccountCategory, AccountNumberRange, AccountNumberRangesUpdateBody } from "@/lib/types";

function errorText(err: unknown): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.";
}

type Draft = Record<AccountCategory, { from: string; to: string }>;

function draftOf(ranges: AccountNumberRange[]): Draft {
  return Object.fromEntries(
    ranges.map((entry) => [entry.category, { from: String(entry.range_from), to: String(entry.range_to) }]),
  ) as Draft;
}

const FOUR_DIGITS = /^\d{4}$/;

// What's wrong with each row of the draft, and with the set as a whole (two
// ranges overlapping): the checks the API makes, so they show before saving.
function draftProblems(ranges: AccountNumberRange[], draft: Draft): {
  rows: Partial<Record<AccountCategory, string>>;
  overlap: string | null;
} {
  const rows: Partial<Record<AccountCategory, string>> = {};
  for (const entry of ranges) {
    const { from, to } = draft[entry.category];
    if (!FOUR_DIGITS.test(from) || !FOUR_DIGITS.test(to)) rows[entry.category] = "Use four-digit numbers.";
    else if (Number(from) > Number(to)) rows[entry.category] = "The range ends before it starts.";
  }
  let overlap: string | null = null;
  if (Object.keys(rows).length === 0) {
    const ordered = [...ranges].sort((a, b) => Number(draft[a.category].from) - Number(draft[b.category].from));
    for (let index = 1; index < ordered.length; index += 1) {
      const before = ordered[index - 1]!;
      const after = ordered[index]!;
      if (Number(draft[after.category].from) <= Number(draft[before.category].to)) {
        overlap = `${before.category_label} and ${after.category_label} overlap.`;
        break;
      }
    }
  }
  return { rows, overlap };
}

// Audit A3: each category's account numbers come from a range the
// organisation can move. Moving one renumbers nothing: an account already
// outside its new range keeps its number and keeps working, and only a new
// number, or one that's changed, is checked against the range.
export function AccountNumberRangesCard({ canChange }: { canChange: boolean }) {
  const ranges = useApiResource(() => accountingSettingsApi.accountNumberRanges());

  return (
    <Card>
      <CardHeader
        title="Account numbering"
        subtitle="The four-digit range each category of account is numbered in. New accounts get the next free number in their category's range."
        action={
          ranges.data ? (
            <Badge tone={ranges.data.every((entry) => entry.is_default) ? "neutral" : "good"}>
              {ranges.data.every((entry) => entry.is_default) ? "Default ranges" : "Custom ranges"}
            </Badge>
          ) : undefined
        }
      />
      {ranges.loading && !ranges.data ? <LoadingState /> : null}
      {ranges.error ? <ErrorState message={ranges.error} /> : null}
      {ranges.data && ranges.data.length === 0 ? <EmptyState label="No account categories." /> : null}
      {ranges.data && ranges.data.length > 0 ? (
        <RangesForm
          key={JSON.stringify(ranges.data)}
          ranges={ranges.data}
          canChange={canChange}
          onSaved={ranges.reload}
        />
      ) : null}
    </Card>
  );
}

function RangesForm({
  ranges,
  canChange,
  onSaved,
}: {
  ranges: AccountNumberRange[];
  canChange: boolean;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [draft, setDraft] = useState<Draft>(() => draftOf(ranges));
  const [saving, setSaving] = useState(false);
  const problems = draftProblems(ranges, draft);
  const invalid = Object.keys(problems.rows).length > 0 || problems.overlap !== null;
  const changed = ranges.filter(
    (entry) =>
      draft[entry.category].from !== String(entry.range_from) || draft[entry.category].to !== String(entry.range_to),
  );
  const outside = ranges.reduce((total, entry) => total + entry.accounts_outside, 0);

  async function send(body: AccountNumberRangesUpdateBody, message: string) {
    setSaving(true);
    try {
      await accountingSettingsApi.updateAccountNumberRanges(body);
      showToast(message, "good");
      onSaved();
    } catch (err) {
      showToast(errorText(err), "bad");
    } finally {
      setSaving(false);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (invalid || changed.length === 0) return;
    await send(
      {
        ranges: changed.map((entry) => ({
          category: entry.category,
          range_from: Number(draft[entry.category].from),
          range_to: Number(draft[entry.category].to),
        })),
      },
      "Account number ranges saved",
    );
  }

  function setBound(category: AccountCategory, bound: "from" | "to", value: string) {
    setDraft((current) => ({ ...current, [category]: { ...current[category], [bound]: value } }));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <Table>
        <Thead>
          <tr>
            <Th>Category</Th>
            <Th>Range</Th>
            <Th>Default</Th>
          </tr>
        </Thead>
        <tbody>
          {ranges.map((entry) => {
            const problem = problems.rows[entry.category];
            return (
              <tr key={entry.category}>
                <Td>
                  <span className="font-bold">{entry.category_label}</span>
                  <span className="ml-2 text-[11px] text-ink-soft">{entry.type}</span>
                  {entry.accounts_outside > 0 ? (
                    <p className="mt-1 text-[11px] text-warn-ink">
                      {entry.accounts_outside === 1
                        ? "1 account is numbered outside this range. It keeps its number and keeps working."
                        : `${entry.accounts_outside} accounts are numbered outside this range. They keep their numbers and keep working.`}
                    </p>
                  ) : null}
                </Td>
                <Td>
                  {canChange ? (
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <Input
                          aria-label={`${entry.category_label} from`}
                          value={draft[entry.category].from}
                          onChange={(event) => setBound(entry.category, "from", event.target.value)}
                          inputMode="numeric"
                          maxLength={4}
                          className={`w-[84px] font-mono ${problem ? "border-bad" : ""}`}
                        />
                        <span className="text-ink-soft">–</span>
                        <Input
                          aria-label={`${entry.category_label} to`}
                          value={draft[entry.category].to}
                          onChange={(event) => setBound(entry.category, "to", event.target.value)}
                          inputMode="numeric"
                          maxLength={4}
                          className={`w-[84px] font-mono ${problem ? "border-bad" : ""}`}
                        />
                      </div>
                      {problem ? (
                        <p role="alert" className="text-[11px] font-bold text-bad-ink">
                          {problem}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <span className="font-mono font-bold">
                      {entry.range_from}–{entry.range_to}
                    </span>
                  )}
                </Td>
                <Td>
                  <span className="font-mono text-ink-soft">
                    {entry.default_from}–{entry.default_to}
                  </span>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      {problems.overlap ? (
        <p role="alert" className="text-[12px] font-bold text-bad-ink">
          {problems.overlap} Each number can belong to one category only.
        </p>
      ) : null}
      <p className="text-[12px] text-ink-soft">
        Changing a range never renumbers an account.
        {outside > 0 ? " Accounts numbered outside their range keep their numbers and keep working." : ""} Only a
        new account&apos;s number, or a number you change, is checked against its category&apos;s range.
      </p>
      {canChange ? (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={saving || invalid || changed.length === 0}>
            {saving ? "Saving…" : "Save ranges"}
          </Button>
          {ranges.some((entry) => !entry.is_default) ? (
            <ConfirmActionButton
              label="Restore default ranges"
              confirmTitle="Restore the default ranges?"
              confirmMessage="Every category goes back to its default range. No account is renumbered."
              confirmLabel="Restore defaults"
              disabled={saving}
              action={() =>
                send(
                  {
                    ranges: ranges
                      .filter((entry) => !entry.is_default)
                      .map((entry) => ({
                        category: entry.category,
                        range_from: entry.default_from,
                        range_to: entry.default_to,
                      })),
                  },
                  "Default account number ranges restored",
                )
              }
            />
          ) : null}
        </div>
      ) : (
        <p className="text-[13px] text-ink-soft">Only an admin or an accountant can change the ranges.</p>
      )}
    </form>
  );
}
