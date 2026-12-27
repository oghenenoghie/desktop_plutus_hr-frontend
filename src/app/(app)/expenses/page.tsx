"use client";

import { Fragment, useState } from "react";

import { ApprovalHistoryPanel } from "@/components/approval-history-panel";
import { ExpenseCategoryField, useExpenseCategoryChoice } from "@/components/expense-category-field";
import { ExpensePolicyLimitsCard } from "@/components/expense-policy-limits";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { SortTh, TablePager } from "@/components/ui/data-table";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { accountingCategoriesApi, approvalInstancesApi, companyBankAccountsApi, directExpendituresApi, expensesApi, departmentsApi } from "@/lib/api/endpoints";
import { currencyLabel, formatDate, formatMoney, fromMinorUnits, toMinorUnits } from "@/lib/format";
import { useAuth } from "@/lib/auth/auth-context";
import { useApiResource } from "@/lib/hooks";
import { useTableView } from "@/lib/table-view";
import type { AccountingCategory, ApprovalInstance, CompanyBankAccount, Department, DirectExpenditure, DirectExpenditureCreateBody, Expense, ExpenseCreateBody, ExpenseStatus } from "@/lib/types";

const NEXT_ACTION: Partial<Record<ExpenseStatus, { label: string; run: (id: string) => Promise<unknown> }>> = {
  pending: { label: "Approve", run: (id) => expensesApi.approve(id) },
  approved: { label: "Reimburse", run: (id) => expensesApi.reimburse(id) },
};

export default function ExpensesPage() {
  const { user } = useAuth();
  const canViewAll = ["admin", "payroll_manager", "accountant", "manager", "auditor"].includes(user?.role ?? "");
  const canManageExpenses = ["admin", "payroll_manager", "accountant"].includes(user?.role ?? "");
  const expenses = useApiResource(() => canViewAll ? expensesApi.list() : expensesApi.mine(), [canViewAll]);
  const view = useTableView(expenses.data ?? [], {
    category: (expense) => expense.category,
    description: (expense) => expense.description,
    date: (expense) => expense.expense_date,
    amount: (expense) => expense.amount_minor,
    status: (expense) => expense.status,
  });
  const directExpenditures = useApiResource(() => canManageExpenses ? directExpendituresApi.list() : Promise.resolve([]), [canManageExpenses]);
  const expenditureCategories = useApiResource(() => canManageExpenses ? accountingCategoriesApi.list("expenditure") : Promise.resolve([]), [canManageExpenses]);
  const companyBankAccounts = useApiResource(() => canManageExpenses ? companyBankAccountsApi.list() : Promise.resolve([]), [canManageExpenses]);
  const departments = useApiResource(() => canManageExpenses ? departmentsApi.list() : Promise.resolve([]), [canManageExpenses]);
  const { showToast } = useToast();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const category = useExpenseCategoryChoice();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptUrl, setReceiptUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<Record<string, ApprovalInstance | null>>({});
  const [loadingHistoryId, setLoadingHistoryId] = useState<string | null>(null);
  const [directDescription, setDirectDescription] = useState("");
  const [directAmount, setDirectAmount] = useState("");
  const [directDate, setDirectDate] = useState(new Date().toISOString().slice(0, 10));
  const [directPayee, setDirectPayee] = useState("");
  const [directReference, setDirectReference] = useState("");
  const [directAccountingCategoryId, setDirectAccountingCategoryId] = useState("");
  const selectedDirectCategory = (expenditureCategories.data ?? []).find((item: AccountingCategory) => item.id === directAccountingCategoryId && item.is_active);
  const [directDepartmentId, setDirectDepartmentId] = useState("");
  const [directPaymentMethod, setDirectPaymentMethod] = useState<"cash" | "bank">("cash");
  const [directBankAccountId, setDirectBankAccountId] = useState("");
  const [savingDirect, setSavingDirect] = useState(false);

  async function act(run: (id: string) => Promise<unknown>, id: string, successMessage: string) {
    try {
      await run(id);
      showToast(successMessage, "good");
      expenses.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    }
  }

  async function submitExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountValue = Number(amount);
    const amountMinor = toMinorUnits(amount);
    if (!Number.isFinite(amountValue) || amountMinor <= 0) {
      showToast("Enter a valid expense amount greater than zero.", "bad");
      return;
    }
    const body: ExpenseCreateBody = {
      ...category.body(),
      description: description.trim(),
      amount_minor: amountMinor,
      expense_date: expenseDate,
      receipt_url: receiptUrl.trim() || null,
    };
    setSubmitting(true);
    try {
      await expensesApi.submit(body);
      showToast("Expense claim submitted for approval.", "good");
      category.reset();
      setDescription("");
      setAmount("");
      setReceiptUrl("");
      expenses.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Could not submit expense claim.", "bad");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitDirectExpenditure(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMinor = toMinorUnits(directAmount);
    if (amountMinor <= 0 || !selectedDirectCategory || !directDescription.trim()) {
      showToast("Complete the expenditure details and enter an amount greater than zero.", "bad");
      return;
    }
    if (directPaymentMethod === "bank" && !directBankAccountId) {
      showToast("Select the company bank account used for payment.", "bad");
      return;
    }
    const body: DirectExpenditureCreateBody = {
      expense_account_id: selectedDirectCategory.chart_account_id,
      accounting_category_id: selectedDirectCategory.id,
      department_id: directDepartmentId || null,
      payment_method: directPaymentMethod,
      bank_account_id: directPaymentMethod === "bank" ? directBankAccountId : null,
      category: selectedDirectCategory.name,
      description: directDescription.trim(),
      payee: directPayee.trim() || null,
      reference: directReference.trim() || null,
      amount_minor: amountMinor,
      expenditure_date: directDate,
    };
    setSavingDirect(true);
    try {
      await directExpendituresApi.create(body);
      showToast("Direct expenditure submitted for approval. The journal posts after final approval.", "good");
      setDirectDescription(""); setDirectAmount(""); setDirectPayee(""); setDirectReference("");
      setDirectAccountingCategoryId(""); setDirectDepartmentId(""); setDirectBankAccountId("");
      directExpenditures.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Could not record expenditure.", "bad");
    } finally {
      setSavingDirect(false);
    }
  }

  async function toggleHistory(expenseId: string) {
    if (expandedId === expenseId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(expenseId);
    if (history[expenseId] === undefined) {
      setLoadingHistoryId(expenseId);
      try {
        const result = await approvalInstancesApi.forRequest("expense", expenseId);
        setHistory((prev) => ({ ...prev, [expenseId]: result }));
      } catch (err) {
        showToast(
          err instanceof ApiError ? String(err.detail ?? err.message) : "Failed to load history.",
          "bad",
        );
      } finally {
        setLoadingHistoryId(null);
      }
    }
  }

  return (
    <div>
      <PageHeader title="Expenses" subtitle={canViewAll ? "Employee claims and direct business expenditure" : "Submit and track your expense claims"} />

      {canManageExpenses ? (
        <Card className="mb-5">
          <div className="mb-4"><h2 className="text-lg font-semibold">Record direct expenditure</h2><p className="text-sm text-muted-foreground">Submit a direct expenditure for maker-checker approval. The accounting journal posts only after final approval.</p></div>
          <form onSubmit={submitDirectExpenditure} className="grid gap-4 md:grid-cols-2">
            <div><Label htmlFor="direct-category">Expenditure category</Label><select id="direct-category" className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm" value={directAccountingCategoryId} onChange={(event) => setDirectAccountingCategoryId(event.target.value)} required><option value="">Select expenditure category</option>{(expenditureCategories.data ?? []).filter((item: AccountingCategory) => item.is_active).map((item: AccountingCategory) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></div>
            <div><Label htmlFor="direct-date">Payment date</Label><Input id="direct-date" type="date" value={directDate} onChange={(event) => setDirectDate(event.target.value)} required /></div>
            <div><Label>Mapped expense account</Label><div className="rounded-md border border-border bg-muted/30 px-3 py-2 text-sm">{selectedDirectCategory ? `${selectedDirectCategory.chart_account_number} · ${selectedDirectCategory.chart_account_name}` : "Choose a category to load its mapped account"}</div></div>
            <div><Label htmlFor="direct-department">Department (optional)</Label><select id="direct-department" className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm" value={directDepartmentId} onChange={(event) => setDirectDepartmentId(event.target.value)}><option value="">Unallocated</option>{(departments.data ?? []).map((department: Department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></div>
            <div><Label htmlFor="direct-amount">Amount ({currencyLabel()})</Label><Input id="direct-amount" type="number" min={fromMinorUnits(1)} step={fromMinorUnits(1)} value={directAmount} onChange={(event) => setDirectAmount(event.target.value)} required /></div>
            <div><Label htmlFor="direct-payment-method">Paid from</Label><select id="direct-payment-method" className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm" value={directPaymentMethod} onChange={(event) => setDirectPaymentMethod(event.target.value as "cash" | "bank")}><option value="cash">Cash</option><option value="bank">Company bank account</option></select></div>
            {directPaymentMethod === "bank" ? <div><Label htmlFor="direct-bank-account">Company bank account</Label><select id="direct-bank-account" className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm" value={directBankAccountId} onChange={(event) => setDirectBankAccountId(event.target.value)} required><option value="">Select bank account</option>{(companyBankAccounts.data ?? []).map((account: CompanyBankAccount) => <option key={account.id} value={account.id}>{account.bank_name} · {account.account_number}</option>)}</select></div> : null}
            <div><Label htmlFor="direct-payee">Payee (optional)</Label><Input id="direct-payee" value={directPayee} onChange={(event) => setDirectPayee(event.target.value)} maxLength={255} /></div>
            <div><Label htmlFor="direct-reference">Reference (optional)</Label><Input id="direct-reference" value={directReference} onChange={(event) => setDirectReference(event.target.value)} maxLength={100} /></div>
            <div className="md:col-span-2"><Label htmlFor="direct-description">Description</Label><Textarea id="direct-description" rows={2} value={directDescription} onChange={(event) => setDirectDescription(event.target.value)} maxLength={500} required /></div>
            <div className="md:col-span-2"><Button type="submit" disabled={savingDirect || !selectedDirectCategory || !directDescription.trim() || !directAmount || (directPaymentMethod === "bank" && !directBankAccountId)}>{savingDirect ? "Submitting…" : "Submit expenditure for approval"}</Button></div>
          </form>
          <div className="mt-5 border-t border-border pt-4"><h3 className="mb-3 font-semibold">Recent direct expenditures</h3>{directExpenditures.loading ? <LoadingState /> : null}{directExpenditures.error ? <ErrorState message={directExpenditures.error} /> : null}{directExpenditures.data?.length ? <Table><Thead><tr><Th>Category</Th><Th>Description</Th><Th>Date</Th><Th>Paid from</Th><Th>Status</Th><Th align="right">Amount</Th><Th align="right">Actions</Th></tr></Thead><tbody>{directExpenditures.data.map((item: DirectExpenditure) => <tr key={item.id}><Td>{item.category}</Td><Td>{item.description}</Td><Td>{formatDate(item.expenditure_date)}</Td><Td>{item.payment_method === "cash" ? "Cash" : item.payment_account_code}</Td><Td><StatusBadge status={item.status} /></Td><Td align="right">{formatMoney(item.amount_minor)}</Td><Td align="right"><div className="flex justify-end gap-2">{canManageExpenses && item.status === "pending_approval" && item.created_by !== user?.account_id ? <ConfirmActionButton action={async () => { try { const result = await directExpendituresApi.approve(item.id); showToast(result.status === "approved" ? "Direct expenditure approved and journal posted." : "Approval step recorded; awaiting the next approver.", "good"); directExpenditures.reload(); } catch (err) { showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Approval failed.", "bad"); } }} label="Approve" tone="primary" confirmTitle="Approve direct expenditure?" confirmMessage={`${item.category} — ${formatMoney(item.amount_minor)} will be submitted to the next approval step or posted if final.`} confirmLabel="Approve" /> : null}{canManageExpenses && item.status === "pending_approval" && item.created_by !== user?.account_id ? <ConfirmActionButton action={async () => { try { await directExpendituresApi.reject(item.id); showToast("Direct expenditure rejected; no journal was posted.", "good"); directExpenditures.reload(); } catch (err) { showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Rejection failed.", "bad"); } }} label="Reject" confirmTitle="Reject direct expenditure?" confirmMessage={`${item.category} — ${formatMoney(item.amount_minor)} will be rejected without posting a journal.`} confirmLabel="Reject" /> : null}</div></Td></tr>)}</tbody></Table> : <EmptyState label="No direct expenditures recorded yet." />}</div>
        </Card>
      ) : null}

      <Card className="mb-5">
        <form onSubmit={submitExpense} className="grid gap-4 md:grid-cols-2">
          <ExpenseCategoryField choice={category} placeholder="e.g. Transport" />
          <div><Label htmlFor="expense-date">Expense date</Label><Input id="expense-date" type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required /></div>
          <div><Label htmlFor="expense-amount">Amount ({currencyLabel()})</Label><Input id="expense-amount" type="number" min={fromMinorUnits(1)} step={fromMinorUnits(1)} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={`Amount in ${currencyLabel()}`} required /></div>
          <div><Label htmlFor="expense-receipt">Receipt URL (optional)</Label><Input id="expense-receipt" type="url" value={receiptUrl} onChange={(event) => setReceiptUrl(event.target.value)} placeholder="https://" /></div>
          <div className="md:col-span-2"><Label htmlFor="expense-description">Description</Label><Textarea id="expense-description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Explain what the expense was for" required maxLength={500} /></div>
          <div className="md:col-span-2"><Button type="submit" disabled={submitting || !category.ready || !description.trim() || !expenseDate || !amount}>{submitting ? "Submitting…" : "Submit expense claim"}</Button></div>
        </form>
      </Card>

      {canViewAll ? <ExpensePolicyLimitsCard canManage={canManageExpenses} /> : null}

      <Card>
        {expenses.loading ? <LoadingState /> : null}
        {expenses.error ? <ErrorState message={expenses.error} /> : null}
        {expenses.data && expenses.data.length === 0 ? (
          <EmptyState label="No expense claims yet." />
        ) : null}
        {expenses.data && expenses.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="category">Category</SortTh>
                <SortTh view={view} column="description">Description</SortTh>
                <SortTh view={view} column="date">Date</SortTh>
                <SortTh view={view} column="amount" align="right">Amount</SortTh>
                <SortTh view={view} column="status">Status</SortTh>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((expense: Expense) => {
                const next = NEXT_ACTION[expense.status];
                return (
                  <Fragment key={expense.id}>
                    <tr>
                      <Td>{expense.category}</Td>
                      <Td className="max-w-xs truncate">{expense.description}</Td>
                      <Td>{formatDate(expense.expense_date)}</Td>
                      <Td align="right">{formatMoney(expense.amount_minor)}</Td>
                      <Td>
                        <StatusBadge status={expense.status} />
                      </Td>
                      <Td align="right">
                        <div className="flex justify-end gap-2">
                          {canManageExpenses && expense.status === "pending" ? (
                            <ConfirmActionButton
                              action={() => act(expensesApi.reject, expense.id, "Expense claim rejected")}
                              label="Reject"
                              confirmTitle="Reject this expense claim?"
                              confirmMessage={`${expense.category} — ${formatMoney(expense.amount_minor)} will be rejected.`}
                              confirmLabel="Reject"
                            />
                          ) : null}
                          {canManageExpenses && next ? (
                            <ConfirmActionButton
                              action={() =>
                                act(
                                  next.run,
                                  expense.id,
                                  next.label === "Approve" ? "Expense claim approved" : "Expense marked reimbursed",
                                )
                              }
                              label={next.label}
                              tone="primary"
                              confirmTitle={`${next.label} this expense claim?`}
                              confirmMessage={`${expense.category} — ${formatMoney(expense.amount_minor)} will be marked ${next.label === "Approve" ? "approved" : "reimbursed"}.`}
                              confirmLabel={next.label}
                            />
                          ) : null}
                          {canViewAll ? (
                            <Button size="md" variant="secondary" onClick={() => toggleHistory(expense.id)}>
                              {expandedId === expense.id ? "Hide" : "History"}
                            </Button>
                          ) : null}
                        </div>
                      </Td>
                    </tr>
                    {expandedId === expense.id ? (
                      <tr>
                        <td colSpan={6} className="border-b border-border bg-bg px-4 py-5">
                          <ApprovalHistoryPanel
                            loading={loadingHistoryId === expense.id}
                            instance={history[expense.id]}
                          />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </Table>
        ) : null}
        <TablePager view={view} noun="claims" />
      </Card>
    </div>
  );
}
