import Link from "next/link";
import { content } from "@/content";
import { brand } from "@/lib/brand";
import { appUrl } from "@/lib/env";

export function SiteFooter() {
  return (
    <footer className="bg-primary text-on-primary">
      <div className="wrap flex flex-col gap-10 py-14 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <p className="font-display text-xl font-bold">{brand.name}</p>
          <p className="mt-2 text-sm opacity-75">{content.footer.note}</p>
        </div>
        <nav className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-sm" aria-label="Footer">
          {content.nav.map((l) => (
            <Link key={l.href} href={l.href} className="opacity-80 hover:opacity-100">
              {l.label}
            </Link>
          ))}
          <a href={`${appUrl}/sign-in`} className="opacity-80 hover:opacity-100">
            Sign in
          </a>
          <Link href="/privacy" className="opacity-80 hover:opacity-100">
            Privacy
          </Link>
        </nav>
      </div>
      <div className="wrap border-t border-current/15 py-6 text-xs opacity-60">
        © {new Date().getFullYear()} {brand.name}
      </div>
    </footer>
  );
}
