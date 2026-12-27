"use client";

import { useRouter } from "next/navigation";
import { Columns3, Download, EyeOff, Landmark, MoreHorizontal, UserCheck, UserMinus, Users, UserX } from "lucide-react";
import { useEffect, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Avatar } from "@/components/ui/avatar";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SortTh, TablePager } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { KpiTile } from "@/components/ui/kpi-tile";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { EmployeeImportCenter } from "@/components/employee-import-center";
import { departmentsApi, employeesApi, jobGradesApi, shiftsApi } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { downloadCsv } from "@/lib/csv";
import { formatMoney, titleCase } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { NIGERIAN_BANKS } from "@/lib/nigerian-banks";
import { useTableView } from "@/lib/table-view";
import type { Employee } from "@/lib/types";
import { useIsPhone } from "@/lib/ui-preferences";

type ColumnKey = "department" | "grade" | "shift" | "state" | "type" | "tin" | "gross";

// The employee's name, status and actions always show; the rest can be
// hidden. Shift starts hidden so the row fits a laptop beside the open menu.
const OPTIONAL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "department", label: "Department" },
  { key: "grade", label: "Job grade" },
  { key: "shift", label: "Shift" },
  { key: "state", label: "State" },
  { key: "type", label: "Type" },
  { key: "tin", label: "TIN" },
  { key: "gross", label: "Gross / period" },
];

// Null when the API withheld the figures from this role.
function grossOf(employee: Employee): number | null {
  const { basic_minor, housing_minor, transport_minor, other_earnings_minor } = employee;
  return basic_minor === null || housing_minor === null || transport_minor === null || other_earnings_minor === null
    ? null
    : basic_minor + housing_minor + transport_minor + other_earnings_minor;
}

export default function EmployeesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const canManageMasking = user?.role === "admin" || user?.role === "payroll_manager";
  const employees = useApiResource(() => employeesApi.list());
  const [bankAccountFor, setBankAccountFor] = useState<Employee | null>(null);
  const [search, setSearch] = useState("");
  const [lifecycleFilter, setLifecycleFilter] = useState("all");
  const [bulkImporting, setBulkImporting] = useState(false);
  const { showToast } = useToast();
  const departments = useApiResource(() => departmentsApi.list());
  const departmentsById = new Map((departments.data ?? []).map((department) => [department.id, department]));
  const jobGrades = useApiResource(() => jobGradesApi.list());
  const jobGradesById = new Map((jobGrades.data ?? []).map((jobGrade) => [jobGrade.id, jobGrade]));
  const shifts = useApiResource(() => shiftsApi.list());
  const shiftsById = new Map((shifts.data ?? []).map((shift) => [shift.id, shift]));

  const employeeRows = employees.data ?? [];
  const normalizedSearch = search.trim().toLocaleLowerCase();
  const filteredEmployees = employeeRows.filter((employee) => {
    const matchesSearch =
      !normalizedSearch ||
      [
        employee.full_name,
        employee.employee_number,
        employee.job_title ?? "",
        employee.state_of_residence,
        employee.tin ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(normalizedSearch));
    const matchesLifecycle =
      lifecycleFilter === "all" || employee.lifecycle_state === lifecycleFilter;
    return matchesSearch && matchesLifecycle;
  });
  const activeCount = employeeRows.filter((employee) => employee.lifecycle_state === "active").length;
  const missingTinCount = employeeRows.filter((employee) => !employee.tin).length;

  const isPhone = useIsPhone();
  const [hidden, setHidden] = useState<ColumnKey[]>(["shift"]);
  const shows = (key: ColumnKey) => !hidden.includes(key);
  const departmentOf = (employee: Employee) =>
    (employee.department_id && departmentsById.get(employee.department_id)?.name) || null;
  const gradeOf = (employee: Employee) => (employee.job_grade_id && jobGradesById.get(employee.job_grade_id)?.name) || null;
  const shiftOf = (employee: Employee) => (employee.shift_id && shiftsById.get(employee.shift_id)?.name) || null;
  const view = useTableView(filteredEmployees, {
    name: (employee) => employee.full_name,
    department: departmentOf,
    grade: gradeOf,
    shift: shiftOf,
    state: (employee) => employee.state_of_residence,
    type: (employee) => titleCase(employee.employment_type),
    tin: (employee) => (employee.tin ? "Valid" : "Missing"),
    gross: grossOf,
    status: (employee) => titleCase(employee.lifecycle_state),
  });

  // The directory as filtered, on every page. Pay and full tax numbers are
  // left out on purpose: a file can be forwarded to someone who couldn't
  // open this screen.
  function exportDirectory() {
    downloadCsv("plutus-employees.csv", [
      ["Staff ID", "Name", "Job title", "Department", "Job grade", "Shift", "State", "Type", "TIN", "Status"],
      ...filteredEmployees.map((employee) => [
        employee.employee_number,
        employee.full_name,
        employee.job_title ?? "",
        departmentOf(employee) ?? "",
        gradeOf(employee) ?? "",
        shiftOf(employee) ?? "",
        employee.state_of_residence,
        titleCase(employee.employment_type),
        employee.tin ? "Valid" : "Missing",
        titleCase(employee.lifecycle_state),
      ]),
    ]);
  }

  function actionsFor(employee: Employee) {
    return (
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="secondary" onClick={() => router.push(`/employees/${employee.id}`)}>
          View
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`More actions for ${employee.full_name}`}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-btn text-ink-soft hover:bg-surface-muted hover:text-ink data-[state=open]:bg-primary-tint data-[state=open]:text-primary-dark"
            >
              <MoreHorizontal size={18} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setBankAccountFor(employee)}>
              <Landmark strokeWidth={2.25} aria-hidden="true" />
              Bank Account
            </DropdownMenuItem>
            {canManageMasking ? (
              <DropdownMenuItem onSelect={() => toggleMasking(employee)}>
                <EyeOff strokeWidth={2.25} aria-hidden="true" />
                {employee.salary_masked ? "Unmask Salary" : "Mask Salary"}
              </DropdownMenuItem>
            ) : null}
            {employee.lifecycle_state === "active" ? (
              <DropdownMenuItem tone="bad" onSelect={() => router.push(`/settlement?employeeId=${employee.id}`)}>
                <UserMinus strokeWidth={2.25} aria-hidden="true" />
                Offboard
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  async function toggleMasking(employee: Employee) {
    try {
      await employeesApi.setSalaryMasked(employee.id, !employee.salary_masked);
      employees.reload();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
    }
  }

  return (
    <div>
      <PageHeader
        title="Employees"
        subtitle="Directory, TIN status and pay components"
        action={
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => setBulkImporting(true)}>
              Bulk Import
            </Button>
            <Button onClick={() => router.push("/employees/new")}>New Employee</Button>
          </div>
        }
      />

      <section aria-label="Employee directory overview" className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiTile
          icon={Users}
          label="Total employees"
          value={employees.data ? employeeRows.length.toLocaleString("en-NG") : "—"}
          caption="Records in this directory"
        />
        <KpiTile
          icon={UserCheck}
          label="Active employees"
          value={employees.data ? activeCount.toLocaleString("en-NG") : "—"}
          caption="Currently marked active"
        />
        <KpiTile
          icon={UserX}
          label="Missing TIN"
          value={employees.data ? missingTinCount.toLocaleString("en-NG") : "—"}
          caption="Records needing tax identification"
          attention={missingTinCount > 0}
        />
      </section>

      <Card>
        <div className="mb-4 flex flex-col gap-3 border-b border-border pb-4 md:flex-row md:items-end md:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-[minmax(220px,1fr)_190px]">
            <div>
              <Label htmlFor="employee-search">Search employees</Label>
              <Input
                id="employee-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, staff ID, job title, TIN or state"
              />
            </div>
            <div>
              <Label htmlFor="employee-status-filter">Employment status</Label>
              <Select
                id="employee-status-filter"
                value={lifecycleFilter}
                onChange={(event) => setLifecycleFilter(event.target.value)}
              >
                <option value="all">All statuses</option>
                {[...new Set(employeeRows.map((employee) => employee.lifecycle_state))]
                  .sort()
                  .map((status) => (
                    <option key={status} value={status}>{titleCase(status)}</option>
                  ))}
              </Select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {search || lifecycleFilter !== "all" ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setLifecycleFilter("all");
                }}
              >
                Clear filters
              </Button>
            ) : null}
            {isPhone ? null : (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="secondary">
                    <Columns3 size={16} strokeWidth={2.25} aria-hidden="true" />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                  {OPTIONAL_COLUMNS.map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.key}
                      checked={shows(column.key)}
                      // Keep the menu open: people change several at once.
                      onSelect={(event) => event.preventDefault()}
                      onCheckedChange={(checked) =>
                        setHidden((current) =>
                          checked ? current.filter((key) => key !== column.key) : [...current, column.key],
                        )
                      }
                    >
                      {column.label}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button variant="secondary" onClick={exportDirectory} disabled={filteredEmployees.length === 0}>
              <Download size={16} strokeWidth={2.25} aria-hidden="true" />
              Export CSV
            </Button>
          </div>
        </div>
        <p className="mb-3 text-caption font-semibold text-ink-soft" aria-live="polite">
          {filteredEmployees.length.toLocaleString("en-NG")} of {employeeRows.length.toLocaleString("en-NG")} employees
        </p>
        {employees.loading ? <LoadingState /> : null}
        {employees.error ? <ErrorState message={employees.error} /> : null}
        {employees.data && employeeRows.length === 0 ? (
          <EmptyState label="No employees on record yet. Add an employee or import your directory to get started." />
        ) : null}
        {employees.data && employeeRows.length > 0 && filteredEmployees.length === 0 ? (
          <EmptyState label="No employees match these filters. Try another search or clear the filters." />
        ) : null}
        {employees.data && filteredEmployees.length > 0 && isPhone ? (
          <ul className="divide-y divide-border border-t border-border">
            {view.rows.map((employee) => {
              const gross = grossOf(employee);
              return (
                <li key={employee.id} className="py-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={employee.full_name} src={employee.photo_url} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-title font-extrabold leading-tight">{employee.full_name}</div>
                      <div className="mt-0.5 text-caption font-semibold text-ink-soft">
                        {[employee.employee_number, employee.job_title, departmentOf(employee)].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    <StatusBadge status={employee.lifecycle_state} />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-body font-extrabold tabular-nums">
                      {gross === null ? <Badge tone="neutral">Pay masked</Badge> : formatMoney(gross)}
                      {employee.tin ? null : <Badge tone="bad">TIN missing</Badge>}
                    </div>
                    {actionsFor(employee)}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}
        {employees.data && filteredEmployees.length > 0 && !isPhone ? (
          <Table>
            <Thead>
              <tr>
                <SortTh view={view} column="name" className="sticky left-0 z-10 bg-surface-muted">Employee</SortTh>
                {shows("department") ? <SortTh view={view} column="department">Department</SortTh> : null}
                {shows("grade") ? <SortTh view={view} column="grade">Job Grade</SortTh> : null}
                {shows("shift") ? <SortTh view={view} column="shift">Shift</SortTh> : null}
                {shows("state") ? <SortTh view={view} column="state">State</SortTh> : null}
                {shows("type") ? <SortTh view={view} column="type">Type</SortTh> : null}
                {shows("tin") ? <SortTh view={view} column="tin">TIN</SortTh> : null}
                {shows("gross") ? <SortTh view={view} column="gross" align="right">Gross / Period</SortTh> : null}
                <SortTh view={view} column="status">Status</SortTh>
                <Th align="right">Actions</Th>
              </tr>
            </Thead>
            <tbody>
              {view.rows.map((employee) => {
                const gross = grossOf(employee);
                return (
                  <tr key={employee.id}>
                    {/* Stays put while the other columns scroll, so a row can always be told apart. */}
                    <Td className="sticky left-0 z-10 bg-surface">
                      <div className="flex items-center gap-3">
                        <Avatar name={employee.full_name} src={employee.photo_url} size="md" />
                        <div className="min-w-32">
                          <div className="font-extrabold">{employee.full_name}</div>
                          <div className="text-caption font-semibold text-ink-soft">
                            {employee.employee_number}
                            {employee.job_title ? ` · ${employee.job_title}` : ""}
                          </div>
                        </div>
                      </div>
                    </Td>
                    {shows("department") ? <Td>{departmentOf(employee) ?? "—"}</Td> : null}
                    {shows("grade") ? <Td>{gradeOf(employee) ?? "—"}</Td> : null}
                    {shows("shift") ? <Td>{shiftOf(employee) ?? "—"}</Td> : null}
                    {shows("state") ? <Td>{employee.state_of_residence}</Td> : null}
                    {shows("type") ? <Td>{titleCase(employee.employment_type)}</Td> : null}
                    {shows("tin") ? (
                      <Td>{employee.tin ? <Badge tone="good">Valid</Badge> : <Badge tone="bad">Missing</Badge>}</Td>
                    ) : null}
                    {shows("gross") ? (
                      <Td align="right" className="whitespace-nowrap font-extrabold">
                        {gross === null ? <Badge tone="neutral">Masked</Badge> : formatMoney(gross)}
                      </Td>
                    ) : null}
                    <Td>
                      <StatusBadge status={employee.lifecycle_state} />
                    </Td>
                    <Td align="right">{actionsFor(employee)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        ) : null}
        {employees.data ? <TablePager view={view} noun="employees" /> : null}
      </Card>

      {bankAccountFor ? (
        <BankAccountModal employee={bankAccountFor} onClose={() => setBankAccountFor(null)} />
      ) : null}

      {bulkImporting ? (
        <EmployeeImportCenter
          onClose={() => setBulkImporting(false)}
          onImported={() => employees.reload()}
        />
      ) : null}
    </div>
  );
}

function BankAccountModal({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const existing = useApiResource(() => employeesApi.getBankAccount(employee.id), [employee.id]);
  const { showToast } = useToast();
  const [bankChoice, setBankChoice] = useState("");
  const [otherBankName, setOtherBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountName, setAccountName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // Seeds local editable state from the server once loaded — not a
    // derived-state loop, since the user then owns edits until Save.
    /* eslint-disable react-hooks/set-state-in-effect */
    if (existing.data) {
      const isKnownBank = (NIGERIAN_BANKS as readonly string[]).includes(existing.data.bank_name);
      setBankChoice(isKnownBank ? existing.data.bank_name : "Other");
      setOtherBankName(isKnownBank ? "" : existing.data.bank_name);
      setAccountNumber(existing.data.account_number);
      setAccountName(existing.data.account_name);
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [existing.data]);

  const bankName = bankChoice === "Other" ? otherBankName : bankChoice;

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await employeesApi.upsertBankAccount(employee.id, {
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
      });
      showToast("Bank account saved", "good");
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.", "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Bank Account — ${employee.full_name}`} onClose={onClose}>
      {existing.loading ? (
        <LoadingState />
      ) : (
        <form onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
          {existing.data?.verified ? (
            <Badge tone="good">Checksum verified</Badge>
          ) : existing.data ? (
            <Badge tone="neutral">Unverified bank — format only</Badge>
          ) : null}
          <div>
            <Label htmlFor="bank">Bank</Label>
            <Select id="bank" value={bankChoice} onChange={(event) => setBankChoice(event.target.value)} required>
              <option value="">Select bank</option>
              {NIGERIAN_BANKS.map((bank) => (
                <option key={bank} value={bank}>
                  {bank}
                </option>
              ))}
              <option value="Other">Other</option>
            </Select>
          </div>
          {bankChoice === "Other" ? (
            <div>
              <Label htmlFor="otherBankName">Bank Name</Label>
              <Input
                id="otherBankName"
                value={otherBankName}
                onChange={(event) => setOtherBankName(event.target.value)}
                required
              />
            </div>
          ) : null}
          <div>
            <Label htmlFor="accountNumber">Account Number</Label>
            <Input
              id="accountNumber"
              value={accountNumber}
              onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
              inputMode="numeric"
              placeholder="10-digit NUBAN"
              required
            />
          </div>
          <div>
            <Label htmlFor="accountName">Account Name</Label>
            <Input
              id="accountName"
              value={accountName}
              onChange={(event) => setAccountName(event.target.value)}
              required
            />
          </div>
          <div className="mt-auto flex justify-end gap-3 pt-4">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
