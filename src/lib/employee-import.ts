// Helpers for the employee import centre. The backend importer reads CSV
// whose header names match the employee fields (app/schemas/employees.py
// EmployeeCreate); these turn pasted spreadsheet cells or tab-separated
// files into that CSV and describe the columns to the person importing.

export type ImportColumn = { name: string; hint: string };

export const REQUIRED_EMPLOYEE_COLUMNS: ImportColumn[] = [
  { name: "employee_number", hint: "Your staff ID, e.g. EMP-101. Must be unique." },
  { name: "full_name", hint: "As it should appear on payslips." },
  { name: "state_of_residence", hint: "State whose PAYE applies, e.g. Lagos." },
  { name: "employment_type", hint: "permanent, fixed_term, part_time, intern or consultant." },
  { name: "date_of_joining", hint: "YYYY-MM-DD, e.g. 2026-01-01." },
  { name: "basic_minor", hint: "Basic pay per pay period in minor units (kobo): ₦300,000 is 30000000." },
  { name: "housing_minor", hint: "Housing allowance per pay period, in minor units." },
  { name: "transport_minor", hint: "Transport allowance per pay period, in minor units." },
];

export const OPTIONAL_EMPLOYEE_COLUMN_GROUPS: { label: string; columns: string[] }[] = [
  {
    label: "Personal",
    columns: [
      "email",
      "phone",
      "date_of_birth",
      "gender",
      "nationality",
      "marital_status",
      "state_of_origin",
      "residential_address",
      "next_of_kin_name",
      "next_of_kin_phone",
    ],
  },
  {
    label: "Statutory",
    columns: [
      "tin",
      "pfa_name",
      "rsa_pin",
      "nhf_number",
      "pension_employee_rate_ppm",
      "pension_employer_rate_ppm",
      "tax_half_shares",
      "is_expatriate",
    ],
  },
  {
    label: "Pay and leave",
    columns: [
      "other_earnings_minor",
      "annual_rent_paid_minor",
      "pay_frequency",
      "annual_leave_entitlement_days",
      "contract_end_date",
    ],
  },
  {
    label: "Organisation (IDs from Plutus; leave blank and assign later if unsure)",
    columns: ["job_title", "department_id", "branch_id", "job_grade_id", "shift_id", "manager_id"],
  },
];

const TEMPLATE_COLUMNS = [...REQUIRED_EMPLOYEE_COLUMNS.map((column) => column.name), "email", "job_title"];
const TEMPLATE_EXAMPLE = [
  "EMP-101",
  "Bisi Adeyemi",
  "Lagos",
  "permanent",
  "2026-01-01",
  "30000000",
  "15000000",
  "5000000",
  "bisi@example.com",
  "Accountant",
];

export function employeeImportTemplate(): string {
  return `${TEMPLATE_COLUMNS.join(",")}\n${TEMPLATE_EXAMPLE.join(",")}\n`;
}

// Splits delimited text into rows of cells, honouring double-quoted cells
// (which may hold the delimiter, line breaks or "" for a literal quote) the
// way Excel and Google Sheets write them to the clipboard and to files.
function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === "") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((value) => value.trim() !== ""));
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Returns CSV for the importer. Text whose header row is tab-separated
 * (cells copied from a spreadsheet, or a .tsv/.txt export) is converted;
 * anything else is treated as CSV already and passed through.
 */
export function toImportCsv(text: string): string {
  const content = text.replace(/^﻿/, "");
  const headerLine = content.split(/\r?\n/, 1)[0] ?? "";
  const tabs = headerLine.split("\t").length - 1;
  const commas = headerLine.split(",").length - 1;
  if (tabs === 0 || tabs < commas) return content;
  return parseDelimited(content, "\t")
    .map((cells) => cells.map(csvCell).join(","))
    .join("\n");
}
