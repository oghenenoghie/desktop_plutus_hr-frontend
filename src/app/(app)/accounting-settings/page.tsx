"use client";

import { useState } from "react";

import { AccountNumberRangesCard } from "@/components/accounting/account-number-ranges-card";
import { AccountingCategoriesCard } from "@/components/accounting/accounting-categories-card";
import { ChartTemplateCard } from "@/components/accounting/chart-template-card";
import { AccountingPeriodsCard } from "@/components/accounting-periods-card";
import { PageHeader } from "@/components/layout/page-header";
import { FiscalYearCloseCard } from "@/components/fiscal-year-close-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingSettingsApi, chartAccountsApi, postingAccountMappingsApi } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { formatDate, formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { todayInLagos } from "@/lib/inventory";
import type { AccountingSettings, AccountingSettingsUpdateBody, ChartAccount, PostingAccountMapping } from "@/lib/types";

function errorText(err: unknown): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.";
}

// Changing what the ledger accepts is a financial-control decision: the API
// lets admin and accountant change these, and the other accounting roles
// read them.
const CHANGERS = ["admin", "accountant"];

export default function AccountingSettingsPage() {
  const { user } = useAuth();
  const canChange = user?.role !== undefined && CHANGERS.includes(user.role);
  const settings = useApiResource(() => accountingSettingsApi.get());

  return (
    <div>
      <PageHeader
        title="Accounting Settings"
        subtitle="The accounting lock date, accounting periods, account numbering and what the ledger posts automatically"
      />
      {settings.loading && !settings.data ? <LoadingState /> : null}
      {settings.error ? <ErrorState message={settings.error} /> : null}
      {settings.data ? (
        <div className="flex flex-col gap-6">
          <LockDateCard settings={settings.data} canChange={canChange} onSaved={settings.reload} />
          <AccountingPeriodsCard canChange={canChange} />
          <RemittanceCard settings={settings.data} canChange={canChange} onSaved={settings.reload} />
          <FiscalYearCloseCard canChange={canChange} />
          <PostingMappingsCard canChange={canChange} />
          <AccountNumberRangesCard canChange={canChange} />
          <AccountingCategoriesCard canChange={canChange} />
          <ChartTemplateCard />

          {settings.data.updated_at ? (
            <p className="text-[12px] text-ink-soft">Last changed {formatDateTime(settings.data.updated_at)}.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PostingMappingsCard({ canChange }: { canChange: boolean }) {
  const mappings = useApiResource(() => postingAccountMappingsApi.list());
  const accounts = useApiResource(() => chartAccountsApi.list());
  const { showToast } = useToast();

  return (
    <Card>
      <CardHeader
        title="Posting account mappings"
        subtitle="Choose which active chart accounts receive standard accounting postings. Changes affect future postings only; existing journal lines are not rewritten."
      />
      {mappings.loading && !mappings.data ? <LoadingState /> : null}
      {mappings.error ? <ErrorState message={mappings.error} /> : null}
      {accounts.error ? <ErrorState message={accounts.error} /> : null}
      {mappings.data && accounts.data ? (
        <div className="divide-y divide-line">
          {mappings.data.map((mapping) => (
            <PostingMappingRow
              key={mapping.role}
              mapping={mapping}
              accounts={accounts.data ?? []}
              canChange={canChange}
              onSaved={() => {
                mappings.reload();
                showToast("Posting account mapping saved.", "good");
              }}
              onError={(message) => showToast(message, "bad")}
            />
          ))}
        </div>
      ) : null}
      {!canChange ? (
        <p className="mt-3 text-[13px] text-ink-soft">Only an admin or accountant can change posting mappings.</p>
      ) : null}
    </Card>
  );
}

function PostingMappingRow({
  mapping,
  accounts,
  canChange,
  onSaved,
  onError,
}: {
  mapping: PostingAccountMapping;
  accounts: ChartAccount[];
  canChange: boolean;
  onSaved: () => void;
  onError: (message: string) => void;
}) {
  const [accountId, setAccountId] = useState(mapping.chart_account_id);
  const [saving, setSaving] = useState(false);
  const eligible = accounts.filter(
    (account) => account.is_active && account.is_posting && account.type === mapping.account_type,
  );

  async function save() {
    setSaving(true);
    try {
      await postingAccountMappingsApi.update(mapping.role, { chart_account_id: accountId });
      onSaved();
    } catch (err) {
      onError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-2 py-3 sm:grid-cols-[minmax(180px,1fr)_minmax(240px,2fr)_auto] sm:items-center">
      <div>
        <p className="text-sm font-medium text-ink">{mapping.role.replaceAll("_", " ")}</p>
        <p className="text-xs text-ink-soft">{mapping.account_type} · {mapping.account_code}</p>
      </div>
      <select
        aria-label={`Account for ${mapping.role}`}
        className="h-10 w-full rounded-md border border-line bg-surface px-3 text-sm text-ink"
        value={accountId}
        disabled={!canChange || saving}
        onChange={(event) => setAccountId(event.target.value)}
      >
        {eligible.map((account) => (
          <option key={account.id} value={account.id}>
            {account.account_number} · {account.name}
          </option>
        ))}
      </select>
      {canChange ? (
        <Button size="sm" onClick={save} disabled={saving || accountId === mapping.chart_account_id}>
          {saving ? "Saving…" : "Save"}
        </Button>
      ) : (
        <span className="text-xs text-ink-soft">{mapping.account_name}</span>
      )}
    </div>
  );
}

function useSave(onSaved: () => void) {
  const { showToast } = useToast();
  return async (body: AccountingSettingsUpdateBody, message: string) => {
    try {
      await accountingSettingsApi.update(body);
      showToast(message, "good");
      onSaved();
    } catch (err) {
      showToast(errorText(err), "bad");
    }
  };
}

// D13: an interim period control. Nothing can be posted on or before the
// lock date: journals of every kind, and inventory documents.
function LockDateCard({
  settings,
  canChange,
  onSaved,
}: {
  settings: AccountingSettings;
  canChange: boolean;
  onSaved: () => void;
}) {
  const save = useSave(onSaved);
  const [lockDate, setLockDate] = useState(settings.lock_date ?? "");
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!lockDate) return;
    setSaving(true);
    await save({ lock_date: lockDate }, `Books locked up to ${formatDate(lockDate)}`);
    setSaving(false);
  }

  return (
    <Card>
      <CardHeader
        title="Lock date"
        subtitle="Close a period once it has been reported: nothing can then be posted on or before this date — no journals, bills, invoices, payroll or inventory documents."
        action={
          <Badge tone={settings.lock_date ? "good" : "neutral"}>
            {settings.lock_date ? `Locked to ${formatDate(settings.lock_date)}` : "Nothing locked"}
          </Badge>
        }
      />
      {canChange ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-64">
            <Label htmlFor="lock-date">Lock the books up to</Label>
            <Input
              id="lock-date"
              type="date"
              value={lockDate}
              max={todayInLagos()}
              onChange={(event) => setLockDate(event.target.value)}
              required
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving || !lockDate || lockDate === settings.lock_date}>
              {saving ? "Saving…" : "Save lock date"}
            </Button>
            {settings.lock_date ? (
              <ConfirmActionButton
                label="Remove lock"
                confirmTitle="Remove the lock date?"
                confirmMessage="Every period becomes open to postings again, including periods already reported."
                confirmLabel="Remove lock"
                action={async () => {
                  await save({ lock_date: null }, "Lock date removed");
                  setLockDate("");
                }}
              />
            ) : null}
          </div>
        </form>
      ) : (
        <p className="text-[13px] text-ink-soft">Only an admin or an accountant can change the lock date.</p>
      )}
    </Card>
  );
}

function RemittanceCard({
  settings,
  canChange,
  onSaved,
}: {
  settings: AccountingSettings;
  canChange: boolean;
  onSaved: () => void;
}) {
  const save = useSave(onSaved);
  return (
    <Card>
      <CardHeader
        title="Statutory remittances"
        subtitle="When on, marking a statutory liability as remitted also posts it: Dr the scheme's payable, Cr cash. Remittances recorded before it was switched on are never back-posted."
        action={
          <Badge tone={settings.post_statutory_remittances ? "good" : "neutral"}>
            {settings.post_statutory_remittances ? "Posting" : "Not posting"}
          </Badge>
        }
      />
      {canChange ? (
        settings.post_statutory_remittances ? (
          <ConfirmActionButton
            label="Stop posting remittances"
            confirmTitle="Stop posting remittances?"
            confirmMessage="Remittances recorded from now on won't reach the ledger; record their journals by hand."
            confirmLabel="Stop"
            action={() => save({ post_statutory_remittances: false }, "Remittances no longer post")}
          />
        ) : (
          <ConfirmActionButton
            label="Post remittances"
            tone="primary"
            confirmTitle="Post statutory remittances?"
            confirmMessage="The default chart of accounts is added if it's missing, and each remittance recorded from now on posts its journal."
            confirmLabel="Start posting"
            action={() => save({ post_statutory_remittances: true }, "Remittances now post to the ledger")}
          />
        )
      ) : null}
    </Card>
  );
}
