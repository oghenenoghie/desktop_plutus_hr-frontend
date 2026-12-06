"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Modal } from "@/components/ui/modal";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { chartAccountsApi } from "@/lib/api/endpoints";
import { useApiResource } from "@/lib/hooks";
import type { ChartTemplateAccount, ChartTemplateAccountKind } from "@/lib/types";

const KIND_LABELS: Record<ChartTemplateAccountKind, string> = {
  system: "Used by the system",
  header: "Group",
  optional: "Optional",
};

function TemplateStatus({ account }: { account: ChartTemplateAccount }) {
  if (account.in_chart) return <Badge tone="good">In your chart</Badge>;
  if (account.number_in_use_by) return <Badge tone="warn">{`Number used by ${account.number_in_use_by}`}</Badge>;
  if (!account.in_range) return <Badge tone="warn">Outside your range</Badge>;
  return <Badge tone="neutral">Not in your chart</Badge>;
}

// The audit's proposed default chart of accounts (§15.3). A qualified
// accountant hasn't reviewed it yet (audit A27), so it is shown for
// reference only: nothing here adds to or changes the organisation's chart.
export function ChartTemplateCard() {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <CardHeader
        title="Proposed default chart of accounts"
        subtitle="A suggested numbered chart, set against your own. Pending accountant review, not applied: it is a reference only and is never applied to your chart."
        action={<Badge tone="warn">Pending accountant review</Badge>}
      />
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Preview template
      </Button>
      {open ? <ChartTemplateModal onClose={() => setOpen(false)} /> : null}
    </Card>
  );
}

function ChartTemplateModal({ onClose }: { onClose: () => void }) {
  const template = useApiResource(() => chartAccountsApi.template());

  return (
    <Modal title="Proposed chart of accounts (pending accountant review, not applied)" onClose={onClose} size="xl">
      <div className="mb-4 flex flex-col gap-2 rounded-panel border border-warn bg-warn-tint px-4 py-3 text-[13px] text-warn-ink">
        <div className="flex flex-wrap gap-2">
          <Badge tone="warn">Pending accountant review</Badge>
          <Badge tone="neutral">Not applied</Badge>
        </div>
        <p>
          {template.data?.review_note ??
            "This template hasn't been reviewed by a qualified accountant yet. It is shown for reference only and is never applied to your chart automatically."}
        </p>
      </div>
      {template.loading && !template.data ? <LoadingState /> : null}
      {template.error ? <ErrorState message={template.error} /> : null}
      {template.data && template.data.accounts.length === 0 ? (
        <EmptyState label="The template has no accounts." />
      ) : null}
      {template.data && template.data.accounts.length > 0 ? (
        <Table>
          <Thead>
            <tr>
              <Th>Number</Th>
              <Th>Name</Th>
              <Th>Category</Th>
              <Th>Kind</Th>
              <Th align="right">Your chart</Th>
            </tr>
          </Thead>
          <tbody>
            {template.data.accounts.map((account) => (
              <tr key={account.code}>
                <Td className="font-mono text-[13px] font-bold">{account.account_number}</Td>
                <Td>
                  <span className={account.is_posting ? "" : "font-bold"}>{account.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-ink-soft">{account.code}</span>
                  {account.note ? <p className="text-[11px] text-ink-soft">{account.note}</p> : null}
                </Td>
                <Td>{account.category_label}</Td>
                <Td>{KIND_LABELS[account.kind]}</Td>
                <Td align="right">
                  <TemplateStatus account={account} />
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </Modal>
  );
}
