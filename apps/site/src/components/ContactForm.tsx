"use client";

import { useActionState } from "react";
import { submitContact, type ContactState } from "@/app/actions";
import { content } from "@/content";

const { form } = content.contact;

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, { status: "idle" });

  if (state.status === "ok") {
    return (
      <div className="card flex flex-col items-center justify-center p-10 text-center" role="status">
        <div className="grid size-12 place-items-center rounded-full bg-primary text-on-primary" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <p className="mt-4 text-lg font-semibold">{form.successTitle}</p>
        <p className="mt-1 max-w-sm text-muted">{state.message}</p>
      </div>
    );
  }

  const v = state.values ?? {};
  return (
    <form action={action} className="card space-y-4 p-6 sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="name" label={form.nameLabel} autoComplete="name" required maxLength={120} defaultValue={v.name} />
        <Input name="business" label={form.businessLabel} autoComplete="organization" maxLength={120} defaultValue={v.business} />
        <Input name="email" label={form.emailLabel} type="email" autoComplete="email" required maxLength={160} defaultValue={v.email} />
        <Input name="phone" label={form.phoneLabel} hint={form.optional} type="tel" autoComplete="tel" maxLength={40} defaultValue={v.phone} />
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{form.needLabel}</span>
        {/* React applies a select's defaultValue only on mount; the key remounts it so the reset after an error keeps the choice. */}
        <select key={v.need} name="need" className="input" defaultValue={v.need || form.needs[0]}>
          {form.needs.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{form.messageLabel}</span>
        <textarea name="message" rows={4} maxLength={2000} className="input resize-y" placeholder={form.messagePlaceholder} defaultValue={v.message} />
      </label>
      {/* Honeypot: hidden from people, filled in by form bots. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
      {state.status === "error" && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? form.sending : form.submit}
      </button>
    </form>
  );
}

function Input({ label, hint, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">
        {label}
        {hint && <span className="font-normal text-muted"> ({hint})</span>}
      </span>
      <input className="input" {...props} />
    </label>
  );
}
