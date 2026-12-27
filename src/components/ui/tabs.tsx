"use client";

import { useState } from "react";

// Content-switching tabs for a page whose sections are alternate views of
// the same subject (e.g. pending / approved / rejected queues) rather than
// a sequential scroll. Not for page-to-page navigation — use Link for that.
export function Tabs({
  tabs,
  defaultTabId,
}: {
  tabs: { id: string; label: string; badge?: number; content: React.ReactNode }[];
  defaultTabId?: string;
}) {
  const [activeId, setActiveId] = useState(defaultTabId ?? tabs[0]?.id);
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0];

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-border">
        {tabs.map((tab) => {
          const isActive = tab.id === active?.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveId(tab.id)}
              className={`flex items-center gap-1.5 border-b-2 min-h-11 px-3 py-2.5 text-body font-extrabold transition-colors ${
                isActive ? "border-primary text-ink" : "border-transparent text-ink-soft hover:text-ink"
              }`}
            >
              {tab.label}
              {typeof tab.badge === "number" && tab.badge > 0 && (
                <span
                  className={`rounded-badge px-[7px] py-[1px] text-micro font-extrabold ${
                    isActive ? "bg-primary-tint text-primary-dark" : "border border-border text-ink-soft"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div role="tabpanel">{active?.content}</div>
    </div>
  );
}
