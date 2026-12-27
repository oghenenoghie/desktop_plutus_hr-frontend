"use client";

import { Select } from "@/components/ui/select";
import { employeesApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";

export function EmployeePicker({
  id,
  value,
  onChange,
}: {
  // Lets a <Label htmlFor> name the select for screen readers.
  id?: string;
  value: string;
  onChange: (employeeId: string) => void;
}) {
  const employees = useApiResource(() => employeesApi.list());

  return (
    <Select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">
        {employees.loading ? "Loading employees…" : "Select an employee"}
      </option>
      {(employees.data ?? []).map((employee) => (
        <option key={employee.id} value={employee.id}>
          {employee.full_name} · {employee.employee_number}
        </option>
      ))}
    </Select>
  );
}
