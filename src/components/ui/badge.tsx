type Tone = "good" | "warn" | "bad" | "neutral";

const TONE_CLASSES: Record<Tone, string> = {
  good: "border-good/30 bg-good-tint text-good-ink",
  warn: "border-warn/40 bg-warn-tint text-warn-ink",
  bad: "border-bad/30 bg-bad-tint text-bad-ink",
  neutral: "border-border bg-bg text-ink-soft",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-badge border whitespace-nowrap px-2.5 py-1 text-micro font-extrabold uppercase tracking-[0.03em] ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  // pay runs
  locked: "good",
  validated: "warn",
  draft: "neutral",
  reversed: "bad",
  completed: "good",
  failed: "bad",
  // leave / expenses
  approved: "good",
  pending: "warn",
  rejected: "bad",
  cancelled: "neutral",
  reimbursed: "good",
  // loans
  active: "good",
  paid_off: "good",
  // statutory liabilities
  filed: "warn",
  remitted: "good",
  // lifecycle
  suspended: "warn",
  terminated: "bad",
  onboarding: "warn",
  // probation periods
  confirmed: "good",
  // checklist items
  done: "good",
  // generated documents
  sent_for_signature: "warn",
  signed: "good",
  // subscriptions
  past_due: "warn",
  canceled: "bad",
  // recruitment: job postings
  open: "good",
  closed: "neutral",
  // recruitment: candidates
  applied: "neutral",
  interviewing: "warn",
  offered: "warn",
  hired: "good",
  // performance reviews
  submitted: "warn",
  acknowledged: "good",
  // training enrollments
  enrolled: "neutral",
  in_progress: "warn",
  // company assets
  available: "good",
  assigned: "warn",
  maintenance: "warn",
  retired: "neutral",
  // bills / invoices
  paid: "good",
  partially_paid: "warn",
  void: "bad",
  sent: "warn",
  // fixed assets
  disposed: "neutral",
  // tasks
  todo: "neutral",
  // inventory documents
  pending_approval: "warn",
  posted: "good",
  issued: "warn",
  partially_received: "warn",
  received: "good",
  in_transit: "warn",
  counting: "warn",
};

// `label` replaces the status's own name where a screen calls it something
// else (a locked pay run is "posted"); the tone still follows the status.
export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const safeStatus = status || "unknown";
  const tone = STATUS_TONE[safeStatus] ?? "neutral";
  return <Badge tone={tone}>{(label ?? safeStatus).replace(/_/g, " ")}</Badge>;
}
