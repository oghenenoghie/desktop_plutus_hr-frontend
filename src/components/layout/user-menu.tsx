"use client";

import Link from "next/link";
import { Bell, ChevronDown, LogOut, Phone, Settings2, ShieldCheck } from "lucide-react";

import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth/auth-context";
import { navForRole, ROLE_LABELS } from "@/lib/nav";

const SHORTCUTS = [
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/security", label: "Sign-in security", icon: ShieldCheck },
  { href: "/setup", label: "Company settings", icon: Settings2 },
];

// Who is signed in, for which organisation, and the settings their role can
// open. The links follow the same rules as the sidebar.
export function UserMenu() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const roleLabel = ROLE_LABELS[user.role];
  // The name on the linked employee record, else the sign-in email, else the role.
  const name = user.display_name || user.email || roleLabel;
  const allowed = new Set(navForRole(user.role).map((item) => item.href));
  const links = SHORTCUTS.filter((link) => allowed.has(link.href));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${name}`}
          className="flex min-h-11 items-center gap-2.5 rounded-btn px-1.5 text-left transition-colors hover:bg-bg data-[state=open]:bg-bg sm:px-2"
        >
          <Avatar name={user.display_name || roleLabel} size="md" />
          <span className="hidden min-w-0 md:block">
            <span className="block max-w-44 truncate text-body font-extrabold leading-tight text-ink">{name}</span>
            <span className="block text-caption font-semibold leading-tight text-ink-soft">{roleLabel}</span>
          </span>
          <ChevronDown size={16} strokeWidth={2.5} aria-hidden="true" className="hidden text-ink-soft md:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <div className="px-3 pb-2 pt-1.5">
          <p className="truncate text-title font-extrabold">{name}</p>
          <p className="truncate text-caption font-semibold text-ink-soft">
            {roleLabel} at {user.org_name}
          </p>
        </div>
        <DropdownMenuSeparator />
        {links.map(({ href, label, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild>
            <Link href={href}>
              <Icon strokeWidth={2.25} aria-hidden="true" />
              {label}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild>
          <Link href="/contact">
            <Phone strokeWidth={2.25} aria-hidden="true" />
            Contact us
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem tone="bad" onSelect={logout}>
          <LogOut strokeWidth={2.25} aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
