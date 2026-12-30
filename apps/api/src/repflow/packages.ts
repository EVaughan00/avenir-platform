import { z } from "zod";
import type { AdminPackage } from "../types.js";
import { billingTerms } from "./map.js";
import type { RfEditorPackage } from "./wire.js";

const count = z.number().int().min(1);
const name = z.string().trim().min(1).max(120);
const fields = {
  description: z.string().trim().max(4000).optional(),
  interval: z.enum(["week", "month", "year"]).optional(),
  /** Minor units. Null: not sold online. */
  price: z.object({ amount: count, currency: z.string().regex(/^[a-z]{3}$/) }).nullable().optional(),
  paymentPlan: z.object({ installments: z.number().int().min(2).max(24), amount: count }).nullable().optional(),
  sessions: count.nullable().optional(),
  durationDays: count.nullable().optional(),
  coversAll: z.boolean().optional(),
  serviceIds: z.array(z.string().min(1)).max(200).optional(),
  listed: z.boolean().optional(),
};

/** What staff write on a new package. `billing` is fixed once it exists. */
export const PackageInput = z.object({ name, billing: z.enum(["one_time", "recurring"]), ...fields });
export type PackageInput = z.infer<typeof PackageInput>;

export const PackageChanges = z.object({ name: name.optional(), active: z.boolean().optional(), ...fields });
export type PackageChanges = z.infer<typeof PackageChanges>;

/** Whether people can pay for it online now: `off` when the location has no payment processor connected. */
function onlineSale({ price_cents, show_price, sync }: RfEditorPackage): AdminPackage["onlineSale"] {
  if (typeof price_cents !== "number") return "no_price";
  if (!show_price) return "hidden_price";
  if (!sync) return "off";
  return sync.state === "synced" ? "ready" : sync.state;
}

export const toAdminPackage = (p: RfEditorPackage): AdminPackage => ({
  id: p.id,
  name: p.name,
  description: p.description || null,
  billing: p.kind,
  ...billingTerms(p),
  price: typeof p.price_cents === "number" ? { amount: p.price_cents, currency: p.currency ?? "usd" } : null,
  sessions: p.session_credits,
  durationDays: p.validity_days,
  coversAll: p.grants_all,
  serviceIds: p.grants_offering_ids,
  listed: p.listed,
  active: p.active,
  onlineSale: onlineSale(p),
  onlineSaleError: p.sync?.error ?? null,
  updatedAt: p.updated_at,
});

/** The fields as RepFlow names them. An undefined one is left out of the JSON, so RepFlow keeps its value. */
export function fromPackageInput(p: Partial<PackageInput> & PackageChanges) {
  return {
    name: p.name,
    description: p.description,
    kind: p.billing,
    recurring_interval: p.interval,
    price_cents: p.price === undefined ? undefined : (p.price?.amount ?? null),
    currency: p.price?.currency,
    payment_plan: p.paymentPlan ? { installments: p.paymentPlan.installments, amount_cents: p.paymentPlan.amount } : p.paymentPlan,
    session_credits: p.sessions,
    validity_days: p.durationDays,
    grants_all: p.coversAll,
    grants_offering_ids: p.serviceIds,
    listed: p.listed,
    active: p.active,
  };
}
