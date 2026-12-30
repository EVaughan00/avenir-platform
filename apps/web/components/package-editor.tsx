"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Badge, Button, Field, Notice } from "@/components/ui";
import { api, ApiError, errorText } from "@/lib/api";
import { currencyDecimals } from "@/lib/format";
import { changesTo, problemWith, toForm, toRequest, type PackageForm } from "@/lib/package-form";
import type { AdminPackage, Service } from "@/lib/types";
import { useUnsavedWarning } from "@/lib/unsaved";

/** Writes a new package (`pkg` null) or edits one. `reload` loads the packages again. */
export function PackageEditor({ pkg, services, currency: defaultCurrency, reload }: { pkg: AdminPackage | null; services: Service[]; currency: string; reload: () => Promise<void> }) {
  const router = useRouter();
  const currency = pkg?.price?.currency ?? defaultCurrency;
  const saved = toForm(pkg, currency);
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [outdated, setOutdated] = useState(false);
  // Saving the same contents again repeats the key, so a Save that timed out can't create the package twice.
  const lastTry = useRef({ contents: "", key: "" });
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedWarning(dirty && busy === null);

  const set = <K extends keyof PackageForm>(key: K, value: PackageForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const recurring = form.billing === "recurring";

  async function send(name: string, action: () => Promise<unknown>) {
    setBusy(name);
    setError("");
    try {
      await action();
      router.push("/admin/packages");
    } catch (err) {
      setError(errorText(err));
      setOutdated(pkg !== null && err instanceof ApiError && err.code === "conflict");
      setBusy(null);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    const problem = problemWith(form);
    if (problem) return setError(problem);
    const contents = JSON.stringify(form);
    if (lastTry.current.contents !== contents) lastTry.current = { contents, key: crypto.randomUUID() };
    void send("save", () =>
      pkg
        ? api(`/v1/admin/packages/${encodeURIComponent(pkg.id)}`, { method: "PATCH", body: { ...changesTo(saved, form, currency), updatedAt: pkg.updatedAt } })
        : api("/v1/admin/packages", { method: "POST", idempotencyKey: lastTry.current.key, body: { ...toRequest(form, currency), billing: form.billing } }),
    );
  }

  function setActive(active: boolean) {
    if (!active && !confirm(`Archive ${pkg!.name}? Nobody can buy it any more. People who have it keep it.`)) return;
    void send("archive", () => api(`/v1/admin/packages/${encodeURIComponent(pkg!.id)}`, { method: "PATCH", body: { active, updatedAt: pkg!.updatedAt } }));
  }

  const number = (key: "price" | "installments" | "installmentAmount" | "sessions" | "durationDays", props: { min?: number; max?: number; step?: number; placeholder?: string; required?: boolean } = {}) => (
    <input className="field" type="number" inputMode="decimal" min={1} step={1} {...props} value={form[key]} onChange={(e) => set(key, e.target.value)} />
  );
  const cents = 1 / 10 ** currencyDecimals(currency);
  const unit = currency.toUpperCase();

  return (
    <form onSubmit={save} className="mt-3 space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{pkg ? "Edit package" : "New package"}</h1>
        {pkg && !pkg.active && <Badge>Archived</Badge>}
      </div>
      {pkg?.onlineSale === "error" && <Notice>The payment processor refused this package{pkg.onlineSaleError ? `: ${pkg.onlineSaleError}` : "."}</Notice>}

      <Group title="Details">
        <Field label="Name">
          <input className="field" value={form.name} onChange={(e) => set("name", e.target.value)} required maxLength={120} />
        </Field>
        <Field label="Description" hint="Clients see this when they buy.">
          <textarea className="field" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={4000} />
        </Field>
      </Group>

      <Group title="Price">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Payment" hint={pkg ? "Fixed once a package exists." : undefined}>
            <select className="field" value={form.billing} disabled={pkg !== null} onChange={(e) => set("billing", e.target.value as PackageForm["billing"])}>
              <option value="one_time">Pay once</option>
              <option value="recurring">Membership that renews</option>
            </select>
          </Field>
          {recurring && (
            <Field label="Renews every">
              <select className="field" value={form.interval} onChange={(e) => set("interval", e.target.value as PackageForm["interval"])}>
                <option value="week">Week</option>
                <option value="month">Month</option>
                <option value="year">Year</option>
              </select>
            </Field>
          )}
          <Field label={`Price (${unit})`} hint="Leave blank if staff give it and nobody buys it online.">
            {number("price", { min: cents, step: cents })}
          </Field>
        </div>
        {!recurring && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Monthly payments" hint="Optional. Lets clients pay in 2 to 24 payments.">
              {number("installments", { min: 2, max: 24 })}
            </Field>
            <Field label={`Each payment (${unit})`}>{number("installmentAmount", { min: cents, step: cents, required: Boolean(form.installments) })}</Field>
          </div>
        )}
      </Group>

      <Group title="What it includes">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={recurring ? `Sessions each ${form.interval}` : "Sessions"} hint="Blank for unlimited.">
            {number("sessions", { placeholder: "Unlimited" })}
          </Field>
          <Field label="Valid for (days)" hint="Blank for no end.">
            {number("durationDays", { placeholder: "No end" })}
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Can book</legend>
          <Check checked={form.coversAll} onChange={(v) => set("coversAll", v)}>
            Everything
          </Check>
          {!form.coversAll &&
            services.map((s) => (
              <Check key={s.id} checked={form.serviceIds.includes(s.id)} onChange={(v) => set("serviceIds", v ? [...form.serviceIds, s.id] : form.serviceIds.filter((id) => id !== s.id))}>
                {s.name}
              </Check>
            ))}
        </fieldset>
        <Check checked={form.listed} onChange={(v) => set("listed", v)}>
          Show it to clients under Offerings
        </Check>
      </Group>

      <div className="space-y-3">
        <Notice>{error}</Notice>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" busy={busy === "save"} disabled={busy !== null || !dirty}>
            {pkg ? "Save changes" : "Create package"}
          </Button>
          {outdated && (
            <Button variant="secondary" onClick={() => void reload()}>
              Load the latest version
            </Button>
          )}
          {pkg && (
            <Button variant="ghost" className="sm:ml-auto" onClick={() => setActive(!pkg.active)} busy={busy === "archive"} disabled={busy !== null || dirty}>
              {pkg.active ? "Archive" : "Restore"}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card space-y-5 p-5">
      <h2 className="eyebrow">{title}</h2>
      {children}
    </section>
  );
}

function Check({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2.5 text-sm">
      <input type="checkbox" className="size-4 accent-primary" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
