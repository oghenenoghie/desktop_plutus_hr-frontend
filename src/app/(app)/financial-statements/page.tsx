"use client";

import Link from "next/link";
import { useState } from "react";

import { type StatementRow, StatementTable, sectionRows } from "@/components/accounting/statement-table";
import { EmailPdfModal } from "@/components/email-pdf-modal";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { departmentsApi, financialStatementsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { IncomeStatement } from "@/lib/types";

// Sales less cost of sales is gross profit; plus other income, less
// overheads, is net profit — the same layout as the PDF.
function profitRows(statement: IncomeStatement): StatementRow[] {
  return [
    ...sectionRows(statement.sales, "Total sales"),
    ...sectionRows(statement.cost_of_sales, "Total cost of sales", { less: true }),
    { key: "gross-profit", label: "Gross profit", figure: statement.gross_profit_minor, kind: "result" },
    ...sectionRows(statement.other_income, "Total other income"),
    ...sectionRows(statement.overheads, "Total overheads", { less: true }),
    {
      key: "net-profit",
      label: statement.net_income_minor >= 0 ? "Net profit" : "Net loss",
      figure: statement.net_income_minor,
      kind: "grand",
    },
  ];
}

export default function FinancialStatementsPage() {
  const { showToast } = useToast();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // Empty means the whole organisation; otherwise only the ledger lines
  // allocated to that department.
  const [departmentId, setDepartmentId] = useState("");
  const departments = useApiResource(() => departmentsApi.list());
  const [downloadingIncomeStatement, setDownloadingIncomeStatement] =
    useState(false);
  const [emailingIncomeStatement, setEmailingIncomeStatement] = useState(false);

  const filters = {
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    departmentId: departmentId || undefined,
  };
  const incomeStatement = useApiResource(
    () => financialStatementsApi.incomeStatement(filters),
    [fromDate, toDate, departmentId],
  );
  // Never show one department's figures under another's name while the
  // next statement loads, or after it fails.
  const statement =
    incomeStatement.loading || incomeStatement.error ? null : incomeStatement.data;

  async function downloadIncomeStatementPdf() {
    setDownloadingIncomeStatement(true);
    try {
      await financialStatementsApi.downloadIncomeStatementPdf(
        filters,
        "income-statement.pdf",
      );
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? String(err.detail ?? err.message)
          : "Download failed.",
        "bad",
      );
    } finally {
      setDownloadingIncomeStatement(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Profit and Loss Account"
        subtitle="Income Statement, computed live from the general ledger"
      />

      <Card>
        <CardHeader
          title="Profit and Loss Account"
          subtitle="Sales, less cost of sales, is gross profit; less overheads — including depreciation and lease amortisation — net profit. Only accounts with something on them in the period appear."
          action={
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-48">
                <Label htmlFor="departmentId">Department</Label>
                <Select
                  id="departmentId"
                  value={departmentId}
                  onChange={(event) => setDepartmentId(event.target.value)}
                  disabled={departments.loading || Boolean(departments.error)}
                >
                  <option value="">All departments</option>
                  {(departments.data ?? []).map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-40">
                <Label htmlFor="fromDate">From</Label>
                <Input
                  id="fromDate"
                  type="date"
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </div>
              <div className="w-40">
                <Label htmlFor="toDate">To</Label>
                <Input
                  id="toDate"
                  type="date"
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </div>
              <Button
                variant="secondary"
                onClick={downloadIncomeStatementPdf}
                disabled={downloadingIncomeStatement}
              >
                {downloadingIncomeStatement ? "Downloading…" : "PDF"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setEmailingIncomeStatement(true)}
              >
                Email
              </Button>
            </div>
          }
        />
        {incomeStatement.loading ? <LoadingState /> : null}
        {incomeStatement.error ? (
          <ErrorState message={incomeStatement.error} />
        ) : null}
        {departments.error ? (
          <p className="mb-4 text-caption text-ink-soft">
            Departments couldn&apos;t be loaded, so the statement covers the whole organisation.
          </p>
        ) : null}
        {statement ? (
          <div className="mx-auto max-w-[760px]">
            {statement.department_name ? (
              <p className="mb-4 rounded-md bg-bg px-3 py-2 text-caption text-ink-soft">
                <span className="font-bold text-ink">{statement.department_name} only.</span>{" "}
                Counts only ledger lines allocated to this department, such as payroll for its
                staff. Postings without a department — invoices, bills and depreciation, for
                example — are left out.
              </p>
            ) : statement.assets_awaiting_depreciation > 0 ? (
              <p className="mb-4 rounded-md bg-warn-tint px-3 py-2 text-caption text-warn-ink">
                {statement.assets_awaiting_depreciation === 1
                  ? "1 fixed asset has"
                  : `${statement.assets_awaiting_depreciation} fixed assets have`}{" "}
                no depreciation or amortisation posted for this period, so it isn&apos;t in these figures yet.
                Depreciation reaches the profit and loss account once it&apos;s run on the{" "}
                <Link href="/fixed-assets" className="font-bold underline">
                  Fixed Asset Register
                </Link>{" "}
                (monthly, or the year-end run).
              </p>
            ) : null}
            <StatementTable rows={profitRows(statement)} />
          </div>
        ) : null}
      </Card>

      {emailingIncomeStatement ? (
        <EmailPdfModal
          title="Email Income Statement"
          description="No default recipient exists for an internal financial statement — enter the address to send it to."
          onClose={() => setEmailingIncomeStatement(false)}
          onSend={(to) => financialStatementsApi.emailIncomeStatement(to, filters)}
        />
      ) : null}
    </div>
  );
}
