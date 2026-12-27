"use client";

import { Menu } from "lucide-react";

import { GlobalSearch } from "@/components/layout/global-search";
import { NotificationBell } from "@/components/layout/notification-bell";
import { UserMenu } from "@/components/layout/user-menu";
import { useAuth } from "@/lib/auth/auth-context";
import type { CountryAccess } from "@/lib/nav";

// `access` turns on the page and employee search (the main app); without it
// (employee self-service) the bar shows the company name instead.
export function TopBar({ access, onMenuClick }: { access?: CountryAccess; onMenuClick?: () => void }) {
  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-7">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {onMenuClick ? (
          <button
            type="button"
            onClick={onMenuClick}
            aria-label="Open main navigation"
            aria-haspopup="dialog"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-panel border border-border text-ink-soft transition-colors hover:bg-bg hover:text-ink lg:hidden"
          >
            <Menu size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : null}
        {user && access ? (
          <GlobalSearch role={user.role} access={access} />
        ) : (
          <div className="min-w-0">
            <p className="text-micro font-extrabold uppercase tracking-[0.12em] text-ink-soft">Workspace</p>
            <p className="max-w-[280px] truncate text-body font-extrabold text-ink">{user?.org_name ?? "Plutus"}</p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <NotificationBell />
        <div className="border-l border-border pl-1.5 sm:pl-3">
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
