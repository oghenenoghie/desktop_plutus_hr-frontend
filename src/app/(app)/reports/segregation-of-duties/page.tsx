"use client";

import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { segregationOfDutiesApi } from "@/lib/api/endpoints";
import { formatDateTime } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";

interface Range {
  fromDate: string;
  toDate: string;
}

const ALL_TIME: Range = { fromDate: "", toDate: "" };

function rangeParams(range: Range) {
  return { fromDate: range.fromDate || undefined, toDate: range.toDate || undefined };
}

/**
 * Transactions where one login took two steps that should be split
 * between two people: entering and approving a bill, approving one's own
 * expense claim, preparing and locking a pay run, and so on. Read-only: it
 * flags, it doesn't block.
 */
export default function SegregationOfDutiesPage() {
  const { showToast } = useToast();
  const [range, setRange] = useState<Range>(ALL_TIME);
  const [draft, setDraft] = useState<Range>(ALL_TIME);
  const [rule, setRule] = useState("");
  const [downloading, setDownloading] = useState(false);
  const report = useApiResource(() => segregationOfDutiesApi.report(rangeParams(range)), [range]);
  const data = report.data;
  const rangeInvalid = Boolean(draft.fromDate && draft.toDate && draft.fromDate > draft.toDate);
  const findings = (data?.findings ?? []).filter((finding) => !rule || finding.rule === rule);

  function applyFilters() {
    if (rangeInvalid) return;
    setRange(draft);
  }

  function clearFilters() {
    setDraft(ALL_TIME);
    setRange(ALL_TIME);
    setRule("");
  }

  async function downloadCsv() {
    setDownloading(true);
    try {
      await segregationOfDutiesApi.downloadCsv(rangeParams(range));
    } catch (err) {
      showToast(err instanceof ApiError ? String(err.detail ?? err.message) : "Download failed.", "bad");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Segregation of Duties"
        subtitle="Transactions where one login did two steps that should be split between two people, such as entering and approving the same bill. Read-only: it flags, it doesn't block."
        action={
          <Button variant="secondary" onClick={downloadCsv} disabled={downloading || !data}>
            {downloading ? "Downloading…" : "Export CSV"}
          </Button>
        }
      />

      <Card className="mb-6">
        <CardHeader title="Filters" subtitle="Dates are when the second step was taken. Leave them empty for all time." />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="sod-from">From</Label>
            <Input
              id="sod-from"
              type="date"
              value={draft.fromDate}
              onChange={(event) => setDraft((current) => ({ ...current, fromDate: event.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="sod-to">To</Label>
            <Input
              id="sod-to"
              type="date"
              min={draft.fromDate || undefined}
              value={draft.toDate}
              onChange={(event) => setDraft((current) => ({ ...current, toDate: event.target.value }))}
            />
          </div>
          <div>
            <Label htmlFor="sod-check">Check</Label>
            <Select id="sod-check" value={rule} onChange={(event) => setRule(event.target.value)}>
              <option value="">All checks</option>
              {(data?.checks ?? []).map((check) => (
                <option key={check.rule} value={check.rule}>
                  {check.label} ({check.finding_count})
                </option>
              ))}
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
          <p className="mt-2 text-[12px] text-bad-ink" role="alert">
            The end date is before the start date.
          </p>
        ) : null}
      </Card>

      <Card className="mb-6">
        <CardHeader
          title="Findings"
          subtitle={data ? `${findings.length} ${findings.length === 1 ? "transaction" : "transactions"}, most recent second step first` : undefined}
        />
        {report.loading ? <LoadingState /> : null}
        {report.error ? <ErrorState message={report.error} /> : null}
        {data && !report.loading && findings.length === 0 ? (
          <EmptyState label="No transaction in this range had both steps taken by the same login." />
        ) : null}
        {data && !report.loading && findings.length > 0 ? (
          <Table>
            <Thead>
              <tr>
                <Th>Check</Th>
                <Th>Transaction</Th>
                <Th>Login</Th>
                <Th>First step</Th>
                <Th>Second step</Th>
              </tr>
            </Thead>
            <tbody>
              {findings.map((finding) => (
                <tr key={`${finding.rule}:${finding.entity_id}:${finding.account_id}`}>
                  <Td>{finding.rule_label}</Td>
                  <Td>
                    <div>{finding.reference ?? "—"}</div>
                    <div className="text-[11px] text-ink-soft">{finding.entity_type.replace(/_/g, " ")}</div>
                  </Td>
                  <Td>{finding.account_email ?? <span className="text-ink-soft">No longer a member</span>}</Td>
                  <Td>
                    <div>{finding.first_step}</div>
                    <div className="text-[11px] text-ink-soft">{formatDateTime(finding.first_step_at)}</div>
                  </Td>
                  <Td>
                    <div>{finding.second_step}</div>
                    <div className="text-[11px] text-ink-soft">{formatDateTime(finding.second_step_at)}</div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : null}
      </Card>

      {data && !report.loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Checks run" subtitle="Where each check finds who took each step" />
            <Table>
              <Thead>
                <tr>
                  <Th>Check</Th>
                  <Th>Source</Th>
                  <Th align="right">Found</Th>
                </tr>
              </Thead>
              <tbody>
                {data.checks.map((check) => (
                  <tr key={check.rule}>
                    <Td>{check.label}</Td>
                    <Td className="text-[12px] text-ink-soft">{check.source}</Td>
                    <Td align="right">
                      <Badge tone={check.finding_count > 0 ? "warn" : "good"}>{String(check.finding_count)}</Badge>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardHeader title="What this report can't see" subtitle="An empty report doesn't rule these out" />
            <ul className="list-disc space-y-2 pl-5 text-sm text-ink-soft">
              {data.not_detectable.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
