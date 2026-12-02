"use client";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { useToast } from "@/components/ui/toast";
import { companyBankAccountsApi } from "@/lib/api/endpoints";
import { formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

export function PayrollOperationsReport({ bankAccountId }: { bankAccountId: string }) {
  const report = useApiResource(
    () => companyBankAccountsApi.payrollOperationsReport(bankAccountId),
    [bankAccountId],
  );
  const { showToast } = useToast();

  async function exportReport() {
    try {
      await companyBankAccountsApi.exportPayrollOperationsReport(bankAccountId);
      showToast("Payroll operations report exported.", "good");
    } catch {
      showToast("Could not export payroll operations report.", "bad");
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <CardHeader title="Payroll operations report" />
          <p className="mb-4 text-sm text-ink-soft">
            Reconciliation session status, payroll settlement exposure and exception position.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={exportReport}>Export CSV</Button>
      </div>
      {report.loading ? <LoadingState /> : null}
      {report.error ? <ErrorState message={report.error} /> : null}
      {report.data ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Outstanding payroll" value={formatMoney(report.data.outstanding_minor)} />
            <Metric label="Allocated to payslips" value={formatMoney(report.data.allocated_minor)} />
            <Metric label="Open exception exposure" value={formatMoney(report.data.open_exception_exposure_minor)} />
            <Metric label="Resolved exception value" value={formatMoney(report.data.resolved_exception_amount_minor)} />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Reconciliation sessions" value={String(report.data.sessions_total)} detail={`${report.data.sessions_open} open · ${report.data.sessions_completed} completed`} />
            <Metric label="Payroll statement lines" value={String(report.data.payroll_statement_line_count)} />
            <Metric label="Open exceptions" value={String(report.data.open_exception_count)} />
            <Metric label="Resolved exceptions" value={String(report.data.resolved_exception_count)} />
          </div>
          <p className="mt-4 text-xs text-ink-soft">
            Report generated {new Date(report.data.generated_at).toLocaleString()}.
          </p>
        </>
      ) : null}
      {!report.loading && !report.error && !report.data ? (
        <EmptyState label="No operational report is available." />
      ) : null}
    </Card>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-panel border border-border p-3">
      <p className="text-xs text-ink-soft">{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p>
      {detail ? <p className="mt-1 text-xs text-ink-soft">{detail}</p> : null}
    </div>
  );
}
