"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/badge";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingPeriodsApi } from "@/lib/api/endpoints";
import { formatDate, formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { todayInLagos } from "@/lib/inventory";
import type { AccountingPeriod } from "@/lib/types";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function errorText(err: unknown): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.";
}

// Monthly accounting periods. Nothing can be posted into a closed period:
// the API refuses it, and so does the database. Reopening needs a reason.
export function AccountingPeriodsCard({ canChange }: { canChange: boolean }) {
  const periods = useApiResource(() => accountingPeriodsApi.list());
  const { showToast } = useToast();
  const [chosenYear, setChosenYear] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [reopening, setReopening] = useState<AccountingPeriod | null>(null);

  const years = useMemo(
    () => [...new Set((periods.data ?? []).map((period) => period.fiscal_year))].sort((a, b) => b - a),
    [periods.data],
  );
  // The year holding today, else the latest one set up.
  const today = todayInLagos();
  const currentYear =
    (periods.data ?? []).find((period) => period.start_date <= today && today <= period.end_date)?.fiscal_year ??
    years[0] ??
    null;
  const year = chosenYear !== null && years.includes(chosenYear) ? chosenYear : currentYear;
  const shown = (periods.data ?? []).filter((period) => period.fiscal_year === year);
  const closedCount = shown.filter((period) => period.status === "closed").length;

  async function close(period: AccountingPeriod) {
    try {
      await accountingPeriodsApi.close(period.id);
      showToast(`${period.name} closed`, "good");
      periods.reload();
    } catch (err) {
      showToast(errorText(err), "bad");
    }
  }

  return (
    <Card>
      <CardHeader
        title="Accounting periods"
        subtitle="Close each month once it has been reviewed: nothing can then be posted into it. Reopening a period needs a reason, which is kept."
        action={
          canChange ? (
            <Button size="sm" variant="secondary" onClick={() => setGenerating(true)}>
              Set up a fiscal year
            </Button>
          ) : null
        }
      />
      {periods.loading && !periods.data ? <LoadingState /> : null}
      {periods.error ? <ErrorState message={periods.error} /> : null}
      {periods.data && periods.data.length === 0 ? (
        <EmptyState
          label={
            canChange
              ? "No accounting periods yet. Set up a fiscal year to create its twelve monthly periods."
              : "No accounting periods have been set up yet."
          }
        />
      ) : null}
      {periods.data && year !== null ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Label htmlFor="accounting-period-year">Fiscal year</Label>
              <select
                id="accounting-period-year"
                className="h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink"
                value={year}
                onChange={(event) => setChosenYear(Number(event.target.value))}
              >
                {years.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
            <p className="pb-2 text-[13px] text-ink-soft">
              {closedCount} of {shown.length} periods closed
            </p>
          </div>
          <Table>
            <Thead>
              <tr>
                <Th>Period</Th>
                <Th>Dates</Th>
                <Th>Status</Th>
                <Th>Last change</Th>
                {canChange ? <Th align="right">Action</Th> : null}
              </tr>
            </Thead>
            <tbody>
              {shown.map((period) => (
                <tr key={period.id}>
                  <Td className="font-semibold">{period.name}</Td>
                  <Td>
                    {formatDate(period.start_date)} – {formatDate(period.end_date)}
                  </Td>
                  <Td>
                    <StatusBadge status={period.status} label={period.status === "closed" ? "Closed" : "Open"} />
                  </Td>
                  <Td className="text-[12px] text-ink-soft">
                    {period.status === "closed" && period.closed_at
                      ? `Closed ${formatDateTime(period.closed_at)}`
                      : period.reopened_at
                        ? `Reopened ${formatDateTime(period.reopened_at)}: ${period.reopen_reason ?? ""}`
                        : "—"}
                  </Td>
                  {canChange ? (
                    <Td align="right">
                      {period.status === "open" ? (
                        <ConfirmActionButton
                          label="Close"
                          tone="primary"
                          confirmTitle={`Close ${period.name}?`}
                          confirmMessage="Nothing can then be posted between these dates: no journals, bills, invoices, payroll or inventory documents. You can reopen it later with a reason."
                          confirmLabel="Close period"
                          action={() => close(period)}
                        />
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => setReopening(period)}>
                          Reopen
                        </Button>
                      )}
                    </Td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : null}
      {!canChange ? (
        <p className="mt-3 text-[13px] text-ink-soft">Only an admin or an accountant can close or reopen periods.</p>
      ) : null}

      {generating ? (
        <GenerateYearModal
          onClose={() => setGenerating(false)}
          onCreated={(created) => {
            setGenerating(false);
            setChosenYear(created);
            showToast(`Fiscal year ${created} set up with twelve periods`, "good");
            periods.reload();
          }}
        />
      ) : null}
      {reopening ? (
        <ReopenPeriodModal
          period={reopening}
          onClose={() => setReopening(null)}
          onReopened={() => {
            showToast(`${reopening.name} reopened`, "good");
            setReopening(null);
            periods.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

function GenerateYearModal({ onClose, onCreated }: { onClose: () => void; onCreated: (year: number) => void }) {
  const [fiscalYear, setFiscalYear] = useState(String(Number(todayInLagos().slice(0, 4))));
  const [startMonth, setStartMonth] = useState("1");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await accountingPeriodsApi.generate({ fiscal_year: Number(fiscalYear), start_month: Number(startMonth) });
      onCreated(Number(fiscalYear));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Set up a fiscal year" onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Creates the year&apos;s twelve monthly periods, all open. A year can&apos;t overlap one already set up.
        </p>
        <div>
          <Label htmlFor="fiscal-year">Fiscal year</Label>
          <Input
            id="fiscal-year"
            type="number"
            min={2000}
            max={2200}
            value={fiscalYear}
            onChange={(event) => setFiscalYear(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="fiscal-year-start">First month</Label>
          <select
            id="fiscal-year-start"
            className="h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink"
            value={startMonth}
            onChange={(event) => setStartMonth(event.target.value)}
          >
            {MONTHS.map((month, index) => (
              <option key={month} value={index + 1}>
                {month}
              </option>
            ))}
          </select>
        </div>
        {error ? <ErrorState message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !fiscalYear}>
            {saving ? "Setting up…" : "Set up year"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ReopenPeriodModal({
  period,
  onClose,
  onReopened,
}: {
  period: AccountingPeriod;
  onClose: () => void;
  onReopened: () => void;
}) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tooShort = reason.trim().length < 5;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (tooShort) return;
    setSaving(true);
    setError(null);
    try {
      await accountingPeriodsApi.reopen(period.id, { reason: reason.trim() });
      onReopened();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Reopen ${period.name}`} onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Postings dated {formatDate(period.start_date)} to {formatDate(period.end_date)} will be accepted again. The
          reason is kept with the period.
        </p>
        <div>
          <Label htmlFor="reopen-reason">Reason</Label>
          <Textarea
            id="reopen-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
          {reason && tooShort ? (
            <p className="mt-1 text-[12px] text-ink-soft">Give at least 5 characters.</p>
          ) : null}
        </div>
        {error ? <ErrorState message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || tooShort}>
            {saving ? "Reopening…" : "Reopen period"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
