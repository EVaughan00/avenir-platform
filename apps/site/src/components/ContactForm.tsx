"use client";

import { useActionState } from "react";
import { submitContact, type ContactState } from "@/app/actions";
import { content } from "@/content";

const { form } = content.contact;

export function ContactForm() {
  const [state, action, pending] = useActionState<ContactState, FormData>(submitContact, { status: "idle" });

  if (state.status === "ok") {
    return (
      <div className="rounded-2xl bg-surface p-8 text-center shadow-sm ring-1 ring-line" role="status">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-on-accent" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </div>
        <p className="mt-4 text-lg font-semibold">Message sent</p>
        <p className="mt-1 text-muted">{state.message}</p>
      </div>
    );
  }

  const v = state.values ?? {};
  return (
    <form action={action} className="space-y-4 rounded-2xl bg-surface p-6 shadow-sm ring-1 ring-line sm:p-8">
      <div className="grid gap-4 sm:grid-cols-2">
        <Input name="firstName" label="First name" autoComplete="given-name" required defaultValue={v.firstName} />
        <Input name="lastName" label="Last name" autoComplete="family-name" defaultValue={v.lastName} />
        <Input name="email" label="Email" type="email" autoComplete="email" defaultValue={v.email} />
        <Input name="phone" label="Phone" type="tel" autoComplete="tel" defaultValue={v.phone} />
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{form.interestLabel}</span>
        <select name="interest" className="input" defaultValue={v.interest || form.interests[0]}>
          {form.interests.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{form.messageLabel}</span>
        <textarea name="message" rows={4} maxLength={2000} className="input resize-y" defaultValue={v.message} />
      </label>
      <p className="text-xs text-muted">Add an email or phone number (or both) so we can reply.</p>
      {state.status === "error" && (
        <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? "Sending…" : form.submit}
      </button>
    </form>
  );
}

function Input({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      <input className="input" maxLength={160} {...props} />
    </label>
  );
}
