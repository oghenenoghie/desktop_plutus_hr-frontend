"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";

import { ApprovalHistoryPanel } from "@/components/approval-history-panel";
import { AccountCreateModal } from "@/components/accounting/account-create-modal";
import { VatFields, useVatChoice, vatBody } from "@/components/accounting/vat-fields";
import { VendorCreateModal } from "@/components/accounting/vendor-create-modal";
import { EmailPdfModal } from "@/components/email-pdf-modal";
import { PageHeader } from "@/components/layout/page-header";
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
import { StatusBadge } from "@/components/ui/badge";
import { SortTh, TablePager } from "@/components/ui/data-table";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { accountLabel, byNumber, canCreateCounterparties } from "@/lib/accounting";
import { ApiError } from "@/lib/api/client";
import {
  accountingCategoriesApi,
  approvalInstancesApi,
  billsApi,
  departmentsApi,
  taxCodesApi,
  chartAccountsApi,
  companyBankAccountsApi,
  goodsReceiptsApi,
  vendorsApi,
} from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { currencyLabel, formatDate, formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { useTableView } from "@/lib/table-view";
import { withCreated } from "@/lib/records";
import type { ApprovalInstance, Bill, BillPayment, ChartAccount, CompanyBankAccount, Department, GoodsReceipt, Vendor } from "@/lib/types";

export default function BillsPage() {
  const bills = useApiResource(() => billsApi.list());
  const vendors = useApiResource(() => vendorsApi.list());
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<
    Record<string, ApprovalInstance | null>
  >({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [emailingBill, setEmailingBill] = useState<Bill | null>(null);
  const [payingBill, setPayingBill] = useState<Bill | null>(null);
  const [attachmentBill, setAttachmentBill] = useState<Bill | null>(null);

  const vendorNameById = new Map(
    (vendors.data ?? []).map((vendor) => [vendor.id, vendor.name]),
  );
  const vendorById = new Map(
    (vendors.data ?? []).map((vendor) => [vendor.id, vendor]),
  );
  const view = useTableView(bills.data ?? [], {
    number: (bill) => bill.bill_number,
    vendor: (bill) => vendorNameById.get(bill.vendor_id),
    due: (bill) => bill.due_date,
    amount: (bill) => bill.amount_minor,
    net: (bill) => bill.net_payable_minor,
    status: (bill) => bill.status,
  });

  async function act(action: (id: string) => Promise<Bill>, bill: Bill) {
    try {
      await action(bill.id);
      bills.reload();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Action failed.",
        "bad",
      );
    }
  }

  async function downloadPdf(bill: Bill) {
    setDownloadingId(bill.id);
    try {
      await billsApi.downloadPdf(bill.id, `bill-${bill.bill_number}.pdf`);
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

  async function toggleHistory(billId: string) {
    if (expandedId === billId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(billId);
    if (history[billId] === undefined) {
      setLoadingHistoryId(billId);
      try {
        const result = await approvalInstancesApi.forRequest("bill", billId);
        setHistory((prev) => ({ ...prev, [billId]: result }));
      } catch (err) {
        showToast(
          err instanceof ApiError
            ? String(err.detail ?? err.message)
            : "Failed to load history.",
          "bad",
        );
      } finally {
        setLoadingHistoryId(null);
      }
    }
  }

  return (
    <div>
      <PageHeader
        title="Vendors"
        subtitle="Accounts payable — money this org owes its vendors"
        action={
          <div className="flex gap-3">
            <Link href="/bills/vendors">
              <Button variant="secondary">Vendor List</Button>
            </Link>
            <Link href="/bills/recurring">
              <Button variant="secondary">Recurring</Button>
            </Link>
            <Button onClick={() => setCreating(true)}>New Vendor Bill</Button>
          </div>
        }
      />

      <Card>
        {bills.loading ? <LoadingState /> : null}
        {bills.error ? <ErrorState message={bills.error} /> : null}
        {bills.data && bills.data.length === 0 ? (
          <EmptyState label="No vendor bills yet." />
        ) : null}
        {bills.data && bills.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="number">Vendor Bill #</SortTh>
                <SortTh view={view} column="vendor">Vendor</SortTh>
                <SortTh view={view} column="due">Due</SortTh>
                <SortTh view={view} column="amount" align="right">Amount</SortTh>
                <SortTh view={view} column="net" align="right">Net Payable</SortTh>
                <SortTh view={view} column="status">Status</SortTh>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((bill) => (
                <Fragment key={bill.id}>
                  <tr>
                    <Td>
                      <div className="font-bold">{bill.bill_number}</div>
                      {bill.goods_receipt_id ? (
                        <Link
                          href={`/inventory/goods-receipts/${bill.goods_receipt_id}`}
                          className="text-micro font-bold text-primary hover:underline"
                        >
                          For a goods receipt
                        </Link>
                      ) : null}
                    </Td>
                    <Td>{vendorNameById.get(bill.vendor_id) ?? "—"}</Td>
                    <Td>{formatDate(bill.due_date)}</Td>
                    <Td align="right">{formatMoney(bill.amount_minor)}</Td>
                    <Td align="right">
                      <div className="font-bold">
                        {formatMoney(bill.net_payable_minor)}
                      </div>
                      <div className="text-micro text-ink-soft">
                        Paid {formatMoney(bill.paid_minor)} · Due {formatMoney(bill.outstanding_minor)}
                      </div>
                      {bill.vat_minor > 0 || bill.wht_amount_minor > 0 ? (
                        <div className="text-micro text-ink-soft">
                          {bill.vat_minor > 0
                            ? `${bill.vat_rate_name ?? "VAT"} ${formatMoney(bill.vat_minor)}`
                            : ""}
                          {bill.vat_minor > 0 && bill.wht_amount_minor > 0
                            ? " · "
                            : ""}
                          {bill.wht_amount_minor > 0
                            ? `WHT -${formatMoney(bill.wht_amount_minor)}`
                            : ""}
                        </div>
                      ) : null}
                    </Td>
                    <Td>
                      <StatusBadge status={bill.status} />
                    </Td>
                    <Td align="right">
                      <div className="flex justify-end gap-2">
                        {bill.status === "draft" ? (
                          <>
                            <ConfirmActionButton
                              action={() => act(billsApi.approve, bill)}
                              label="Approve"
                              tone="primary"
                              confirmTitle="Approve this vendor bill?"
                              confirmMessage={
                                bill.goods_receipt_id
                                  ? `This clears the goods receipt's accrual, posts any price difference to the expense account, and records ${formatMoney(bill.amount_minor)} as payable to "${vendorNameById.get(bill.vendor_id) ?? "this vendor"}".`
                                  : `This posts ${formatMoney(bill.amount_minor)} as an expense${bill.vat_minor ? ` and ${formatMoney(bill.vat_minor)} as input VAT to set against VAT owed` : ""}, and ${formatMoney(bill.amount_minor + bill.vat_minor)} as a payable against "${vendorNameById.get(bill.vendor_id) ?? "this vendor"}".`
                              }
                              confirmLabel="Approve"
                            />
                            <ConfirmActionButton
                              action={() => act(billsApi.void, bill)}
                              label="Void"
                              tone="danger"
                              confirmTitle="Void this vendor bill?"
                              confirmMessage="This can't be undone."
                              confirmLabel="Void"
                            />
                          </>
                        ) : null}
                        {bill.status === "approved" || bill.status === "partially_paid" ? (
                          <Button
                            size="md"
                            onClick={() => setPayingBill(bill)}
                          >
                            Record Payment
                          </Button>
                        ) : null}
                        {bill.status === "approved" || bill.status === "partially_paid" || bill.status === "paid" ? (
                          <ConfirmActionButton
                            action={() => act(billsApi.void, bill)}
                            label="Cancel & Reverse"
                            tone="danger"
                            confirmTitle="Cancel this vendor bill?"
                            confirmMessage="Any active payment journals will be reversed first, then the original bill approval journal. All original and reversing entries remain in the audit trail."
                            confirmLabel="Cancel & Reverse"
                          />
                        ) : null}
                        <Button size="md" variant="secondary" onClick={() => setAttachmentBill(bill)}>
                          Attachments
                        </Button>
                        <Button
                          size="md"
                          variant="secondary"
                          onClick={() => toggleHistory(bill.id)}
                        >
                          {expandedId === bill.id ? "Hide" : "History"}
                        </Button>
                        <Link href={`/print/bills/${bill.id}`}>
                          <Button size="md" variant="secondary">
                            View &amp; Print
                          </Button>
                        </Link>
                        <Button
                          size="md"
                          variant="secondary"
                          onClick={() => downloadPdf(bill)}
                          disabled={downloadingId === bill.id}
                        >
                          {downloadingId === bill.id ? "Downloading…" : "PDF"}
                        </Button>
                        <Button
                          size="md"
                          variant="secondary"
                          onClick={() => setEmailingBill(bill)}
                        >
                          Email
                        </Button>
                      </div>
                    </Td>
                  </tr>
                  {expandedId === bill.id ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="border-b border-border bg-bg px-4 py-5"
                      >
                        <ApprovalHistoryPanel
                          loading={loadingHistoryId === bill.id}
                          instance={history[bill.id]}
                        />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))}
            </tbody>
          </Table>
        ) : null}
        <TablePager view={view} noun="bills" />
      </Card>

      {emailingBill ? (
        <EmailPdfModal
          title={`Email Vendor Bill ${emailingBill.bill_number}`}
          description={`Sends vendor bill ${emailingBill.bill_number} (${formatMoney(emailingBill.amount_minor)}) as a PDF attachment.`}
          defaultTo={vendorById.get(emailingBill.vendor_id)?.contact_email}
          onClose={() => setEmailingBill(null)}
          onSend={(to) => billsApi.email(emailingBill.id, to)}
        />
      ) : null}

      {attachmentBill ? (
        <BillAttachmentsModal bill={attachmentBill} onClose={() => setAttachmentBill(null)} />
      ) : null}
      {payingBill ? (
        <BillPaymentModal
          bill={payingBill}
          onClose={() => setPayingBill(null)}
          onSaved={() => {
            setPayingBill(null);
            bills.reload();
          }}
        />
      ) : null}

      {creating ? (
        <NewBillModal
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            bills.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function NewBillModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const vendors = useApiResource(() => vendorsApi.list());
  const departments = useApiResource(() => departmentsApi.list());
  const accounts = useApiResource(() => chartAccountsApi.list());
  const expenditureCategories = useApiResource(() => accountingCategoriesApi.list("expenditure"));
  const taxCodes = useApiResource(() => taxCodesApi.list());
  const { showToast } = useToast();
  const { user } = useAuth();
  const [vendorId, setVendorId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [creatingVendor, setCreatingVendor] = useState(false);
  // Vendors added from this form, kept as options alongside the list.
  const [createdVendors, setCreatedVendors] = useState<Vendor[]>([]);
  const vendorOptions = withCreated(vendors.data, createdVendors);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [createdAccounts, setCreatedAccounts] = useState<ChartAccount[]>([]);
  const [billNumber, setBillNumber] = useState("");
  const [billDate, setBillDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [expenseAccountCode, setExpenseAccountCode] = useState("");
  const [accountingCategoryId, setAccountingCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  // The VAT the vendor charged: their country's standard rate first, as on
  // an invoice. Recorded as input VAT the VAT report sets against output VAT.
  const vat = useVatChoice(() => billsApi.vatOptions());
  const netMinor = toMinorUnits(amount);
  const [vatTaxCodeId, setVatTaxCodeId] = useState("");
  const [whtTaxCodeId, setWhtTaxCodeId] = useState("");
  const vatTaxCodes = (taxCodes.data ?? []).filter((code) => code.is_active && code.kind === "vat");
  const whtTaxCodes = (taxCodes.data ?? []).filter((code) => code.is_active && code.kind === "wht");
  const [whtCategory, setWhtCategory] = useState<"" | "goods" | "services">("");
  const [description, setDescription] = useState("");
  const [goodsReceiptId, setGoodsReceiptId] = useState("");
  const [postNow, setPostNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  // D2: posted goods receipts from this vendor that no bill invoices yet.
  // Fails (and the field hides) when inventory is off or not visible.
  const receipts = useApiResource(
    () =>
      vendorId
        ? goodsReceiptsApi.list({ vendorId, unbilled: true })
        : Promise.resolve([] as GoodsReceipt[]),
    [vendorId],
  );
  const linkable = (receipts.data ?? []).filter((receipt) => receipt.accrued_minor);
  const linked = linkable.find((receipt) => receipt.id === goodsReceiptId);

  const expenseAccounts = withCreated(accounts.data, createdAccounts)
    .filter((account) => account.type === "expense" && account.is_active)
    .sort(byNumber);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const bill = await billsApi.create({
        vendor_id: vendorId,
        bill_number: billNumber,
        bill_date: billDate,
        due_date: dueDate,
        expense_account_code: expenseAccountCode,
        accounting_category_id: accountingCategoryId || null,
        department_id: departmentId || null,
        amount_minor: netMinor,
        ...(vatTaxCodeId ? { vat_tax_code_id: vatTaxCodeId } : vatBody(vat)),
        ...(whtTaxCodeId ? { wht_tax_code_id: whtTaxCodeId } : { wht_category: whtCategory || null }),
        description: description || null,
        goods_receipt_id: goodsReceiptId || null,
      });
      if (postNow) {
        try {
          const approved = await billsApi.approve(bill.id);
          showToast(
            approved.status === "approved"
              ? `Bill ${bill.bill_number} posted: the expense and accounts payable`
              : `Bill ${bill.bill_number} saved; it posts once its approvals are complete`,
            "good",
          );
        } catch (err) {
          showToast(
            `Bill ${bill.bill_number} saved as a draft, not posted: ${err instanceof ApiError ? String(err.detail ?? err.message) : "approval failed"}`,
            "bad",
          );
        }
      } else {
        showToast(`Bill ${bill.bill_number} saved as a draft`, "good");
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
    <Modal title="New Vendor Bill" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <Label htmlFor="vendor">Vendor</Label>
            {canCreateCounterparties(user?.role) ? (
              <Button type="button" size="md" variant="secondary" onClick={() => setCreatingVendor(true)}>
                + New Vendor
              </Button>
            ) : null}
          </div>
          <Select
            id="vendor"
            value={vendorId}
            onChange={(event) => {
              setVendorId(event.target.value);
              setGoodsReceiptId("");
            }}
            required
          >
            <option value="">Select vendor</option>
            {vendorOptions.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="billDepartment">Department (optional)</Label>
          <Select id="billDepartment" value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
            <option value="">Unallocated</option>
            {(departments.data ?? []).map((department: Department) => <option key={department.id} value={department.id}>{department.name}</option>)}
          </Select>
        </div>
        {vendorId && !receipts.error && linkable.length > 0 ? (
          <div>
            <Label htmlFor="goodsReceipt">Goods receipt (if this bill covers received stock)</Label>
            <Select
              id="goodsReceipt"
              value={goodsReceiptId}
              onChange={(event) => {
                const receipt = linkable.find((option) => option.id === event.target.value);
                setGoodsReceiptId(event.target.value);
                if (receipt?.accrued_minor && !amount) setAmount(String(fromMinorUnits(receipt.accrued_minor)));
              }}
            >
              <option value="">Not for a goods receipt</option>
              {linkable.map((receipt) => (
                <option key={receipt.id} value={receipt.id}>
                  {receipt.grn_number} · {receipt.po_number} · {formatMoney(receipt.accrued_minor ?? 0)}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-micro text-ink-soft">
              {linked
                ? `Approving clears the ${formatMoney(linked.accrued_minor ?? 0)} accrued as goods received not invoiced. Any difference from the amount below (a price change, delivery or non-stock lines) goes to the expense account.`
                : "Link the delivery this bill invoices so approving it clears goods received not invoiced instead of expensing the stock twice."}
            </p>
          </div>
        ) : null}
        <div>
          <Label htmlFor="billNumber">Vendor Bill Number</Label>
          <Input
            id="billNumber"
            value={billNumber}
            onChange={(event) => setBillNumber(event.target.value)}
            placeholder="e.g. INV-1004"
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="billDate">Vendor Bill Date</Label>
            <Input
              id="billDate"
              type="date"
              value={billDate}
              onChange={(event) => setBillDate(event.target.value)}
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
            <Label htmlFor="expenseAccount">{linked ? "Price Difference Account" : "Expense Account"}</Label>
            {canCreateCounterparties(user?.role) ? (
              <Button type="button" size="md" variant="secondary" onClick={() => setCreatingAccount(true)}>
                + New Account
              </Button>
            ) : null}
          </div>
          <Select
            id="expenseAccount"
            value={expenseAccountCode}
            onChange={(event) => { setExpenseAccountCode(event.target.value); setAccountingCategoryId(""); }}
            required
          >
            <option value="">Select expense account</option>
            {expenseAccounts.map((account) => (
              <option key={account.id} value={account.code}>
                {accountLabel(account)} · {account.category === "cost_of_sales" ? "cost of sales" : "overheads"}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="accountingCategory">Expenditure category (optional)</Label>
          <Select
            id="accountingCategory"
            value={accountingCategoryId}
            onChange={(event) => {
              const categoryId = event.target.value;
              setAccountingCategoryId(categoryId);
              const category = (expenditureCategories.data ?? []).find((item) => item.id === categoryId);
              if (category) setExpenseAccountCode(category.chart_account_code);
            }}
          >
            <option value="">No category selected</option>
            {(expenditureCategories.data ?? []).filter((category) => category.is_active).map((category) => (
              <option key={category.id} value={category.id}>{category.code} · {category.name}</option>
            ))}
          </Select>
          <p className="mt-1 text-micro text-ink-soft">Selecting a category automatically selects its mapped expense account.</p>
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
        <div>
          <Label htmlFor="vatTaxCode">VAT tax code (optional)</Label>
          <Select id="vatTaxCode" value={vatTaxCodeId} onChange={(event) => setVatTaxCodeId(event.target.value)}>
            <option value="">Use manual VAT treatment</option>
            {vatTaxCodes.map((code) => <option key={code.id} value={code.id}>{code.code} · {code.name}</option>)}
          </Select>
          <p className="mt-1 text-micro text-ink-soft">A selected code resolves its rate using the bill date and your organisation&apos;s country.</p>
        </div>
        {vatTaxCodeId ? (
          <p className="text-micro text-ink-soft">VAT will be calculated from the selected tax code. Clear the code to enter VAT manually.</p>
        ) : (
        <div className="flex flex-col gap-1">
          <VatFields
            choice={vat}
            netMinor={netMinor}
            totalLabel="Bill total"
            otherHint="For a vendor charging another country's VAT or a special rate. The name is printed on the bill."
          />
          <p className="text-micro text-ink-soft">
            Enter the VAT shown on the supplier&apos;s invoice here. Goods receipts do not record VAT; link this bill to its goods receipt above when it covers stock already received.
          </p>
        </div>
        )}
        <div>
          <Label htmlFor="whtTaxCode">Withholding tax code (optional)</Label>
          <Select id="whtTaxCode" value={whtTaxCodeId} onChange={(event) => setWhtTaxCodeId(event.target.value)}>
            <option value="">Use manual WHT category</option>
            {whtTaxCodes.map((code) => <option key={code.id} value={code.id}>{code.code} · {code.name}</option>)}
          </Select>
        </div>
        {!whtTaxCodeId ? (
        <div>
          <Label htmlFor="whtCategory">WHT Category</Label>
          <Select
            id="whtCategory"
            value={whtCategory}
            onChange={(event) =>
              setWhtCategory(event.target.value as "" | "goods" | "services")
            }
          >
            <option value="">None</option>
            <option value="goods">Goods</option>
            <option value="services">Services</option>
          </Select>
          <p className="mt-1 text-micro text-ink-soft">Withholding tax is worked out on the amount before VAT.</p>
        </div>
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
        <label className="flex items-start gap-2 text-body">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={postNow}
            onChange={(event) => setPostNow(event.target.checked)}
          />
          <span>
            Post to the books now (approve)
            <span className="block text-micro text-ink-soft">
              Records the expense in the profit and loss account and the amount in accounts payable until it&apos;s paid. Untick to keep it as a draft for someone else to approve.
            </span>
          </span>
        </label>
        <div className="mt-auto flex justify-end gap-3 pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Creating…" : "Create Vendor Bill"}
          </Button>
        </div>
      </form>
      {creatingVendor ? (
        <VendorCreateModal
          onClose={() => setCreatingVendor(false)}
          onCreated={(vendor) => {
            setCreatedVendors((current) => [...current, vendor]);
            // Same as picking a vendor from the list: a receipt belongs to
            // one vendor, and a vendor created just now has none to link.
            setVendorId(vendor.id);
            setGoodsReceiptId("");
            setCreatingVendor(false);
          }}
        />
      ) : null}
      {creatingAccount ? (
        <AccountCreateModal
          categories={["operating_expense", "cost_of_sales"]}
          onClose={() => setCreatingAccount(false)}
          onCreated={(account) => {
            setCreatedAccounts((current) => [...current, account]);
            setExpenseAccountCode(account.code);
            setCreatingAccount(false);
          }}
        />
      ) : null}
    </Modal>
  );
}



function BillPaymentModal({
  bill,
  onClose,
  onSaved,
}: {
  bill: Bill;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(fromMinorUnits(bill.outstanding_minor).toFixed(2));
  const [payments, setPayments] = useState<BillPayment[]>([]);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [cashAccountCode, setCashAccountCode] = useState("");
  const bankAccounts = useApiResource(() => companyBankAccountsApi.list());
  const selectedCashAccountCode =
    cashAccountCode || bankAccounts.data?.[0]?.chart_account_code || "";

  useEffect(() => {
    let active = true;
    billsApi.payments(bill.id)
      .then((rows) => { if (active) setPayments(rows); })
      .catch(() => { if (active) setError("Could not load payment history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bill.id]);

  async function recordPayment() {
    const amountMinor = toMinorUnits(amount);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > bill.outstanding_minor) {
      setError("Enter a positive amount no greater than the outstanding balance.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await billsApi.pay(bill.id, amountMinor, selectedCashAccountCode || undefined);
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Payment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function reversePayment(payment: BillPayment) {
    if (reason.trim().length < 3) {
      setError("Enter a reason before reversing this payment.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await billsApi.reversePayment(bill.id, payment.id, reason.trim());
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Payment reversal failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Payments · ${bill.bill_number}`} onClose={onClose} size="lg">
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 rounded-panel bg-bg p-4 text-sm">
          <div><div className="text-ink-soft">Paid</div><strong>{formatMoney(bill.paid_minor)}</strong></div>
          <div><div className="text-ink-soft">Outstanding</div><strong>{formatMoney(bill.outstanding_minor)}</strong></div>
        </div>
        {bill.outstanding_minor > 0 ? (
          <div className="space-y-2">
            <Label htmlFor="bill-payment-amount">Payment amount</Label>
            <Input
              id="bill-payment-amount"
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
            <Label htmlFor="bill-payment-account">Pay from bank account</Label>
            <Select
              id="bill-payment-account"
              value={selectedCashAccountCode}
              onChange={(event) => setCashAccountCode(event.target.value)}
              disabled={bankAccounts.loading || (bankAccounts.data ?? []).length === 0}
              required
            >
              {(bankAccounts.data ?? []).map((account: CompanyBankAccount) => (
                <option key={account.id} value={account.chart_account_code}>
                  {account.bank_name} · {account.account_name} · {account.account_number}
                </option>
              ))}
            </Select>
            {bankAccounts.error ? <p className="text-xs text-bad">Could not load bank accounts: {bankAccounts.error}</p> : null}
            {!bankAccounts.loading && (bankAccounts.data ?? []).length === 0 ? (
              <p className="text-xs text-ink-soft">No company bank accounts are configured. Add one under Bank Reconciliation before recording this payment.</p>
            ) : null}
            <Button onClick={recordPayment} disabled={submitting || bankAccounts.loading || !selectedCashAccountCode}>
              {submitting ? "Saving…" : "Record payment"}
            </Button>
          </div>
        ) : null}
        <div className="space-y-3">
          <h3 className="text-sm font-bold">Payment history</h3>
          {loading ? <LoadingState /> : null}
          {!loading && payments.length === 0 ? <p className="text-sm text-ink-soft">No payments recorded yet.</p> : null}
          {payments.map((payment) => {
            const reversed = payments.some((item) => item.reversal_of_id === payment.id);
            return (
              <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border p-3">
                <div>
                  <div className="font-semibold">{formatMoney(payment.amount_minor)} · {formatDate(payment.payment_date)}</div>
                  <div className="text-xs text-ink-soft">
                    {payment.reversal_of_id ? `Reversal: ${payment.reason ?? "No reason supplied"}` : reversed ? "Reversed" : payment.cash_account_code}
                  </div>
                </div>
                {!payment.reversal_of_id && !reversed ? (
                  <Button size="sm" variant="secondary" className="border-bad text-bad" disabled={submitting || bill.status === "void"} onClick={() => reversePayment(payment)}>
                    Reverse payment
                  </Button>
                ) : null}
              </div>
            );
          })}
          {payments.some((payment) => !payment.reversal_of_id && !payments.some((item) => item.reversal_of_id === payment.id)) ? (
            <div className="space-y-2">
              <Label htmlFor="bill-payment-reason">Reason for reversal</Label>
              <Input id="bill-payment-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Bank transfer returned" />
            </div>
          ) : null}
        </div>
        {error ? <p role="alert" className="text-sm text-bad">{error}</p> : null}
      </div>
    </Modal>
  );
}


function BillAttachmentsModal({
  bill,
  onClose,
}: {
  bill: Bill;
  onClose: () => void;
}) {
  const attachmentResource = useApiResource(
    () => billsApi.attachments(bill.id),
    [bill.id],
  );
  const attachments = attachmentResource.data ?? [];
  const loading = attachmentResource.loading;
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    if (!file || !title.trim()) {
      setError("Enter a title and choose a file.");
      return;
    }
    const form = new FormData();
    form.append("title", title.trim());
    form.append("file", file);
    setUploading(true);
    setError("");
    try {
      await billsApi.uploadAttachment(bill.id, form);
      setTitle("");
      setFile(null);
      attachmentResource.reload();
    } catch (err) {
      setError(err instanceof ApiError ? String(err.detail ?? err.message) : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal title={`Attachments · ${bill.bill_number}`} onClose={onClose} size="lg">
      <div className="space-y-5">
        <form onSubmit={upload} className="space-y-3">
          <div>
            <Label htmlFor="bill-attachment-title">Attachment title</Label>
            <Input id="bill-attachment-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
          </div>
          <div>
            <Label htmlFor="bill-attachment-file">File (PDF, image or Word document; max 10 MB)</Label>
            <input
              id="bill-attachment-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.doc,.docx"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              className="block w-full text-sm"
            />
          </div>
          <Button type="submit" disabled={uploading || !file || !title.trim()}>
            {uploading ? "Uploading…" : "Upload attachment"}
          </Button>
        </form>
        {error || attachmentResource.error ? <p role="alert" className="text-sm text-bad">{error || attachmentResource.error}</p> : null}
        <div className="space-y-2">
          <h3 className="text-sm font-bold">Saved attachments</h3>
          {loading ? <LoadingState /> : null}
          {!loading && attachments.length === 0 ? <p className="text-sm text-ink-soft">No attachments uploaded.</p> : null}
          {attachments.map((attachment) => (
            <div key={attachment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-border p-3">
              <div>
                <div className="text-sm font-semibold">{attachment.title}</div>
                <div className="text-xs text-ink-soft">{attachment.file_name} · {(attachment.size_bytes / 1024).toFixed(0)} KB</div>
              </div>
              {attachment.storage_url ? (
                <a href={attachment.storage_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-primary hover:underline">Open file</a>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
