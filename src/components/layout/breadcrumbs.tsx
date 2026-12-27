"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useMemo } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { titleCase } from "@/lib/format";
import { locateInNav, navGroupsForRole, navSections, type CountryAccess } from "@/lib/nav";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

// Names for the parts of a path below a menu page: a record's id says
// nothing to a reader, so it is just "Details".
function trailLabel(segment: string): string {
  return RECORD_ID.test(segment) ? "Details" : titleCase(decodeURIComponent(segment).replace(/-/g, "_"));
}

// Where the current page sits in the menu. Sections have no page of their
// own, so they are plain text; the menu page is a link once you're below it.
export function Breadcrumbs({ role, access }: { role: Role; access: CountryAccess }) {
  const pathname = usePathname();
  const { payrollAvailable, isNigeria } = access;
  const place = useMemo(
    () => locateInNav(navSections(navGroupsForRole(role, { payrollAvailable, isNigeria })), pathname),
    [role, payrollAvailable, isNigeria, pathname],
  );
  if (!place || pathname === "/dashboard") return null;

  const { section, item } = place;
  const below = pathname.slice(item.href.length).split("/").filter(Boolean).map(trailLabel);
  const lead = [section.parent, section.label].filter((label): label is string => Boolean(label));
  const last = below.at(-1) ?? item.label;

  return (
    // On a phone the sections are left out, and a lone page name would only
    // repeat the heading under it.
    <Breadcrumb className={cn("mb-3", below.length === 0 && "hidden sm:block")}>
      <BreadcrumbList>
        {lead.map((label) => (
          <Fragment key={label}>
            <BreadcrumbItem className="hidden sm:inline-flex">{label}</BreadcrumbItem>
            <BreadcrumbSeparator className="hidden sm:block" />
          </Fragment>
        ))}
        {below.length > 0 ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link href={item.href}>{item.label}</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        ) : null}
        {below.slice(0, -1).map((label, index) => (
          <Fragment key={`${label}-${index}`}>
            <BreadcrumbItem>{label}</BreadcrumbItem>
            <BreadcrumbSeparator />
          </Fragment>
        ))}
        <BreadcrumbItem>
          <BreadcrumbPage>{last}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}
