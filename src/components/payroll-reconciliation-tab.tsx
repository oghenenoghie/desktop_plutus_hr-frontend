"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { companyBankAccountsApi, payRunsApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { BankStatementLine, DisbursementStatusLine, PayrollReconciliationSummary } from "@/lib/types";

export function PayrollReconciliationTab() {
  const accounts = useApiResource(() => companyBankAccountsApi.list());
  const [bankAccountId, setBankAccountId] = useState("");
  const [payRunId, setPayRunId] = useState("");
  const [autoMatching, setAutoMatching] = useState(false);
  const bankAccount = (accounts.data ?? []).find((item) => item.id === bankAccountId) ?? (accounts.data ?? [])[0] ?? null;
  const runs = useApiResource(() => payRunsApi.list());
  const run = (runs.data ?? []).find((item) => item.id === payRunId) ?? (runs.data ?? []).find((item) => item.status === "locked") ?? null;
  const statementLines = useApiResource(
    () => bankAccount ? companyBankAccountsApi.statementLines(bankAccount.id) : Promise.resolve([]),
    [bankAccount?.id],
  );
  const summary = useApiResource(
    () => bankAccount ? companyBankAccountsApi.payrollReconciliation(bankAccount.id) : Promise.resolve(null),
    [bankAccount?.id],
  );
  const statuses = useApiResource(
    () => run ? payRunsApi.disbursementStatus(run.id) : Promise.resolve([]),
    [run?.id],
  );
  const outstandingByPayslip = useMemo(() => {
    const totals = new Map<string, number>();
    for (const line of summary.data?.lines ?? []) {
      for (const allocation of line.allocations) {
        totals.set(allocation.payslip_id, (totals.get(allocation.payslip_id) ?? 0) + allocation.allocated_minor);
      }
    }
    return totals;
  }, [summary.data]);
  const lockedRuns = (runs.data ?? []).filter((item) => item.status === "locked");
  const { showToast } = useToast();

  async function runAutoMatch() {
    if (!bankAccount) return;
    setAutoMatching(true);
    try {
      const result = await companyBankAccountsApi.autoMatchPayrollStatementLines(bankAccount.id);
      showToast(`Auto-matched ${result.matched}; ${result.ambiguous} ambiguous; ${result.unmatched} left for manual review.`, "good");
      await refresh();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Payroll auto-match failed.", "bad");
    } finally {
      setAutoMatching(false);
    }
  }

  async function refresh() {
    summary.reload();
    statuses.reload();
    statementLines.reload();
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Payroll bank reconciliation" />
        <p className="mb-4 text-sm text-ink-soft">
          Allocate outgoing bank statement transactions to locked-run payslips. Partial payments remain outstanding until fully allocated.
          Allocations are recorded as an audit trail; this does not initiate a bank transfer or automatically mark a payment settled.
        </p>
        {accounts.loading || runs.loading ? <LoadingState /> : null}
        {accounts.error ? <ErrorState message={accounts.error} /> : null}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="payrollBankAccount">Company bank account</Label>
            <Select id="payrollBankAccount" value={bankAccount?.id ?? ""} onChange={(event) => setBankAccountId(event.target.value)}>
              <option value="">Select bank account</option>
              {(accounts.data ?? []).map((item) => <option key={item.id} value={item.id}>{item.bank_name} — {item.account_number}</option>)}
            </Select>
          </div>
          <div>
            <Label htmlFor="payrollReconciliationRun">Locked payroll run</Label>
            <Select id="payrollReconciliationRun" value={run?.id ?? ""} onChange={(event) => setPayRunId(event.target.value)}>
              <option value="">Select payroll run</option>
              {lockedRuns.map((item) => <option key={item.id} value={item.id}>{formatDate(item.period_start)} – {formatDate(item.period_end)} ({item.employee_count} employees)</option>)}
            </Select>
          </div>
        </div>
      </Card>

      {summary.loading || statuses.loading || statementLines.loading ? <LoadingState /> : null}
      {statementLines.error ? <ErrorState message={statementLines.error} /> : null}
      {bankAccount ? <UnclassifiedPayrollLines lines={(statementLines.data ?? []).filter((line) => line.amount_minor < 0 && !line.is_payroll)} onClassified={refresh} bankAccountId={bankAccount.id} /> : null}
      {summary.error ? <ErrorState message={summary.error} /> : null}
      {summary.data ? (
        <div className="mb-3 flex justify-end">
          <Button variant="secondary" onClick={runAutoMatch} disabled={autoMatching}>
            {autoMatching ? "Matching…" : "Auto-match exact employee references"}
          </Button>
        </div>
      ) : null}
      {summary.data ? (
        <Card>
          <CardHeader title="Statement allocation summary" />
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div><p className="text-xs text-ink-soft">Outgoing statement lines</p><p className="text-xl font-bold">{summary.data.statement_line_count}</p></div>
            <div><p className="text-xs text-ink-soft">Allocated to payroll</p><p className="text-xl font-bold">{formatMoney(summary.data.allocated_minor)}</p></div>
            <div><p className="text-xs text-ink-soft">Unallocated amount</p><p className="text-xl font-bold">{formatMoney(summary.data.unallocated_minor)}</p></div>
          </div>
          {summary.data.lines.length === 0 ? <EmptyState label="No outgoing statement lines have been imported for this bank account." /> : (
            <div className="space-y-4">
              {summary.data.lines.map((line) => (
                <PayrollAllocationRow
                  key={line.statement_line_id}
                  line={line}
                  candidates={statuses.data ?? []}
                  alreadyAllocated={outstandingByPayslip}
                  bankAccountId={bankAccount.id}
                  onAllocated={refresh}
                />
              ))}
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}

function PayrollAllocationRow({
  line, candidates, alreadyAllocated, bankAccountId, onAllocated,
}: {
  line: PayrollReconciliationSummary["lines"][number];
  candidates: DisbursementStatusLine[];
  alreadyAllocated: Map<string, number>;
  bankAccountId: string;
  onAllocated: () => void;
}) {
  const [payslipId, setPayslipId] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { showToast } = useToast();
  const eligible = candidates.filter((item) => item.net_minor - (alreadyAllocated.get(item.payslip_id) ?? 0) > 0);
  const selected = eligible.find((item) => item.payslip_id === payslipId) ?? null;
  const lineOutstanding = line.unallocated_minor;

  async function allocate() {
    if (!selected || !lineOutstanding) return;
    const value = toMinorUnits(amount);
    const payslipOutstanding = selected.net_minor - (alreadyAllocated.get(selected.payslip_id) ?? 0);
    if (!Number.isInteger(value) || value <= 0 || value > lineOutstanding || value > payslipOutstanding) {
      showToast("Enter an amount within both the statement-line and payslip outstanding balances.", "bad");
      return;
    }
    setSubmitting(true);
    try {
      await companyBankAccountsApi.allocatePayrollStatementLine(
        bankAccountId, line.statement_line_id, selected.payslip_id, value,
      );
      showToast("Payroll statement allocation recorded.", "good");
      setAmount("");
      onAllocated();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Payroll allocation failed.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="rounded-panel border border-border p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div><p className="font-semibold">{line.description}</p><p className="text-xs text-ink-soft">{formatDate(line.statement_date)}</p></div>
        <div className="text-right"><p className="font-semibold">{formatMoney(-line.statement_amount_minor)}</p><p className="text-xs text-ink-soft">Unallocated {formatMoney(line.unallocated_minor)}</p></div>
      </div>
      {line.allocations.length > 0 ? (
        <div className="mb-3 text-xs text-ink-soft">
          Allocated: {line.allocations.map((item) => formatMoney(item.allocated_minor)).join(" + ")}
        </div>
      ) : null}
      {line.unallocated_minor > 0 ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <div>
            <Label htmlFor={`payslip-${line.statement_line_id}`}>Employee / payslip</Label>
            <Select id={`payslip-${line.statement_line_id}`} value={payslipId} onChange={(event) => setPayslipId(event.target.value)}>
              <option value="">Select employee</option>
              {eligible.map((item) => <option key={item.payslip_id} value={item.payslip_id}>{item.employee_name} ({item.employee_number}) — outstanding {formatMoney(item.net_minor - (alreadyAllocated.get(item.payslip_id) ?? 0))}</option>)}
            </Select>
          </div>
          <div><Label htmlFor={`amount-${line.statement_line_id}`}>Amount</Label><input id={`amount-${line.statement_line_id}`} className="h-10 w-full rounded-md border border-border bg-surface px-3 text-sm" type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
          <Button onClick={allocate} disabled={!selected || !amount || submitting}>{submitting ? "Allocating…" : "Allocate"}</Button>
        </div>
      ) : <p className="text-sm font-medium text-good">Statement line fully allocated.</p>}
    </div>
  );
}


function UnclassifiedPayrollLines({
  lines, bankAccountId, onClassified,
}: {
  lines: BankStatementLine[];
  bankAccountId: string;
  onClassified: () => void;
}) {
  const [classifyingId, setClassifyingId] = useState<string | null>(null);
  const { showToast } = useToast();
  if (lines.length === 0) return null;
  async function classify(lineId: string) {
    setClassifyingId(lineId);
    try {
      await companyBankAccountsApi.classifyPayrollStatementLine(bankAccountId, lineId);
      showToast("Statement line classified as a payroll payment.", "good");
      onClassified();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Could not classify statement line.", "bad");
    } finally {
      setClassifyingId(null);
    }
  }
  return (
    <Card>
      <CardHeader title="Unclassified outgoing transactions" />
      <p className="mb-3 text-sm text-ink-soft">Choose only transactions that represent payroll payments. Other bank debits remain in general bank reconciliation.</p>
      <div className="space-y-2">
        {lines.map((line) => (
          <div key={line.id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border p-3">
            <div><p className="text-sm font-semibold">{line.description}</p><p className="text-xs text-ink-soft">{formatDate(line.statement_date)} · {formatMoney(line.amount_minor)}</p></div>
            <Button size="sm" variant="secondary" disabled={classifyingId !== null} onClick={() => classify(line.id)}>{classifyingId === line.id ? "Classifying…" : "Mark as payroll"}</Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
