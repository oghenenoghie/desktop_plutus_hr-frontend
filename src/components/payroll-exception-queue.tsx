"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { companyBankAccountsApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { BankStatementLine } from "@/lib/types";

export function PayrollExceptionQueue({
  bankAccountId,
  statementLines,
}: {
  bankAccountId: string;
  statementLines: BankStatementLine[];
}) {
  const resource = useApiResource(
    () => companyBankAccountsApi.refreshPayrollExceptions(bankAccountId),
    [bankAccountId],
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const rangeInvalid = Boolean(startDate && endDate && startDate > endDate);
  // Wait for the refresh above before asking for the summary, so its counts
  // include any exceptions the refresh has just raised; refetch whenever the
  // list changes (after a refresh or a resolution).
  const summaryResource = useApiResource(
    () =>
      resource.data !== null && !rangeInvalid
        ? companyBankAccountsApi.payrollExceptionSummary(bankAccountId, startDate || undefined, endDate || undefined)
        : Promise.resolve(null),
    [bankAccountId, startDate, endDate, rangeInvalid, resource.data],
  );
  const summary = summaryResource.data;
  // The backend filters exceptions by the date of the statement line they
  // were raised on, so the list below does the same.
  const statementDates = new Map(statementLines.map((line) => [line.id, line.statement_date]));
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const { showToast } = useToast();

  async function resolve(exceptionId: string) {
    const note = (notes[exceptionId] ?? "").trim();
    if (note.length < 5) {
      showToast("Add a resolution note of at least 5 characters.", "bad");
      return;
    }
    setResolvingId(exceptionId);
    try {
      await companyBankAccountsApi.resolvePayrollException(bankAccountId, exceptionId, note);
      showToast("Payroll exception resolved and recorded in the audit trail.", "good");
      setNotes((current) => ({ ...current, [exceptionId]: "" }));
      resource.reload();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Could not resolve payroll exception.", "bad");
    } finally {
      setResolvingId(null);
    }
  }

  const filtered = Boolean(startDate || endDate);
  const visibleExceptions = (resource.data ?? []).filter((item) => {
    if (!filtered) return true;
    const statementDate = statementDates.get(item.statement_line_id);
    if (!statementDate || rangeInvalid) return false;
    return (!startDate || statementDate >= startDate) && (!endDate || statementDate <= endDate);
  });
  const open = visibleExceptions.filter((item) => item.status === "open");
  const resolved = visibleExceptions.filter((item) => item.status === "resolved");

  const summaryCards: { label: string; value: string }[] = summary
    ? [
        { label: "Total exceptions", value: String(summary.total_count) },
        { label: "Open exceptions", value: String(summary.open_count) },
        { label: "Open exposure", value: formatMoney(summary.open_exposure_minor) },
        { label: "Resolved items", value: String(summary.resolved_count) },
        { label: "Overallocated", value: String(summary.overallocated_exception_count) },
        { label: "Payroll lines", value: String(summary.payroll_statement_line_count) },
        { label: "Unmatched lines", value: String(summary.unmatched_statement_line_count) },
        { label: "Partial settlements", value: String(summary.partial_settlement_count) },
        { label: "Allocated", value: formatMoney(summary.allocated_minor) },
        { label: "Unallocated", value: formatMoney(summary.unallocated_minor) },
      ]
    : [];

  return (
    <Card>
      <CardHeader title="Payroll reconciliation exceptions" />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs text-ink-soft">
            Statement date from
            <input
              aria-label="Exception report start date"
              type="date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink"
            />
          </label>
          <label className="grid gap-1 text-xs text-ink-soft">
            Statement date to
            <input
              aria-label="Exception report end date"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink"
            />
          </label>
          {filtered ? (
            <Button size="sm" variant="ghost" onClick={() => { setStartDate(""); setEndDate(""); }}>
              Clear dates
            </Button>
          ) : null}
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={rangeInvalid}
          onClick={() => companyBankAccountsApi.exportPayrollExceptions(bankAccountId, startDate || undefined, endDate || undefined)}
        >
          {filtered ? "Export filtered CSV" : "Export CSV"}
        </Button>
      </div>
      {rangeInvalid ? <ErrorState message="The start date must be on or before the end date." /> : null}
      {!rangeInvalid && summaryResource.error ? <ErrorState message={summaryResource.error} /> : null}
      {!rangeInvalid && !summaryResource.error && !summary && !resource.loading && summaryResource.loading ? (
        <LoadingState label="Loading exception summary…" />
      ) : null}
      {summary ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {summaryCards.map((card) => (
            <div key={card.label} className="rounded-panel border border-border p-3">
              <p className="text-xs text-ink-soft">{card.label}</p>
              <p className="text-xl font-bold tabular-nums">{card.value}</p>
            </div>
          ))}
        </div>
      ) : null}
      <p className="mb-3 text-sm text-ink-soft">
        Review outstanding statement balances and allocations linked to reversed pay runs. Resolving an item requires a note and is audit logged; it does not alter bank transactions or payroll allocations.
      </p>
      {resource.loading ? <LoadingState /> : null}
      {resource.error ? <ErrorState message={resource.error} /> : null}
      {!resource.loading && !resource.error && open.length === 0 ? <EmptyState label={filtered ? "No open payroll reconciliation exceptions for statements in these dates." : "No open payroll reconciliation exceptions."} /> : null}
      <div className="space-y-3">
        {open.map((item) => (
          <div key={item.id} className="rounded-panel border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{item.description}</p>
                <p className="text-xs text-ink-soft">
                  {item.exception_type.split("_").join(" ")} ·{" "}
                  {statementDates.has(item.statement_line_id)
                    ? `statement dated ${formatDate(statementDates.get(item.statement_line_id) ?? "")}`
                    : `raised ${formatDate(item.created_at)}`}
                </p>
              </div>
              <p className="font-semibold tabular-nums">{formatMoney(item.amount_minor)}</p>
            </div>
            <textarea
              className="mt-3 min-h-20 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
              value={notes[item.id] ?? ""}
              onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))}
              placeholder="Record the investigation and resolution..."
              maxLength={1000}
            />
            <div className="mt-2 flex justify-end">
              <Button size="sm" disabled={resolvingId !== null || (notes[item.id] ?? "").trim().length < 5} onClick={() => resolve(item.id)}>
                {resolvingId === item.id ? "Resolving…" : "Resolve exception"}
              </Button>
            </div>
          </div>
        ))}
      </div>
      {resolved.length > 0 ? (
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-sm font-semibold">Resolved history ({resolved.length})</p>
          <div className="space-y-2">
            {resolved.map((item) => (
              <div key={item.id} className="rounded-panel bg-surface-subtle p-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2"><span>{item.description}</span><span className="text-good">Resolved</span></div>
                <p className="mt-1 text-xs text-ink-soft">{item.resolution_note}</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
