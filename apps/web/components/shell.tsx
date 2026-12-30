"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Button, cx, LinkButton } from "@/components/ui";
import { brand } from "@/lib/brand";
import { useSession } from "@/lib/session";
import type { Area, Me } from "@/lib/types";

type NavItem = { href: string; label: string; matches: (path: string) => boolean };

const clientNav: NavItem[] = [
  { href: "/", label: "Home", matches: (p) => p === "/" },
  { href: "/schedule", label: "Schedule", matches: (p) => p.startsWith("/schedule") },
  { href: "/offerings", label: "Offerings", matches: (p) => p.startsWith("/offerings") },
  { href: "/account", label: "Account", matches: (p) => p.startsWith("/account") },
];

const staffNav: (NavItem & { area: Area })[] = [
  { area: "clients", href: "/admin", label: "Clients", matches: (p) => p === "/admin" || p.startsWith("/admin/clients") || p.startsWith("/admin/accounts") },
  { area: "schedule", href: "/admin/schedule", label: "Roster", matches: (p) => p.startsWith("/admin/schedule") },
  { area: "packages", href: "/admin/packages", label: "Packages", matches: (p) => p.startsWith("/admin/packages") },
  { area: "team", href: "/admin/team", label: "Team", matches: (p) => p.startsWith("/admin/team") },
  { area: "blog", href: "/admin/blog", label: "Blog", matches: (p) => p.startsWith("/admin/blog") },
];

/** The first page of the staff area the person can open, or null when they can open none. */
export const staffHome = (me: Me | null) => staffNav.find((item) => me?.areas.includes(item.area))?.href ?? null;

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useSession();
  const pathname = usePathname();
  const inStaffArea = pathname.startsWith("/admin");
  const staffPath = staffHome(me);
  const nav = inStaffArea ? staffNav.filter((item) => me?.areas.includes(item.area)) : clientNav;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-background/90 backdrop-blur">
        {/* On phones the nav wraps to its own row under the logo and Sign out. */}
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 px-4 sm:flex-nowrap sm:px-6">
          <Link href={inStaffArea && staffPath ? staffPath : "/"} className="flex h-16 min-w-0 items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm text-on-primary">{brand.name.charAt(0)}</span>
            <span className="truncate">{brand.name}</span>
          </Link>
          {/* The nav scrolls sideways, which clips anything outside it, so its links draw their focus ring inside. */}
          <nav className="order-last -mx-3 flex w-[calc(100%+1.5rem)] gap-1 overflow-x-auto pb-2 sm:order-none sm:mx-0 sm:w-auto sm:flex-1 sm:pb-0">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.matches(pathname) ? "page" : undefined}
                className={cx("rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition focus-visible:-outline-offset-2", item.matches(pathname) ? "bg-tint text-ink" : "text-muted hover:text-ink")}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm text-muted md:inline">{me?.displayName || me?.email}</span>
            {/* Staff who are clients too have both sides. */}
            {staffPath && me?.client && (
              <LinkButton href={inStaffArea ? "/" : staffPath} variant="ghost" size="sm">
                {inStaffArea ? "My bookings" : "Staff area"}
              </LinkButton>
            )}
            <Button variant="secondary" size="sm" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">{children}</main>
    </div>
  );
}
