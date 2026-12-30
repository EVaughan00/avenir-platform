import type { AdminPackage, Money } from "../types.js";
import type { RfEditorPackage, RfPackageInput } from "./wire.js";

/** What an admin writes on a package. `billing` is fixed once the package exists. */
export interface PackageInput {
  name: string;
  billing: AdminPackage["billing"];
  description?: string | undefined;
  interval?: AdminPackage["interval"] | undefined;
  price?: Money | null | undefined;
  paymentPlan?: { installments: number; amount: number } | null | undefined;
  sessions?: number | null | undefined;
  durationDays?: number | null | undefined;
  coversAll?: boolean | undefined;
  serviceIds?: string[] | undefined;
  listed?: boolean | undefined;
  active?: boolean | undefined;
}

export type PackageChanges = Partial<Omit<PackageInput, "billing">>;

/** Whether people can pay for it online now: `off` when the location has no payment processor connected. */
function onlineSale({ price_cents, sync }: RfEditorPackage): AdminPackage["onlineSale"] {
  if (typeof price_cents !== "number") return "no_price";
  if (!sync) return "off";
  return sync.state === "synced" ? "ready" : sync.state;
}

export const toAdminPackage = (p: RfEditorPackage): AdminPackage => ({
  id: p.id,
  name: p.name,
  description: p.description || null,
  billing: p.kind,
  interval: p.kind === "recurring" ? (p.recurring_interval ?? "month") : null,
  price: typeof p.price_cents === "number" ? { amount: p.price_cents, currency: p.currency ?? "usd" } : null,
  paymentPlan: p.payment_plan ? { installments: p.payment_plan.installments, amount: { amount: p.payment_plan.amount_cents, currency: p.currency ?? "usd" } } : null,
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

/** The fields that are given, as RepFlow names them. An undefined one is left out of the JSON, so RepFlow keeps its value. */
export function fromPackageInput(p: Partial<PackageInput>): RfPackageInput {
  const fields: { [K in keyof RfPackageInput]: RfPackageInput[K] | undefined } = {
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
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}
