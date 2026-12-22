import Image from "next/image";
import type { ReactNode } from "react";
import { ContactForm } from "@/components/ContactForm";
import { LogoMarquee } from "@/components/LogoMarquee";
import { content, type Person } from "@/content";
import { listPosts } from "@/lib/blog";
import { basePath } from "@/lib/env";

export default async function HomePage() {
  const posts = await listPosts();
  return (
    <>
      <Hero />
      <Problem />
      <LogoMarquee publishedSlugs={posts.map((p) => p.slug)} />
      <HowItWorks />
      <Team />
      <WhatYouGet />
      <Faq />
      <Contact />
    </>
  );
}

function SectionHeading({ eyebrow, title, children, id }: { eyebrow: string; title: string; children?: ReactNode; id?: string }) {
  return (
    <div className="max-w-2xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2 id={id} className="heading mt-3">
        {title}
      </h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

function Hero() {
  const { hero, cta } = content;
  return (
    <section className="relative overflow-hidden">
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full bg-sky/15 blur-3xl" />
      <div className="wrap relative grid items-center gap-14 pb-20 pt-14 md:pb-24 md:pt-20 lg:grid-cols-[1.25fr_1fr] lg:gap-8">
        <div>
          <p className="eyebrow">{hero.eyebrow}</p>
          <h1 className="mt-5 text-[clamp(2.6rem,6.4vw,4.4rem)] font-bold leading-[1.02]">
            <span className="sr-only">Not </span>
            <del className="struck">{hero.struck}</del>
            {hero.title.map((line, i) => (
              <span key={line} className={`block ${i === hero.title.length - 1 ? "text-primary" : ""}`}>
                {line}
              </span>
            ))}
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-relaxed text-muted">{hero.body}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#contact" className="btn btn-primary">
              {cta}
              <Arrow />
            </a>
            <a href="#how-it-works" className="btn btn-outline">
              {hero.secondaryCta}
            </a>
          </div>
          <ul className="mt-10 flex flex-wrap gap-2" aria-label={hero.deliverablesLabel}>
            {hero.deliverables.map((d) => (
              <li key={d} className="rounded-full bg-surface px-3 py-1 text-sm font-medium text-muted ring-1 ring-line">
                {d}
              </li>
            ))}
          </ul>
        </div>
        <Mockup />
      </div>
    </section>
  );
}

/** Tilts for the "usual stack" chips, so the pile reads as messy next to the two tidy tiles. */
const chipTilt = [-3, 2, -1.5, 3, -2, 1.5, -2.5, 2.5, -1];

function Problem() {
  const p = content.problem;
  return (
    <section id="problem" className="section border-t border-line bg-surface" aria-labelledby="problem-title">
      <div className="wrap">
        <div className="grid gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
          <div>
            <SectionHeading id="problem-title" eyebrow={p.eyebrow} title={p.title}>
              {p.body}
            </SectionHeading>
            <dl className="mt-10 space-y-5">
              {p.costs.map((c) => (
                <div key={c.title} className="border-l-2 border-primary pl-5">
                  <dt className="font-semibold">{c.title}</dt>
                  <dd className="mt-1 leading-relaxed text-muted">{c.body}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="self-center rounded-[1.25rem] bg-background p-6 ring-1 ring-line sm:p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{p.toolsLabel}</p>
            <ul className="mt-5 flex flex-wrap gap-2.5">
              {p.tools.map((t, i) => (
                <li
                  key={t}
                  style={{ rotate: `${chipTilt[i % chipTilt.length]}deg` }}
                  className="rounded-lg border border-dashed border-line-strong bg-surface px-3 py-1.5 text-sm text-muted"
                >
                  {t}
                </li>
              ))}
            </ul>
            <div aria-hidden className="my-6 flex items-center gap-3 text-primary">
              <span className="h-px flex-1 bg-line-strong" />
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
              <span className="h-px flex-1 bg-line-strong" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">{p.resultLabel}</p>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {p.result.map((r) => (
                <li key={r.title} className="rounded-xl bg-primary p-5 text-on-primary shadow-lg shadow-primary/20">
                  <p className="text-lg font-bold">{r.title}</p>
                  <p className="mt-1 text-sm opacity-85">{r.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-16 md:mt-20">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{p.options.label}</p>
          <ul className="mt-4 grid gap-3 md:grid-cols-3">
            {p.options.items.map((o, i) => {
              const ours = i === p.options.items.length - 1;
              return (
                <li key={o.name} className={ours ? "rounded-xl bg-primary p-6 text-on-primary shadow-lg shadow-primary/20" : "card p-6"}>
                  <p className="text-lg font-bold">{o.name}</p>
                  <p className={`mt-2 leading-relaxed ${ours ? "opacity-90" : "text-muted"}`}>{o.body}</p>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="mt-16 max-w-4xl font-display text-[clamp(1.6rem,3.4vw,2.6rem)] font-bold leading-tight tracking-tight md:mt-24">
          {p.promise[0]} <span className="text-primary">{p.promise[1]}</span>
        </p>
      </div>
    </section>
  );
}

/** An illustrative build: a client's website, their app and a lead arriving in the CRM. Decorative, so hidden from assistive tech. */
function Mockup() {
  const m = content.mockup;
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-lg select-none pb-10 lg:max-w-none">
      <div className="card overflow-hidden shadow-2xl shadow-primary/10">
        <div className="flex items-center gap-2 border-b border-line bg-background px-4 py-3">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="ml-3 flex-1 truncate rounded-md bg-surface px-3 py-1 font-mono text-xs text-muted ring-1 ring-line">{m.domain}</span>
        </div>
        <div className="p-6 pb-24 sm:p-8">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-bold">
              <span className="size-5 rounded-md bg-primary" />
              {m.business}
            </span>
            <span className="hidden gap-4 text-xs text-muted sm:flex">
              {m.nav.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </div>
          <p className="mt-8 max-w-[12ch] font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">{m.headline}</p>
          <div className="mt-5 h-2 w-40 rounded-full bg-line" />
          <div className="mt-2 h-2 w-28 rounded-full bg-line" />
          <span className="mt-6 inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-semibold text-on-primary">{m.cta}</span>
        </div>
      </div>

      <div className="absolute -bottom-2 right-0 w-52 rounded-[1.75rem] bg-accent p-2 shadow-2xl sm:right-6 sm:w-56">
        <div className="rounded-[1.35rem] bg-surface p-3.5">
          <div className="mx-auto h-1.5 w-12 rounded-full bg-line" />
          <p className="mt-3 text-sm font-bold">{m.phoneTitle}</p>
          <ul className="mt-2 space-y-1.5">
            {m.sessions.map((s) => (
              <li key={s.time} className="flex items-center justify-between gap-2 rounded-lg bg-background px-2.5 py-2">
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] text-muted">{s.time}</span>
                    <span className={`rounded px-1 text-[9px] font-semibold uppercase tracking-wide ${s.kind === "Class" ? "bg-accent text-on-accent" : "bg-sky/20 text-primary"}`}>{s.kind}</span>
                  </span>
                  <span className="block truncate text-xs font-semibold">{s.name}</span>
                  {!s.full && <span className="block truncate text-[10px] text-muted">{s.detail}</span>}
                </span>
                {s.full ? (
                  <span className="text-[10px] font-medium text-muted">{s.detail}</span>
                ) : (
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-on-primary">{m.phoneCta}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="absolute -left-2 bottom-16 flex items-center gap-3 rounded-2xl bg-surface p-3 pr-5 shadow-xl ring-1 ring-line sm:-left-6">
        <span className="grid size-9 place-items-center rounded-full bg-sky/15 text-primary">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6" />
          </svg>
        </span>
        <span>
          <span className="block text-xs font-semibold">{m.lead.label}</span>
          <span className="block text-[11px] text-muted">{m.lead.detail}</span>
        </span>
      </div>
    </div>
  );
}

/** Days 1 to 14 as two rows of seven, marking the milestones. Decorative: the steps below say the same thing in words. */
function DayStrip({ week }: { week: number }) {
  const intensive = week === 0;
  return (
    <div aria-hidden className="mt-7">
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const day = week * 7 + i + 1;
          const milestone = day === 1 || day === 14;
          const tone = milestone
            ? intensive
              ? "bg-sky text-accent"
              : "bg-primary text-on-primary"
            : intensive
              ? "bg-white/10"
              : "bg-background ring-1 ring-line text-muted";
          return (
            <span key={day} className={`relative grid aspect-square place-items-center rounded-lg font-mono text-xs font-medium tabular-nums ${tone}`}>
              {day}
              {intensive && <span className={`absolute bottom-1 size-1 rounded-full ${milestone ? "bg-accent" : "bg-sky"}`} />}
            </span>
          );
        })}
      </div>
      <p className={`mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs ${intensive ? "opacity-75" : "text-muted"}`}>
        {intensive ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-sky" /> MVP live
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-sky" /> 1-hour session
            </span>
          </>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-primary" /> Submitted for review
          </span>
        )}
      </p>
    </div>
  );
}

function HowItWorks() {
  const h = content.howItWorks;
  return (
    <section id="how-it-works" className="section" aria-labelledby="how-title">
      <div className="wrap">
        <SectionHeading id="how-title" eyebrow={h.eyebrow} title={h.title}>
          {h.body}
        </SectionHeading>
        <ul className="mt-12 grid gap-px overflow-hidden rounded-[1.25rem] bg-line ring-1 ring-line sm:grid-cols-3">
          {h.milestones.map((m) => (
            <li key={m.figure} className="bg-surface px-6 py-5">
              <p className="font-display text-3xl font-bold tracking-tight text-primary tabular-nums">{m.figure}</p>
              <p className="mt-1 text-sm leading-snug text-muted">{m.label}</p>
            </li>
          ))}
        </ul>
        <ol className="mt-5 grid gap-5 lg:grid-cols-2">
          {h.weeks.map((w, wi) => {
            const intensive = wi === 0;
            return (
              <li key={w.label} className={intensive ? "on-dark rounded-[1.25rem] bg-accent p-6 text-on-accent sm:p-9" : "card p-6 sm:p-9"}>
                <p className={`text-[0.8125rem] font-semibold uppercase tracking-[0.12em] ${intensive ? "text-sky" : "text-primary"}`}>{w.label}</p>
                <h3 className="mt-2 text-2xl font-bold sm:text-3xl">{w.title}</h3>
                <DayStrip week={wi} />
                <ol className={`mt-8 space-y-5 border-t pt-7 ${intensive ? "border-white/15" : "border-line"}`}>
                  {w.steps.map((s) => (
                    <li key={s.when} className="grid gap-1 sm:grid-cols-[6.5rem_1fr] sm:gap-5">
                      <p className={`font-semibold ${intensive ? "text-sky" : "text-primary"}`}>{s.when}</p>
                      <p className={`leading-relaxed ${intensive ? "opacity-85" : "text-muted"}`}>{s.body}</p>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** A team member's photo, or their initials until a photo is added in content.ts. Decorative: the name sits beside it. */
function Avatar({ person }: { person: Person }) {
  const ring = "size-20 shrink-0 rounded-full ring-4 ring-sky/25";
  if (person.photo) {
    return <Image src={`${basePath}${person.photo}`} alt="" width={160} height={160} className={`${ring} object-cover`} />;
  }
  const initials = person.name
    .split(" ")
    .map((part) => part[0])
    .join("");
  return (
    <span aria-hidden className={`${ring} grid place-items-center bg-linear-to-br from-primary to-[#0E4F7C] font-display text-2xl font-bold tracking-wide text-white`}>
      {initials}
    </span>
  );
}

function Team() {
  const t = content.team;
  return (
    <section id="team" className="section on-dark relative overflow-hidden bg-accent text-on-accent" aria-labelledby="team-title">
      <div aria-hidden className="pointer-events-none absolute -right-32 top-1/4 size-96 rounded-full bg-sky/20 blur-3xl" />
      <div className="wrap relative grid items-center gap-12 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
        <div>
          <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.12em] text-sky">{t.eyebrow}</p>
          <h2 id="team-title" className="heading mt-3">
            {t.title}
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed opacity-85">{t.body}</p>
          <p className="mt-4 max-w-xl leading-relaxed opacity-85">{t.credential}</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2">
          {t.people.map((p) => (
            <li key={p.name} className="rounded-[1.25rem] bg-white/[0.06] p-6 ring-1 ring-white/10 sm:p-7">
              <Avatar person={p} />
              <h3 className="mt-6 text-xl font-bold">
                <a href={p.linkedin} target="_blank" rel="noopener noreferrer" className="rounded hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky">
                  {p.name}
                  <span className="sr-only"> on LinkedIn (opens in a new tab)</span>
                </a>
              </h3>
              <p className="mt-1 text-sm opacity-80">{p.role}</p>
              <p className="mt-6 flex items-baseline gap-2 border-t border-white/10 pt-5">
                <span className="font-display text-3xl font-bold text-sky tabular-nums">{p.years}</span>
                <span className="text-sm opacity-80">{t.yearsLabel}</span>
              </p>
              <a
                href={p.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-hidden
                tabIndex={-1}
                className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-sky hover:underline"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
                </svg>
                LinkedIn
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const productIcons: Record<string, ReactNode> = {
  site: <path d="M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01" />,
  app: <path d="M3 4h18v12H3zM8 20h8M12 16v4M7 8h5M7 11h8" />,
  phone: <path d="M7 2h10v20H7zM11 18h2" />,
  bookings: <path d="M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 15h3" />,
  crm: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" />,
  ai: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />,
};

function WhatYouGet() {
  const w = content.whatYouGet;
  return (
    <section id="what-you-get" className="section" aria-labelledby="what-you-get-title">
      <div className="wrap">
        <SectionHeading id="what-you-get-title" eyebrow={w.eyebrow} title={w.title}>
          {w.body}
        </SectionHeading>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {w.items.map((item) => {
            const ai = item.icon === "ai";
            return (
              <li key={item.title} className={ai ? "rounded-[1.25rem] bg-primary p-6 text-on-primary shadow-lg shadow-primary/20" : "card p-6"}>
                <span className={`grid size-10 place-items-center rounded-xl ${ai ? "bg-white/15" : "bg-tint text-primary"}`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    {productIcons[item.icon]}
                  </svg>
                </span>
                <h3 className="mt-4 text-lg font-semibold tracking-tight">{item.title}</h3>
                <p className={`mt-1.5 leading-relaxed ${ai ? "opacity-90" : "text-muted"}`}>{item.body}</p>
              </li>
            );
          })}
        </ul>
        <p className="mt-6 flex items-start gap-3 rounded-2xl bg-surface p-4 leading-relaxed text-muted ring-1 ring-line sm:items-center sm:px-6">
          <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-500/15 sm:mt-0" />
          {w.proof}
        </p>
      </div>
    </section>
  );
}

function Faq() {
  const { faq } = content;
  return (
    <section id="faq" className="section bg-surface" aria-labelledby="faq-title">
      <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <SectionHeading id="faq-title" eyebrow={faq.eyebrow} title={faq.title} />
        <div className="divide-y divide-line border-y border-line">
          {faq.items.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xl leading-none text-primary transition group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 max-w-2xl leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Contact() {
  const { contact } = content;
  return (
    <section id="contact" className="section" aria-labelledby="contact-title">
      <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
        <div>
          <SectionHeading id="contact-title" eyebrow={contact.eyebrow} title={contact.title}>
            {contact.body}
          </SectionHeading>
          <p className="mt-10 text-sm font-semibold text-muted">{contact.emailLabel}</p>
          <a href={`mailto:${contact.email}`} className="mt-1 inline-block break-all text-lg font-medium text-primary underline-offset-4 hover:underline">
            {contact.email}
          </a>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}

function Arrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
