"use client";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { SortTh, TablePager } from "@/components/ui/data-table";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { employeesApi, loansApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { useTableView } from "@/lib/table-view";

export default function LoansPage() {
  const { showToast } = useToast();
  const loans = useApiResource(() => loansApi.list());
  const employees = useApiResource(() => employeesApi.list());
  const employeeNames = new Map((employees.data ?? []).map((employee) => [employee.id, employee.full_name]));
  const view = useTableView(loans.data ?? [], {
    employee: (loan) => employeeNames.get(loan.employee_id),
    start: (loan) => loan.start_date,
    principal: (loan) => loan.principal_minor,
    installment: (loan) => loan.installment_minor,
    installments: (loan) => loan.num_installments,
    outstanding: (loan) => loan.outstanding_minor,
    status: (loan) => loan.status,
  });

  async function cancel(loanId: string) {
    try {
      await loansApi.cancel(loanId);
      showToast("Loan cancelled.", "good");
      loans.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    }
  }

  async function decide(loanId: string, decision: "approve" | "reject") {
    try {
      if (decision === "approve") {
        await loansApi.approve(loanId);
        showToast("Loan approved.", "good");
      } else {
        await loansApi.reject(loanId);
        showToast("Loan rejected.", "good");
      }
      loans.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    }
  }

  return (
    <div>
      <PageHeader title="Loans & Advances" subtitle="Requests, repayment schedules and payroll deductions" />

      <Card>
        {loans.loading ? <LoadingState /> : null}
        {loans.error ? <ErrorState message={loans.error} /> : null}
        {loans.data && loans.data.length === 0 ? <EmptyState label="No loans on record." /> : null}
        {loans.data && loans.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="employee">Employee</SortTh>
                <SortTh view={view} column="start">Start</SortTh>
                <SortTh view={view} column="principal" align="right">Principal</SortTh>
                <SortTh view={view} column="installment" align="right">Installment</SortTh>
                <SortTh view={view} column="installments" align="right">Installments</SortTh>
                <SortTh view={view} column="outstanding" align="right">Outstanding</SortTh>
                <SortTh view={view} column="status">Status</SortTh>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((loan) => (
                <tr key={loan.id}>
                  <Td>{employeeNames.get(loan.employee_id) ?? "Employee " + loan.employee_id.slice(0, 8)}</Td>
                  <Td>{formatDate(loan.start_date)}</Td>
                  <Td align="right">{formatMoney(loan.principal_minor)}</Td>
                  <Td align="right">{formatMoney(loan.installment_minor)}</Td>
                  <Td align="right">{loan.num_installments}</Td>
                  <Td align="right">{formatMoney(loan.outstanding_minor)}</Td>
                  <Td>
                    <StatusBadge status={loan.status} />
                  </Td>
                  <Td align="right">
                    {loan.status === "pending" ? (
                      <div className="flex items-center justify-end gap-2">
                        <Button size="md" onClick={() => decide(loan.id, "approve")}>
                          Approve
                        </Button>
                        <ConfirmActionButton
                          action={() => decide(loan.id, "reject")}
                          label="Reject"
                          tone="danger"
                          confirmTitle="Reject this loan request?"
                          confirmMessage="The employee will not receive this loan and no payroll deductions will be created."
                          confirmLabel="Reject Loan"
                        />
                      </div>
                    ) : loan.status === "active" ? (
                      <ConfirmActionButton
                        action={() => cancel(loan.id)}
                        label="Cancel"
                        tone="danger"
                        confirmTitle="Cancel this loan?"
                        confirmMessage="This stops all future installment deductions for this loan. This can't be undone."
                        confirmLabel="Cancel Loan"
                      />
                    ) : null}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        <TablePager view={view} noun="loans" />
      </Card>
    </div>
  );
}
