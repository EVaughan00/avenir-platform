import type { Offering } from "@/lib/api";

export function money({ amount, currency }: Offering["price"]): string {
  const value = amount / 100;
  return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
}

export const offeringKind: Record<Offering["kind"], string> = {
  intro: "Intro offer",
  class_pack: "Class pack",
  membership: "Membership",
  appointment: "Personal training",
};

/** "10 sessions · valid 60 days", or "Unlimited sessions" for a membership without a count. */
export function offeringTerms(o: Offering): string {
  const parts = [];
  if (o.sessions != null) parts.push(`${o.sessions} ${o.sessions === 1 ? "session" : "sessions"}`);
  else if (o.kind === "membership") parts.push("Unlimited sessions");
  if (o.durationDays != null) parts.push(`valid ${o.durationDays} days`);
  return parts.join(" · ");
}
