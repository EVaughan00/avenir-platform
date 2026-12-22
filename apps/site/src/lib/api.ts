import { apiUrl } from "@/lib/env";

export type Offering = {
  id: string;
  name: string;
  kind: "intro" | "class_pack" | "membership" | "appointment";
  description: string | null;
  price: { amount: number; currency: string };
  sessions: number | null;
  durationDays: number | null;
};

export type Business = { name: string; timezone: string; phone: string | null; email: string | null };

/** Public API data for the page, cached and refreshed every five minutes. Null when the API can't be reached, so the page renders its fallback. */
async function get<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(apiUrl + path, { next: { revalidate: 300 }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`${res.status}`);
    return (await res.json()) as T;
  } catch (err) {
    console.warn(`GET ${path} failed`, err instanceof Error ? err.message : err);
    return null;
  }
}

export const getOfferings = async () => (await get<{ offerings: Offering[] }>("/v1/offerings"))?.offerings ?? null;
export const getBusiness = () => get<Business>("/v1/business");

export type Lead = { firstName: string; lastName?: string; email?: string; phone?: string; source: string; fields?: { label: string; value: string }[] };

export async function postLead(lead: Lead): Promise<void> {
  const res = await fetch(apiUrl + "/v1/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(lead),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`POST /v1/leads ${res.status}: ${await res.text()}`);
}
