import { CircleAlert, Inbox } from "lucide-react";

// Rows of the size the content will be, so the page doesn't jump when it
// arrives. The words are still there for screen readers.
export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="space-y-3 py-4">
      <span className="sr-only">{label}</span>
      {["w-full", "w-11/12", "w-4/5"].map((width) => (
        <div key={width} aria-hidden="true" className={`h-9 animate-pulse rounded-btn bg-surface-muted ${width}`} />
      ))}
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-panel bg-bad-tint px-4 py-3 text-body font-bold text-bad-ink"
    >
      <CircleAlert size={18} strokeWidth={2.25} aria-hidden="true" className="mt-px shrink-0" />
      <span className="min-w-0">{message}</span>
    </div>
  );
}

export function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-10 text-center">
      <span className="inline-flex size-11 items-center justify-center rounded-panel bg-surface-muted text-ink-soft">
        <Inbox size={20} strokeWidth={2.25} aria-hidden="true" />
      </span>
      <p className="max-w-md text-body font-semibold text-ink-soft">{label}</p>
    </div>
  );
}
