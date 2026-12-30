import { currencyDecimals } from "@/lib/format";
import type { AdminPackage, BillingInterval } from "@/lib/types";

/** The package form's fields as typed. Money is in the currency's main unit; a blank number means none or no limit. */
export type PackageForm = {
  name: string;
  description: string;
  billing: AdminPackage["billing"];
  interval: BillingInterval;
  price: string;
  installments: string;
  installmentAmount: string;
  sessions: string;
  durationDays: string;
  coversAll: boolean;
  serviceIds: string[];
  listed: boolean;
};

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

export function toForm(p: AdminPackage | null, currency: string): PackageForm {
  const decimals = currencyDecimals(p?.price?.currency ?? currency);
  const amount = (minor: number | undefined) => (minor === undefined ? "" : (minor / 10 ** decimals).toFixed(minor % 10 ** decimals ? decimals : 0));
  return {
    name: p?.name ?? "",
    description: p?.description ?? "",
    billing: p?.billing ?? "one_time",
    interval: p?.interval ?? "month",
    price: amount(p?.price?.amount),
    installments: text(p?.paymentPlan?.installments),
    installmentAmount: amount(p?.paymentPlan?.amount.amount),
    sessions: text(p?.sessions),
    durationDays: text(p?.durationDays),
    coversAll: p ? p.coversAll : true,
    serviceIds: p?.serviceIds ?? [],
    listed: p?.listed ?? true,
  };
}

/** The first problem with the form, or null when it can be saved. */
export function problemWith(form: PackageForm): string | null {
  if (!form.coversAll && form.serviceIds.length === 0) return "Choose what the package can book.";
  if (form.billing === "one_time" && Boolean(form.installments) !== Boolean(form.installmentAmount)) return "A payment plan needs both a number of payments and an amount.";
  if (form.billing === "one_time" && form.installments && !form.price) return "A payment plan needs a full price too.";
  return null;
}

/** The form as the API takes it. */
export function toRequest(form: PackageForm, currency: string) {
  const minor = (value: string) => Math.round(Number(value) * 10 ** currencyDecimals(currency));
  const number = (value: string) => (value ? Number(value) : null);
  const recurring = form.billing === "recurring";
  return {
    name: form.name,
    description: form.description,
    interval: recurring ? form.interval : undefined,
    price: form.price ? { amount: minor(form.price), currency } : null,
    paymentPlan: !recurring && form.installments ? { installments: Number(form.installments), amount: minor(form.installmentAmount) } : null,
    sessions: number(form.sessions),
    durationDays: number(form.durationDays),
    coversAll: form.coversAll,
    serviceIds: form.coversAll ? [] : form.serviceIds,
    listed: form.listed,
  };
}

/** The parts of the request that differ from the saved package, so an edit leaves everything else as RepFlow has it. */
export function changesTo(saved: PackageForm, form: PackageForm, currency: string): Partial<ReturnType<typeof toRequest>> {
  const before = toRequest(saved, currency);
  const after = toRequest(form, currency);
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(before[key as keyof typeof before])));
}
