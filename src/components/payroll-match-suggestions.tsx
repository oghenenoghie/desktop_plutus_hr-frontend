"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { ApiError } from "@/lib/api/client";
import { companyBankAccountsApi } from "@/lib/api/endpoints";
import { formatMoney } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import { useToast } from "@/components/ui/toast";
import type { PayrollMatchSuggestion } from "@/lib/types";

export function PayrollMatchSuggestions({
  bankAccountId,
  lineId,
  onAllocated,
}: {
  bankAccountId: string;
  lineId: string;
  onAllocated: () => void;
}) {
  const suggestions = useApiResource(
    () => companyBankAccountsApi.payrollMatchSuggestions(bankAccountId, lineId),
    [bankAccountId, lineId],
  );
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const { showToast } = useToast();

  async function confirm(candidate: PayrollMatchSuggestion) {
    const amount = Math.min(candidate.statement_remaining_minor, candidate.outstanding_minor);
    if (amount <= 0) return;
    setConfirmingId(candidate.payslip_id);
    try {
      await companyBankAccountsApi.allocatePayrollStatementLine(
        bankAccountId,
        lineId,
        candidate.payslip_id,
        amount,
      );
      showToast("Suggested payroll match confirmed and allocated.", "good");
      onAllocated();
    } catch (error) {
      showToast(
        error instanceof ApiError ? String(error.detail ?? error.message) : "Could not confirm suggested match.",
        "bad",
      );
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <div className="mb-3 rounded-md border border-border bg-surface-muted/40 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold">Suggested employee matches</p>
        <span className="text-xs text-ink-soft">Suggestions only · confirmation required</span>
      </div>
      {suggestions.loading ? <LoadingState /> : null}
      {suggestions.error ? <ErrorState message={suggestions.error} /> : null}
      {suggestions.data && suggestions.data.length === 0 ? (
        <EmptyState label="No reliable employee identifier match found. Use manual allocation after checking the payslip." />
      ) : null}
      {suggestions.data?.map((candidate) => (
        <div key={candidate.payslip_id} className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-2 first:border-0">
          <div className="min-w-0">
            <p className="text-sm font-medium">{candidate.employee_name} ({candidate.employee_number})</p>
            <p className="text-xs text-ink-soft">
              {candidate.period_start} – {candidate.period_end} · {candidate.exact_amount_match ? "Exact amount" : "Amount differs"} · score {candidate.confidence_score}
            </p>
            <p className="text-xs text-ink-soft">{candidate.evidence.join(" · ")}</p>
            <p className="text-xs text-ink-soft">
              Outstanding {formatMoney(candidate.outstanding_minor)} · statement remaining {formatMoney(candidate.statement_remaining_minor)}
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={confirmingId !== null || candidate.outstanding_minor <= 0}
            onClick={() => void confirm(candidate)}
          >
            {confirmingId === candidate.payslip_id ? "Confirming…" : "Confirm suggestion"}
          </Button>
        </div>
      ))}
    </div>
  );
}
