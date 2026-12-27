import { ChevronRight } from "lucide-react";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

// From shadcn/ui (MIT), in Ledger tokens.
export function Breadcrumb(props: React.ComponentProps<"nav">) {
  return <nav aria-label="Breadcrumb" {...props} />;
}

export function BreadcrumbList({ className, ...props }: React.ComponentProps<"ol">) {
  return (
    <ol
      className={cn("flex min-w-0 flex-wrap items-center gap-1.5 text-caption font-semibold text-ink-soft", className)}
      {...props}
    />
  );
}

export function BreadcrumbItem({ className, ...props }: React.ComponentProps<"li">) {
  return <li className={cn("inline-flex min-w-0 items-center gap-1.5", className)} {...props} />;
}

export function BreadcrumbLink({
  asChild,
  className,
  ...props
}: React.ComponentProps<"a"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "a";
  return <Comp className={cn("rounded-chip transition-colors hover:text-primary hover:underline", className)} {...props} />;
}

export function BreadcrumbPage({ className, ...props }: React.ComponentProps<"span">) {
  return <span aria-current="page" className={cn("truncate font-extrabold text-ink", className)} {...props} />;
}

export function BreadcrumbSeparator({ className, ...props }: React.ComponentProps<"li">) {
  return (
    <li role="presentation" aria-hidden="true" className={cn("text-ink-soft/70", className)} {...props}>
      <ChevronRight size={14} strokeWidth={2.5} />
    </li>
  );
}
