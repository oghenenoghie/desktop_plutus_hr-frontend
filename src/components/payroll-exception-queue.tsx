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

export function PayrollExceptionQueue({ bankAccountId }: { bankAccountId: string }) {
  const resource = useApiResource(
    () => companyBankAccountsApi.refreshPayrollExceptions(bankAccountId),
    [bankAccountId],
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const summaryResource = useApiResource(
    () => companyBankAccountsApi.payrollExceptionSummary(bankAccountId, startDate || undefined, endDate || undefined),
    [bankAccountId, startDate, endDate],
  );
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

  const visibleExceptions = (resource.data ?? []).filter((item) => {
    const created = item.created_at.slice(0, 10);
    return (!startDate || created >= startDate) && (!endDate || created <= endDate);
  });
  const open = visibleExceptions.filter((item) => item.status === "open");
  const resolved = visibleExceptions.filter((item) => item.status === "resolved");
  const openExposure = summaryResource.data?.open_exposure_minor ?? open.reduce((total, item) => total + item.amount_minor, 0);

  return (
    <Card>
      <CardHeader title="Payroll reconciliation exceptions" />
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <label className="grid gap-1 text-xs text-ink-soft">From date<input aria-label="Exception report start date" type="date" value={startDate} max={endDate || undefined} onChange={(event) => setStartDate(event.target.value)} className="rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink" /></label>
          <label className="grid gap-1 text-xs text-ink-soft">To date<input aria-label="Exception report end date" type="date" value={endDate} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} className="rounded-md border border-border bg-surface px-2 py-1 text-sm text-ink" /></label>
          <Button size="sm" variant="ghost" onClick={() => { setStartDate(""); setEndDate(""); }}>Clear dates</Button>
        </div>
        <Button size="sm" variant="secondary" onClick={() => companyBankAccountsApi.exportPayrollExceptions(bankAccountId, startDate || undefined, endDate || undefined)}>Export filtered CSV</Button>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Total exceptions</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.total_count ?? visibleExceptions.length}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Open exceptions</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.open_count ?? open.length}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Open exposure</p><p className="text-xl font-bold tabular-nums">{formatMoney(openExposure)}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Resolved items</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.resolved_count ?? resolved.length}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Payroll lines</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.payroll_statement_line_count ?? 0}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Unmatched lines</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.unmatched_statement_line_count ?? 0}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Partial settlements</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.partial_settlement_count ?? 0}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Allocated</p><p className="text-xl font-bold tabular-nums">{formatMoney(summaryResource.data?.allocated_minor ?? 0)}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Unallocated</p><p className="text-xl font-bold tabular-nums">{formatMoney(summaryResource.data?.unallocated_minor ?? 0)}</p></div>
        <div className="rounded-panel border border-border p-3"><p className="text-xs text-ink-soft">Overallocated</p><p className="text-xl font-bold tabular-nums">{summaryResource.data?.overallocated_exception_count ?? 0}</p></div>
      </div>
      <p className="mb-3 text-sm text-ink-soft">
        Review outstanding statement balances and allocations linked to reversed pay runs. Resolving an item requires a note and is audit logged; it does not alter bank transactions or payroll allocations.
      </p>
      {resource.loading ? <LoadingState /> : null}
      {resource.error ? <ErrorState message={resource.error} /> : null}
      {!resource.loading && !resource.error && open.length === 0 ? <EmptyState label="No open payroll reconciliation exceptions." /> : null}
      <div className="space-y-3">
        {open.map((item) => (
          <div key={item.id} className="rounded-panel border border-border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{item.description}</p>
                <p className="text-xs text-ink-soft">{item.exception_type.split("_").join(" ")} · {formatDate(item.created_at)}</p>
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
