"use client";

import { useEffect, useState } from "react";

import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { payRunsApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import type {
  DisbursementStatus,
  DisbursementStatusLine,
  PayRunDisbursementReconciliation,
} from "@/lib/types";

export function DisbursementStatusPanel({ payRunId }: { payRunId: string }) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<DisbursementStatusLine[]>([]);
  const [reconciliation, setReconciliation] = useState<PayRunDisbursementReconciliation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setError(null);
    try {
      const [statusRows, summary] = await Promise.all([
        payRunsApi.disbursementStatus(payRunId),
        payRunsApi.disbursementReconciliation(payRunId),
      ]);
      setRows(statusRows);
      setReconciliation(summary);
    } catch (err) {
      setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Couldn't load payment status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      payRunsApi.disbursementStatus(payRunId),
      payRunsApi.disbursementReconciliation(payRunId),
    ])
      .then(([statusRows, summary]) => {
        if (active) {
          setRows(statusRows);
          setReconciliation(summary);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Couldn't load payment reconciliation.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [payRunId]);

  async function recordOutcome(payslipId: string, status: DisbursementStatus) {
    setSaving(true);
    try {
      await payRunsApi.recordDisbursementOutcome(payRunId, payslipId, {
        status,
        reference: reference.trim() || null,
        note: note.trim() || null,
      });
      showToast(status === "settled" ? "Payment settlement recorded." : "Failed payment attempt recorded.", "good");
      setEditingId(null);
      setReference("");
      setNote("");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Couldn't record payment outcome.", "bad");
    } finally {
      setSaving(false);
    }
  }

  const settled = rows.filter((row) => row.status === "settled");
  const failed = rows.filter((row) => row.status === "failed");
  const pending = rows.filter((row) => row.status === null);

  return (
    <Card className="mb-6">
      <CardHeader
        title="Payroll disbursement"
        subtitle="Record bank-confirmed outcomes per employee. A retry is a new, append-only attempt; this does not initiate a bank transfer."
      />
      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Summary label="Employees" value={String(rows.length)} />
        <Summary label="Settled" value={String(settled.length)} />
        <Summary label="Failed" value={String(failed.length)} />
        <Summary label="Awaiting outcome" value={String(pending.length)} />
      </div>
      {reconciliation ? (
        <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Summary label="Expected net pay" value={formatMoney(reconciliation.expected_total_minor)} />
          <Summary label="Settled" value={formatMoney(reconciliation.settled_total_minor)} />
          <Summary label="Failed" value={formatMoney(reconciliation.failed_total_minor)} />
          <Summary label="Outstanding" value={formatMoney(reconciliation.outstanding_total_minor)} />
        </div>
      ) : null}
      {loading ? <LoadingState /> : null}
      {error ? <ErrorState message={error} /> : null}
      {!loading && !error ? (
        <Table>
          <Thead>
            <tr>
              <Th>Employee</Th>
              <Th align="right">Net pay</Th>
              <Th>Status</Th>
              <Th align="right">Attempts</Th>
              <Th>Last recorded</Th>
              <Th>Outcome</Th>
            </tr>
          </Thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.payslip_id}>
                <Td>
                  <span className="font-bold">{row.employee_name}</span>
                  <span className="block text-[11px] text-ink-soft">{row.employee_number}</span>
                </Td>
                <Td align="right">{formatMoney(row.net_minor)}</Td>
                <Td>
                  <StatusBadge
                    status={row.status ?? "pending"}
                    label={row.status ? (row.status === "settled" ? "Settled" : "Failed") : "Awaiting outcome"}
                  />
                  {row.latest_reference ? <span className="mt-1 block text-[11px] text-ink-soft">{row.latest_reference}</span> : null}
                  {row.latest_note ? <span className="mt-1 block text-[11px] text-ink-soft">{row.latest_note}</span> : null}
                </Td>
                <Td align="right">{row.attempt_count}</Td>
                <Td>{formatDate(row.last_recorded_at)}</Td>
                <Td>
                  {editingId === row.payslip_id ? (
                    <div className="min-w-52 space-y-2">
                      <input
                        aria-label="Bank transfer reference"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-[12px]"
                        placeholder="Bank reference (optional)"
                        value={reference}
                        onChange={(event) => setReference(event.target.value)}
                      />
                      <input
                        aria-label="Payment outcome note"
                        className="w-full rounded-md border border-border bg-bg px-2 py-1.5 text-[12px]"
                        placeholder="Note (optional)"
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                      />
                      <div className="flex flex-wrap gap-1">
                        <Button size="sm" disabled={saving} onClick={() => recordOutcome(row.payslip_id, "settled")}>Settled</Button>
                        <Button size="sm" variant="secondary" className="text-bad" disabled={saving} onClick={() => recordOutcome(row.payslip_id, "failed")}>Failed</Button>
                        <Button size="sm" variant="ghost" disabled={saving} onClick={() => setEditingId(null)}>Cancel</Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingId(row.payslip_id);
                        setReference("");
                        setNote("");
                      }}
                    >
                      {row.status === "failed" ? "Record retry" : row.status === "settled" ? "Add correction" : "Record outcome"}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </Card>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.03em] text-ink-soft">{label}</p>
      <p className="mt-1 text-[17px] font-extrabold text-ink">{value}</p>
    </div>
  );
}
