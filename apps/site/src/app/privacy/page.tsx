import type { Metadata } from "next";
import { content } from "@/content";
import { brand } from "@/lib/brand";

export const metadata: Metadata = { title: content.privacy.title };

export default function PrivacyPage() {
  const { privacy, contact } = content;
  return (
    <article className="wrap max-w-3xl py-16 md:py-24">
      <h1 className="heading">{privacy.title}</h1>
      <p className="mt-3 text-sm text-muted">{privacy.updated}</p>
      <p className="mt-8 text-lg leading-relaxed text-muted">This policy explains how {brand.name} collects and uses your personal information.</p>
      {privacy.sections.map((s) => (
        <section key={s.heading} className="mt-10">
          <h2 className="text-xl font-semibold">{s.heading}</h2>
          <p className="mt-3 leading-relaxed text-muted">{s.body}</p>
        </section>
      ))}
      <section className="mt-10">
        <h2 className="text-xl font-semibold">Contact</h2>
        <p className="mt-3 leading-relaxed text-muted">
          {contact.address} · <a href={`mailto:${contact.email}`} className="text-ink underline underline-offset-2">{contact.email}</a> · {contact.phone}
        </p>
      </section>
    </article>
  );
}
