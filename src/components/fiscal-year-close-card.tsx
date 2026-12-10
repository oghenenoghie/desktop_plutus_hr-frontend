"use client";

import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingPeriodsApi, fiscalYearsApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { todayInLagos } from "@/lib/inventory";

function errorText(err: unknown): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.";
}

// Year-end close (audit Phase 15): once every period of a fiscal year is
// closed, one closing journal moves the year's revenue and expenses to
// retained earnings. Reopening reverses that journal; the periods stay closed.
export function FiscalYearCloseCard({ canChange }: { canChange: boolean }) {
  // Usually last year's books are the ones being closed; default to it only
  // when periods exist so a fresh organisation doesn't fire a 404 on load.
  const defaultYear = Number(todayInLagos().slice(0, 4)) - 1;
  const periods = useApiResource(() => accountingPeriodsApi.list());
  const autoYear = useMemo(() => {
    const years = Array.from(new Set((periods.data ?? []).map((p) => p.fiscal_year))).sort((a, b) => a - b);
    if (years.length === 0) return "";
    return String(years.includes(defaultYear) ? defaultYear : years[years.length - 1]);
  }, [periods.data, defaultYear]);
  const [userYearInput, setUserYearInput] = useState<string | null>(null);
  const yearInput = userYearInput ?? autoYear;
  const year = Number(yearInput);
  const valid = yearInput.trim() !== "" && Number.isInteger(year) && year >= 2000 && year <= 2200;
  const status = useApiResource(
    () => (valid ? fiscalYearsApi.status(year) : Promise.resolve(null)),
    [year, valid],
  );
  const { showToast } = useToast();
  const [reopening, setReopening] = useState(false);

  async function close() {
    try {
      const result = await fiscalYearsApi.close(year);
      const moved =
        result.profit_minor >= 0
          ? `a profit of ${formatMoney(result.profit_minor)}`
          : `a loss of ${formatMoney(-result.profit_minor)}`;
      showToast(`Fiscal year ${year} closed: ${moved} moved to retained earnings`, "good");
      status.reload();
    } catch (err) {
      showToast(errorText(err), "bad");
      // A period may have been closed or reopened meanwhile.
      status.reload();
    }
  }

  const data = status.data;
  const openPeriods = data ? data.period_count - data.closed_period_count : 0;
  return (
    <Card>
      <CardHeader
        title="Year-end close"
        subtitle="Closing a fiscal year posts one closing journal, dated its last day, that moves the year's revenue and expenses to retained earnings. Every period of the year must be closed first. The year's profit and loss report is unchanged."
        action={
          data ? (
            <Badge tone={data.closed ? "good" : "neutral"}>{data.closed ? "Closed" : "Open"}</Badge>
          ) : null
        }
      />
      <div className="flex flex-col gap-3">
        <div className="sm:w-40">
          <Label htmlFor="year-end-fiscal-year">Fiscal year</Label>
          <Input
            id="year-end-fiscal-year"
            type="number"
            min={2000}
            max={2200}
            placeholder={String(defaultYear)}
            value={yearInput}
            onChange={(event) => setUserYearInput(event.target.value)}
          />
        </div>
        {!valid && !periods.loading ? (
          <p className="text-[13px] text-ink-soft">
            Set up a fiscal year above, or enter a fiscal year to inspect its close status.
          </p>
        ) : null}
        {status.loading && !data ? <LoadingState /> : null}
        {status.error ? <p className="text-[13px] text-ink-soft">{status.error}</p> : null}
        {data && !status.error ? (
          <>
            <p className="text-[13px] text-ink">
              {formatDate(data.start_date)} – {formatDate(data.end_date)} · {data.closed_period_count} of{" "}
              {data.period_count} periods closed
              {data.closing_journal_id ? " · closing journal posted" : ""}
            </p>
            {canChange ? (
              <div className="flex flex-wrap items-center gap-2">
                {data.closed ? (
                  <Button size="sm" variant="secondary" onClick={() => setReopening(true)}>
                    Reopen fiscal year
                  </Button>
                ) : (
                  <>
                    <ConfirmActionButton
                      label="Close fiscal year"
                      tone="primary"
                      confirmTitle={`Close fiscal year ${year}?`}
                      confirmMessage="The closing journal moves every revenue and expense balance for the year to retained earnings. None of the year's periods can be reopened until the year itself is reopened."
                      confirmLabel="Close year"
                      action={close}
                    />
                    {openPeriods > 0 ? (
                      <p className="text-[13px] text-ink-soft">
                        Every period of the year must be closed first: {openPeriods} still open.
                      </p>
                    ) : null}
                  </>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-ink-soft">Only an admin or an accountant can close or reopen a fiscal year.</p>
            )}
          </>
        ) : null}
      </div>

      {reopening ? (
        <ReopenYearModal
          year={year}
          onClose={() => setReopening(false)}
          onReopened={() => {
            setReopening(false);
            showToast(`Fiscal year ${year} reopened`, "good");
            status.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

function ReopenYearModal({
  year,
  onClose,
  onReopened,
}: {
  year: number;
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
      await fiscalYearsApi.reopen(year, { reason: reason.trim() });
      onReopened();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Reopen fiscal year ${year}`} onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          The closing journal is reversed and the year&apos;s profit returns to the profit and loss reserve. Its
          periods stay closed: to post an adjustment, reopen the period it belongs to, then close that period and the
          year again.
        </p>
        <div>
          <Label htmlFor="reopen-year-reason">Reason</Label>
          <Textarea
            id="reopen-year-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
          {reason && tooShort ? <p className="mt-1 text-[12px] text-ink-soft">Give at least 5 characters.</p> : null}
        </div>
        {error ? <ErrorState message={error} /> : null}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || tooShort}>
            {saving ? "Reopening…" : "Reopen year"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
