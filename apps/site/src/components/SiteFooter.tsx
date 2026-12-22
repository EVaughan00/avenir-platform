import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { content } from "@/content";
import { brand } from "@/lib/brand";
import { appUrl } from "@/lib/env";

export function SiteFooter() {
  const { email } = content.contact;
  return (
    <footer className="on-dark bg-accent text-on-accent">
      <div className="wrap flex flex-col gap-10 py-14 md:flex-row md:justify-between">
        <div className="max-w-xs">
          <BrandMark />
          <p className="mt-3 text-sm opacity-75">{content.footer.note}</p>
          <a href={`mailto:${email}`} className="mt-4 inline-block text-sm underline-offset-4 opacity-90 hover:underline">
            {email}
          </a>
        </div>
        <nav className="grid grid-cols-2 gap-x-12 gap-y-2.5 text-sm" aria-label="Footer">
          {content.nav.map((l) => (
            <Link key={l.href} href={l.href} className="opacity-80 hover:opacity-100">
              {l.label}
            </Link>
          ))}
          <Link href="/#contact" className="opacity-80 hover:opacity-100">
            {content.contactLink}
          </Link>
          <a href={`${appUrl}/sign-in`} className="opacity-80 hover:opacity-100">
            {content.signIn}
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
