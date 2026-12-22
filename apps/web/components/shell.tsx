"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Button, cx } from "@/components/ui";
import { brand } from "@/lib/brand";
import { useSession } from "@/lib/session";

type NavItem = { href: string; label: string; matches: (path: string) => boolean };

const clientNav: NavItem[] = [
  { href: "/", label: "Home", matches: (p) => p === "/" },
  { href: "/schedule", label: "Schedule", matches: (p) => p.startsWith("/schedule") },
  { href: "/offerings", label: "Offerings", matches: (p) => p.startsWith("/offerings") },
];

const adminNav: NavItem[] = [
  { href: "/admin", label: "Clients", matches: (p) => p === "/admin" || p.startsWith("/admin/clients") },
  { href: "/admin/schedule", label: "Roster", matches: (p) => p.startsWith("/admin/schedule") },
];

export function Shell({ children }: { children: ReactNode }) {
  const { me, signOut } = useSession();
  const pathname = usePathname();
  const nav = me?.role === "admin" ? adminNav : clientNav;

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-4 sm:px-6">
          <Link href={nav[0].href} className="flex items-center gap-2.5 font-semibold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm text-on-primary">{brand.name.charAt(0)}</span>
            <span className="hidden sm:inline">{brand.name}</span>
          </Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={item.matches(pathname) ? "page" : undefined}
                className={cx("rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition", item.matches(pathname) ? "bg-tint text-ink" : "text-muted hover:text-ink")}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-sm text-muted md:inline">{me?.displayName || me?.email}</span>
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
