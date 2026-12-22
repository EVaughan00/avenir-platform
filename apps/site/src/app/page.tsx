import type { ReactNode } from "react";
import { ContactForm } from "@/components/ContactForm";
import { LogoMarquee } from "@/components/LogoMarquee";
import { content } from "@/content";
import { appUrl } from "@/lib/env";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Problem />
      <LogoMarquee />
      <WhatYouGet />
      <Ai />
      <Proof />
      <HowItWorks />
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
            <a href="#what-you-get" className="btn btn-outline">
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

const productIcons = [
  // Website
  <path key="site" d="M3 5h18v14H3zM3 9h18M7 7h.01M10 7h.01" />,
  // Web app
  <path key="app" d="M3 4h18v12H3zM8 20h8M12 16v4M7 8h5M7 11h8" />,
  // Phone apps
  <path key="phone" d="M7 2h10v20H7zM11 18h2" />,
  // Bookings and payments
  <path key="bookings" d="M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 15h3" />,
];

function WhatYouGet() {
  const w = content.whatYouGet;
  return (
    <section id="what-you-get" className="section" aria-labelledby="what-you-get-title">
      <div className="wrap">
        <SectionHeading id="what-you-get-title" eyebrow={w.eyebrow} title={w.title}>
          {w.body}
        </SectionHeading>
        <div className="mt-14 grid gap-5 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-muted">{w.experienceLabel}</p>
            <ul className="grid gap-5">
              {w.items.map((item, i) => (
                <li key={item.title} className="card flex gap-5 p-6 sm:p-7">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-primary">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      {productIcons[i]}
                    </svg>
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold tracking-tight">{item.title}</h3>
                    <p className="mt-1.5 leading-relaxed text-muted">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.12em] text-muted">{w.crm.groupLabel}</p>
            <div className="relative h-[calc(100%-2rem)] overflow-hidden rounded-[1.25rem] bg-primary p-7 text-on-primary sm:p-9">
              <div aria-hidden className="absolute -right-16 -top-16 size-56 rounded-full bg-sky/40 blur-2xl" />
              <p className="relative text-sm font-semibold uppercase tracking-[0.12em] opacity-80">{w.crm.label}</p>
              <h3 className="relative mt-3 text-2xl font-bold sm:text-3xl">{w.crm.title}</h3>
              <p className="relative mt-3 max-w-md leading-relaxed opacity-90">{w.crm.body}</p>
              <ul className="relative mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                {w.crm.features.map((f) => (
                  <li key={f} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3 font-medium">
                    <Check />
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const aiIcons: Record<string, ReactNode> = {
  call: <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z" />,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5" />,
  flow: <path d="M6 3v6M6 15v6M6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 6a3 3 0 1 0 0 .01M18 9v3a3 3 0 0 1-3 3H9" />,
  next: <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z" />,
};

function Ai() {
  const a = content.ai;
  return (
    <section id="ai" className="section bg-surface" aria-labelledby="ai-title">
      <div className="wrap">
        <SectionHeading id="ai-title" eyebrow={a.eyebrow} title={a.title}>
          {a.body}
        </SectionHeading>
        <ul className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {a.items.map((item) => (
            <li key={item.title} className="rounded-[1.25rem] bg-background p-6 ring-1 ring-line">
              <span className="grid size-11 place-items-center rounded-xl bg-primary text-on-primary">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {aiIcons[item.icon]}
                </svg>
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight">{item.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{item.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Proof() {
  const p = content.proof;
  return (
    <section id="proof" className="section on-dark relative overflow-hidden bg-accent text-on-accent" aria-labelledby="proof-title">
      <div aria-hidden className="pointer-events-none absolute -left-32 top-1/3 size-96 rounded-full bg-sky/20 blur-3xl" />
      <div className="wrap relative grid gap-14 lg:grid-cols-[1fr_1.05fr] lg:gap-20">
        <div>
          <p className="text-[0.8125rem] font-semibold uppercase tracking-[0.12em] text-sky">{p.eyebrow}</p>
          <h2 id="proof-title" className="heading mt-3">
            {p.title}
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed opacity-85">{p.body}</p>
          <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href={`${appUrl}/sign-in`} className="btn btn-light">
              {p.signInCta}
              <Arrow />
            </a>
            <span className="text-sm opacity-70">{p.signInNote}</span>
          </div>
        </div>
        <ol className="relative space-y-3">
          {p.steps.map((s, i) => (
            <li key={s.label} className="relative flex gap-4 rounded-2xl bg-white/[0.06] p-5 ring-1 ring-white/10">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sky font-mono text-sm font-medium text-accent">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{s.label}</p>
                <p className="mt-0.5 text-sm opacity-75">{s.detail}</p>
                {i === 1 && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-white p-3.5 text-ink shadow-lg">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{p.leadCard.title}</span>
                      <span className="block truncate text-xs text-muted">{p.leadCard.source}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">{p.leadCard.status}</span>
                      <span className="mt-1 block text-[11px] text-muted">{p.leadCard.time}</span>
                    </span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { howItWorks } = content;
  return (
    <section id="how-it-works" className="section" aria-labelledby="how-title">
      <div className="wrap">
        <SectionHeading id="how-title" eyebrow={howItWorks.eyebrow} title={howItWorks.title} />
        <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          {howItWorks.steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-primary pt-6">
              <span className="font-mono text-sm font-medium text-primary tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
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

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
