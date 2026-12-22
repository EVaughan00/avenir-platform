"use client";

import Link from "next/link";
import { useState } from "react";
import { content } from "@/content";
import { brand } from "@/lib/brand";
import { appUrl } from "@/lib/env";

export function SiteHeader() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-background/85 backdrop-blur-md">
      <div className="wrap flex h-16 items-center gap-8">
        <Link href="/" className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight" aria-label={`${brand.name}, home`}>
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm text-on-primary">{brand.name.charAt(0)}</span>
          {brand.name}
        </Link>
        <nav className="hidden flex-1 gap-6 lg:flex" aria-label="Main">
          {content.nav.map((l) => (
            <Link key={l.href} href={l.href} className="text-sm font-medium text-muted transition hover:text-ink">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a href={`${appUrl}/sign-in`} className="btn btn-sm btn-outline hidden sm:inline-flex">
            Sign in
          </a>
          <a href={`${appUrl}/schedule`} className="btn btn-sm btn-primary">
            {content.hero.primaryCta}
          </a>
          <button type="button" className="grid size-10 place-items-center rounded-full lg:hidden" aria-label="Menu" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen(!open)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav id="mobile-nav" className="wrap flex flex-col border-t border-line pb-4 pt-2 lg:hidden" aria-label="Main">
          {content.nav.map((l) => (
            <Link key={l.href} href={l.href} className="py-2.5 font-medium" onClick={() => setOpen(false)}>
              {l.label}
            </Link>
          ))}
          <a href={`${appUrl}/sign-in`} className="py-2.5 font-medium sm:hidden">
            Sign in
          </a>
        </nav>
      )}
    </header>
  );
}
