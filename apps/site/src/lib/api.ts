import { apiUrl, leadIntakeSecret } from "@/lib/env";

export type Lead = { firstName: string; lastName?: string; email?: string; phone?: string; source: string; fields?: { label: string; value: string }[] };

/** Creates or updates the lead in RepFlow through the API (`POST /v1/leads`). */
export async function postLead(lead: Lead): Promise<void> {
  const res = await fetch(apiUrl + "/v1/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Lead-Secret": leadIntakeSecret },
    body: JSON.stringify(lead),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`POST /v1/leads ${res.status}: ${await res.text()}`);
}
