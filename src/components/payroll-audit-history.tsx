"use client";

import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { companyBankAccountsApi } from "@/lib/api/endpoints";
import { formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

const ACTION_LABELS: Record<string, string> = {
  "payroll_reconciliation.statement_line_classified": "Statement line classified as payroll",
  "payroll_reconciliation.statement_line_allocated": "Payroll payment allocated to payslip",
  "payroll_reconciliation.exception_resolved": "Payroll exception resolved",
  "payroll_reconciliation.exceptions_exported": "Payroll exceptions exported",
  "bank_reconciliation.session_completed": "Bank reconciliation session completed",
};

export function PayrollAuditHistory({ bankAccountId }: { bankAccountId: string }) {
  const history = useApiResource(
    () => companyBankAccountsApi.payrollAuditHistory(bankAccountId),
    [bankAccountId],
  );

  return (
    <Card>
      <CardHeader title="Payroll reconciliation audit history" />
      <p className="mb-4 text-sm text-ink-soft">
        Recorded actions for this bank account, including classification, payslip allocations,
        exception resolution and reconciliation closeout. Entries are read-only.
      </p>
      {history.loading ? <LoadingState /> : null}
      {history.error ? <ErrorState message={history.error} /> : null}
      {history.data && history.data.length === 0 ? (
        <EmptyState label="No payroll reconciliation audit events have been recorded for this bank account yet." />
      ) : null}
      {history.data && history.data.length > 0 ? (
        <div className="overflow-x-auto">
          <Table>
            <Thead>
              <tr>
                <Th>When</Th>
                <Th>Action</Th>
                <Th>Actor</Th>
                <Th>Details</Th>
              </tr>
            </Thead>
            <tbody>
              {history.data.map((entry) => (
                <tr key={entry.id}>
                  <Td>{formatDateTime(entry.created_at)}</Td>
                  <Td>
                    <div className="font-medium">{ACTION_LABELS[entry.action] ?? entry.action}</div>
                    <div className="font-mono text-[11px] text-ink-soft">{entry.entity_type}</div>
                  </Td>
                  <Td>
                    <div>{entry.account_id ?? "System"}</div>
                    {entry.role ? <div className="text-[11px] text-ink-soft">{entry.role.replace(/_/g, " ")}</div> : null}
                  </Td>
                  <Td>
                    <pre className="max-w-[360px] overflow-x-auto whitespace-pre-wrap break-all font-mono text-[11px]">
                      {JSON.stringify(entry.event_metadata, null, 2)}
                    </pre>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : null}
    </Card>
  );
}
