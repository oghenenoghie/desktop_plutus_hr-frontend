"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";
import { useId } from "react";

import { Select } from "@/components/ui/select";
import { TH_CLASS } from "@/components/ui/table";
import { PAGE_SIZES, type TableView } from "@/lib/table-view";
import { cn } from "@/lib/utils";

// A column heading that sorts. The arrow is always drawn, faint until used,
// so it is clear which headings can be pressed.
export function SortTh<T>({
  view,
  column,
  children,
  align = "left",
  className,
}: {
  view: TableView<T>;
  column: string;
  children: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  const direction = view.sort?.key === column ? view.sort.direction : null;
  const Icon = direction === "asc" ? ArrowUp : direction === "desc" ? ArrowDown : ChevronsUpDown;
  return (
    <th
      scope="col"
      aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : "none"}
      className={cn(TH_CLASS, "py-1.5", align === "right" ? "text-right" : "text-left", className)}
    >
      <button
        type="button"
        onClick={() => view.toggleSort(column)}
        className={cn(
          "-mx-1.5 inline-flex min-h-8 items-center gap-1 rounded-chip px-1.5 font-extrabold uppercase tracking-[0.04em] hover:bg-border/50 hover:text-ink",
          direction && "text-primary",
        )}
      >
        {children}
        <Icon size={13} strokeWidth={2.75} aria-hidden="true" className={direction ? undefined : "opacity-45"} />
      </button>
    </th>
  );
}

const PAGE_BUTTON =
  "inline-flex size-10 items-center justify-center rounded-btn border border-border bg-surface text-ink hover:border-primary/50 disabled:opacity-40 disabled:hover:border-border";

// Under a list. Hidden while everything fits on the smallest page.
export function TablePager<T>({ view, noun }: { view: TableView<T>; noun: string }) {
  const sizeId = useId();
  if (view.total <= PAGE_SIZES[0]) return null;
  const first = (view.page - 1) * view.pageSize + 1;
  const last = Math.min(view.page * view.pageSize, view.total);
  const count = (value: number) => value.toLocaleString("en-NG");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-caption font-semibold text-ink-soft">
      <p aria-live="polite">
        <span className="font-extrabold text-ink">
          {count(first)}–{count(last)}
        </span>{" "}
        of {count(view.total)} {noun}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={sizeId}>Rows per page</label>
        <Select
          id={sizeId}
          value={view.pageSize}
          onChange={(event) => view.setPageSize(Number(event.target.value))}
          className="w-20 px-3 py-2"
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </Select>
        <span className="px-1">
          Page {count(view.page)} of {count(view.pageCount)}
        </span>
        <button
          type="button"
          aria-label="Previous page"
          disabled={view.page <= 1}
          onClick={() => view.setPage(view.page - 1)}
          className={PAGE_BUTTON}
        >
          <ChevronLeft size={18} strokeWidth={2.5} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Next page"
          disabled={view.page >= view.pageCount}
          onClick={() => view.setPage(view.page + 1)}
          className={PAGE_BUTTON}
        >
          <ChevronRight size={18} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
