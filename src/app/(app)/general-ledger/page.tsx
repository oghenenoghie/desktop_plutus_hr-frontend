"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { accountLabel } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import { chartAccountsApi, departmentsApi, generalLedgerApi } from "@/lib/api/endpoints";
import { currencyLabel, formatDate, formatDateTime, formatLedgerBalance, formatMoney, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { AccountType, ChartAccount } from "@/lib/types";

const ACCOUNT_TYPE_HEADINGS: Record<AccountType, string> = {
  asset: "Assets",
  liability: "Liabilities",
  equity: "Equity",
  revenue: "Revenue",
  expense: "Expenses",
};

function accountTypeHeading(type: AccountType | null): string {
  return type ? ACCOUNT_TYPE_HEADINGS[type] : "Not in the chart of accounts";
}

export default function GeneralLedgerPage() {
  // Empty means everything posted so far; otherwise the trial balance as at
  // the end of that day, by accounting date.
  const [asOf, setAsOf] = useState("");
  const trialBalance = useApiResource(
    () => generalLedgerApi.trialBalanceReport(asOf || undefined),
    [asOf],
  );
  const departments = useApiResource(() => departmentsApi.list());
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [entrySearch, setEntrySearch] = useState("");
  const entries = useApiResource(
    () => generalLedgerApi.entries({ departmentId: departmentFilter || undefined }),
    [departmentFilter],
  );
  const departmentsById = new Map((departments.data ?? []).map((department) => [department.id, department]));
  const [posting, setPosting] = useState(false);
  const [journalQueueVersion, setJournalQueueVersion] = useState(0);
  const ledgerRows = entries.data ?? [];
  const query = entrySearch.trim().toLocaleLowerCase();
  const filteredEntries = ledgerRows.filter((entry) => {
    const departmentName = entry.department_id ? departmentsById.get(entry.department_id)?.name ?? "" : "";
    return !query || [entry.description ?? "", entry.account_name ?? "", entry.account, departmentName]
      .some((value) => value.toLocaleLowerCase().includes(query));
  });
  // Never show figures from an earlier request (another date, or before an
  // error) under the date now selected.
  const report = trialBalance.loading || trialBalance.error ? null : trialBalance.data;
  const debitTotal = report?.total_debit_minor ?? 0;
  const creditTotal = report?.total_credit_minor ?? 0;
  const balanceDifference = Math.abs(report?.difference_minor ?? 0);
  const hasTrialBalance = Boolean(report?.groups.length);
  const isBalanced = hasTrialBalance && Boolean(report?.balanced);
  const positionScope = asOf ? `As at ${formatDate(asOf)}` : "Across the current trial balance";

  return (
    <div className="space-y-6">
      <PageHeader
        title="General Ledger"
        subtitle="Every double-entry posting from payroll, WHT, and manual journal entries"
        action={
          <div className="flex gap-3">
            <Link href="/general-ledger/categories"><Button variant="secondary">Categories</Button></Link>
            <Link href="/general-ledger/chart-of-accounts">
              <Button variant="secondary">Chart of Accounts</Button>
            </Link>
            <Button onClick={() => setPosting(true)}>New Journal Entry</Button>
          </div>
        }
      />

      <section aria-labelledby="ledger-position-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="ledger-position-heading" className="text-sm font-bold text-ink">Ledger position</h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              {asOf ? `Control totals from the trial balance as at ${formatDate(asOf)}.` : "Control totals from the current trial balance."}
            </p>
          </div>
          <Badge tone={trialBalance.loading || trialBalance.error || !hasTrialBalance ? "neutral" : isBalanced ? "good" : "bad"}>
            {trialBalance.loading ? "Checking balance" : trialBalance.error ? "Balance unavailable" : !hasTrialBalance ? "No ledger activity" : isBalanced ? "Debits equal credits" : "Review imbalance"}
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: "Total debits", value: debitTotal },
          { label: "Total credits", value: creditTotal },
          { label: "Difference", value: balanceDifference },
        ].map((item) => (
          <div key={item.label} className="rounded-panel border border-border bg-surface px-4 py-3">
            <div className="text-[11px] font-bold uppercase tracking-[0.03em] text-ink-soft">{item.label}</div>
            <div className="mt-1 text-xl font-extrabold tabular-nums">{trialBalance.loading || trialBalance.error ? "—" : formatMoney(item.value)}</div>
            <div className="mt-1 text-xs text-ink-soft">{item.label === "Difference" ? (isBalanced ? "Debits and credits agree" : hasTrialBalance ? "Review the trial balance" : "No balances to compare") : positionScope}</div>
          </div>
        ))}
        </div>
      </section>

      <Card>
        <CardHeader
          title="Trial Balance"
          subtitle="Debit and credit totals per account by accounting date, grouped by account type"
          action={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-end">
              <div className="w-full sm:w-48">
                <Label htmlFor="trial-balance-as-of">As at</Label>
                <Input
                  id="trial-balance-as-of"
                  type="date"
                  value={asOf}
                  onChange={(event) => setAsOf(event.target.value)}
                />
              </div>
              {asOf ? (
                <Button size="sm" variant="ghost" onClick={() => setAsOf("")}>Show everything</Button>
              ) : null}
            </div>
          }
        />
        {trialBalance.loading ? <LoadingState /> : null}
        {trialBalance.error ? <ErrorState message={trialBalance.error} /> : null}
        {report && !hasTrialBalance ? (
          <EmptyState label={asOf ? `No ledger activity dated on or before ${formatDate(asOf)}.` : "No ledger activity yet."} />
        ) : null}
        {report && hasTrialBalance && !isBalanced ? (
          <div role="alert" className="mb-3 rounded-panel bg-bad-tint px-4 py-3 text-[13px] text-bad-ink">
            <span className="font-bold">Out of balance.</span> Total debits and total credits differ by {formatMoney(balanceDifference)}. Every journal should balance, so review recent postings before relying on these figures.
          </div>
        ) : null}
        {report && hasTrialBalance ? (
          <Table>
            <Thead>
              <tr>
                <Th>Account</Th>
                <Th align="right">Debit</Th>
                <Th align="right">Credit</Th>
                <Th align="right">Balance</Th>
              </tr>
            </Thead>
            <tbody>
              {report.groups.map((group) => {
                const heading = accountTypeHeading(group.account_type);
                return (
                  <Fragment key={group.account_type ?? "unmapped"}>
                    <tr>
                      <Td colSpan={4} className="bg-bg text-[11px] font-bold uppercase tracking-[0.03em] text-ink-soft">{heading}</Td>
                    </tr>
                    {group.lines.map((line) => (
                      <tr key={line.account}>
                        <Td className="font-bold"><Link className="text-accent hover:underline" href={`/general-ledger/accounts/${encodeURIComponent(line.account)}`}>{line.account_name ?? line.account}</Link></Td>
                        <Td align="right">{formatMoney(line.total_debit_minor)}</Td>
                        <Td align="right">{formatMoney(line.total_credit_minor)}</Td>
                        <Td align="right" className="font-bold">
                          {formatLedgerBalance(line.balance_minor)}
                        </Td>
                      </tr>
                    ))}
                    <tr>
                      <Td className="text-ink-soft">Total {heading.toLocaleLowerCase()}</Td>
                      <Td align="right" className="text-ink-soft tabular-nums">{formatMoney(group.total_debit_minor)}</Td>
                      <Td align="right" className="text-ink-soft tabular-nums">{formatMoney(group.total_credit_minor)}</Td>
                      <Td align="right" className="text-ink-soft tabular-nums">{formatLedgerBalance(group.total_debit_minor - group.total_credit_minor)}</Td>
                    </tr>
                  </Fragment>
                );
              })}
              <tr>
                <Td className="font-extrabold">Total</Td>
                <Td align="right" className="font-extrabold tabular-nums">{formatMoney(report.total_debit_minor)}</Td>
                <Td align="right" className="font-extrabold tabular-nums">{formatMoney(report.total_credit_minor)}</Td>
                <Td align="right" className={`font-extrabold tabular-nums ${isBalanced ? "" : "text-bad"}`}>
                  {isBalanced ? "Balanced" : formatLedgerBalance(report.difference_minor)}
                </Td>
              </tr>
            </tbody>
          </Table>
        ) : null}
      </Card>

      <PendingManualJournals key={journalQueueVersion} />

      <Card>
        <CardHeader
          title="Ledger Entries"
          subtitle="Filter by cost centre to see one department's share of payroll postings"
          action={
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <div className="w-full sm:w-64">
                <Input aria-label="Search ledger entries" type="search" value={entrySearch} onChange={(event) => setEntrySearch(event.target.value)} placeholder="Search description or account" />
              </div>
              <div className="w-full sm:w-56">
                <Select aria-label="Filter ledger entries by department" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)}>
                  <option value="">All departments</option>
                  {(departments.data ?? []).map((department) => (
                    <option key={department.id} value={department.id}>{department.name}</option>
                  ))}
                </Select>
              </div>
              {(entrySearch || departmentFilter) ? (
                <Button size="sm" variant="ghost" onClick={() => { setEntrySearch(""); setDepartmentFilter(""); }}>Clear filters</Button>
              ) : null}
            </div>
          }
        />
        {entries.loading ? <LoadingState /> : null}
        {entries.error ? <ErrorState message={entries.error} /> : null}
        {entries.data && ledgerRows.length === 0 ? (
          <EmptyState label="No ledger entries for this department yet." />
        ) : null}
        {entries.data && ledgerRows.length > 0 && filteredEntries.length === 0 ? (
          <EmptyState label="No entries match this search. Try another term or clear the search." />
        ) : null}
        {entries.data && filteredEntries.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Date</Th>
                <Th>Description</Th>
                <Th>Account</Th>
                <Th>Department</Th>
                <Th align="right">Debit</Th>
                <Th align="right">Credit</Th>
              </tr>
            </Thead>
            <tbody>
              {filteredEntries.map((entry) => (
                <tr key={entry.id}>
                  <Td>{formatDateTime(entry.created_at)}</Td>
                  <Td>{entry.description ?? "—"}</Td>
                  <Td className="font-bold">{entry.account_name ?? entry.account}</Td>
                  <Td>{entry.department_id ? (departmentsById.get(entry.department_id)?.name ?? "—") : "—"}</Td>
                  <Td align="right">{entry.debit_minor ? formatMoney(entry.debit_minor) : "—"}</Td>
                  <Td align="right">{entry.credit_minor ? formatMoney(entry.credit_minor) : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        {entries.data && filteredEntries.length > 0 ? (
          <p className="mt-3 text-xs text-ink-soft" aria-live="polite">Showing <span className="font-semibold tabular-nums text-ink">{filteredEntries.length.toLocaleString("en-NG")}</span> of {ledgerRows.length.toLocaleString("en-NG")} entries</p>
        ) : null}
      </Card>

      {posting ? (
        <NewJournalEntryModal
          onClose={() => setPosting(false)}
          onPosted={() => {
            setPosting(false);
            trialBalance.reload();
            entries.reload();
            setJournalQueueVersion((version) => version + 1);
          }}
        />
      ) : null}
    </div>
  );
}

interface DraftLine {
  accountCode: string;
  side: "debit" | "credit";
  amount: string;
}

function emptyLine(): DraftLine {
  return { accountCode: "", side: "debit", amount: "" };
}

function NewJournalEntryModal({
  onClose,
  onPosted,
}: {
  onClose: () => void;
  onPosted: () => void;
}) {
  const accounts = useApiResource(() => chartAccountsApi.list());
  const { showToast } = useToast();
  const [description, setDescription] = useState("");
  const [entryDate, setEntryDate] = useState(new Date().toISOString().slice(0, 10));
  const [lines, setLines] = useState<DraftLine[]>([emptyLine(), emptyLine()]);
  const [submitting, setSubmitting] = useState(false);

  const activeAccounts = (accounts.data ?? []).filter((account: ChartAccount) => account.is_active);
  const totalDebit = lines.reduce(
    (sum, line) => sum + (line.side === "debit" ? toMinorUnits(line.amount) : 0),
    0,
  );
  const totalCredit = lines.reduce(
    (sum, line) => sum + (line.side === "credit" ? toMinorUnits(line.amount) : 0),
    0,
  );
  const balanced = totalDebit > 0 && totalDebit === totalCredit;

  function updateLine(index: number, patch: Partial<DraftLine>) {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  }

  function addLine() {
    setLines((current) => [...current, emptyLine()]);
  }

  function removeLine(index: number) {
    setLines((current) => current.filter((_, i) => i !== index));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!balanced) return;
    setSubmitting(true);
    try {
      await generalLedgerApi.submitJournalDraft({
        entry_date: entryDate,
        description,
        lines: lines
          .filter((line) => line.accountCode && toMinorUnits(line.amount) > 0)
          .map((line) => ({
            account_code: line.accountCode,
            debit_minor: line.side === "debit" ? toMinorUnits(line.amount) : 0,
            credit_minor: line.side === "credit" ? toMinorUnits(line.amount) : 0,
          })),
      });
      showToast("Journal submitted for approval", "good");
      onPosted();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Journal Entry" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="entry-date">Journal date</Label>
          <Input id="entry-date" type="date" value={entryDate} onChange={(event) => setEntryDate(event.target.value)} required />
        </div>
        <div>
          <Label htmlFor="description">Description</Label>
          <Input
            id="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. Opening balance"
            required
          />
        </div>

        <div className="flex flex-col gap-3">
          {lines.map((line, index) => (
            <div key={index} className="flex items-end gap-2">
              <div className="flex-1">
                <Label>Account</Label>
                <Select
                  value={line.accountCode}
                  onChange={(event) => updateLine(index, { accountCode: event.target.value })}
                  required
                >
                  <option value="">Select account</option>
                  {activeAccounts.map((account) => (
                    <option key={account.id} value={account.code}>
                      {accountLabel(account)}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Side</Label>
                <Select
                  value={line.side}
                  onChange={(event) =>
                    updateLine(index, { side: event.target.value as "debit" | "credit" })
                  }
                >
                  <option value="debit">Debit</option>
                  <option value="credit">Credit</option>
                </Select>
              </div>
              <div className="w-32">
                <Label>Amount ({currencyLabel()})</Label>
                <Input
                  value={line.amount}
                  onChange={(event) => updateLine(index, { amount: event.target.value })}
                  placeholder="0"
                  inputMode="decimal"
                  required
                />
              </div>
              {lines.length > 2 ? (
                <Button type="button" variant="secondary" onClick={() => removeLine(index)}>
                  Remove
                </Button>
              ) : null}
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={addLine}>
            Add Line
          </Button>
        </div>

        <div className="rounded-panel border border-border bg-bg px-3 py-2.5 text-[12px]">
          <div className="flex justify-between">
            <span>Total debits</span>
            <span className="font-bold">{formatMoney(totalDebit)}</span>
          </div>
          <div className="flex justify-between">
            <span>Total credits</span>
            <span className="font-bold">{formatMoney(totalCredit)}</span>
          </div>
          {!balanced ? (
            <p className="mt-1 font-bold text-bad">Debits and credits must balance to post.</p>
          ) : null}
        </div>

        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || !balanced}>
            {submitting ? "Posting…" : "Post Entry"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}


function PendingManualJournals() {
  const drafts = useApiResource(() => generalLedgerApi.journalDrafts());
  const { showToast } = useToast();
  const [actingId, setActingId] = useState<string | null>(null);

  async function decide(id: string, approve: boolean) {
    setActingId(id);
    try {
      if (approve) await generalLedgerApi.approveJournalDraft(id);
      else await generalLedgerApi.rejectJournalDraft(id);
      showToast(approve ? "Journal approval recorded" : "Journal rejected", "good");
      drafts.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    } finally {
      setActingId(null);
    }
  }

  const pending = (drafts.data ?? []).filter((draft) => draft.status === "pending");
  return (
    <Card>
      <CardHeader title="Manual Journals Awaiting Approval" subtitle="Submitted journals are posted to the ledger only after the final approval step." />
      {drafts.loading ? <LoadingState /> : null}
      {drafts.error ? <ErrorState message={drafts.error} /> : null}
      {drafts.data && pending.length === 0 ? <EmptyState label="No manual journals are awaiting approval." /> : null}
      {pending.length > 0 ? (
        <Table>
          <Thead><tr><Th>Date</Th><Th>Description</Th><Th>Journal lines</Th><Th>Status</Th><Th align="right">Decision</Th></tr></Thead>
          <tbody>
            {pending.map((draft) => (
              <tr key={draft.id}>
                <Td>{draft.entry_date}</Td>
                <Td>{draft.description}</Td>
                <Td>
                  <div className="space-y-1">
                    {draft.lines.map((line, index) => (
                      <div key={`${draft.id}-${index}`} className="text-xs tabular-nums">
                        {line.account_code}: {(line.debit_minor ?? 0) > 0 ? `Dr ${formatMoney(line.debit_minor ?? 0)}` : `Cr ${formatMoney(line.credit_minor ?? 0)}`}
                      </div>
                    ))}
                  </div>
                </Td>
                <Td><Badge tone="neutral">Pending</Badge></Td>
                <Td align="right">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" disabled={actingId !== null} onClick={() => decide(draft.id, true)}>Approve</Button>
                    <Button size="sm" variant="secondary" disabled={actingId !== null} onClick={() => decide(draft.id, false)}>Reject</Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </Card>
  );
}
