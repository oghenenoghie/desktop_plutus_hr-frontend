import { forwardRef } from "react";

import { cn } from "@/lib/utils";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = "", ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn("w-full rounded-panel border border-border bg-surface min-h-11 px-3.5 py-2.5 text-body font-semibold text-ink outline-none placeholder:font-medium placeholder:text-ink-soft focus:border-primary", className)}
        {...props}
      />
    );
  },
);

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className = "", rows = 5, ...props }, ref) {
    return (
      <textarea
        ref={ref}
        rows={rows}
        className={cn("w-full resize-y rounded-panel border border-border bg-surface min-h-11 px-3.5 py-2.5 text-body font-semibold text-ink outline-none placeholder:font-medium placeholder:text-ink-soft focus:border-primary", className)}
        {...props}
      />
    );
  },
);

export function Label({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-micro font-extrabold uppercase tracking-[0.04em] text-ink-soft"
    >
      {children}
    </label>
  );
}
