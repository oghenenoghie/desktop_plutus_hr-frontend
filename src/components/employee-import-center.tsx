"use client";

import { useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/input";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { employeesApi } from "@/lib/api/endpoints";
import {
  OPTIONAL_EMPLOYEE_COLUMN_GROUPS,
  REQUIRED_EMPLOYEE_COLUMNS,
  employeeImportTemplate,
  toImportCsv,
} from "@/lib/employee-import";
import type { EmployeeBulkImportResult } from "@/lib/types";

type FileResult = {
  id: string;
  name: string;
  status: "queued" | "importing" | "imported" | "partial" | "failed" | "unsupported";
  created: number;
  failed: number;
  message?: string;
  rowErrors?: EmployeeBulkImportResult["row_errors"];
};

const SUPPORTED_NAME = /\.(csv|tsv|txt)$/i;
const SUPPORTED_TYPES = new Set(["text/csv", "text/tab-separated-values", "text/plain"]);

function fileId(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob([employeeImportTemplate()], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "employee-import-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function EmployeeImportCenter({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);
  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<FileResult[]>([]);
  const [pastedCsv, setPastedCsv] = useState("");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  function addFiles(incoming: FileList | File[]) {
    const additions = Array.from(incoming);
    setFiles((current) => {
      const known = new Set(current.map(fileId));
      return [...current, ...additions.filter((file) => !known.has(fileId(file)))];
    });
    setResults([]);
  }

  function removeFile(id: string) {
    setFiles((current) => current.filter((file) => fileId(file) !== id));
  }

  async function importOne(name: string, csv: string, id: string) {
    setResults((current) => [...current, { id, name, status: "importing", created: 0, failed: 0 }]);
    try {
      const outcome = await employeesApi.bulkImport({ csv_content: csv });
      const created = outcome.created.length;
      const failed = outcome.row_errors.length;
      setResults((current) => current.map((item) => item.id === id ? {
        ...item,
        status: failed === 0 ? "imported" : created > 0 ? "partial" : "failed",
        created,
        failed,
        rowErrors: outcome.row_errors,
        message: failed ? `${failed} row(s) need attention` : "All valid rows imported",
      } : item));
      return created;
    } catch (error) {
      const message = error instanceof ApiError ? String(error.detail ?? error.message) : "The file could not be imported.";
      setResults((current) => current.map((item) => item.id === id ? { ...item, status: "failed", message } : item));
      return 0;
    }
  }

  async function importSelected() {
    if (busy) return;
    setBusy(true);
    // Each run gets its own result ids, so importing the same file again
    // never shares an id (and a row in the results table) with an earlier run.
    runRef.current += 1;
    const run = runRef.current;
    setResults([]);
    let createdTotal = 0;
    const queued: { name: string; csv: string; id: string }[] = [];
    for (const file of files) {
      const id = `${run}:${fileId(file)}`;
      if (!SUPPORTED_NAME.test(file.name) && !SUPPORTED_TYPES.has(file.type)) {
        setResults((current) => [...current, {
          id, name: file.name, status: "unsupported", created: 0, failed: 0,
          message: "Unsupported format. Save the sheet as CSV (or tab-separated text) before importing.",
        }]);
        continue;
      }
      try {
        const text = await file.text();
        if (!text.trim()) throw new Error("The file is empty.");
        queued.push({ name: file.name, csv: toImportCsv(text), id });
      } catch (error) {
        setResults((current) => [...current, {
          id, name: file.name, status: "failed", created: 0, failed: 0,
          message: error instanceof Error ? error.message : "Could not read this file.",
        }]);
      }
    }
    for (const item of queued) createdTotal += await importOne(item.name, item.csv, item.id);
    if (pastedCsv.trim()) createdTotal += await importOne("Pasted data", toImportCsv(pastedCsv), `${run}:pasted`);
    if (createdTotal > 0) onImported();
    if (createdTotal > 0) showToast(`${createdTotal} employee record(s) imported`, "good");
    setFiles([]);
    setPastedCsv("");
    setBusy(false);
  }

  const importedCount = results.filter((item) => item.status === "imported" || item.status === "partial").length;
  const failedCount = results.filter((item) => item.status === "failed" || item.status === "unsupported" || item.status === "partial").length;

  return (
    <Modal title="Import Employees" onClose={onClose}>
      <div className="flex flex-1 flex-col gap-4">
        <p className="text-[13px] text-ink-soft">
          Add employee records from CSV files. Select CSV or TSV files from your computer, drag and drop them below,
          or paste rows copied from a spreadsheet. Each file is processed independently so one failed file does not
          block the others, and a bad row is reported without stopping the rest of its file.
        </p>

        <section aria-labelledby="employee-import-columns" className="rounded-panel border border-border p-3 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="employee-import-columns" className="text-xs font-bold uppercase tracking-wide text-ink-soft">
              Columns
            </h3>
            <Button type="button" size="sm" variant="secondary" onClick={downloadTemplate}>
              Download template
            </Button>
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            The first row must hold the column names below (any order, upper or lower case). Every new employee needs:
          </p>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {REQUIRED_EMPLOYEE_COLUMNS.map((column) => (
              <li key={column.name}>
                <code className="font-mono text-xs font-bold">{column.name}</code>
                <span className="text-xs text-ink-soft"> — {column.hint}</span>
              </li>
            ))}
          </ul>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-semibold">Optional columns</summary>
            <p className="mt-1 text-xs text-ink-soft">Leave a cell blank, or leave the column out, when you don&apos;t have the value.</p>
            <dl className="mt-2 space-y-1 text-xs">
              {OPTIONAL_EMPLOYEE_COLUMN_GROUPS.map((group) => (
                <div key={group.label}>
                  <dt className="font-semibold">{group.label}</dt>
                  <dd className="font-mono text-ink-soft">{group.columns.join(", ")}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
          multiple
          className="sr-only"
          onChange={(event) => {
            if (event.target.files) addFiles(event.target.files);
            event.currentTarget.value = "";
          }}
        />

        <div
          role="region"
          aria-label="CSV file drop area"
          onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
          onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
          className={`rounded-panel border-2 border-dashed p-6 text-center transition-colors ${dragging ? "border-accent bg-surface-muted" : "border-border bg-surface"}`}
        >
          <div className="text-sm font-bold">Drop CSV or TSV files here</div>
          <p className="mt-1 text-xs text-ink-soft">Or browse your computer. Multiple files are supported.</p>
          <div className="mt-3">
            <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
              Choose files
            </Button>
          </div>
        </div>

        {files.length > 0 ? (
          <div className="rounded-panel border border-border p-3">
            <div className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-soft">Selected files ({files.length})</div>
            <ul className="space-y-2">
              {files.map((file) => (
                <li key={fileId(file)} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate">{file.name} <span className="text-xs text-ink-soft">({Math.max(1, Math.round(file.size / 1024))} KB)</span></span>
                  <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => removeFile(fileId(file))}>Remove</Button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div>
          <label htmlFor="employee-import-paste" className="mb-1 block text-sm font-semibold">Paste CSV data</label>
          <Textarea
            id="employee-import-paste"
            className="font-mono"
            rows={5}
            value={pastedCsv}
            onChange={(event) => setPastedCsv(event.target.value)}
            onPaste={(event) => {
              const clipboardFiles = event.clipboardData.files;
              if (clipboardFiles.length > 0) {
                event.preventDefault();
                addFiles(clipboardFiles);
              }
            }}
            placeholder={"employee_number,full_name,state_of_residence,employment_type,date_of_joining,basic_minor,housing_minor,transport_minor\nEMP-101,Bisi Adeyemi,Lagos,permanent,2026-01-01,30000000,15000000,5000000"}
            disabled={busy}
          />
          <p className="mt-1 text-xs text-ink-soft">Include the header row. Copy cells from Excel or Google Sheets and paste them here, or paste CSV text.</p>
        </div>

        {results.length > 0 ? (
          <section aria-live="polite" className="space-y-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge tone="good">{importedCount} imported / partial</Badge>
              <Badge tone={failedCount ? "bad" : "neutral"}>{failedCount} with issues</Badge>
            </div>
            <Table>
              <Thead><tr><Th>File</Th><Th>Status</Th><Th align="right">Imported</Th><Th align="right">Failed</Th><Th>Details</Th></tr></Thead>
              <tbody>
                {results.map((item) => (
                  <tr key={item.id}>
                    <Td>{item.name}</Td>
                    <Td>
                      <Badge tone={item.status === "imported" ? "good" : item.status === "importing" ? "warn" : item.status === "queued" ? "neutral" : "bad"}>
                        {item.status}
                      </Badge>
                    </Td>
                    <Td align="right">{item.created}</Td>
                    <Td align="right">{item.failed}</Td>
                    <Td className="text-xs text-ink-soft">
                      {item.message}
                      {item.rowErrors?.map((row, index) => (
                        <div key={`${row.row}-${index}`}>
                          Row {row.row}
                          {row.employee_number ? ` (${row.employee_number})` : ""}: {row.error}
                        </div>
                      ))}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </section>
        ) : null}

        <div className="mt-auto flex justify-end gap-3 border-t border-border pt-4">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
          <Button type="button" onClick={importSelected} disabled={busy || (files.length === 0 && !pastedCsv.trim())}>
            {busy ? "Importing…" : "Import selected"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
