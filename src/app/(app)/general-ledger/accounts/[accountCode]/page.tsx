"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

import { JournalDetailModal } from "@/components/accounting/journal-detail-modal";
import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input } from "@/components/ui/input";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { generalLedgerApi } from "@/lib/api/endpoints";
import { formatDateTime, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

export default function AccountLedgerPage() {
  const params = useParams<{ accountCode: string }>();
  const accountCode = decodeURIComponent(params.accountCode);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [openJournalId, setOpenJournalId] = useState<string | null>(null);
  const ledger = useApiResource(
    () =>
      generalLedgerApi.accountLedger(accountCode, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      }),
    [accountCode, fromDate, toDate],
  );
  const data = ledger.data;

  return (
    <div className="space-y-6">
      <PageHeader
        title={data ? `${data.account_number} · ${data.account_name}` : "Account Ledger"}
        subtitle={data ? `Account key: ${data.account} · ${data.account_type.replaceAll("_", " ")}` : "Transaction history and running balance"}
        action={
          <Link href="/general-ledger">
            <Button variant="secondary">Back to General Ledger</Button>
          </Link>
        }
      />

      {ledger.loading ? <LoadingState /> : null}
      {ledger.error ? <ErrorState message={ledger.error} /> : null}

      {data ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card>
              <div className="text-xs font-semibold text-ink-soft">Opening balance</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{formatMoney(data.opening_balance_minor)}</div>
              <div className="mt-1 text-xs text-ink-soft">{fromDate ? `Before ${fromDate}` : "From the start of recorded history"}</div>
            </Card>
            <Card>
              <div className="text-xs font-semibold text-ink-soft">Closing balance</div>
              <div className="mt-1 text-xl font-bold tabular-nums">{formatMoney(data.closing_balance_minor)}</div>
              <div className="mt-1 text-xs text-ink-soft">After the transactions shown</div>
            </Card>
            <Card>
              <div className="text-xs font-semibold text-ink-soft">Account classification</div>
              <div className="mt-1 text-xl font-bold">{data.account_type.replaceAll("_", " ")}</div>
              <div className="mt-1 text-xs text-ink-soft">Account number {data.account_number}</div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Transaction history"
              subtitle="Chronological journal lines with the account balance after each posting"
              action={
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="ledger-from-date">From</label>
                    <Input id="ledger-from-date" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="ledger-to-date">To</label>
                    <Input id="ledger-to-date" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} />
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => { setFromDate(""); setToDate(""); }}>Clear dates</Button>
                </div>
              }
            />
            {data.truncated ? (
              <div className="mb-3">
                <Badge tone="neutral">Showing the first 500 matching entries. Narrow the date range to inspect a smaller period.</Badge>
              </div>
            ) : null}
            {data.entries.length === 0 ? <EmptyState label="No ledger entries for this account in the selected period." /> : (
              <Table>
                <Thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Journal / source</Th>
                    <Th>Description</Th>
                    <Th align="right">Debit</Th>
                    <Th align="right">Credit</Th>
                    <Th align="right">Running balance</Th>
                  </tr>
                </Thead>
                <tbody>
                  {data.entries.map((entry) => (
                    <tr key={entry.id}>
                      <Td>{formatDateTime(`${entry.entry_date}T00:00:00`)}</Td>
                      <Td>
                        <button
                          type="button"
                          className="text-left font-semibold hover:text-primary hover:underline"
                          onClick={() => setOpenJournalId(entry.journal_entry_id)}
                        >
                          {entry.source_type.replaceAll("_", " ")}
                        </button>
                        <div className="text-xs text-ink-soft">{entry.reference ?? entry.source_event}</div>
                        {entry.reversed_by_id ? (
                          <button type="button" className="mt-1 block" onClick={() => setOpenJournalId(entry.reversed_by_id as string)} aria-label="Open the reversing journal">
                            <Badge tone="bad">Reversed</Badge>
                          </button>
                        ) : null}
                        {entry.reversal_of_id ? (
                          <button type="button" className="mt-1 block" onClick={() => setOpenJournalId(entry.reversal_of_id as string)} aria-label="Open the original journal">
                            <Badge tone="warn">Reversal</Badge>
                          </button>
                        ) : null}
                      </Td>
                      <Td>{entry.description ?? "—"}</Td>
                      <Td align="right">{entry.debit_minor ? formatMoney(entry.debit_minor) : "—"}</Td>
                      <Td align="right">{entry.credit_minor ? formatMoney(entry.credit_minor) : "—"}</Td>
                      <Td align="right" className="font-semibold tabular-nums">{formatMoney(entry.running_balance_minor)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      ) : null}

      {openJournalId ? (
        <JournalDetailModal
          journalId={openJournalId}
          onClose={() => setOpenJournalId(null)}
          onChanged={() => ledger.reload()}
        />
      ) : null}
    </div>
  );
}
