import type { BillingInterval, Money, Offering, PaymentPlan } from "@/lib/types";

/** Most currencies have two decimals, some (JPY) none. */
export const currencyDecimals = (currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;

export function money({ amount, currency }: Money): string {
  const decimals = currencyDecimals(currency);
  const value = amount / 10 ** decimals;
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: Number.isInteger(value) ? 0 : decimals }).format(value);
}

/** "$139 / month" for a membership, "$199" otherwise. */
export const priceWithInterval = (price: Money, interval: BillingInterval | null) => (interval ? `${money(price)} / ${interval}` : money(price));

/** "2 monthly payments of $105" */
export const planTerms = (plan: PaymentPlan) => `${plan.installments} monthly payments of ${money(plan.amount)}`;

export function time(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function timeRange(startsAt: string, endsAt: string, timeZone: string): string {
  return `${time(startsAt, timeZone)} – ${time(endsAt, timeZone)}`;
}

/** { weekday: "Mon", date: "Dec 23" } for a date tile. */
export function dateTile(iso: string, timeZone: string): { weekday: string; date: string } {
  const d = new Date(iso);
  return {
    weekday: new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(d),
    date: new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(d),
  };
}

export function day(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long", month: "short", day: "numeric" }).format(new Date(iso));
}

export function shortDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
}

/** YYYY-MM-DD for an instant in a timezone. */
export function dateKey(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** A YYYY-MM-DD date moved by whole days. */
export function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Groups items by their calendar day in the timezone, in the order given. */
export function byDay<T extends { startsAt: string }>(items: T[], timeZone: string): { key: string; label: string; items: T[] }[] {
  const groups = new Map<string, { key: string; label: string; items: T[] }>();
  for (const item of items) {
    const key = dateKey(new Date(item.startsAt), timeZone);
    if (!groups.has(key)) groups.set(key, { key, label: day(item.startsAt, timeZone), items: [] });
    groups.get(key)!.items.push(item);
  }
  return [...groups.values()];
}

export const offeringKind: Record<Offering["kind"], string> = {
  intro: "Intro offer",
  class_pack: "Class pack",
  membership: "Membership",
  appointment: "Appointment",
};

/** "10 sessions · valid 60 days", or "Unlimited sessions" and similar. */
export function offeringTerms(o: Offering): string {
  const parts = [];
  if (o.sessions != null) parts.push(`${o.sessions} ${o.sessions === 1 ? "session" : "sessions"}${o.interval ? ` a ${o.interval}` : ""}`);
  else if (o.kind === "membership") parts.push("Unlimited sessions");
  if (o.durationDays != null) parts.push(`valid ${o.durationDays} days`);
  return parts.join(" · ");
}

export function fullName(c: { firstName: string; lastName: string | null }): string {
  return [c.firstName, c.lastName].filter(Boolean).join(" ");
}
