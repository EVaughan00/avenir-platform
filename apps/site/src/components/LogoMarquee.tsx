"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { content } from "@/content";
import { basePath } from "@/lib/env";

/** Copies of the client list per half of the track, so a short list still fills a wide screen. */
const REPEAT = 4;

/**
 * Client logos scrolling in a loop. The first copy of each logo is the accessible one; the copies that make the loop
 * seamless are hidden from assistive tech and the tab order. A logo links to its client's case study when that post is
 * among `publishedSlugs`. Hovering or the pause button stops it, and reduced motion shows a static row.
 */
export function LogoMarquee({ publishedSlugs }: { publishedSlugs: string[] }) {
  const { clients } = content;
  const [paused, setPaused] = useState(false);

  return (
    <section aria-labelledby="clients-title" className="border-y border-line bg-surface py-10 md:py-12">
      <div className="wrap flex items-center justify-between gap-4">
        <h2 id="clients-title" className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
          {clients.title}
        </h2>
        <button
          type="button"
          className="marquee-toggle inline-flex motion-reduce:hidden items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-muted ring-1 ring-line transition hover:text-ink"
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
            {paused ? <path d="M3 1.5v9l7-4.5z" /> : <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" />}
          </svg>
          {paused ? "Play" : "Pause"}
          <span className="sr-only"> client logos</span>
        </button>
      </div>
      <div className="marquee mt-7" data-paused={paused}>
        <div className="marquee-track">
          {[0, 1].map((half) => (
            <ul key={half} className="marquee-half" aria-hidden={half > 0 || undefined}>
              {Array.from({ length: REPEAT }, (_, rep) =>
                clients.items.map((c) => {
                  const copy = half > 0 || rep > 0;
                  const linked = c.caseStudy && publishedSlugs.includes(c.caseStudy);
                  const logo = (
                    <figure className={`flex h-40 w-56 flex-col items-center justify-center gap-3 rounded-2xl bg-background px-6 ring-1 ring-line${linked ? " transition hover:ring-primary" : ""}`}>
                      <Image
                        src={`${basePath}${c.src}`}
                        alt={copy || linked ? "" : `${c.name} logo`}
                        width={c.width}
                        height={c.height}
                        unoptimized={c.src.endsWith(".svg")}
                        style={{ height: c.displayHeight }}
                        className="w-auto max-w-44 object-contain"
                      />
                      {/* The link's label or the logo's alt text already names the client. */}
                      <figcaption aria-hidden className="text-center text-xs font-medium text-muted">
                        {c.name}
                        {linked && <span className="block text-primary">{clients.caseStudyLabel}</span>}
                      </figcaption>
                    </figure>
                  );
                  return (
                    <li key={`${rep}-${c.name}`} className={copy ? "marquee-repeat" : undefined} aria-hidden={(copy && half === 0) || undefined}>
                      {linked ? (
                        <Link href={`/blog/${c.caseStudy}`} aria-label={`${c.name}: ${clients.caseStudyLabel}`} tabIndex={copy ? -1 : undefined} className="block rounded-2xl focus-visible:-outline-offset-2">
                          {logo}
                        </Link>
                      ) : (
                        logo
                      )}
                    </li>
                  );
                }),
              )}
            </ul>
          ))}
        </div>
      </div>
    </section>
  );
}
