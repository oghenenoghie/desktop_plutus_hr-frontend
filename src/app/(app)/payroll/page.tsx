"use client";

import { useRouter } from "next/navigation";
import { BadgeCheck, FilePenLine, HandCoins } from "lucide-react";
import { useMemo, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { TaxSettingsNotice } from "@/components/tax-settings-notice";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { SortTh, TablePager } from "@/components/ui/data-table";
import { Input, Label } from "@/components/ui/input";
import { KpiTile } from "@/components/ui/kpi-tile";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { payRunsApi } from "@/lib/api/endpoints";
import { formatDate, formatMoney, titleCase } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { payRunStatusLabel } from "@/lib/pay-runs";
import { useTableView } from "@/lib/table-view";
import type { PayRun } from "@/lib/types";
import { useIsPhone } from "@/lib/ui-preferences";

export default function PayrollPage() {
  const router = useRouter();
  const payRuns = useApiResource(() => payRunsApi.list());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const runs = useMemo(() => payRuns.data ?? [], [payRuns.data]);
  const filteredRuns = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return runs.filter((run) => {
      const matchesSearch = !query ||
        [run.frequency, run.period_start, run.period_end, payRunStatusLabel(run)]
          .some((value) => String(value).toLocaleLowerCase().includes(query));
      return matchesSearch && (statusFilter === "all" || (statusFilter === "awaiting_payment" ? run.status === "locked" && !run.disbursed_at : run.status === statusFilter));
    });
  }, [runs, search, statusFilter]);
  const draftCount = runs.filter((run) => run.status === "draft").length;
  const reviewCount = runs.filter((run) => run.status === "validated").length;
  const unpaidCount = runs.filter((run) => run.status === "locked" && !run.disbursed_at).length;

  const isPhone = useIsPhone();
  const view = useTableView(filteredRuns, {
    period: (run) => run.period_start,
    frequency: (run) => titleCase(run.frequency),
    employees: (run) => run.employee_count,
    // Payslips are only written when a run is posted; before that there is
    // no total to sort by.
    gross: (run) => (run.locked_at ? run.gross_minor : null),
    net: (run) => (run.locked_at ? run.net_minor : null),
    status: (run) => payRunStatusLabel(run),
    posted: (run) => run.locked_at,
  });
  const toggleFilter = (status: string) => setStatusFilter((current) => (current === status ? "all" : status));
  const openLabel = (run: PayRun) => (run.status === "draft" || run.status === "validated" ? "Review & Post" : "View");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll Runs"
        subtitle="Multi-frequency runs with full audit trail"
        action={<Button onClick={() => router.push("/payroll/new")}>New Pay Run</Button>}
      />

      <TaxSettingsNotice />

      <section aria-labelledby="payroll-workflow-overview" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 id="payroll-workflow-overview" className="text-title font-extrabold tracking-tight text-ink">Run workflow</h2>
            <p className="mt-0.5 text-caption font-semibold text-ink-soft">Track each run from draft through validation, posting and payment.</p>
          </div>
          <span className="text-caption font-semibold text-ink-soft" aria-live="polite">{runs.length.toLocaleString("en-NG")} total runs</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <KpiTile
            icon={FilePenLine}
            label="Draft runs"
            value={payRuns.data ? draftCount.toLocaleString("en-NG") : "—"}
            caption="Awaiting validation"
            pressed={statusFilter === "draft"}
            onPress={() => toggleFilter("draft")}
          />
          <KpiTile
            icon={BadgeCheck}
            label="Ready to post"
            value={payRuns.data ? reviewCount.toLocaleString("en-NG") : "—"}
            caption="Validated runs"
            pressed={statusFilter === "validated"}
            onPress={() => toggleFilter("validated")}
          />
          <KpiTile
            icon={HandCoins}
            label="Awaiting payment"
            value={payRuns.data ? unpaidCount.toLocaleString("en-NG") : "—"}
            caption="Posted, not marked paid"
            attention={unpaidCount > 0}
            pressed={statusFilter === "awaiting_payment"}
            onPress={() => toggleFilter("awaiting_payment")}
          />
        </div>
      </section>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-title font-extrabold tracking-tight text-ink">Pay run register</h2>
            <p className="mt-0.5 text-caption font-semibold text-ink-soft">Search, review and open a payroll cycle.</p>
          </div>
          {(search || statusFilter !== "all") ? <Button size="sm" variant="ghost" onClick={() => { setSearch(""); setStatusFilter("all"); }}>Clear filters</Button> : null}
        </div>
        <div className="mb-4 grid grid-cols-1 gap-3 border-b border-border pb-4 sm:grid-cols-[minmax(220px,1fr)_190px]">
          <div>
            <Label htmlFor="payroll-search">Find a pay run</Label>
            <Input id="payroll-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search frequency, period or status" />
          </div>
          <div>
            <Label htmlFor="payroll-status">Run status</Label>
            <Select id="payroll-status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">All statuses</option>
              <option value="awaiting_payment">Awaiting payment</option>
              {[...new Set(runs.map((run) => run.status))].sort().map((status) => <option key={status} value={status}>{titleCase(status)}</option>)}
            </Select>
          </div>
          <p className="text-caption font-semibold text-ink-soft sm:col-span-2" aria-live="polite">Showing {filteredRuns.length.toLocaleString("en-NG")} of {runs.length.toLocaleString("en-NG")} pay runs</p>
        </div>
        {payRuns.loading ? <LoadingState /> : null}
        {payRuns.error ? <ErrorState message={payRuns.error} /> : null}
        {payRuns.data && runs.length === 0 ? (
          <EmptyState label="No pay runs have been created yet. Create a run to begin the payroll workflow." />
        ) : null}
        {payRuns.data && runs.length > 0 && filteredRuns.length === 0 ? (
          <EmptyState label="No pay runs match these filters. Try another search or select all statuses." />
        ) : null}
        {payRuns.data && filteredRuns.length > 0 && isPhone ? (
          <ul className="divide-y divide-border">
            {view.rows.map((run) => (
              <li key={run.id} className="py-4 first:pt-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-title font-extrabold leading-tight">
                      {formatDate(run.period_start)} – {formatDate(run.period_end)}
                    </div>
                    <div className="mt-0.5 text-caption font-semibold text-ink-soft">
                      {titleCase(run.frequency)} · {run.employee_count} employee{run.employee_count === 1 ? "" : "s"}
                    </div>
                  </div>
                  <StatusBadge status={run.status} label={payRunStatusLabel(run)} />
                </div>
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="text-body font-extrabold">
                    {run.locked_at ? (
                      <>
                        {formatMoney(run.net_minor)} <span className="font-semibold text-ink-soft">net</span>
                      </>
                    ) : (
                      <span className="font-semibold text-ink-soft">Not posted</span>
                    )}
                  </div>
                  <Button variant="secondary" onClick={() => router.push(`/payroll/${run.id}`)}>
                    {openLabel(run)}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {payRuns.data && filteredRuns.length > 0 && !isPhone ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="period">Period</SortTh>
                <SortTh view={view} column="frequency">Frequency</SortTh>
                <SortTh view={view} column="employees" align="right">Employees</SortTh>
                <SortTh view={view} column="gross" align="right">Gross</SortTh>
                <SortTh view={view} column="net" align="right">Net</SortTh>
                <SortTh view={view} column="status">Status</SortTh>
                <SortTh view={view} column="posted">Posted</SortTh>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((run) => (
                <tr key={run.id}>
                  <Td className="whitespace-nowrap font-extrabold">
                    {formatDate(run.period_start)} – {formatDate(run.period_end)}
                  </Td>
                  <Td>{titleCase(run.frequency)}</Td>
                  <Td align="right">{run.employee_count}</Td>
                  {/* Payslips are only written when a run is posted. */}
                  <Td align="right">{run.locked_at ? formatMoney(run.gross_minor) : <span className="text-ink-soft">Not posted</span>}</Td>
                  <Td align="right">{run.locked_at ? formatMoney(run.net_minor) : <span className="text-ink-soft">—</span>}</Td>
                  <Td>
                    <StatusBadge status={run.status} label={payRunStatusLabel(run)} />
                  </Td>
                  <Td>{formatDate(run.locked_at)}</Td>
                  <Td align="right">
                    <Button size="md" variant="secondary" onClick={() => router.push(`/payroll/${run.id}`)}>
                      {openLabel(run)}
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
        {payRuns.data ? <TablePager view={view} noun="pay runs" /> : null}
      </Card>
    </div>
  );
}
