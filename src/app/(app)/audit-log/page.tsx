"use client";

import { Fragment, useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { auditLogApi, employeesApi } from "@/lib/api/endpoints";
import { formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

// Not exhaustive — new entity types get added as new modules start logging.
// "All entity types" always stays a valid, working filter regardless.
const ENTITY_TYPES = [
  "employee",
  "leave_request",
  "expense",
  "loan",
  "benefit",
  "contractor",
  "pay_run",
  "payslip",
  "statutory_liability",
  "wht_payment",
  "final_settlement",
  "bill",
  "invoice",
  "credit_note",
  "budget",
  "ledger_entry",
  "journal_entry",
  "manual_journal_draft",
  "fixed_asset",
  "ledger_statement_line",
  "inventory_settings",
  "inventory_category",
  "inventory_unit",
  "inventory_item",
  "inventory_warehouse",
  "inventory_adjustment",
  "inventory_purchase_order",
  "inventory_goods_receipt",
  "inventory_stock_issue",
  "inventory_stock_transfer",
  "inventory_stocktake",
  "inventory_report",
];

interface Filters {
  entityType: string;
  action: string;
  accountId: string;
  fromDate: string;
  toDate: string;
  limit: number;
}

const DEFAULT_FILTERS: Filters = {
  entityType: "",
  action: "",
  accountId: "",
  fromDate: "",
  toDate: "",
  limit: 100,
};

export default function AuditLogPage() {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [draft, setDraft] = useState<Filters>(DEFAULT_FILTERS);
  const [offset, setOffset] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const employees = useApiResource(() => employeesApi.list());
  const entries = useApiResource(
    () =>
      auditLogApi.list({
        entityType: filters.entityType || undefined,
        action: filters.action || undefined,
        accountId: filters.accountId || undefined,
        fromDate: filters.fromDate || undefined,
        toDate: filters.toDate || undefined,
        limit: filters.limit,
        offset,
      }),
    [filters, offset],
  );
  const rangeInvalid = Boolean(draft.fromDate && draft.toDate && draft.fromDate > draft.toDate);
  const pageCount = entries.data?.length ?? 0;
  // A full page may be followed by more; a short one is the last.
  const hasNextPage = pageCount === filters.limit;

  const actorNameByAccountId = new Map(
    (employees.data ?? [])
      .filter((employee) => employee.account_id)
      .map((employee) => [employee.account_id as string, employee.full_name]),
  );

  const actors = (employees.data ?? [])
    .filter((employee) => employee.account_id)
    .map((employee) => ({ accountId: employee.account_id as string, name: employee.full_name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  function applyFilters() {
    if (rangeInvalid) return;
    setOffset(0);
    setFilters(draft);
  }

  function clearFilters() {
    setOffset(0);
    setDraft(DEFAULT_FILTERS);
    setFilters(DEFAULT_FILTERS);
  }

  function filterByActor(accountId: string) {
    const next = { ...filters, accountId };
    setOffset(0);
    setDraft(next);
    setFilters(next);
  }

  return (
    <div>
      <PageHeader
        title="Audit Trail"
        subtitle="Every recorded account action across the system, most recent first"
      />

      <Card className="mb-6">
        <CardHeader title="Filters" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <div>
            <Label htmlFor="entityType">Entity Type</Label>
            <Select
              id="entityType"
              value={draft.entityType}
              onChange={(event) => setDraft((current) => ({ ...current, entityType: event.target.value }))}
            >
              <option value="">All entity types</option>
              {ENTITY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type.replace(/_/g, " ")}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="action">Action</Label>
            <Input
              id="action"
              value={draft.action}
              onChange={(event) => setDraft((current) => ({ ...current, action: event.target.value }))}
              placeholder="e.g. leave_request.approve"
            />
          </div>
          <div>
            <Label htmlFor="actor">Actor</Label>
            <Select
              id="actor"
              value={draft.accountId}
              onChange={(event) => setDraft((current) => ({ ...current, accountId: event.target.value }))}
            >
              <option value="">Everyone</option>
              {draft.accountId && !actors.some((actor) => actor.accountId === draft.accountId) ? (
                <option value={draft.accountId}>Unlinked account {draft.accountId.slice(0, 8)}…</option>
              ) : null}
              {actors.map((actor) => (
                <option key={actor.accountId} value={actor.accountId}>
                  {actor.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="fromDate">From</Label>
            <Input
              id="fromDate"
              type="date"
              value={draft.fromDate}
              onChange={(event) => setDraft((current) => ({ ...current, fromDate: event.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="toDate">To</Label>
            <Input
              id="toDate"
              type="date"
              min={draft.fromDate || undefined}
              value={draft.toDate}
              onChange={(event) => setDraft((current) => ({ ...current, toDate: event.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="limit">Per page</Label>
            <Select
              id="limit"
              value={String(draft.limit)}
              onChange={(event) =>
                setDraft((current) => ({ ...current, limit: Number(event.target.value) }))
              }
            >
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="250">250</option>
              <option value="500">500</option>
            </Select>
          </div>
          <div className="flex items-end gap-2">
            <Button onClick={applyFilters} disabled={rangeInvalid}>
              Apply
            </Button>
            <Button variant="secondary" onClick={clearFilters}>
              Clear
            </Button>
          </div>
        </div>
        {rangeInvalid ? (
          <p className="mt-2 text-caption text-bad-ink" role="alert">
            The end date is before the start date.
          </p>
        ) : null}
      </Card>

      <Card>
        {entries.loading ? <LoadingState /> : null}
        {entries.error ? <ErrorState message={entries.error} /> : null}
        {entries.data && entries.data.length === 0 ? (
          <EmptyState label="No audit events match these filters." />
        ) : null}
        {entries.data && entries.data.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>When</Th>
                <Th>Actor</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th align="right">Details</Th>
              </tr>
            </Thead>
            <tbody>
              {entries.data.map((entry) => {
                const hasMetadata = Object.keys(entry.event_metadata).length > 0;
                const actorName = entry.account_id ? actorNameByAccountId.get(entry.account_id) : null;
                return (
                  <Fragment key={entry.id}>
                    <tr>
                      <Td>{formatDateTime(entry.created_at)}</Td>
                      <Td>
                        {entry.account_id && filters.accountId !== entry.account_id ? (
                          <button
                            type="button"
                            className="text-left hover:text-primary hover:underline"
                            title="Show only this actor's events"
                            onClick={() => filterByActor(entry.account_id as string)}
                          >
                            {actorName ?? "Unlinked account"}
                          </button>
                        ) : (
                          <div>{actorName ?? (entry.account_id ? "Unlinked account" : "System")}</div>
                        )}
                        {entry.role ? (
                          <div className="text-micro text-ink-soft">{entry.role.replace(/_/g, " ")}</div>
                        ) : null}
                      </Td>
                      <Td className="font-mono text-caption">{entry.action}</Td>
                      <Td>
                        {entry.entity_type.replace(/_/g, " ")}
                        {entry.entity_id ? (
                          <div className="font-mono text-micro text-ink-soft">
                            {entry.entity_id.slice(0, 8)}…
                          </div>
                        ) : null}
                      </Td>
                      <Td align="right">
                        {hasMetadata ? (
                          <Button
                            size="md"
                            variant="secondary"
                            onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                          >
                            {expandedId === entry.id ? "Hide" : "Details"}
                          </Button>
                        ) : (
                          <span className="text-micro text-ink-soft">—</span>
                        )}
                      </Td>
                    </tr>
                    {expandedId === entry.id ? (
                      <tr>
                        <td colSpan={5} className="border-b border-border bg-bg px-4 py-4">
                          <pre className="overflow-x-auto rounded-panel border border-border bg-surface px-3 py-2.5 font-mono text-caption">
                            {JSON.stringify(entry.event_metadata, null, 2)}
                          </pre>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </Table>
        ) : null}
        {entries.data && (offset > 0 || hasNextPage) ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-ink-soft">
              {pageCount > 0
                ? `Showing events ${offset + 1}–${offset + pageCount}`
                : "No more events"}
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={offset === 0 || entries.loading}
                onClick={() => setOffset((current) => Math.max(0, current - filters.limit))}
              >
                Newer
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={!hasNextPage || entries.loading}
                onClick={() => setOffset((current) => current + filters.limit)}
              >
                Older
              </Button>
            </div>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
