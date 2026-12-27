import { cn } from "@/lib/utils";

export function Card({
  children,
  className = "",
  padding = "standard",
}: {
  children: React.ReactNode;
  className?: string;
  padding?: "standard" | "compact";
}) {
  return (
    <div
      className={cn("rounded-card border border-border bg-surface", padding === "compact" ? "p-5" : "p-4 sm:p-6", className)}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-col items-start gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div>
        <h2 className="text-title font-extrabold tracking-tight text-ink">{title}</h2>
        {subtitle ? <p className="mt-1 text-caption font-semibold text-ink-soft">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}
