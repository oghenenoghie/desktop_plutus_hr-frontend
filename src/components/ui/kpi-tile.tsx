import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

// One figure with its name and a line of context. Given `onPress` it is a
// filter button (pressed while its filter is on) instead of a plain tile.
export function KpiTile({
  label,
  value,
  caption,
  icon: Icon,
  attention = false,
  pressed,
  onPress,
}: {
  label: string;
  value: string;
  caption?: string;
  icon?: LucideIcon;
  // The figure needs someone to act; said in amber as well as in the caption.
  attention?: boolean;
  pressed?: boolean;
  onPress?: () => void;
}) {
  const className = cn(
    "flex min-w-0 items-start justify-between gap-3 rounded-card border bg-surface px-4 py-3.5 text-left sm:p-5",
    pressed ? "border-primary bg-primary-tint/60" : attention ? "border-warn/50" : "border-border",
    onPress && !pressed && "hover:border-primary/50",
  );
  const body = (
    <>
      <span className="block min-w-0">
        <span className="block text-body font-bold text-ink-soft">{label}</span>
        <span className="mt-0.5 block break-words text-page sm:mt-1.5 sm:text-figure font-extrabold leading-tight tracking-tight text-ink">
          {value}
        </span>
        {caption ? <span className="mt-1 block text-caption font-semibold text-ink-soft">{caption}</span> : null}
      </span>
      {Icon ? (
        <span
          className={cn(
            "inline-flex size-10 shrink-0 items-center justify-center rounded-btn",
            attention ? "bg-warn-tint text-warn-ink" : "bg-primary-tint text-primary",
          )}
        >
          <Icon size={20} strokeWidth={2.25} aria-hidden="true" />
        </span>
      ) : null}
    </>
  );
  return onPress ? (
    <button type="button" aria-pressed={pressed ?? false} onClick={onPress} className={className}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}
