import type { ReactNode } from "react";
import { ContactForm } from "@/components/ContactForm";
import { content } from "@/content";
import { getBusiness, getOfferings, type Offering } from "@/lib/api";
import { brand } from "@/lib/brand";
import { appUrl } from "@/lib/env";
import { money, offeringKind, offeringTerms } from "@/lib/format";

export default async function HomePage() {
  const [offerings, business] = await Promise.all([getOfferings(), getBusiness()]);

  return (
    <>
      <Hero />
      <About />
      <Offerings offerings={offerings} />
      <HowItWorks />
      <Testimonials />
      <Faq />
      <Contact phone={business?.phone ?? content.contact.phone} email={business?.email ?? content.contact.email} />
    </>
  );
}

function SectionHeading({ eyebrow, title, children, center }: { eyebrow: string; title: string; children?: ReactNode; center?: boolean }) {
  return (
    <div className={center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="heading mt-3">{title}</h2>
      {children && <p className="mt-4 text-lg leading-relaxed text-muted">{children}</p>}
    </div>
  );
}

function Hero() {
  const { hero } = content;
  return (
    <section className="relative overflow-hidden">
      <div className="wrap grid items-center gap-14 py-16 md:py-24 lg:grid-cols-[1.15fr_1fr]">
        <div>
          <p className="eyebrow">{hero.eyebrow}</p>
          <h1 className="mt-4 text-[clamp(2.6rem,6vw,4.5rem)] font-bold leading-[1.02]">{hero.title}</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">{hero.body}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href={`${appUrl}/schedule`} className="btn btn-accent">
              {hero.primaryCta}
            </a>
            <a href="#offerings" className="btn btn-outline">
              {hero.secondaryCta}
            </a>
          </div>
        </div>
        <div className="relative">
          <div aria-hidden className="absolute -right-10 -top-10 size-48 rounded-full bg-accent opacity-90" />
          <div className="relative overflow-hidden rounded-3xl bg-primary p-8 text-on-primary shadow-xl sm:p-10">
            <p className="font-display text-2xl font-bold leading-tight sm:text-3xl">{brand.tagline}</p>
            <ul className="mt-10 grid grid-cols-3 gap-4 border-t border-current/20 pt-8">
              {hero.highlights.map((h) => (
                <li key={h.label}>
                  <span className="block font-display text-3xl font-bold sm:text-4xl">{h.value}</span>
                  <span className="mt-1 block text-sm leading-snug opacity-75">{h.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function About() {
  const { about } = content;
  return (
    <section id="about" className="section bg-surface">
      <div className="wrap grid gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <SectionHeading eyebrow={about.eyebrow} title={about.title} />
          {about.body.map((p) => (
            <p key={p} className="mt-5 text-lg leading-relaxed text-muted">
              {p}
            </p>
          ))}
        </div>
        <ul className="space-y-4 self-center">
          {about.values.map((v, i) => (
            <li key={v.title} className="flex gap-5 rounded-2xl bg-background p-6">
              <span className="font-display text-sm font-bold text-accent tabular-nums">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="text-lg font-semibold">{v.title}</h3>
                <p className="mt-1 text-muted">{v.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Offerings({ offerings }: { offerings: Offering[] | null }) {
  const copy = content.offerings;
  return (
    <section id="offerings" className="section">
      <div className="wrap">
        <SectionHeading eyebrow={copy.eyebrow} title={copy.title} center>
          {copy.body}
        </SectionHeading>
        {offerings?.length ? (
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {offerings.map((o) => {
              const featured = o.kind === "intro";
              return (
                <article key={o.id} className={`flex flex-col rounded-3xl p-7 ${featured ? "bg-primary text-on-primary shadow-xl" : "bg-surface ring-1 ring-line"}`}>
                  <p className={`text-xs font-semibold uppercase tracking-[0.12em] ${featured ? "opacity-75" : "text-muted"}`}>{offeringKind[o.kind]}</p>
                  <h3 className="mt-3 text-xl font-semibold">{o.name}</h3>
                  <p className="mt-4 font-display text-4xl font-bold tabular-nums">{money(o.price)}</p>
                  {offeringTerms(o) && <p className={`mt-1 text-sm ${featured ? "opacity-75" : "text-muted"}`}>{offeringTerms(o)}</p>}
                  {o.description && <p className={`mt-5 leading-relaxed ${featured ? "opacity-85" : "text-muted"}`}>{o.description}</p>}
                  <div className="mt-auto pt-8">
                    <a href={`${appUrl}/offerings`} className={`btn w-full ${featured ? "btn-accent" : "btn-outline"}`}>
                      {copy.cta}
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="mx-auto mt-12 max-w-xl rounded-3xl bg-surface p-8 text-center ring-1 ring-line">
            <p className="text-muted">{copy.unavailable}</p>
            <a href={`${appUrl}/offerings`} className="btn btn-primary mt-6">
              {copy.cta}
            </a>
          </div>
        )}
      </div>
    </section>
  );
}

function HowItWorks() {
  const { howItWorks } = content;
  return (
    <section id="how-it-works" className="section bg-tint">
      <div className="wrap">
        <SectionHeading eyebrow={howItWorks.eyebrow} title={howItWorks.title} />
        <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {howItWorks.steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-primary pt-6">
              <span className="font-display text-sm font-bold text-accent tabular-nums">Step {i + 1}</span>
              <h3 className="mt-2 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <a href={`${appUrl}/sign-in`} className="btn btn-primary mt-12">
          Create your account
        </a>
      </div>
    </section>
  );
}

function Testimonials() {
  const { testimonials } = content;
  return (
    <section className="section">
      <div className="wrap">
        <SectionHeading eyebrow={testimonials.eyebrow} title={testimonials.title} center />
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {testimonials.items.map((t) => (
            <figure key={t.name} className="flex flex-col rounded-3xl bg-surface p-7 ring-1 ring-line">
              <svg width="28" height="22" viewBox="0 0 28 22" className="text-accent" aria-hidden fill="currentColor">
                <path d="M0 22V12.6C0 5.4 4 1.2 11 0l1.2 3.2C8.4 4.5 6.6 7 6.4 10.4H12V22H0zm16 0V12.6C16 5.4 20 1.2 27 0l1 3.2c-3.8 1.3-5.6 3.8-5.8 7.2H28V22H16z" />
              </svg>
              <blockquote className="mt-5 flex-1 text-lg leading-relaxed">{t.quote}</blockquote>
              <figcaption className="mt-6 text-sm">
                <span className="font-semibold">{t.name}</span>
                <span className="text-muted"> · {t.detail}</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const { faq } = content;
  return (
    <section id="faq" className="section bg-surface">
      <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
        <SectionHeading eyebrow={faq.eyebrow} title={faq.title} />
        <div className="divide-y divide-line border-y border-line">
          {faq.items.map((item) => (
            <details key={item.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-tint text-xl leading-none transition group-open:rotate-45">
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

function Contact({ phone, email }: { phone: string; email: string }) {
  const { contact } = content;
  return (
    <section id="contact" className="section">
      <div className="wrap grid gap-12 lg:grid-cols-[1fr_1.3fr] lg:gap-20">
        <div>
          <SectionHeading eyebrow={contact.eyebrow} title={contact.title}>
            {contact.body}
          </SectionHeading>
          <dl className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-1">
            <ContactItem label="Visit">{contact.address}</ContactItem>
            <ContactItem label="Hours">
              {contact.hours.map((h) => (
                <span key={h} className="block">
                  {h}
                </span>
              ))}
            </ContactItem>
            <ContactItem label="Call or text">
              <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="hover:text-accent">
                {phone}
              </a>
            </ContactItem>
            <ContactItem label="Email">
              <a href={`mailto:${email}`} className="hover:text-accent">
                {email}
              </a>
            </ContactItem>
          </dl>
        </div>
        <ContactForm />
      </div>
    </section>
  );
}

function ContactItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm font-semibold text-muted">{label}</dt>
      <dd className="mt-1 text-lg">{children}</dd>
    </div>
  );
}
