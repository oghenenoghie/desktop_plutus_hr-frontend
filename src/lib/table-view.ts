"use client";

import { useState } from "react";

export type SortValue = string | number | null | undefined;
export interface SortState {
  key: string;
  direction: "asc" | "desc";
}

export const PAGE_SIZES = [25, 50, 100] as const;

// Blank values go last whichever way the column is sorted: "no due date"
// is missing information, not the earliest date.
export function compareSortValues(a: SortValue, b: SortValue, direction: "asc" | "desc"): number {
  const blankA = a === null || a === undefined || a === "";
  const blankB = b === null || b === undefined || b === "";
  if (blankA || blankB) return blankA === blankB ? 0 : blankA ? 1 : -1;
  const order =
    typeof a === "number" && typeof b === "number"
      ? a - b
      : String(a).localeCompare(String(b), "en", { numeric: true, sensitivity: "base" });
  return direction === "asc" ? order : -order;
}

export interface TableView<T> {
  rows: T[];
  total: number;
  sort: SortState | null;
  toggleSort: (key: string) => void;
  page: number;
  pageCount: number;
  pageSize: number;
  setPage: (page: number) => void;
  setPageSize: (size: number) => void;
}

// Sorting and paging for a list the API returns whole. It changes only what
// is drawn: totals and exports still come from the full list. Until a
// heading is pressed the API's own order stands.
export function useTableView<T>(
  all: T[],
  columns: Record<string, (row: T) => SortValue>,
): TableView<T> {
  const [sort, setSort] = useState<SortState | null>(null);
  const [requestedPage, setPage] = useState(1);
  const [pageSize, setSize] = useState<number>(PAGE_SIZES[0]);

  const accessor = sort ? columns[sort.key] : undefined;
  const sorted =
    sort && accessor ? [...all].sort((a, b) => compareSortValues(accessor(a), accessor(b), sort.direction)) : all;
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  // A filter can leave fewer pages than the one being looked at.
  const page = Math.min(requestedPage, pageCount);
  const rows = sorted.slice((page - 1) * pageSize, page * pageSize);

  return {
    rows,
    total: all.length,
    sort,
    toggleSort: (key: string) => {
      setPage(1);
      // Ascending, then descending, then back to the API's order.
      setSort((current) =>
        current?.key !== key ? { key, direction: "asc" } : current.direction === "asc" ? { key, direction: "desc" } : null,
      );
    },
    page,
    pageCount,
    pageSize,
    setPage,
    setPageSize: (size: number) => {
      setSize(size);
      setPage(1);
    },
  };
}
