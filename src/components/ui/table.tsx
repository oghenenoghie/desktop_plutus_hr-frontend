"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

export function Table({ children }: { children: React.ReactNode }) {
  const area = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  useEffect(() => {
    const element = area.current;
    const table = element?.firstElementChild;
    if (!element || !table) return;
    const observer = new ResizeObserver(() => setScrolls(element.scrollWidth > element.clientWidth));
    observer.observe(element);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={area}
      // Only a table wider than its space is a stop for the Tab key, so the
      // arrow keys can bring the hidden columns into view.
      {...(scrolls ? { tabIndex: 0, role: "region", "aria-label": "Table, scrolls sideways" } : null)}
      className="overflow-x-auto focus-visible:-outline-offset-2"
    >
      <table className="w-full border-collapse text-body [&_tbody>tr:hover]:bg-surface-muted/60 [&_tbody>tr]:transition-colors">
        {children}
      </table>
    </div>
  );
}

export function Thead({ children }: { children: React.ReactNode }) {
  return <thead className="bg-surface-muted">{children}</thead>;
}

export const TH_CLASS =
  "whitespace-nowrap border-b border-border px-2.5 py-3 text-micro font-extrabold uppercase tracking-[0.04em] text-ink-soft first:rounded-l-chip last:rounded-r-chip";

export function Th({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th scope="col" className={cn(TH_CLASS, align === "right" ? "text-right" : "text-left")}>
      {children}
    </th>
  );
}

export function Td({
  children,
  align = "left",
  className = "",
  colSpan,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
  colSpan?: number;
}) {
  return (
    <td
      colSpan={colSpan}
      className={cn("border-b border-border px-2.5 py-3 text-ink", align === "right" ? "text-right" : "text-left", className)}
    >
      {children}
    </td>
  );
}
