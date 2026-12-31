"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { Building2, ChevronDown, ExternalLink, Headset, LogOut, PanelLeftClose, PanelLeftOpen, Phone, X } from "lucide-react";

import { NAV_ICONS, sectionIcon } from "@/components/layout/nav-icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  locateInNav,
  navGroupsForRole,
  navSections,
  ROLE_LABELS,
  type CountryAccess,
  type NavItem,
  type NavSection,
} from "@/lib/nav";
import type { Role } from "@/lib/types";
import { usePreference } from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

const HELP_URL = "https://www.plutusbiztech.com/docs";

// The first section is the way home, so its pages are always on show rather
// than behind a heading.
const PINNED = "Overview";

interface SidebarProps {
  role: Role;
  access: CountryAccess;
  orgName: string;
  onSignOut: () => void;
}

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";
const isKeyList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((entry) => typeof entry === "string");

// Which sections are open, remembered between visits. The section holding
// the current page opens when you arrive on it, and can still be closed.
function useOpenSections(currentKey: string | null) {
  const [open, setOpen] = usePreference<string[]>("plutus.sidebar.sections", [], isKeyList);
  const [arrivedAt, setArrivedAt] = useState<string | null>(null);
  if (currentKey !== arrivedAt) {
    setArrivedAt(currentKey);
    if (currentKey && !open.includes(currentKey)) setOpen([...open, currentKey]);
  }
  const toggle = (key: string) =>
    setOpen(open.includes(key) ? open.filter((entry) => entry !== key) : [...open, key]);
  return { open, toggle };
}

function useNav(role: Role, access: CountryAccess) {
  const pathname = usePathname();
  const { payrollAvailable, isNigeria } = access;
  const sections = useMemo(
    () => navSections(navGroupsForRole(role, { payrollAvailable, isNigeria })),
    [role, payrollAvailable, isNigeria],
  );
  return { sections, current: locateInNav(sections, pathname) };
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-btn bg-white text-heading font-extrabold text-primary-dark"
    >
      P
    </span>
  );
}

const ROW =
  "flex min-h-11 w-full items-center gap-3 rounded-btn px-3 text-left text-body font-bold transition-colors focus-visible:outline-white";
const IDLE = "text-white/80 hover:bg-white/10 hover:text-white";
const CURRENT = "bg-white text-primary-dark";

function ExpandedNav({
  sections,
  current,
  onNavigate,
}: {
  sections: NavSection[];
  current: { section: NavSection; item: NavItem } | null;
  onNavigate?: () => void;
}) {
  const { open, toggle } = useOpenSections(current?.section.key ?? null);

  const link = (section: NavSection, item: NavItem, nested: boolean) => {
    const active = current?.section.key === section.key && current.item.href === item.href;
    const Icon = NAV_ICONS[item.icon];
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(ROW, nested && "min-h-10 text-body font-semibold", active ? cn(CURRENT, "font-extrabold") : IDLE)}
      >
        {nested ? null : <Icon size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />}
        <span className="min-w-0 truncate" title={item.label}>
          {item.label}
        </span>
      </Link>
    );
  };

  return (
    <>
      {sections.map((section, index) => {
        if (section.key === PINNED) {
          return (
            <div key={section.key} className="space-y-0.5">
              {section.items.map((item) => link(section, item, false))}
            </div>
          );
        }
        const Icon = sectionIcon(section.key);
        const isOpen = open.includes(section.key);
        const startsGroup = section.parent !== null && sections[index - 1]?.parent !== section.parent;
        const panelId = `nav-section-${index}`;
        return (
          <div key={section.key}>
            {startsGroup ? (
              <p className="px-3 pb-1.5 pt-5 text-micro font-extrabold uppercase tracking-[0.1em] text-white/60">
                {section.parent}
              </p>
            ) : section.parent === null ? (
              <div aria-hidden="true" className="mx-3 my-3 h-px bg-white/15" />
            ) : null}
            <button
              type="button"
              onClick={() => toggle(section.key)}
              aria-expanded={isOpen}
              aria-controls={panelId}
              className={cn(ROW, IDLE, current?.section.key === section.key && "text-white")}
            >
              <Icon size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
              <span className="min-w-0 flex-1 truncate">{section.label}</span>
              <ChevronDown
                size={16}
                strokeWidth={2.5}
                aria-hidden="true"
                className={cn("shrink-0 transition-transform", !isOpen && "-rotate-90")}
              />
            </button>
            <div id={panelId} hidden={!isOpen} className="ml-[21px] space-y-0.5 border-l border-white/20 py-1 pl-2.5">
              {isOpen ? section.items.map((item) => link(section, item, true)) : null}
            </div>
          </div>
        );
      })}
    </>
  );
}

const RAIL_BUTTON =
  "mx-auto flex size-11 items-center justify-center rounded-btn transition-colors focus-visible:outline-white data-[state=open]:bg-white/20";

function RailTip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

// Collapsed: one icon per page in the first section, then one per section.
// A section's icon opens its pages in a menu beside it, so every page stays
// two clicks away without 80 icons to tell apart.
function RailNav({
  sections,
  current,
}: {
  sections: NavSection[];
  current: { section: NavSection; item: NavItem } | null;
}) {
  return (
    <>
      {sections.map((section, index) => {
        const inSection = current?.section.key === section.key;
        const startsGroup = index > 0 && (section.parent === null || sections[index - 1]?.parent !== section.parent);
        const divider = startsGroup ? <div aria-hidden="true" className="mx-3 my-2 h-px bg-white/15" /> : null;
        if (section.key === PINNED || section.items.length === 1) {
          return (
            <div key={section.key} className="space-y-1">
              {divider}
              {section.items.map((item) => {
                const Icon = NAV_ICONS[item.icon];
                const active = inSection && current?.item.href === item.href;
                return (
                  <RailTip key={item.href} label={item.label}>
                    <Link
                      href={item.href}
                      aria-label={item.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(RAIL_BUTTON, active ? CURRENT : IDLE)}
                    >
                      <Icon size={20} strokeWidth={2.25} aria-hidden="true" />
                    </Link>
                  </RailTip>
                );
              })}
            </div>
          );
        }
        const Icon = sectionIcon(section.key);
        const name = section.parent ? `${section.parent}: ${section.label}` : section.label;
        return (
          <div key={section.key}>
            {divider}
            <DropdownMenu>
              <RailTip label={name}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={inSection ? `${name}, contains the current page` : name}
                    className={cn(RAIL_BUTTON, inSection ? CURRENT : IDLE, inSection && "data-[state=open]:bg-white")}
                  >
                    <Icon size={20} strokeWidth={2.25} aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
              </RailTip>
              <DropdownMenuContent side="right" align="start" sideOffset={12} className="min-w-64">
                <DropdownMenuLabel>{name}</DropdownMenuLabel>
                {section.items.map((item) => {
                  const ItemIcon = NAV_ICONS[item.icon];
                  const active = inSection && current?.item.href === item.href;
                  return (
                    <DropdownMenuItem key={item.href} asChild>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={active ? "bg-primary-tint font-extrabold text-primary-dark" : undefined}
                      >
                        <ItemIcon strokeWidth={2.25} aria-hidden="true" />
                        {item.label}
                      </Link>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        );
      })}
    </>
  );
}

function OrgCard({ orgName, role }: { orgName: string; role: Role }) {
  return (
    <div className="mx-3 mb-3 flex items-center gap-3 rounded-panel border border-white/15 bg-white/[0.07] px-3 py-2.5">
      <Building2 size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0 text-white/85" />
      <div className="min-w-0">
        <div className="truncate text-body font-extrabold" title={orgName}>
          {orgName}
        </div>
        <div className="truncate text-caption font-semibold text-white/70">Viewing as {ROLE_LABELS[role]}</div>
      </div>
    </div>
  );
}

function ExpandedFooter({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="space-y-0.5 border-t border-white/15 p-3">
      <Link href="/contact" className={cn(ROW, IDLE)}>
        <Phone size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
        Contact us
      </Link>
      <a href={HELP_URL} target="_blank" rel="noreferrer" className={cn(ROW, IDLE)}>
        <Headset size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
        <span className="flex-1">Help and guides</span>
        <ExternalLink size={14} strokeWidth={2.25} aria-hidden="true" className="shrink-0 text-white/60" />
        <span className="sr-only">(opens the Plutus help site in a new window)</span>
      </a>
      <button type="button" onClick={onSignOut} className={cn(ROW, IDLE)}>
        <LogOut size={18} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
        Sign out
      </button>
    </div>
  );
}

function BrandName() {
  return (
    <div className="min-w-0 flex-1">
      <div className="text-heading font-extrabold leading-tight tracking-tight">Plutus</div>
      <div className="text-micro font-extrabold uppercase tracking-[0.1em] text-white/65">Technologies</div>
    </div>
  );
}

export function Sidebar({ role, access, orgName, onSignOut }: SidebarProps) {
  const { sections, current } = useNav(role, access);
  const [rail, setRail] = usePreference("plutus.sidebar.collapsed", false, isBoolean);
  const toggleLabel = rail ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = rail ? PanelLeftOpen : PanelLeftClose;

  return (
    <TooltipProvider>
      <aside
        aria-label="Sidebar"
        data-collapsed={rail}
        className={cn(
          "hidden h-full shrink-0 flex-col overflow-hidden bg-primary-dark text-white transition-[width] duration-200 ease-out lg:flex",
          rail ? "w-(--sidebar-rail-width)" : "w-(--sidebar-width)",
        )}
      >
        <div className={cn("flex items-center gap-3 px-4 pb-4 pt-5", rail && "flex-col px-0")}>
          <BrandMark />
          {rail ? null : <BrandName />}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setRail(!rail)}
                aria-label={toggleLabel}
                aria-expanded={!rail}
                aria-controls="primary-navigation"
                className={cn(
                  "inline-flex size-10 shrink-0 items-center justify-center rounded-btn focus-visible:outline-white",
                  IDLE,
                )}
              >
                <ToggleIcon size={20} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{toggleLabel}</TooltipContent>
          </Tooltip>
        </div>

        {rail ? null : <OrgCard orgName={orgName} role={role} />}

        <nav
          id="primary-navigation"
          aria-label="Primary navigation"
          className={cn("sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-4", rail ? "space-y-1" : "px-3")}
        >
          {rail ? (
            <RailNav sections={sections} current={current} />
          ) : (
            <ExpandedNav sections={sections} current={current} />
          )}
        </nav>

        {rail ? (
          <div className="space-y-1 border-t border-white/15 py-3">
            <RailTip label="Contact us">
              <Link href="/contact" aria-label="Contact us" className={cn(RAIL_BUTTON, IDLE)}>
                <Phone size={20} strokeWidth={2.25} aria-hidden="true" />
              </Link>
            </RailTip>
            <RailTip label="Help and guides">
              <a
                href={HELP_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="Help and guides (opens in a new window)"
                className={cn(RAIL_BUTTON, IDLE)}
              >
                <Headset size={20} strokeWidth={2.25} aria-hidden="true" />
              </a>
            </RailTip>
            <RailTip label="Sign out">
              <button type="button" onClick={onSignOut} aria-label="Sign out" className={cn(RAIL_BUTTON, IDLE)}>
                <LogOut size={20} strokeWidth={2.25} aria-hidden="true" />
              </button>
            </RailTip>
          </div>
        ) : (
          <ExpandedFooter onSignOut={onSignOut} />
        )}
      </aside>
    </TooltipProvider>
  );
}

// Phones and tablets: the same menu in a drawer.
export function MobileNav({
  role,
  access,
  orgName,
  onSignOut,
  open,
  onOpenChange,
}: SidebarProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { sections, current } = useNav(role, access);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="bg-primary-dark text-white">
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">Pages you can open in Plutus</SheetDescription>
        <div className="flex items-center gap-3 px-4 pb-4 pt-5">
          <BrandMark />
          <BrandName />
          <SheetClose
            aria-label="Close menu"
            className={cn("inline-flex size-11 items-center justify-center rounded-btn focus-visible:outline-white", IDLE)}
          >
            <X size={20} strokeWidth={2.5} aria-hidden="true" />
          </SheetClose>
        </div>
        <OrgCard orgName={orgName} role={role} />
        <nav aria-label="Primary navigation" className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          <ExpandedNav sections={sections} current={current} onNavigate={() => onOpenChange(false)} />
        </nav>
        <ExpandedFooter onSignOut={onSignOut} />
      </SheetContent>
    </Sheet>
  );
}
