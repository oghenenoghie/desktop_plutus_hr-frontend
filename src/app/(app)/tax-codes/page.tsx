"use client";

import Link from "next/link";
import { useState } from "react";

import { PageHeader } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmActionButton } from "@/components/ui/confirm-action-button";
import { EmptyState, ErrorState, LoadingState } from "@/components/ui/data-state";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Table, Td, Th, Thead } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/client";
import { taxCodesApi } from "@/lib/api/endpoints";
import { useAuth } from "@/lib/auth/auth-context";
import { formatDate, formatPpmAsPercent } from "@/lib/format";
import { useApiResource } from "@/lib/hooks";
import type { TaxCode, TaxCodeAccount, TaxCodeKind, TaxCodeRate, TaxCodeVatTreatment } from "@/lib/types";

function errorText(err: unknown): string {
  return err instanceof ApiError ? String(err.detail ?? err.message) : "Action failed.";
}

const KIND_LABELS: Record<TaxCodeKind, string> = { vat: "VAT", wht: "Withholding tax" };

const TREATMENT_LABELS: Record<TaxCodeVatTreatment, string> = {
  standard: "Standard rate",
  zero_rated: "Zero-rated",
  exempt: "Exempt",
  out_of_scope: "Out of scope",
};

function categoryLabel(category: string): string {
  return category.charAt(0).toUpperCase() + category.slice(1).replaceAll("_", " ");
}

function appliesTo(code: TaxCode): string {
  if (code.kind === "vat") return code.treatment ? TREATMENT_LABELS[code.treatment] : "—";
  return code.rule_category ? categoryLabel(code.rule_category) : "—";
}

// What the rate column shows: the sourced rate (or each component of an
// engine rule set), 0% or "no VAT" for a treatment with nothing to look up,
// or "No sourced rate" where the rules don't give one.
function rateLabel(rate: TaxCodeRate, code: TaxCode): string {
  if (rate.status === "unavailable") return "No sourced rate";
  if (rate.status === "by_treatment") return code.treatment === "zero_rated" ? "0%" : "No VAT";
  if (rate.rate_ppm !== null) return formatPpmAsPercent(rate.rate_ppm);
  return rate.components.map((part) => `${part.name} ${formatPpmAsPercent(part.rate_ppm)}`).join(" + ");
}

function accountLabel(account: TaxCodeAccount): string {
  if (!account.account_code) return "Not mapped";
  return account.account_number ? `${account.account_number} · ${account.account_name}` : account.account_code;
}

// Changing the tax codes needs tax.settings.manage, which only the admin
// role has by default (like the tax settings). The accounting roles read.
const CHANGERS = ["admin"];

export default function TaxCodesPage() {
  const { user } = useAuth();
  const canChange = user?.role !== undefined && CHANGERS.includes(user.role);
  const codes = useApiResource(() => taxCodesApi.list());
  const { showToast } = useToast();
  const [creating, setCreating] = useState(false);
  const today = codes.data?.[0]?.current_rate;

  async function deactivate(code: TaxCode) {
    try {
      await taxCodesApi.deactivate(code.id);
      showToast(`${code.code} deactivated`, "good");
      codes.reload();
    } catch (err) {
      showToast(errorText(err), "bad");
    }
  }

  return (
    <div>
      <PageHeader
        title="Tax Codes"
        subtitle="VAT and withholding tax codes. A code holds no rate: it shows the rate the compliance rules give for your country today, and where that rate comes from."
        action={canChange ? <Button onClick={() => setCreating(true)}>New Tax Code</Button> : undefined}
      />
      <Card>
        <CardHeader
          title="Codes"
          subtitle={
            today
              ? `Rates for ${today.country_code} on ${formatDate(today.on)}. Select active VAT codes on bills and invoices, and VAT or withholding-tax codes on vendor bills.`
              : "Select active VAT codes on bills and invoices, and VAT or withholding-tax codes on vendor bills."
          }
        />
        {codes.loading && !codes.data ? <LoadingState /> : null}
        {codes.error ? <ErrorState message={codes.error} /> : null}
        {codes.data && codes.data.length === 0 ? (
          <EmptyState
            label={canChange ? "No tax codes yet. Add one with New Tax Code." : "No tax codes have been set up yet."}
          />
        ) : null}
        {codes.data && codes.data.length > 0 ? (
          <div className="overflow-x-auto">
            <Table>
              <Thead>
                <tr>
                  <Th>Code</Th>
                  <Th>Kind</Th>
                  <Th>Applies to</Th>
                  <Th>Current rate</Th>
                  <Th>GL accounts</Th>
                  <Th>Status</Th>
                  {canChange ? <Th align="right">Action</Th> : null}
                </tr>
              </Thead>
              <tbody>
                {codes.data.map((code) => (
                  <tr key={code.id}>
                    <Td>
                      <p className="font-bold">{code.code}</p>
                      <p className="text-caption text-ink-soft">{code.name}</p>
                    </Td>
                    <Td>{KIND_LABELS[code.kind]}</Td>
                    <Td>{appliesTo(code)}</Td>
                    <Td>
                      <p className={code.current_rate.status === "unavailable" ? "font-bold text-warn-ink" : "font-bold"}>
                        {rateLabel(code.current_rate, code)}
                      </p>
                      <p className="max-w-[320px] text-caption text-ink-soft">{code.current_rate.reference}</p>
                    </Td>
                    <Td>
                      <p className="text-caption">Purchases: {accountLabel(code.purchase_account)}</p>
                      <p className="text-caption">Sales: {accountLabel(code.sales_account)}</p>
                    </Td>
                    <Td>
                      <Badge tone={code.is_active ? "good" : "neutral"}>{code.is_active ? "Active" : "Inactive"}</Badge>
                    </Td>
                    {canChange ? (
                      <Td align="right">
                        {code.is_active ? (
                          <ConfirmActionButton
                            label="Deactivate"
                            pendingLabel="Deactivating…"
                            confirmTitle={`Deactivate ${code.code}?`}
                            confirmMessage="The code stays listed as inactive, and its rate can still be looked up. It can't be reactivated."
                            confirmLabel="Deactivate"
                            action={() => deactivate(code)}
                          />
                        ) : null}
                      </Td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : null}
        <p className="mt-3 text-body text-ink-soft">
          GL accounts follow the posting account mappings in{" "}
          <Link href="/accounting-settings" className="font-bold text-primary hover:underline">
            Accounting Settings
          </Link>
          .{canChange ? "" : " Only an admin can add or deactivate tax codes."}
        </p>
      </Card>
      {creating ? (
        <TaxCodeCreateModal
          onClose={() => setCreating(false)}
          onCreated={(code) => {
            setCreating(false);
            showToast(`${code.code} created`, "good");
            codes.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function TaxCodeCreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: (code: TaxCode) => void }) {
  const { showToast } = useToast();
  const options = useApiResource(() => taxCodesApi.options());
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<TaxCodeKind>("vat");
  const [treatment, setTreatment] = useState<TaxCodeVatTreatment>("standard");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const categories = options.data?.wht_categories ?? [];
  const chosenCategory = category || categories[0] || "";
  const codeProblem = code && !/^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(code)
    ? "Use 2 to 32 capital letters, digits, hyphens or underscores."
    : null;
  const ready = !!options.data && !!code && !codeProblem && !!name.trim() && (kind === "vat" || !!chosenCategory);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    event.stopPropagation();
    if (!ready) return;
    setSubmitting(true);
    try {
      const created = await taxCodesApi.create({
        code,
        name: name.trim(),
        kind,
        ...(kind === "vat" ? { treatment } : { rule_category: chosenCategory }),
        description: description.trim() || undefined,
      });
      onCreated(created);
    } catch (err) {
      showToast(errorText(err), "bad");
      setSubmitting(false);
    }
  }

  return (
    <Modal title="New Tax Code" onClose={onClose} size="sm">
      {options.loading && !options.data ? <LoadingState /> : null}
      {options.error ? <ErrorState message={options.error} /> : null}
      {options.data ? (
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div>
            <Label htmlFor="tax-code-code">Code</Label>
            <Input
              id="tax-code-code"
              value={code}
              maxLength={32}
              placeholder="VAT-STD"
              onChange={(event) => setCode(event.target.value.toUpperCase())}
            />
            {codeProblem ? <p className="mt-1 text-caption text-bad">{codeProblem}</p> : null}
          </div>
          <div>
            <Label htmlFor="tax-code-name">Name</Label>
            <Input id="tax-code-name" value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
          </div>
          <div>
            <Label htmlFor="tax-code-kind">Kind</Label>
            <Select id="tax-code-kind" value={kind} onChange={(event) => setKind(event.target.value as TaxCodeKind)}>
              <option value="vat">{KIND_LABELS.vat}</option>
              <option value="wht">{KIND_LABELS.wht}</option>
            </Select>
          </div>
          {kind === "vat" ? (
            <div>
              <Label htmlFor="tax-code-treatment">Treatment</Label>
              <Select
                id="tax-code-treatment"
                value={treatment}
                onChange={(event) => setTreatment(event.target.value as TaxCodeVatTreatment)}
              >
                {options.data.vat_treatments.map((value) => (
                  <option key={value} value={value}>
                    {TREATMENT_LABELS[value]}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <div>
              <Label htmlFor="tax-code-category">Category</Label>
              {categories.length > 0 ? (
                <Select id="tax-code-category" value={chosenCategory} onChange={(event) => setCategory(event.target.value)}>
                  {categories.map((value) => (
                    <option key={value} value={value}>
                      {categoryLabel(value)}
                    </option>
                  ))}
                </Select>
              ) : (
                <p className="text-body text-ink-soft">The compliance rules don&apos;t source any withholding tax categories.</p>
              )}
            </div>
          )}
          <div>
            <Label htmlFor="tax-code-description">Description (optional)</Label>
            <Textarea
              id="tax-code-description"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <p className="text-caption text-ink-soft">
            No rate is entered here. The code takes its rate from the compliance rules for your country on the day, and
            shows &ldquo;No sourced rate&rdquo; where they don&apos;t give one.
          </p>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!ready || submitting}>
              {submitting ? "Creating…" : "Create Tax Code"}
            </Button>
          </div>
        </form>
      ) : null}
    </Modal>
  );
}
