import { forwardRef } from "react";

import { cn } from "@/lib/utils";

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className = "", children, ...props }, ref) {
    return (
      <select
        ref={ref}
        className={cn("w-full rounded-panel border border-border bg-surface min-h-11 px-3.5 py-2.5 text-body font-bold text-ink outline-none focus:border-primary", className)}
        {...props}
      >
        {children}
      </select>
    );
  },
);
