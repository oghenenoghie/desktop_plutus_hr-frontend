"use client";

import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { accountingPeriodsApi } from "@/lib/api/endpoints";
import { formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export default function AccountingPeriodsPage() {
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [startMonth, setStartMonth] = useState("1");
  const [reopenReasons, setReopenReasons] = useState<Record<string, string>>({});
  const [busyPeriodId, setBusyPeriodId] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const periods = useApiResource(
    () => accountingPeriodsApi.list(Number(fiscalYear)),
    [fiscalYear],
  );

  async function generatePeriods() {
    setGenerating(true);
    setError(null);
    try {
      await accountingPeriodsApi.generate(Number(fiscalYear), Number(startMonth));
      periods.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to generate accounting periods.");
    } finally {
      setGenerating(false);
    }
  }

  async function closePeriod(periodId: string) {
    setBusyPeriodId(periodId);
    setError(null);
    try {
      await accountingPeriodsApi.close(periodId);
      periods.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to close accounting period.");
    } finally {
      setBusyPeriodId(null);
    }
  }

  async function reopenPeriod(periodId: string) {
    const reason = reopenReasons[periodId]?.trim() ?? "";
    if (reason.length < 5) {
      setError("Enter a reopening reason of at least 5 characters.");
      return;
    }
    setBusyPeriodId(periodId);
    setError(null);
    try {
      await accountingPeriodsApi.reopen(periodId, reason);
      setReopenReasons((current) => ({ ...current, [periodId]: "" }));
      periods.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reopen accounting period.");
    } finally {
      setBusyPeriodId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounting Periods"
        subtitle="Generate monthly periods and control when new journal postings are allowed."
        action={<Link href="/general-ledger"><Button variant="secondary">Back to General Ledger</Button></Link>}
      />

      <Card>
        <CardHeader title="Fiscal year setup" subtitle="Generate twelve monthly periods. The fiscal year is labelled by its starting calendar year." />
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="fiscal-year">Fiscal year</Label>
            <Input id="fiscal-year" type="number" min={2000} max={2200} value={fiscalYear} onChange={(event) => setFiscalYear(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="fiscal-start-month">Fiscal year starts in</Label>
            <Select id="fiscal-start-month" value={startMonth} onChange={(event) => setStartMonth(event.target.value)}>
              {MONTHS.map((month, index) => <option key={month} value={String(index + 1)}>{month}</option>)}
            </Select>
          </div>
          <div className="flex items-end">
            <Button disabled={generating || !/^\d{4}$/.test(fiscalYear)} onClick={generatePeriods}>
              {generating ? "Generating…" : "Generate 12 periods"}
            </Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title={`Periods for ${fiscalYear || "selected year"}`} subtitle="Closing a period blocks journal-backed ledger inserts dated within that period. Reopening requires an audit reason." />
        {periods.loading ? <LoadingState /> : null}
        {periods.error ? <ErrorState message={periods.error} /> : null}
        {error ? <ErrorState message={error} /> : null}
        {periods.data && periods.data.length === 0 ? <EmptyState label="No periods exist for this fiscal year. Generate the twelve monthly periods above." /> : null}
        {periods.data && periods.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Period</Th>
                <Th>Date range</Th>
                <Th>Status</Th>
                <Th>Last control event</Th>
                <Th align="right">Action</Th>
              </tr>
            </Thead>
            <tbody>
              {periods.data.map((period) => (
                <tr key={period.id}>
                  <Td className="font-semibold">{period.period_number}. {period.name}</Td>
                  <Td>{formatDateTime(`${period.start_date}T00:00:00`)} – {formatDateTime(`${period.end_date}T00:00:00`)}</Td>
                  <Td><Badge tone={period.status === "open" ? "good" : "neutral"}>{period.status === "open" ? "Open" : "Closed"}</Badge></Td>
                  <Td>
                    {period.closed_at ? <div>Closed {formatDateTime(period.closed_at)}</div> : <div className="text-ink-soft">Not closed</div>}
                    {period.reopen_reason ? <div className="text-xs text-ink-soft">Reopened: {period.reopen_reason}</div> : null}
                  </Td>
                  <Td align="right">
                    {period.status === "open" ? (
                      <Button size="sm" variant="secondary" disabled={busyPeriodId === period.id} onClick={() => closePeriod(period.id)}>
                        {busyPeriodId === period.id ? "Saving…" : "Close period"}
                      </Button>
                    ) : (
                      <div className="flex min-w-64 items-center justify-end gap-2">
                        <Input
                          aria-label={`Reason for reopening ${period.name}`}
                          value={reopenReasons[period.id] ?? ""}
                          onChange={(event) => setReopenReasons((current) => ({ ...current, [period.id]: event.target.value }))}
                          placeholder="Reason to reopen"
                        />
                        <Button size="sm" disabled={busyPeriodId === period.id || (reopenReasons[period.id] ?? "").trim().length < 5} onClick={() => reopenPeriod(period.id)}>
                          Reopen
                        </Button>
                      </div>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>
    </div>
  );
}
