"use client";

import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingCategoriesApi, companyBankAccountsApi, directReceiptsApi } from "@/lib/api/endpoints";
import { currencyLabel, formatDate, formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { AccountingCategory, CompanyBankAccount, DirectReceipt, DirectReceiptCreateBody } from "@/lib/types";

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : fallback;
}

/**
 * Income received without an invoice: interest, a refund from a supplier,
 * a scrap sale. The income side of direct expenditure (on the Expenses
 * page): the journal posts as soon as the receipt is recorded, and a
 * mistake is put right by cancelling, which reverses that journal.
 */
export default function DirectReceiptsPage() {
  const receipts = useApiResource(() => directReceiptsApi.list());
  const categories = useApiResource(() => accountingCategoriesApi.list("income"));
  const bankAccounts = useApiResource(() => companyBankAccountsApi.list());
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState<DirectReceipt | null>(null);

  const activeCategories = (categories.data ?? []).filter((category) => category.is_active);

  return (
    <div>
      <PageHeader
        title="Direct Receipts"
        subtitle="Income received into cash or a company bank account without an invoice. The journal posts as soon as it's recorded."
        action={
          <Button type="button" onClick={() => setRecording(true)} disabled={categories.loading}>
            Record receipt
          </Button>
        }
      />

      {!categories.loading && !categories.error && activeCategories.length === 0 ? (
        <Card className="mb-5">
          <p className="text-sm text-ink-soft">
            A receipt is recorded against an income category, which decides the revenue account it posts to.{" "}
            <Link href="/general-ledger/categories" className="font-bold text-primary underline">
              Set up an income category
            </Link>{" "}
            first.
          </p>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Receipts" subtitle="Newest first. A cancelled receipt stays listed with its reversal." />
        {receipts.loading ? <LoadingState /> : null}
        {receipts.error ? <ErrorState message={receipts.error} /> : null}
        {receipts.data && receipts.data.length === 0 ? <EmptyState label="No direct receipts recorded yet." /> : null}
        {receipts.data && receipts.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Date</Th>
                <Th>Category</Th>
                <Th>Description</Th>
                <Th>Received into</Th>
                <Th align="right">Net</Th>
                <Th align="right">VAT</Th>
                <Th align="right">Total</Th>
                <Th>Status</Th>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {receipts.data.map((receipt) => (
                <tr key={receipt.id}>
                  <Td>{formatDate(receipt.receipt_date)}</Td>
                  <Td>{receipt.category}</Td>
                  <Td className="max-w-xs">
                    <div className="truncate">{receipt.description}</div>
                    {receipt.payer || receipt.reference ? (
                      <div className="truncate text-[11px] text-ink-soft">
                        {[receipt.payer, receipt.reference].filter(Boolean).join(" · ")}
                      </div>
                    ) : null}
                    {receipt.status === "cancelled" && receipt.cancellation_reason ? (
                      <div className="truncate text-[11px] text-ink-soft">Cancelled: {receipt.cancellation_reason}</div>
                    ) : null}
                  </Td>
                  <Td>{receipt.payment_method === "cash" ? "Cash" : receipt.payment_account_code}</Td>
                  <Td align="right">{formatMoney(receipt.amount_minor)}</Td>
                  <Td align="right">{receipt.vat_minor ? formatMoney(receipt.vat_minor) : "—"}</Td>
                  <Td align="right">{formatMoney(receipt.total_minor)}</Td>
                  <Td>
                    <StatusBadge status={receipt.status} />
                  </Td>
                  <Td align="right">
                    {receipt.status === "posted" ? (
                      <Button type="button" size="md" variant="secondary" onClick={() => setCancelling(receipt)}>
                        Cancel
                      </Button>
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>

      {recording ? (
        <RecordReceiptModal
          categories={activeCategories}
          bankAccounts={bankAccounts.data ?? []}
          onClose={() => setRecording(false)}
          onSaved={() => {
            setRecording(false);
            receipts.reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelReceiptModal
          receipt={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            setCancelling(null);
            receipts.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function RecordReceiptModal({
  categories,
  bankAccounts,
  onClose,
  onSaved,
}: {
  categories: AccountingCategory[];
  bankAccounts: CompanyBankAccount[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [categoryId, setCategoryId] = useState("");
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "bank">("cash");
  const [bankAccountId, setBankAccountId] = useState("");
  const [amount, setAmount] = useState("");
  const [vat, setVat] = useState("");
  const [payer, setPayer] = useState("");
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const amountMinor = amount ? toMinorUnits(amount) : 0;
  const vatMinor = vat ? toMinorUnits(vat) : 0;
  const chosen = categories.find((category) => category.id === categoryId);
  const ready =
    Boolean(categoryId) &&
    Boolean(description.trim()) &&
    amountMinor > 0 &&
    vatMinor >= 0 &&
    (paymentMethod === "cash" || Boolean(bankAccountId));

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!Number.isFinite(Number(amount)) || amountMinor <= 0) {
      showToast("Enter an amount greater than zero.", "bad");
      return;
    }
    if (!Number.isFinite(Number(vat || "0")) || vatMinor < 0) {
      showToast("Output VAT can't be negative.", "bad");
      return;
    }
    const body: DirectReceiptCreateBody = {
      income_category_id: categoryId,
      payment_method: paymentMethod,
      bank_account_id: paymentMethod === "bank" ? bankAccountId : null,
      description: description.trim(),
      payer: payer.trim() || null,
      reference: reference.trim() || null,
      amount_minor: amountMinor,
      vat_minor: vatMinor,
      receipt_date: receiptDate,
    };
    setSaving(true);
    try {
      await directReceiptsApi.create(body);
      showToast("Receipt recorded and journal posted.", "good");
      onSaved();
    } catch (err) {
      showToast(errorText(err, "Could not record the receipt."), "bad");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Record a direct receipt" onClose={onClose} size="lg">
      <form onSubmit={onSubmit} className="grid flex-1 gap-4 md:grid-cols-2">
        <div>
          <Label htmlFor="receipt-category">Income category</Label>
          <Select id="receipt-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required>
            <option value="">Select income category</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          {chosen ? (
            <p className="mt-1 text-[11px] text-ink-soft">
              Posts to {chosen.chart_account_number} · {chosen.chart_account_name}
            </p>
          ) : null}
        </div>
        <div>
          <Label htmlFor="receipt-date">Date received</Label>
          <Input id="receipt-date" type="date" value={receiptDate} onChange={(event) => setReceiptDate(event.target.value)} required />
        </div>
        <div>
          <Label htmlFor="receipt-method">Received into</Label>
          <Select
            id="receipt-method"
            value={paymentMethod}
            onChange={(event) => setPaymentMethod(event.target.value as "cash" | "bank")}
          >
            <option value="cash">Cash</option>
            <option value="bank">Company bank account</option>
          </Select>
        </div>
        {paymentMethod === "bank" ? (
          <div>
            <Label htmlFor="receipt-bank-account">Company bank account</Label>
            <Select
              id="receipt-bank-account"
              value={bankAccountId}
              onChange={(event) => setBankAccountId(event.target.value)}
              required
            >
              <option value="">Select bank account</option>
              {bankAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.bank_name} · {account.account_number}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <div />
        )}
        <div>
          <Label htmlFor="receipt-amount">Amount excluding VAT ({currencyLabel()})</Label>
          <Input
            id="receipt-amount"
            type="number"
            min={fromMinorUnits(1)}
            step={fromMinorUnits(1)}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </div>
        <div>
          <Label htmlFor="receipt-vat">Output VAT (optional, {currencyLabel()})</Label>
          <Input
            id="receipt-vat"
            type="number"
            min={0}
            step={fromMinorUnits(1)}
            value={vat}
            onChange={(event) => setVat(event.target.value)}
          />
          <p className="mt-1 text-[11px] text-ink-soft">The VAT charged, as an amount; it isn&apos;t worked out from a rate.</p>
        </div>
        <div>
          <Label htmlFor="receipt-payer">Received from (optional)</Label>
          <Input id="receipt-payer" value={payer} onChange={(event) => setPayer(event.target.value)} maxLength={255} />
        </div>
        <div>
          <Label htmlFor="receipt-reference">Reference (optional)</Label>
          <Input id="receipt-reference" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={100} />
        </div>
        <div className="md:col-span-2">
          <Label htmlFor="receipt-description">Description</Label>
          <Textarea
            id="receipt-description"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            required
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
          <p className="text-sm text-ink-soft">
            Total received: <span className="font-bold text-ink">{formatMoney(amountMinor + Math.max(vatMinor, 0))}</span>
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={saving || !ready}>
              {saving ? "Posting…" : "Record receipt"}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function CancelReceiptModal({
  receipt,
  onClose,
  onCancelled,
}: {
  receipt: DirectReceipt;
  onClose: () => void;
  onCancelled: () => void;
}) {
  const { showToast } = useToast();
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await directReceiptsApi.cancel(receipt.id, reason.trim());
      showToast("Receipt cancelled and its journal reversed.", "good");
      onCancelled();
    } catch (err) {
      showToast(errorText(err, "Could not cancel the receipt."), "bad");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Cancel this receipt?" onClose={onClose} size="sm">
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <p className="text-sm text-ink-soft">
          {receipt.category} — {formatMoney(receipt.total_minor)} received {formatDate(receipt.receipt_date)}. Its journal is
          reversed, dated today (or the receipt&apos;s date if that is later); the receipt stays listed as cancelled.
        </p>
        <div>
          <Label htmlFor="receipt-cancel-reason">Reason</Label>
          <Textarea
            id="receipt-cancel-reason"
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            required
          />
        </div>
        <div className="mt-auto flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Keep receipt
          </Button>
          <Button type="submit" disabled={saving || !reason.trim()}>
            {saving ? "Cancelling…" : "Cancel receipt"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
