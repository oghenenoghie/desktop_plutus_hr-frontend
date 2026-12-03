"use client";

import Link from "next/link";
import { useState } from "react";

import { EmailPdfModal } from "@/components/email-pdf-modal";
import { AccountCreateModal } from "@/components/accounting/account-create-modal";
import { CustomerCreateModal } from "@/components/accounting/customer-create-modal";
import { VatFields, useVatChoice, vatBody } from "@/components/accounting/vat-fields";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { accountLabel, byNumber, canCreateCounterparties } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import {
  accountingCategoriesApi,
  chartAccountsApi,
  creditNotesApi,
  customersApi,
  invoicesApi,
  organisationApi,
} from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { currencyLabel, formatDate, formatMoney, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { withCreated } from "@/lib/records";
import type { ChartAccount, Customer, Invoice } from "@/lib/types";

// What the customer owes: net plus VAT (an older server sends only the net).
function invoiceTotal(invoice: Invoice): number {
  return invoice.total_minor ?? invoice.amount_minor;
}

export default function InvoicesPage() {
  const invoices = useApiResource(() => invoicesApi.list());
  const customers = useApiResource(() => customersApi.list());
  const paymentAccounts = useApiResource(() => chartAccountsApi.list());
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [creditingInvoice, setCreditingInvoice] = useState<Invoice | null>(
    null,
  );

  const [receiptingInvoice, setReceiptingInvoice] = useState<Invoice | null>(null);  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [emailingInvoice, setEmailingInvoice] = useState<Invoice | null>(null);

  const customerNameById = new Map(
    (customers.data ?? []).map((customer) => [customer.id, customer.name]),
  );
  const customerById = new Map(
    (customers.data ?? []).map((customer) => [customer.id, customer]),
  );

  async function act(
    action: (id: string) => Promise<Invoice>,
    invoice: Invoice,
  ) {
    try {
      await action(invoice.id);
      invoices.reload();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Action failed.",
        "bad",
      );
    }
  }

  async function downloadPdf(invoice: Invoice) {
    setDownloadingId(invoice.id);
    try {
      await invoicesApi.downloadPdf(
        invoice.id,
        `invoice-${invoice.invoice_number}.pdf`,
      );
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Download failed.",
        "bad",
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Accounts receivable — money owed to this org by its customers"
        action={
          <div className="flex gap-3">
            <Link href="/invoices/customers">
              <Button variant="secondary">Customer List</Button>
            </Link>
            <Link href="/invoices/recurring">
              <Button variant="secondary">Recurring</Button>
            </Link>
            <Button onClick={() => setCreating(true)}>New Customer Invoice</Button>
          </div>
        }
      />

      <Card>
        {invoices.loading ? <LoadingState /> : null}
        {invoices.error ? <ErrorState message={invoices.error} /> : null}
        {invoices.data && invoices.data.length === 0 ? (
          <EmptyState label="No customer invoices yet." />
        ) : null}
        {invoices.data && invoices.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Customer Invoice #</Th>
                <Th>Customer</Th>
                <Th>Due</Th>
                <Th align="right">Total</Th>
                <Th>Status</Th>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {invoices.data.map((invoice) => (
                <tr key={invoice.id}>
                  <Td className="font-bold">{invoice.invoice_number}</Td>
                  <Td>{customerNameById.get(invoice.customer_id) ?? "—"}</Td>
                  <Td>{formatDate(invoice.due_date)}</Td>
                  <Td align="right">
                    {formatMoney(invoiceTotal(invoice))}
                    {invoice.vat_minor ? (
                      <span className="block text-[11px] text-ink-soft">
                        incl. {invoice.vat_rate_name ?? "VAT"} {formatMoney(invoice.vat_minor)}
                      </span>
                    ) : invoice.vat_treatment ? (
                      <span className="block text-[11px] text-ink-soft">{invoice.vat_rate_name}</span>
                    ) : null}
                    {invoice.status !== "draft" && invoice.status !== "void" ? (
                      <span className="mt-1 block text-[11px] text-ink-soft">
                        Received {formatMoney(invoice.amount_paid_minor ?? 0)} · Due {formatMoney(invoice.balance_due_minor ?? invoiceTotal(invoice) - (invoice.amount_paid_minor ?? 0))}
                      </span>
                    ) : null}
                  </Td>
                  <Td>
                    <StatusBadge status={invoice.status} />
                  </Td>
                  <Td align="right">
                    <div className="flex justify-end gap-2">
                      {invoice.status === "draft" ? (
                        <>
                          <ConfirmActionButton
                            action={() => act(invoicesApi.send, invoice)}
                            label="Send"
                            tone="primary"
                            confirmTitle="Send this customer invoice?"
                            confirmMessage={`This posts ${formatMoney(invoice.amount_minor)} as revenue${invoice.vat_minor ? ` and ${formatMoney(invoice.vat_minor)} as VAT owed` : ""}, and ${formatMoney(invoiceTotal(invoice))} as a receivable against "${customerNameById.get(invoice.customer_id) ?? "this customer"}".`}
                            confirmLabel="Send"
                          />
                          <ConfirmActionButton
                            action={() => act(invoicesApi.void, invoice)}
                            label="Void"
                            tone="danger"
                            confirmTitle="Void this customer invoice?"
                            confirmMessage="This can't be undone."
                            confirmLabel="Void"
                          />
                        </>
                      ) : null}
                      {invoice.status === "sent" ? (
                        <Button
                          size="md"
                          variant="primary"
                          onClick={() => setPayingInvoice(invoice)}
                        >
                          Record Payment
                        </Button>
                      ) : null}
                      {invoice.status === "sent" || invoice.status === "paid" ? (
                        <Button size="md" variant="primary" onClick={() => setReceiptingInvoice(invoice)}>
                          Receipts & Balance
                        </Button>
                      ) : null}
                      {invoice.status === "sent" ||
                      invoice.status === "paid" ? (
                        <Button
                          size="md"
                          variant="secondary"
                          onClick={() => setCreditingInvoice(invoice)}
                        >
                          Credit Note
                        </Button>
                      ) : null}
                      {invoice.status === "void" ? (
                        <span className="text-ink-soft">—</span>
                      ) : null}
                      <Link href={`/print/invoices/${invoice.id}`}>
                        <Button size="md" variant="secondary">
                          View &amp; Print
                        </Button>
                      </Link>
                      <Button
                        size="md"
                        variant="secondary"
                        onClick={() => downloadPdf(invoice)}
                        disabled={downloadingId === invoice.id}
                      >
                        {downloadingId === invoice.id ? "Downloading…" : "PDF"}
                      </Button>
                      <Button
                        size="md"
                        variant="secondary"
                        onClick={() => setEmailingInvoice(invoice)}
                      >
                        Email
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>

      {emailingInvoice ? (
        <EmailPdfModal
          title={`Email Customer Invoice ${emailingInvoice.invoice_number}`}
          description={`Sends customer invoice ${emailingInvoice.invoice_number} (${formatMoney(invoiceTotal(emailingInvoice))}) as a PDF attachment.`}
          defaultTo={
            customerById.get(emailingInvoice.customer_id)?.contact_email
          }
          onClose={() => setEmailingInvoice(null)}
          onSend={(to) => invoicesApi.email(emailingInvoice.id, to)}
        />
      ) : null}

      {creating ? (
        <NewInvoiceModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            invoices.reload();
          }}
        />
      ) : null}

      {payingInvoice ? (
        <InvoicePaymentModal
          invoice={payingInvoice}
          accounts={paymentAccounts.data ?? []}
          onClose={() => setPayingInvoice(null)}
          onPaid={() => {
            setPayingInvoice(null);
            invoices.reload();
          }}
        />
      ) : null}
      {receiptingInvoice ? (
        <InvoiceReceiptsModal
          invoice={receiptingInvoice}
          onClose={() => setReceiptingInvoice(null)}
          onSaved={() => invoices.reload()}
        />
      ) : null}

      {creditingInvoice ? (
        <CreditNoteModal
          invoice={creditingInvoice}
          onClose={() => setCreditingInvoice(null)}
          onIssued={() => {
            setCreditingInvoice(null);
            invoices.reload();
          }}
        />
      ) : null}
    </div>
  );
}


function InvoiceReceiptsModal({ invoice, onClose, onSaved }: { invoice: Invoice; onClose: () => void; onSaved: () => void }) {
  const { showToast } = useToast();
  const history = useApiResource(() => invoicesApi.payments(invoice.id), [invoice.id]);
  const accounts = useApiResource(() => chartAccountsApi.list());
  const [amount, setAmount] = useState("");
  const [accountCode, setAccountCode] = useState("cash");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  async function record(event: React.FormEvent) {
    event.preventDefault(); setSubmitting(true);
    try {
      await invoicesApi.receivePayment(invoice.id, { amount_minor: toMinorUnits(amount), cash_account_code: accountCode.trim() || "cash" });
      showToast("Customer receipt recorded", "good"); await history.reload(); setAmount(""); onSaved();
    } catch (err) { showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Receipt failed.", "bad"); }
    finally { setSubmitting(false); }
  }
  async function reverse(paymentId: string) {
    if (reason.trim().length < 3) { showToast("Enter a reversal reason (at least 3 characters).", "bad"); return; }
    try { await invoicesApi.reversePayment(invoice.id, paymentId, reason.trim()); showToast("Receipt reversed with a journal entry", "good"); setReason(""); await history.reload(); onSaved(); }
    catch (err) { showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Reversal failed.", "bad"); }
  }
  const balance = history.data?.balance_due_minor ?? invoiceTotal(invoice);
  return <Modal title={`Customer Receipts — ${invoice.invoice_number}`} onClose={onClose}>
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-3 rounded-lg bg-surface-muted p-3 text-sm">
        <div><span className="block text-ink-soft">Invoice total</span><strong>{formatMoney(invoiceTotal(invoice))}</strong></div>
        <div><span className="block text-ink-soft">Received</span><strong>{formatMoney(history.data?.amount_received_minor ?? 0)}</strong></div>
        <div><span className="block text-ink-soft">Balance due</span><strong>{formatMoney(balance)}</strong></div>
      </div>
      {history.loading ? <LoadingState /> : null}
      {history.error ? <ErrorState message={history.error} /> : null}
      {history.data?.payments.length ? <Table><Thead><tr><Th>Date</Th><Th>Account</Th><Th align="right">Amount</Th><Th>Status</Th><Th align="right">Action</Th></tr></Thead><tbody>
        {history.data.payments.map((payment) => <tr key={payment.id}><Td>{formatDate(payment.payment_date)}</Td><Td>{payment.cash_account_code}</Td><Td align="right">{formatMoney(payment.amount_minor)}</Td><Td>{payment.reversed ? "Reversed" : "Posted"}</Td><Td align="right">{!payment.reversed ? <Button size="sm" variant="secondary" onClick={() => void reverse(payment.id)}>Reverse</Button> : "—"}</Td></tr>)}
      </tbody></Table> : <p className="text-sm text-ink-soft">No receipts recorded yet.</p>}
      {balance > 0 ? <form onSubmit={record} className="flex flex-col gap-3 border-t border-border pt-4">
        <div><Label htmlFor="receiptAmount">Receipt amount ({currencyLabel()})</Label><Input id="receiptAmount" value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" required /></div>
        <div>
          <Label htmlFor="receiptAccount">Receipt account</Label>
          <Select value={accountCode} onChange={(event) => setAccountCode(event.target.value)} aria-label="Customer receipt account">
            <option value="cash">Default cash account</option>
            {(accounts.data ?? []).filter((account) => account.type === "asset" && account.is_active && account.is_posting).map((account) => (
              <option key={account.id} value={account.code}>{account.account_number} · {account.name}</option>
            ))}
          </Select>
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={submitting}>{submitting ? "Recording…" : "Record Receipt"}</Button></div>
      </form> : null}
      <div className="border-t border-border pt-3"><Label htmlFor="receiptReversalReason">Reason for receipt reversal</Label><Input id="receiptReversalReason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Duplicate bank receipt" /></div>
      <div className="flex justify-end"><Button type="button" variant="secondary" onClick={onClose}>Close</Button></div>
    </div>
  </Modal>;
}

function CreditNoteModal({
  invoice,
  onClose,
  onIssued,
}: {
  invoice: Invoice;
  onClose: () => void;
  onIssued: () => void;
}) {
  const { showToast } = useToast();
  const creditNotes = useApiResource(
    () => creditNotesApi.forInvoice(invoice.id),
    [invoice.id],
  );
  const [creditNoteNumber, setCreditNoteNumber] = useState("");
  const [issueDate, setIssueDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const alreadyCredited = (creditNotes.data ?? []).reduce(
    (sum, note) => sum + note.amount_minor,
    0,
  );
  const remaining = invoiceTotal(invoice) - alreadyCredited;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await creditNotesApi.create(invoice.id, {
        credit_note_number: creditNoteNumber,
        issue_date: issueDate,
        amount_minor: toMinorUnits(amount),
        reason,
      });
      showToast("Credit note issued", "good");
      onIssued();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Action failed.",
        "bad",
      );
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Credit Note — ${invoice.invoice_number}`} onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Invoice total {formatMoney(invoiceTotal(invoice))}, already credited{" "}
          {formatMoney(alreadyCredited)}, remaining balance{" "}
          <span className="font-bold text-ink">{formatMoney(remaining)}</span>.
        </p>

        {creditNotes.data && creditNotes.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Number</Th>
                <Th>Date</Th>
                <Th align="right">Amount</Th>
              </tr>
            </Thead>
            <tbody>
              {creditNotes.data.map((note) => (
                <tr key={note.id}>
                  <Td className="font-bold">{note.credit_note_number}</Td>
                  <Td>{formatDate(note.issue_date)}</Td>
                  <Td align="right">{formatMoney(note.amount_minor)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}

        {remaining > 0 ? (
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div>
              <Label htmlFor="creditNoteNumber">Credit Note Number</Label>
              <Input
                id="creditNoteNumber"
                value={creditNoteNumber}
                onChange={(event) => setCreditNoteNumber(event.target.value)}
                placeholder="e.g. CN-1001"
                required
              />
            </div>
            <div>
              <Label htmlFor="issueDate">Issue Date</Label>
              <Input
                id="issueDate"
                type="date"
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
                required
              />
            </div>
            <div>
              <Label htmlFor="amount">Amount ({currencyLabel()})</Label>
              <Input
                id="amount"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                inputMode="decimal"
                required
              />
            </div>
            <div>
              <Label htmlFor="reason">Reason</Label>
              <Textarea
                id="reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </div>
            <div className="mt-auto flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Issuing…" : "Issue Credit Note"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-auto flex justify-end pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function NewInvoiceModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const customers = useApiResource(() => customersApi.list());
  const accounts = useApiResource(() => chartAccountsApi.list());
  const incomeCategories = useApiResource(() => accountingCategoriesApi.list("income"));
  const { showToast } = useToast();
  const { user } = useAuth();
  const [customerId, setCustomerId] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);
  // Customers added from this form, kept as options alongside the list.
  const [createdCustomers, setCreatedCustomers] = useState<Customer[]>([]);
  const customerOptions = withCreated(customers.data, createdCustomers);
  const nextNumber = useApiResource(() => invoicesApi.nextNumber());
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [createdAccounts, setCreatedAccounts] = useState<ChartAccount[]>([]);
  const [issueDate, setIssueDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [revenueAccountCode, setRevenueAccountCode] = useState("");
  const [accountingCategoryId, setAccountingCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [postNow, setPostNow] = useState(true);
  // VAT: the options for this organisation's country, the standard rate first.
  const vat = useVatChoice(() => invoicesApi.vatOptions());
  const organisation = useApiResource(() => organisationApi.get());
  const netMinor = toMinorUnits(amount);
  const [submitting, setSubmitting] = useState(false);

  const revenueAccounts = withCreated(accounts.data, createdAccounts)
    .filter((account) => account.type === "revenue" && account.is_active)
    .sort(byNumber);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const invoice = await invoicesApi.create({
        customer_id: customerId,
        invoice_number: invoiceNumber.trim() || null,
        issue_date: issueDate,
        due_date: dueDate,
        revenue_account_code: revenueAccountCode,
        accounting_category_id: accountingCategoryId || null,
        amount_minor: netMinor,
        description: description || null,
        ...vatBody(vat),
      });
      if (postNow) {
        try {
          await invoicesApi.send(invoice.id);
          showToast(`Invoice ${invoice.invoice_number} posted: revenue and accounts receivable`, "good");
        } catch (err) {
          showToast(
            `Invoice ${invoice.invoice_number} saved as a draft, not posted: ${err instanceof ApiError ? String(err.detail ?? err.message) : "posting failed"}`,
            "bad",
          );
        }
      } else {
        showToast(`Invoice ${invoice.invoice_number} saved as a draft`, "good");
      }
      onCreated();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Action failed.",
        "bad",
      );
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Customer Invoice" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <Label htmlFor="customer">Customer</Label>
            {canCreateCounterparties(user?.role) ? (
              <Button type="button" size="md" variant="secondary" onClick={() => setCreatingCustomer(true)}>
                + New Customer
              </Button>
            ) : null}
          </div>
          <Select
            id="customer"
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            required
          >
            <option value="">Select customer</option>
            {customerOptions.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="invoiceNumber">Invoice Number</Label>
          <Input
            id="invoiceNumber"
            value={invoiceNumber}
            onChange={(event) => setInvoiceNumber(event.target.value)}
            placeholder={nextNumber.data?.invoice_number ?? "INV-0001"}
          />
          <p className="mt-1 text-[11px] text-ink-soft">
            Left blank, the invoice is numbered {nextNumber.data?.invoice_number ?? "automatically"}.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="issueDate">Issue Date</Label>
            <Input
              id="issueDate"
              type="date"
              value={issueDate}
              onChange={(event) => setIssueDate(event.target.value)}
              required
            />
          </div>
          <div>
            <Label htmlFor="dueDate">Due Date</Label>
            <Input
              id="dueDate"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              required
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <Label htmlFor="revenueAccount">Revenue Account</Label>
            {canCreateCounterparties(user?.role) ? (
              <Button type="button" size="md" variant="secondary" onClick={() => setCreatingAccount(true)}>
                + New Account
              </Button>
            ) : null}
          </div>
          <Select
            id="revenueAccount"
            value={revenueAccountCode}
            onChange={(event) => { setRevenueAccountCode(event.target.value); setAccountingCategoryId(""); }}
            required
          >
            <option value="">Select revenue account</option>
            {revenueAccounts.map((account) => (
              <option key={account.id} value={account.code}>
                {accountLabel(account)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="accountingCategory">Income category (optional)</Label>
          <Select
            id="accountingCategory"
            value={accountingCategoryId}
            onChange={(event) => {
              const categoryId = event.target.value;
              setAccountingCategoryId(categoryId);
              const category = (incomeCategories.data ?? []).find((item) => item.id === categoryId);
              if (category) setRevenueAccountCode(category.chart_account_code);
            }}
          >
            <option value="">No category selected</option>
            {(incomeCategories.data ?? []).filter((category) => category.is_active).map((category) => (
              <option key={category.id} value={category.id}>{category.code} · {category.name}</option>
            ))}
          </Select>
          <p className="mt-1 text-[11px] text-ink-soft">Selecting a category automatically selects its mapped revenue account.</p>
        </div>
        <div>
          <Label htmlFor="amount">Amount before VAT ({currencyLabel()})</Label>
          <Input
            id="amount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            required
          />
        </div>
        <VatFields
          choice={vat}
          netMinor={netMinor}
          totalLabel="Total due"
          otherHint="For a customer taxed under another country's rules. The name is printed on the invoice."
        />
        {organisation.data && !organisation.data.company_tin ? (
          <p className="rounded-panel border border-warn bg-warn-tint px-3 py-2 text-[12px] text-warn-ink">
            Your company&apos;s TIN isn&apos;t set, so it can&apos;t be printed on the invoice.{" "}
            <Link href="/setup" className="font-bold underline underline-offset-2">
              Add it in Company Information
            </Link>
          </p>
        ) : null}
        <div>
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={2}
          />
        </div>
        <label className="flex items-start gap-2 text-[13px]">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={postNow}
            onChange={(event) => setPostNow(event.target.checked)}
          />
          <span>
            Post to the books now
            <span className="block text-[11px] text-ink-soft">
              Records the revenue in the profit and loss account, any VAT as owed to the tax authority, and the total in accounts receivable. Untick to keep it as a draft and post it later with Send.
            </span>
          </span>
        </label>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create Customer Invoice"}
          </Button>
        </div>
      </form>
      {creatingCustomer ? (
        <CustomerCreateModal
          onClose={() => setCreatingCustomer(false)}
          onCreated={(customer) => {
            setCreatedCustomers((current) => [...current, customer]);
            setCustomerId(customer.id);
            setCreatingCustomer(false);
          }}
        />
      ) : null}
      {creatingAccount ? (
        <AccountCreateModal
          categories={["revenue", "other_income"]}
          onClose={() => setCreatingAccount(false)}
          onCreated={(account) => {
            setCreatedAccounts((current) => [...current, account]);
            setRevenueAccountCode(account.code);
            setCreatingAccount(false);
          }}
        />
      ) : null}
    </Modal>
  );
}


function InvoicePaymentModal({
  invoice,
  accounts,
  onClose,
  onPaid,
}: {
  invoice: Invoice;
  accounts: ChartAccount[];
  onClose: () => void;
  onPaid: () => void;
}) {
  const { showToast } = useToast();
  const receiptAccounts = accounts
    .filter(
      (account) =>
        account.type === "asset" &&
        account.category === "current_asset" &&
        account.account_number.startsWith("10") &&
        account.code !== "accounts_receivable" &&
        account.is_active &&
        account.is_posting,
    )
    .sort(byNumber);
  const balanceDue = Math.max(
    invoice.balance_due_minor ?? invoiceTotal(invoice) - (invoice.amount_paid_minor ?? 0),
    0,
  );
  const [accountCode, setAccountCode] = useState(
    receiptAccounts.some((account) => account.code === "cash")
      ? "cash"
      : (receiptAccounts[0]?.code ?? "cash"),
  );
  const [amount, setAmount] = useState(() => (balanceDue / 100).toFixed(2));
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const amountMinor = toMinorUnits(amount);
    if (amountMinor <= 0 || amountMinor > balanceDue) {
      showToast("Enter a payment greater than zero and no more than the outstanding balance.", "bad");
      return;
    }
    if (!receiptAccounts.some((account) => account.code === accountCode)) {
      showToast("Choose an active cash or bank account.", "bad");
      return;
    }
    setSubmitting(true);
    try {
      await invoicesApi.pay(invoice.id, accountCode, amountMinor);
      showToast("Customer receipt recorded", "good");
      onPaid();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Payment failed.",
        "bad",
      );
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Record Payment — ${invoice.invoice_number}`} onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div className="rounded-lg border border-line bg-surface-muted p-3 text-sm">
          <div className="flex justify-between gap-4">
            <span className="text-ink-soft">Invoice total</span>
            <strong>{formatMoney(invoiceTotal(invoice))}</strong>
          </div>
          <div className="mt-1 flex justify-between gap-4">
            <span className="text-ink-soft">Previously received</span>
            <strong>{formatMoney(invoice.amount_paid_minor ?? 0)}</strong>
          </div>
          <div className="mt-2 flex justify-between gap-4 border-t border-line pt-2">
            <span>Outstanding balance</span>
            <strong>{formatMoney(balanceDue)}</strong>
          </div>
        </div>
        <div>
          <Label htmlFor="receiptAccount">Deposit Account</Label>
          <Select
            id="receiptAccount"
            value={accountCode}
            onChange={(event) => setAccountCode(event.target.value)}
            aria-label="Customer receipt account"
          >
            {receiptAccounts.map((account) => (
              <option key={account.id} value={account.code}>
                {account.account_number} · {account.name}
              </option>
            ))}
          </Select>
          {receiptAccounts.length === 0 ? (
            <p className="mt-1 text-xs text-danger">
              Create an active cash or bank account in the chart of accounts before recording a receipt.
            </p>
          ) : null}
        </div>
        <div>
          <Label htmlFor="receiptAmount">Amount Received ({currencyLabel()})</Label>
          <Input
            id="receiptAmount"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            required
          />
        </div>
        <p className="text-xs text-ink-soft">
          This receipt debits the selected cash/bank account and credits accounts receivable. Revenue and VAT are not posted again.
        </p>
        <div className="mt-auto flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || receiptAccounts.length === 0 || balanceDue <= 0}>
            {submitting ? "Recording…" : "Record Receipt"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
