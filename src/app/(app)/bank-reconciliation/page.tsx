"use client";

import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { PayrollReconciliationTab } from "@/components/payroll-reconciliation-tab";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { accountLabel } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import { chartAccountsApi, companyBankAccountsApi, ledgerReconciliationApi } from "@/lib/api/endpoints";
import { currencyLabel, formatDate, formatMoney, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type {
  BankStatementLine,
  BankReconciliationAdjustment,
  ChartAccount,
  CompanyBankAccount,
  LedgerEntry,
  LedgerReconciliationLedgerEntry,
  LedgerStatementLine,
  LedgerStatementLineImport,
} from "@/lib/types";

export default function BankReconciliationPage() {
  return (
    <div>
      <PageHeader
        title="Bank Reconciliation"
        subtitle="Match the org's bank statement against General Ledger cash activity"
      />
      <Tabs
        tabs={[
          { id: "by-bank-account", label: "By Bank Account", content: <ByBankAccountTab /> },
          { id: "by-ledger-account", label: "By Ledger Account", content: <ByLedgerAccountTab /> },
          { id: "payroll", label: "Payroll", content: <PayrollReconciliationTab /> },
        ]}
      />
    </div>
  );
}

function ByBankAccountTab() {
  const bankAccounts = useApiResource(() => companyBankAccountsApi.list());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creatingAccount, setCreatingAccount] = useState(false);

  const selectedAccount =
    (bankAccounts.data ?? []).find((account) => account.id === selectedId) ??
    (bankAccounts.data ?? [])[0] ??
    null;

  return (
    <div>
      <div className="mb-6 flex justify-end">
        <Button onClick={() => setCreatingAccount(true)}>New Bank Account</Button>
      </div>

      <Card className="mb-6">
        {bankAccounts.loading ? <LoadingState /> : null}
        {bankAccounts.error ? <ErrorState message={bankAccounts.error} /> : null}
        {bankAccounts.data && bankAccounts.data.length === 0 ? (
          <EmptyState label="No bank accounts yet." />
        ) : null}
        {bankAccounts.data && bankAccounts.data.length > 0 ? (
          <div>
            <Label htmlFor="bankAccount">Bank Account</Label>
            <Select
              id="bankAccount"
              value={selectedAccount?.id ?? ""}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {bankAccounts.data.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.bank_name} — {account.account_number} ({account.account_name})
                </option>
              ))}
            </Select>
          </div>
        ) : null}
      </Card>

      {selectedAccount ? <ReconciliationView bankAccount={selectedAccount} /> : null}

      {creatingAccount ? (
        <NewBankAccountModal
          onClose={() => setCreatingAccount(false)}
          onCreated={(account) => {
            setCreatingAccount(false);
            setSelectedId(account.id);
            bankAccounts.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function ReconciliationView({ bankAccount }: { bankAccount: CompanyBankAccount }) {
  const summary = useApiResource(
    () => companyBankAccountsApi.reconciliation(bankAccount.id),
    [bankAccount.id],
  );
  const sessions = useApiResource(
    () => companyBankAccountsApi.reconciliationSessions(bankAccount.id),
    [bankAccount.id],
  );
  const [addingLine, setAddingLine] = useState(false);
  const [importingStatement, setImportingStatement] = useState(false);
  const [matching, setMatching] = useState<BankStatementLine | null>(null);
  const [allocating, setAllocating] = useState<BankStatementLine | null>(null);
  const [sessionStart, setSessionStart] = useState("");
  const [sessionEnd, setSessionEnd] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [closingBalance, setClosingBalance] = useState("");
  const [localSession, setLocalSession] = useState<{ id: string; status: "open" | "completed" } | null>(null);
  const activeSession = localSession ?? sessions.data?.find((item) => item.status === "open") ?? sessions.data?.[0] ?? null;
  const adjustments = useApiResource(
    () => activeSession
      ? companyBankAccountsApi.reconciliationAdjustments(bankAccount.id, activeSession.id)
      : Promise.resolve([]),
    [bankAccount.id, activeSession?.id],
  );
  const [adjustmentDate, setAdjustmentDate] = useState("");
  const [adjustmentAmount, setAdjustmentAmount] = useState("");
  const [offsetAccountCode, setOffsetAccountCode] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustmentSubmitting, setAdjustmentSubmitting] = useState(false);
  const [selectedAdjustment, setSelectedAdjustment] = useState<BankReconciliationAdjustment | null>(null);
  const [reversalDate, setReversalDate] = useState("");
  const [reversalReason, setReversalReason] = useState("");
  const [sessionSubmitting, setSessionSubmitting] = useState(false);

  const { showToast } = useToast();


  async function createSession() {
    setSessionSubmitting(true);
    try {
      const session = await companyBankAccountsApi.createReconciliationSession(bankAccount.id, {
        statement_start_date: sessionStart,
        statement_end_date: sessionEnd,
        opening_balance_minor: toMinorUnits(openingBalance),
        closing_balance_minor: toMinorUnits(closingBalance),
      });
      setLocalSession({ id: session.id, status: session.status });
      sessions.reload();
      showToast("Reconciliation period created. Match all statement lines before completing it.", "good");
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Could not create reconciliation period.", "bad");
    } finally {
      setSessionSubmitting(false);
    }
  }

  async function completeSession() {
    if (!activeSession) return;
    setSessionSubmitting(true);
    try {
      const session = await companyBankAccountsApi.completeReconciliationSession(bankAccount.id, activeSession.id);
      setLocalSession({ id: session.id, status: session.status });
      sessions.reload();
      showToast("Reconciliation completed and locked.", "good");
      summary.reload();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Could not complete reconciliation.", "bad");
    } finally {
      setSessionSubmitting(false);
    }
  }


  async function createAdjustment() {
    if (!activeSession || activeSession.status !== "open") return;
    setAdjustmentSubmitting(true);
    try {
      await companyBankAccountsApi.createReconciliationAdjustment(bankAccount.id, activeSession.id, {
        statement_date: adjustmentDate,
        amount_minor: toMinorUnits(adjustmentAmount),
        offset_account_code: offsetAccountCode.trim(),
        reason: adjustmentReason.trim(),
      });
      setAdjustmentAmount("");
      setAdjustmentReason("");
      adjustments.reload();
      summary.reload();
      showToast("Adjustment journal posted and matched to the statement.", "good");
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Adjustment could not be posted.", "bad");
    } finally {
      setAdjustmentSubmitting(false);
    }
  }

  async function reverseAdjustment() {
    if (!activeSession || activeSession.status !== "open" || !selectedAdjustment) return;
    setAdjustmentSubmitting(true);
    try {
      await companyBankAccountsApi.reverseReconciliationAdjustment(
        bankAccount.id,
        activeSession.id,
        selectedAdjustment.id,
        { reversal_date: reversalDate, reason: reversalReason.trim() },
      );
      setSelectedAdjustment(null);
      setReversalReason("");
      adjustments.reload();
      summary.reload();
      showToast("Adjustment reversed with a correcting journal.", "good");
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Adjustment reversal failed.", "bad");
    } finally {
      setAdjustmentSubmitting(false);
    }
  }

  async function exportReport() {
    try {
      await companyBankAccountsApi.exportReconciliation(bankAccount.id);
      showToast("Reconciliation report downloaded.", "good");
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Report export failed.", "bad");
    }
  }

  async function importStatementFile(file: File) {
    setImportingStatement(true);
    try {
      const result = await companyBankAccountsApi.importStatementFile(bankAccount.id, file);
      showToast(
        `Imported ${result.imported} statement lines; skipped ${result.duplicates} duplicates.`,
        "good",
      );
      summary.reload();
    } catch (error) {
      showToast(
        error instanceof ApiError ? String(error.detail ?? error.message) : "Statement import failed.",
        "bad",
      );
    } finally {
      setImportingStatement(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap justify-end gap-3">
        <label className={`inline-flex cursor-pointer items-center rounded-md border border-border px-3 py-2 text-sm font-semibold text-ink hover:bg-surface-muted ${importingStatement ? "pointer-events-none opacity-60" : ""}`}>
          {importingStatement ? "Importing…" : "Import Statement (CSV / Excel)"}
          <input
            type="file"
            accept=".csv,.xlsx,.xlsm"
            className="sr-only"
            disabled={importingStatement}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importStatementFile(file);
              event.target.value = "";
            }}
          />
        </label>
        <Button variant="secondary" onClick={exportReport}>
          Export Reconciliation CSV
        </Button>
      </div>

      <Card className="mb-6">
        <CardHeader title="Statement Period Control" />
        <p className="mb-4 text-sm text-ink-soft">Set the statement period and balances. Completion is permitted only when every statement line is matched and opening balance plus statement movements equals the closing balance. A completed period is locked against edits and imports.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div><Label htmlFor="reconStart">Statement Start</Label><Input id="reconStart" type="date" value={sessionStart} onChange={(event) => setSessionStart(event.target.value)} disabled={!!activeSession} /></div>
          <div><Label htmlFor="reconEnd">Statement End</Label><Input id="reconEnd" type="date" value={sessionEnd} onChange={(event) => setSessionEnd(event.target.value)} disabled={!!activeSession} /></div>
          <div><Label htmlFor="reconOpening">Opening Balance</Label><Input id="reconOpening" type="number" step="0.01" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} disabled={!!activeSession} /></div>
          <div><Label htmlFor="reconClosing">Closing Balance</Label><Input id="reconClosing" type="number" step="0.01" value={closingBalance} onChange={(event) => setClosingBalance(event.target.value)} disabled={!!activeSession} /></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">{activeSession ? (activeSession.status === "completed" ? "This reconciliation is completed and locked." : "Period created. Complete it after all lines are matched.") : "No reconciliation period created for this session."}</p>
          {(!activeSession || activeSession.status === "completed") ? <Button disabled={sessionSubmitting || !sessionStart || !sessionEnd || !openingBalance || !closingBalance} onClick={createSession}>{sessionSubmitting ? "Creating…" : "Create Statement Period"}</Button> : activeSession.status === "open" ? <Button disabled={sessionSubmitting} onClick={completeSession}>{sessionSubmitting ? "Completing…" : "Complete & Lock"}</Button> : null}
        </div>
      </Card>

      {activeSession ? (
        <Card className="mb-6">
          <CardHeader title="Audited Bank Adjustments" />
          <p className="mb-4 text-sm text-ink-soft">Adjustments post a balanced journal to the bank ledger and are matched automatically. Reversals create a separate correcting journal; original entries are never deleted.</p>
          {activeSession.status === "open" ? (
            <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div><Label htmlFor="adjustmentDate">Adjustment Date</Label><Input id="adjustmentDate" type="date" value={adjustmentDate} onChange={(event) => setAdjustmentDate(event.target.value)} /></div>
              <div><Label htmlFor="adjustmentAmount">Signed Amount</Label><Input id="adjustmentAmount" type="number" step="0.01" value={adjustmentAmount} onChange={(event) => setAdjustmentAmount(event.target.value)} placeholder="Positive in, negative out" /></div>
              <div><Label htmlFor="offsetAccount">Offset Account Code</Label><Input id="offsetAccount" value={offsetAccountCode} onChange={(event) => setOffsetAccountCode(event.target.value)} placeholder="e.g. bank_charges" /></div>
              <div><Label htmlFor="adjustmentReason">Reason</Label><Input id="adjustmentReason" value={adjustmentReason} onChange={(event) => setAdjustmentReason(event.target.value)} placeholder="Explain the bank adjustment" /></div>
              <div className="sm:col-span-2 lg:col-span-4 flex justify-end"><Button disabled={adjustmentSubmitting || !adjustmentDate || !adjustmentAmount || !offsetAccountCode.trim() || !adjustmentReason.trim()} onClick={createAdjustment}>{adjustmentSubmitting ? "Posting…" : "Post Adjustment"}</Button></div>
            </div>
          ) : null}
          {adjustments.loading ? <LoadingState /> : null}
          {adjustments.error ? <ErrorState message={adjustments.error} /> : null}
          {adjustments.data && adjustments.data.length === 0 ? <EmptyState label="No adjustments recorded for this statement period." /> : null}
          {adjustments.data && adjustments.data.length > 0 ? (
            <Table>
              <Thead><tr><Th>Date</Th><Th>Reason</Th><Th>Offset Account</Th><Th align="right">Amount</Th><Th align="right">Status / Action</Th></tr></Thead>
              <tbody>
                {adjustments.data.map((adjustment) => (
                  <tr key={adjustment.id}>
                    <Td>{formatDate(adjustment.statement_date)}</Td>
                    <Td>{adjustment.reason}</Td>
                    <Td>{adjustment.offset_account_code}</Td>
                    <Td align="right">{formatMoney(adjustment.amount_minor)}</Td>
                    <Td align="right">{adjustment.reversed ? <span className="text-ink-soft">Reversed</span> : activeSession.status === "open" ? <Button size="sm" variant="secondary" onClick={() => { setSelectedAdjustment(adjustment); setReversalDate(adjustment.statement_date); }}>Reverse</Button> : <span className="text-ink-soft">Locked</span>}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : null}
          {selectedAdjustment && activeSession.status === "open" ? (
            <div className="mt-4 grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-3">
              <div><Label htmlFor="reversalDate">Reversal Date</Label><Input id="reversalDate" type="date" value={reversalDate} onChange={(event) => setReversalDate(event.target.value)} /></div>
              <div><Label htmlFor="reversalReason">Reversal Reason</Label><Input id="reversalReason" value={reversalReason} onChange={(event) => setReversalReason(event.target.value)} /></div>
              <div className="flex items-end justify-end gap-2"><Button variant="secondary" onClick={() => setSelectedAdjustment(null)}>Cancel</Button><Button disabled={adjustmentSubmitting || !reversalDate || !reversalReason.trim()} onClick={reverseAdjustment}>{adjustmentSubmitting ? "Reversing…" : "Confirm Reversal"}</Button></div>
            </div>
          ) : null}
        </Card>
      ) : null}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatTile
          label="Bank Balance"
          value={summary.data ? formatMoney(summary.data.bank_balance_minor) : "—"}
        />
        <StatTile
          label="Ledger Balance"
          value={summary.data ? formatMoney(summary.data.ledger_balance_minor) : "—"}
        />
        <StatTile
          label="Difference"
          value={summary.data ? formatMoney(summary.data.difference_minor) : "—"}
          tone={summary.data && summary.data.difference_minor !== 0 ? "warn" : "good"}
        />
      </div>

      {summary.loading ? <LoadingState /> : null}
      {summary.error ? <ErrorState message={summary.error} /> : null}

      {summary.data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Unmatched Statement Lines"
              action={<Button onClick={() => setAddingLine(true)}>Add Statement Line</Button>}
            />
            {summary.data.unmatched_statement_lines.length === 0 ? (
              <EmptyState label="Nothing outstanding — every statement line is matched." />
            ) : (
              <Table>
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Description</Th>
                    <Th align="right">Amount</Th>
                    <Th align="right">Actions</Th>
                  </tr>
                </Thead>
                <tbody>
                  {summary.data.unmatched_statement_lines.map((line) => (
                    <tr key={line.id}>
                      <Td>{formatDate(line.statement_date)}</Td>
                      <Td>{line.description}</Td>
                      <Td align="right">{formatMoney(line.amount_minor)}</Td>
                      <Td align="right">
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" onClick={() => setMatching(line)}>Match One</Button>
                          <Button onClick={() => setAllocating(line)}>Split Match</Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>

          <Card>
            <CardHeader title="Unmatched Ledger Entries" />
            {summary.data.unmatched_ledger_entries.length === 0 ? (
              <EmptyState label="Nothing outstanding — every ledger entry is matched." />
            ) : (
              <Table>
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Description</Th>
                    <Th align="right">Debit</Th>
                    <Th align="right">Credit</Th>
                  </tr>
                </Thead>
                <tbody>
                  {summary.data.unmatched_ledger_entries.map((entry) => (
                    <tr key={entry.id}>
                      <Td>{formatDate(entry.created_at)}</Td>
                      <Td>{entry.description ?? "—"}</Td>
                      <Td align="right">{entry.debit_minor ? formatMoney(entry.debit_minor) : "—"}</Td>
                      <Td align="right">
                        {entry.credit_minor ? formatMoney(entry.credit_minor) : "—"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      ) : null}

      {addingLine ? (
        <NewStatementLineModal
          bankAccount={bankAccount}
          onClose={() => setAddingLine(false)}
          onCreated={() => {
            setAddingLine(false);
            summary.reload();
          }}
        />
      ) : null}

      {matching ? (
        <MatchModal
          bankAccount={bankAccount}
          line={matching}
          candidates={summary.data?.unmatched_ledger_entries ?? []}
          onClose={() => setMatching(null)}
          onMatched={() => { setMatching(null); summary.reload(); }}
        />
      ) : null}
      {allocating ? (
        <SplitAllocationModal
          bankAccount={bankAccount}
          line={allocating}
          candidates={summary.data?.unmatched_ledger_entries ?? []}
          onClose={() => setAllocating(null)}
          onAllocated={() => { setAllocating(null); summary.reload(); }}
        />
      ) : null}
    </div>
  );
}

function StatTile({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "good" | "warn" | "neutral";
}) {
  const toneClass =
    tone === "good" ? "text-good" : tone === "warn" ? "text-warn" : "text-ink";
  return (
    <Card padding="compact">
      <div className="text-[11px] font-bold uppercase tracking-[0.03em] text-ink-soft">
        {label}
      </div>
      <div className={`mt-1 text-[20px] font-extrabold ${toneClass}`}>{value}</div>
    </Card>
  );
}

function NewBankAccountModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (account: CompanyBankAccount) => void;
}) {
  const accounts = useApiResource(() => chartAccountsApi.list());
  const { showToast } = useToast();
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [chartAccountCode, setChartAccountCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const assetAccounts = (accounts.data ?? []).filter(
    (account: ChartAccount) => account.type === "asset" && account.is_active,
  );

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const created = await companyBankAccountsApi.create({
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        chart_account_code: chartAccountCode,
      });
      onCreated(created);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Bank Account" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="bankName">Bank Name</Label>
          <Input id="bankName" value={bankName} onChange={(event) => setBankName(event.target.value)} required />
        </div>
        <div>
          <Label htmlFor="accountNumber">Account Number</Label>
          <Input
            id="accountNumber"
            value={accountNumber}
            onChange={(event) => setAccountNumber(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="accountName">Account Name</Label>
          <Input
            id="accountName"
            value={accountName}
            onChange={(event) => setAccountName(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="chartAccount">Ledger Account</Label>
          <Select
            id="chartAccount"
            value={chartAccountCode}
            onChange={(event) => setChartAccountCode(event.target.value)}
            required
          >
            <option value="">Select account</option>
            {assetAccounts.map((account) => (
              <option key={account.id} value={account.code}>
                {accountLabel(account)}
              </option>
            ))}
          </Select>
        </div>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create Account"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function NewStatementLineModal({
  bankAccount,
  onClose,
  onCreated,
}: {
  bankAccount: CompanyBankAccount;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { showToast } = useToast();
  const [statementDate, setStatementDate] = useState("");
  const [description, setDescription] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const minor = toMinorUnits(amount);
      await companyBankAccountsApi.addStatementLine(bankAccount.id, {
        statement_date: statementDate,
        description,
        amount_minor: direction === "in" ? minor : -minor,
      });
      onCreated();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Statement Line" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="statementDate">Statement Date</Label>
          <Input
            id="statementDate"
            type="date"
            value={statementDate}
            onChange={(event) => setStatementDate(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="description">Description</Label>
          <Input
            id="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. Customer deposit"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="direction">Direction</Label>
            <Select
              id="direction"
              value={direction}
              onChange={(event) => setDirection(event.target.value as "in" | "out")}
            >
              <option value="in">Money In</option>
              <option value="out">Money Out</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="amount">Amount ({currencyLabel()})</Label>
            <Input id="amount" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required />
          </div>
        </div>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Adding…" : "Add Line"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function MatchModal({
  bankAccount,
  line,
  candidates,
  onClose,
  onMatched,
}: {
  bankAccount: CompanyBankAccount;
  line: BankStatementLine;
  candidates: LedgerEntry[];
  onClose: () => void;
  onMatched: () => void;
}) {
  const { showToast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const signedAmount = (entry: LedgerEntry) => entry.debit_minor - entry.credit_minor;
  const eligible = candidates.filter((entry) => {
    const amount = signedAmount(entry);
    return amount !== 0 && Math.sign(amount) === Math.sign(line.amount_minor);
  });
  const selected = eligible.filter((entry) => selectedIds.includes(entry.id));
  const selectedTotal = selected.reduce((total, entry) => total + signedAmount(entry), 0);
  const exactTotal = selected.length > 0 && selectedTotal === line.amount_minor;

  function toggle(entryId: string) {
    setSelectedIds((current) =>
      current.includes(entryId)
        ? current.filter((id) => id !== entryId)
        : [...current, entryId],
    );
  }

  async function allocate() {
    if (!exactTotal) return;
    setSubmitting(true);
    try {
      await companyBankAccountsApi.allocateStatementLine(bankAccount.id, line.id, {
        allocations: selected.map((entry) => ({
          ledger_entry_id: entry.id,
          allocated_minor: signedAmount(entry),
        })),
      });
      onMatched();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Allocation failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Match "${line.description}"`} onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <div className="rounded-panel border border-border bg-surface-muted p-3 text-[13px]">
          <div className="flex justify-between gap-3">
            <span className="text-ink-soft">Statement amount</span>
            <strong>{formatMoney(line.amount_minor)}</strong>
          </div>
          <div className="mt-2 flex justify-between gap-3">
            <span className="text-ink-soft">Selected allocation</span>
            <strong>{formatMoney(selectedTotal)}</strong>
          </div>
          <p className={`mt-2 text-xs ${exactTotal ? "text-good" : "text-ink-soft"}`}>
            {exactTotal
              ? "The selected entries exactly reconcile this statement line."
              : "Select one or more ledger entries until the total equals the statement amount."}
          </p>
        </div>
        {eligible.length === 0 ? (
          <EmptyState label="No unmatched ledger entries with the same transaction direction are available." />
        ) : (
          <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
            {eligible.map((entry) => (
              <label
                key={entry.id}
                className="flex cursor-pointer items-center gap-3 rounded-panel border border-border px-3 py-2.5 text-[13px] hover:bg-bg"
              >
                <input
                  type="checkbox"
                  checked={selectedIds.includes(entry.id)}
                  onChange={() => toggle(entry.id)}
                  disabled={submitting}
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{entry.description ?? "—"}</span>
                  <span className="block text-[11px] text-ink-soft">{formatDate(entry.created_at)}</span>
                </span>
                <span className="font-bold">{formatMoney(signedAmount(entry))}</span>
              </label>
            ))}
          </div>
        )}
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" onClick={allocate} disabled={!exactTotal || submitting}>
            {submitting ? "Allocating…" : "Confirm Allocation"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function ByLedgerAccountTab() {
  const accounts = useApiResource(() => chartAccountsApi.list());
  const { showToast } = useToast();
  const [accountCode, setAccountCode] = useState("");
  const status = useApiResource(
    () => (accountCode ? ledgerReconciliationApi.status(accountCode) : Promise.resolve(null)),
    [accountCode],
  );
  const [addingLine, setAddingLine] = useState(false);
  const [matching, setMatching] = useState<LedgerStatementLine | null>(null);
  const [autoMatching, setAutoMatching] = useState(false);

  const assetAccounts = (accounts.data ?? []).filter(
    (account) => account.type === "asset" && account.is_active,
  );

  async function runAutoMatch() {
    setAutoMatching(true);
    try {
      const result = await ledgerReconciliationApi.autoMatch(accountCode);
      showToast(
        `Matched ${result.matched}; ${result.ambiguous} ambiguous; ${result.unmatched} unmatched.`,
        "good",
      );
      status.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Auto-match failed.", "bad");
    } finally {
      setAutoMatching(false);
    }
  }

  return (
    <div>
      <Card className="mb-6">
        <Label htmlFor="accountCode">Ledger Account</Label>
        <Select id="accountCode" value={accountCode} onChange={(event) => setAccountCode(event.target.value)}>
          <option value="">Select an account</option>
          {assetAccounts.map((account) => (
            <option key={account.id} value={account.code}>
              {accountLabel(account)}
            </option>
          ))}
        </Select>
      </Card>

      {accountCode ? (
        <>
          <div className="mb-4 flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={runAutoMatch} disabled={autoMatching}>
              {autoMatching ? "Matching…" : "Auto-match exact transactions"}
            </Button>
            <Button onClick={() => setAddingLine(true)}>Import Lines</Button>
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Unmatched Statement Lines" />
              {status.loading ? <LoadingState /> : null}
              {status.error ? <ErrorState message={status.error} /> : null}
              {status.data && status.data.unmatched_statement_lines.length === 0 ? (
                <EmptyState label="Nothing outstanding — every statement line is matched." />
              ) : null}
              {status.data && status.data.unmatched_statement_lines.length > 0 ? (
                <Table>
                  <Thead><tr><Th>Date</Th><Th>Description</Th><Th align="right">Amount</Th><Th align="right">Actions</Th></tr></Thead>
                  <tbody>
                    {status.data.unmatched_statement_lines.map((line) => (
                      <tr key={line.id}>
                        <Td>{formatDate(line.transaction_date)}</Td>
                        <Td>{line.description}</Td>
                        <Td align="right">{formatMoney(line.amount_minor)}</Td>
                        <Td align="right"><Button variant="secondary" onClick={() => setMatching(line)}>Match</Button></Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : null}
            </Card>
            <Card>
              <CardHeader title="Unmatched Ledger Entries" />
              {status.data && status.data.unmatched_ledger_entries.length === 0 ? (
                <EmptyState label="Nothing outstanding — every ledger entry is matched." />
              ) : null}
              {status.data && status.data.unmatched_ledger_entries.length > 0 ? (
                <Table>
                  <Thead><tr><Th>Date</Th><Th>Description</Th><Th align="right">Debit</Th><Th align="right">Credit</Th></tr></Thead>
                  <tbody>
                    {status.data.unmatched_ledger_entries.map((entry) => (
                      <tr key={entry.id}>
                        <Td>{formatDate(entry.created_at)}</Td>
                        <Td>{entry.description ?? "—"}</Td>
                        <Td align="right">{entry.debit_minor ? formatMoney(entry.debit_minor) : "—"}</Td>
                        <Td align="right">{entry.credit_minor ? formatMoney(entry.credit_minor) : "—"}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : null}
            </Card>
          </div>
        </>
      ) : null}

      {addingLine ? (
        <ImportLedgerStatementLinesModal accountCode={accountCode} onClose={() => setAddingLine(false)}
          onImported={() => { setAddingLine(false); status.reload(); }} />
      ) : null}
      {matching ? (
        <LedgerMatchModal line={matching} candidates={status.data?.unmatched_ledger_entries ?? []}
          onClose={() => setMatching(null)} onMatched={() => { setMatching(null); status.reload(); }} />
      ) : null}
    </div>
  );
}

function parseBankStatementCsv(contents: string): LedgerStatementLineImport[] {
  const rows = contents.split(/\r?\n/).filter((row) => row.trim().length > 0);
  if (rows.length < 2) throw new Error("The CSV must contain a header and at least one transaction.");
  const cells = (row: string) => {
    const values: string[] = []; let value = ""; let quoted = false;
    for (let i = 0; i < row.length; i += 1) {
      const char = row[i];
      if (char === '"' && row[i + 1] === '"' && quoted) { value += '"'; i += 1; }
      else if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) { values.push(value.trim()); value = ""; }
      else value += char;
    }
    values.push(value.trim()); return values;
  };
  const headers = cells(rows[0]).map((value) => value.toLowerCase().replace(/[ _-]+/g, ""));
  const index = (...names: string[]) => headers.findIndex((header) => names.includes(header));
  const dateIndex = index("date", "transactiondate", "valuedate");
  const descriptionIndex = index("description", "narration", "details", "transactiondetails");
  const amountIndex = index("amount", "transactionamount");
  const debitIndex = index("debit", "withdrawal", "moneyout");
  const creditIndex = index("credit", "deposit", "moneyin");
  const referenceIndex = index("reference", "ref", "transactionreference", "externalreference");
  if (dateIndex < 0 || descriptionIndex < 0 || (amountIndex < 0 && debitIndex < 0 && creditIndex < 0))
    throw new Error("CSV headers must include Date, Description and Amount (or Debit/Credit).");
  const parseDate = (raw: string) => {
    const clean = raw.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
    const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(clean);
    if (match) return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    throw new Error(`Unsupported transaction date: ${clean}`);
  };
  const parseAmount = (raw: string) => {
    const clean = raw.replace(/[₦,$,\s]/g, "").replace(/^\((.*)\)$/, "-$1");
    if (!clean) return 0;
    const value = Number(clean);
    if (!Number.isFinite(value)) throw new Error(`Invalid amount: ${raw}`);
    return toMinorUnits(String(value));
  };
  return rows.slice(1).map((row, rowIndex) => {
    const values = cells(row); const transactionDate = parseDate(values[dateIndex] ?? "");
    const description = values[descriptionIndex] ?? "";
    if (!description) throw new Error(`Missing description on CSV row ${rowIndex + 2}.`);
    let amount = amountIndex >= 0 ? parseAmount(values[amountIndex] ?? "") : 0;
    if (amountIndex < 0) {
      const debit = debitIndex >= 0 ? parseAmount(values[debitIndex] ?? "") : 0;
      const credit = creditIndex >= 0 ? parseAmount(values[creditIndex] ?? "") : 0;
      if (debit > 0 && credit > 0) throw new Error(`Both debit and credit are populated on row ${rowIndex + 2}.`);
      amount = credit > 0 ? credit : -debit;
    }
    if (amount === 0) throw new Error(`Zero or missing amount on CSV row ${rowIndex + 2}.`);
    return { transaction_date: transactionDate, description, amount_minor: amount,
      external_reference: referenceIndex >= 0 ? (values[referenceIndex] || null) : null };
  });
}

function ImportLedgerStatementLinesModal({
  accountCode, onClose, onImported,
}: { accountCode: string; onClose: () => void; onImported: () => void }) {
  const { showToast } = useToast();
  const [transactionDate, setTransactionDate] = useState("");
  const [description, setDescription] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [amount, setAmount] = useState("");
  const [statementFile, setStatementFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault(); setSubmitting(true);
    try {
      const lines = statementFile ? parseBankStatementCsv(await statementFile.text()) : [{
        transaction_date: transactionDate, description,
        amount_minor: direction === "in" ? toMinorUnits(amount) : -toMinorUnits(amount),
      }];
      await ledgerReconciliationApi.importLines(accountCode, lines);
      showToast(`Processed ${lines.length} statement transaction(s). Duplicate rows are ignored.`, "good");
      onImported();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Statement import failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Import Bank Statement" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <Label htmlFor="statementCsv">Import CSV statement</Label>
          <Input id="statementCsv" type="file" accept=".csv,text/csv"
            onChange={(event) => setStatementFile(event.target.files?.[0] ?? null)} />
          <p className="mt-1 text-xs text-ink-soft">
            Headers: Date, Description, Amount, Reference; or Date, Description, Debit, Credit, Reference.
            Dates: YYYY-MM-DD or DD/MM/YYYY. Excel files are not supported yet.
          </p>
        </div>
        <div className="border-t border-border pt-4">
          <p className="mb-3 text-sm font-semibold">Or add one transaction manually</p>
          <div className="mb-3"><Label htmlFor="transactionDate">Transaction Date</Label>
            <Input id="transactionDate" type="date" value={transactionDate}
              onChange={(event) => setTransactionDate(event.target.value)} required={!statementFile} /></div>
          <div className="mb-3"><Label htmlFor="description">Description</Label>
            <Input id="description" value={description} onChange={(event) => setDescription(event.target.value)}
              placeholder="e.g. Customer deposit" required={!statementFile} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="direction">Direction</Label>
              <Select id="direction" value={direction} onChange={(event) => setDirection(event.target.value as "in" | "out")}>
                <option value="in">Money In</option><option value="out">Money Out</option>
              </Select></div>
            <div><Label htmlFor="amount">Amount ({currencyLabel()})</Label>
              <Input id="amount" value={amount} onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal" required={!statementFile} /></div>
          </div>
        </div>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? "Importing…" : statementFile ? "Import CSV" : "Import Line"}</Button>
        </div>
      </form>
    </Modal>
  );
}

function LedgerMatchModal({
  line,
  candidates,
  onClose,
  onMatched,
}: {
  line: LedgerStatementLine;
  candidates: LedgerReconciliationLedgerEntry[];
  onClose: () => void;
  onMatched: () => void;
}) {
  const { showToast } = useToast();
  const [matchingId, setMatchingId] = useState<string | null>(null);

  const signedAmount = (entry: LedgerReconciliationLedgerEntry) => entry.debit_minor - entry.credit_minor;
  const eligible = candidates.filter((entry) => signedAmount(entry) === line.amount_minor);

  async function match(entryId: string) {
    setMatchingId(entryId);
    try {
      await ledgerReconciliationApi.match(line.id, entryId);
      onMatched();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setMatchingId(null);
    }
  }

  return (
    <Modal title={`Match "${line.description}"`} onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Statement amount: <span className="font-bold text-ink">{formatMoney(line.amount_minor)}</span>.
          Only ledger entries with a matching amount are shown.
        </p>
        {eligible.length === 0 ? (
          <EmptyState label="No unmatched ledger entry has this exact amount yet." />
        ) : (
          <div className="flex flex-col gap-2">
            {eligible.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => match(entry.id)}
                disabled={matchingId !== null}
                className="flex items-center justify-between rounded-panel border border-border px-3 py-2.5 text-left text-[13px] hover:bg-bg disabled:opacity-50"
              >
                <span>
                  <span className="font-bold">{entry.description ?? "—"}</span>
                  <span className="block text-[11px] text-ink-soft">{formatDate(entry.created_at)}</span>
                </span>
                <span className="font-bold">{formatMoney(signedAmount(entry))}</span>
              </button>
            ))}
          </div>
        )}
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SplitAllocationModal({
  bankAccount, line, candidates, onClose, onAllocated,
}: {
  bankAccount: CompanyBankAccount;
  line: BankStatementLine;
  candidates: LedgerEntry[];
  onClose: () => void;
  onAllocated: () => void;
}) {
  const { showToast } = useToast();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const signedAmount = (entry: LedgerEntry) => entry.debit_minor - entry.credit_minor;
  const selected = candidates.filter((entry) => selectedIds.includes(entry.id));
  const total = selected.reduce((sum, entry) => sum + signedAmount(entry), 0);
  const exact = selected.length > 1 && total === line.amount_minor;

  async function submit() {
    setSubmitting(true);
    try {
      await companyBankAccountsApi.allocateStatementLine(bankAccount.id, line.id, {
        allocations: selected.map((entry) => ({
          ledger_entry_id: entry.id,
          allocated_minor: signedAmount(entry),
        })),
      });
      onAllocated();
    } catch (error) {
      showToast(error instanceof ApiError ? String(error.detail ?? error.message) : "Split allocation failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Split match: ${line.description}`} onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Select at least two unmatched ledger entries whose signed total equals {formatMoney(line.amount_minor)}.
        </p>
        <div className="max-h-72 overflow-y-auto rounded-panel border border-border">
          {candidates.map((entry) => (
            <label key={entry.id} className="flex cursor-pointer items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
              <input type="checkbox" checked={selectedIds.includes(entry.id)}
                onChange={() => setSelectedIds((current) => current.includes(entry.id) ? current.filter((id) => id !== entry.id) : [...current, entry.id])} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-ink">{entry.description ?? entry.account}</span>
                <span className="block text-[11px] text-ink-soft">{formatDate(entry.created_at)} · {entry.account}</span>
              </span>
              <span className="text-[13px] font-semibold tabular-nums">{formatMoney(signedAmount(entry))}</span>
            </label>
          ))}
        </div>
        <div className="flex items-center justify-between rounded-panel bg-surface-muted px-3 py-3 text-[13px]">
          <span>Selected total</span>
          <span className={`font-bold tabular-nums ${exact ? "text-good" : "text-ink"}`}>{formatMoney(total)} / {formatMoney(line.amount_minor)}</span>
        </div>
        <div className="mt-auto flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!exact || submitting}>{submitting ? "Allocating…" : "Confirm Split Match"}</Button>
        </div>
      </div>
    </Modal>
  );
}
