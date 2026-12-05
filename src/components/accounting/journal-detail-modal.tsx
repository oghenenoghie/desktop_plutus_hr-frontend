"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { generalLedgerApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { JournalEntry } from "@/lib/types";

function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
}

/** Only manual journals are reversed from the ledger; every other journal
 * belongs to a document (bill, invoice, pay run...) that is corrected from
 * its own screen. The server enforces this too. */
function canReverse(journal: JournalEntry): boolean {
  return journal.source_type === "manual_journal" && !journal.reversal_of_id && !journal.reversed_by_id;
}

/**
 * One journal with its lines and reversal links. Following a link opens
 * the other journal in place. A manual journal that hasn't been reversed
 * can be reversed here, with a reason.
 */
export function JournalDetailModal({
  journalId,
  onClose,
  onChanged,
}: {
  journalId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [currentId, setCurrentId] = useState(journalId);
  const [reversing, setReversing] = useState(false);
  const journal = useApiResource(() => generalLedgerApi.journal(currentId), [currentId]);
  const data = journal.data;

  return (
    <Modal title="Journal" onClose={onClose} size="lg">
      {journal.loading ? <LoadingState /> : null}
      {journal.error ? <ErrorState message={journal.error} /> : null}
      {data && !journal.loading ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{data.source_type.replaceAll("_", " ")}</Badge>
            {data.reversed_by_id ? <Badge tone="bad">Reversed</Badge> : null}
            {data.reversal_of_id ? <Badge tone="warn">Reversal</Badge> : null}
          </div>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold text-ink-soft">Date</dt>
              <dd>{formatDate(`${data.entry_date}T00:00:00`)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-ink-soft">Reference</dt>
              <dd>{data.reference ?? data.source_event}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold text-ink-soft">Description</dt>
              <dd>{data.description || "—"}</dd>
            </div>
            {data.reversal_reason ? (
              <div className="sm:col-span-2">
                <dt className="text-xs font-semibold text-ink-soft">Reason for reversal</dt>
                <dd>{data.reversal_reason}</dd>
              </div>
            ) : null}
          </dl>

          {data.reversal_of_id ? (
            <p className="text-sm">
              This journal reverses{" "}
              <button type="button" className="font-bold text-primary hover:underline" onClick={() => setCurrentId(data.reversal_of_id as string)}>
                the original journal
              </button>
              .
            </p>
          ) : null}
          {data.reversed_by_id ? (
            <p className="text-sm">
              This journal was reversed by{" "}
              <button type="button" className="font-bold text-primary hover:underline" onClick={() => setCurrentId(data.reversed_by_id as string)}>
                a later journal
              </button>
              .
            </p>
          ) : null}

          <Table>
            <Thead>
              <tr>
                <Th>Account</Th>
                <Th>Line description</Th>
                <Th align="right">Debit</Th>
                <Th align="right">Credit</Th>
              </tr>
            </Thead>
            <tbody>
              {data.lines.map((line) => (
                <tr key={line.id}>
                  <Td>
                    <div className="font-semibold">{line.account_name ?? line.account}</div>
                    <div className="text-xs text-ink-soft">{line.account}</div>
                  </Td>
                  <Td>{line.description ?? "—"}</Td>
                  <Td align="right">{line.debit_minor ? formatMoney(line.debit_minor) : "—"}</Td>
                  <Td align="right">{line.credit_minor ? formatMoney(line.credit_minor) : "—"}</Td>
                </tr>
              ))}
            </tbody>
          </Table>

          {canReverse(data) ? (
            reversing ? (
              <ReverseJournalForm
                journal={data}
                onCancel={() => setReversing(false)}
                onReversed={(reversal) => {
                  setReversing(false);
                  setCurrentId(reversal.id);
                  journal.reload();
                  onChanged();
                }}
              />
            ) : (
              <div className="flex justify-end">
                <Button variant="secondary" onClick={() => setReversing(true)}>
                  Reverse journal
                </Button>
              </div>
            )
          ) : data.source_type !== "manual_journal" && !data.reversal_of_id ? (
            <p className="text-xs text-ink-soft">
              This journal was posted by a document. To correct it, use that document&apos;s own action (for example void the bill or reverse the pay run).
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

function ReverseJournalForm({
  journal,
  onCancel,
  onReversed,
}: {
  journal: JournalEntry;
  onCancel: () => void;
  onReversed: (reversal: JournalEntry) => void;
}) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [reversalDate, setReversalDate] = useState(today());
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const reversal = await generalLedgerApi.reverseJournal(journal.id, {
        reason: reason.trim(),
        reversal_date: reversalDate || undefined,
      });
      showToast("Journal reversed", "good");
      onReversed(reversal);
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-card border border-border p-4">
      <p className="text-sm">
        Reversing posts a new journal with every line mirrored. The original stays in the ledger, linked to its reversal.
      </p>
      <div>
        <Label htmlFor="reversal-reason">Reason</Label>
        <Textarea
          id="reversal-reason"
          required
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="For example: posted to the wrong account"
        />
      </div>
      <div>
        <Label htmlFor="reversal-date">Reversal date</Label>
        <Input
          id="reversal-date"
          type="date"
          min={journal.entry_date}
          value={reversalDate}
          onChange={(event) => setReversalDate(event.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting || !reason.trim()}>
          {submitting ? "Reversing…" : "Reverse journal"}
        </Button>
      </div>
    </form>
  );
}
