"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { companyBankAccountsApi } from "@/lib/api/endpoints";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

export function PayrollOperationalReport({ bankAccountId }: { bankAccountId: string }) {
  const today = new Date();
  const [startDate, setStartDate] = useState(isoDate(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [endDate, setEndDate] = useState(isoDate(today));
  const report = useApiResource(
    () => companyBankAccountsApi.payrollOperationalReport(bankAccountId, startDate, endDate),
    [bankAccountId, startDate, endDate],
  );
  const validRange = startDate.length === 10 && endDate.length === 10 && startDate <= endDate;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardHeader title="Payroll reconciliation operations report" />
          <p className="mb-3 text-sm text-ink-soft">
            Statement-date view of payroll settlement coverage, open exceptions and reconciliation closeout.
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          disabled={!validRange || report.loading}
          onClick={() => companyBankAccountsApi.exportPayrollOperationalReport(bankAccountId, startDate, endDate)}
        >
          Export CSV
        </Button>
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-ink-soft">
          From
          <input aria-label="Report start date" type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink" />
        </label>
        <label className="text-xs text-ink-soft">
          To
          <input aria-label="Report end date" type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} className="mt-1 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-ink" />
        </label>
      </div>
      {!validRange ? <p className="mb-3 text-sm text-danger">Choose a valid date range.</p> : null}
      {report.loading ? <LoadingState /> : null}
      {report.error ? <ErrorState message={report.error} /> : null}
      {report.data ? (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Payroll statement lines" value={String(report.data.statement_line_count)} />
            <Metric label="Fully settled" value={String(report.data.fully_settled_line_count)} />
            <Metric label="Partially settled" value={String(report.data.partially_settled_line_count)} />
            <Metric label="Unmatched" value={String(report.data.unmatched_line_count)} />
            <Metric label="Statement total" value={formatMoney(report.data.statement_amount_minor)} />
            <Metric label="Allocated" value={formatMoney(report.data.allocated_minor)} />
            <Metric label="Outstanding" value={formatMoney(report.data.unallocated_minor)} />
            <Metric label="Open exception exposure" value={formatMoney(report.data.open_exception_amount_minor)} />
          </div>
          <div className="mb-4 flex flex-wrap gap-4 text-sm text-ink-soft">
            <span>Open exceptions: <strong className="text-ink">{report.data.open_exception_count}</strong></span>
            <span>Resolved exceptions: <strong className="text-ink">{report.data.resolved_exception_count}</strong> ({formatMoney(report.data.resolved_exception_amount_minor)})</span>
            <span>Open sessions: <strong className="text-ink">{report.data.open_session_count}</strong></span>
            <span>Completed sessions: <strong className="text-ink">{report.data.completed_session_count}</strong></span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead><tr className="border-b border-border text-xs text-ink-soft">
                <th className="py-2 pr-3">Statement date</th><th className="py-2 pr-3">Description</th>
                <th className="py-2 pr-3 text-right">Statement</th><th className="py-2 pr-3 text-right">Allocated</th>
                <th className="py-2 pr-3 text-right">Outstanding</th><th className="py-2">Status / exceptions</th>
              </tr></thead>
              <tbody>
                {report.data.lines.map((line) => (
                  <tr key={line.statement_line_id} className="border-b border-border/70">
                    <td className="py-2 pr-3 whitespace-nowrap">{formatDate(line.statement_date)}</td>
                    <td className="py-2 pr-3">{line.description}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(line.statement_amount_minor)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(line.allocated_minor)}</td>
                    <td className="py-2 pr-3 text-right tabular-nums">{formatMoney(line.unallocated_minor)}</td>
                    <td className="py-2">{line.settlement_status.replaceAll("_", " ")} · {line.open_exception_count} open</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.data.lines.length === 0 ? <EmptyState label="No payroll statement lines fall within this date range." /> : null}
          <p className="mt-3 text-xs text-ink-soft">Report generated {formatDateTime(report.data.generated_at)}.</p>
          <div className="mt-5 border-t border-border pt-3">
            <h4 className="mb-2 text-sm font-semibold">Reconciliation sessions</h4>
            {report.data.sessions.length === 0 ? <p className="text-sm text-ink-soft">No sessions overlap this date range.</p> : (
              <div className="space-y-2">
                {report.data.sessions.map((session) => (
                  <div key={session.id} className="flex flex-wrap justify-between gap-2 rounded-panel bg-surface-subtle p-3 text-sm">
                    <span>{formatDate(session.statement_start_date)} – {formatDate(session.statement_end_date)}</span>
                    <span className="font-medium">{session.status}</span>
                    <span className="text-ink-soft">Closing balance {formatMoney(session.closing_balance_minor)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-panel border border-border p-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}
