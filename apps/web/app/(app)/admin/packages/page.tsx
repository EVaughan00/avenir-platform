"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Empty, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { priceWithInterval } from "@/lib/format";
import type { AdminPackage, Service } from "@/lib/types";

const SALE: Record<AdminPackage["onlineSale"], string | null> = {
  ready: null,
  pending: "Being added to the payment processor",
  changed: "Changed at the payment processor",
  error: "Not on sale: the payment processor refused it",
  off: "Not on sale: no payment processor",
  no_price: "No price, given by staff only",
  hidden_price: "Not in the app: RepFlow hides its price until checkout",
};

/** The studio's packages, held in RepFlow. */
export default function PackagesPage() {
  const { data, error } = useQuery<{ packages: AdminPackage[]; services: Service[] }>("/v1/admin/packages");
  const [archived, setArchived] = useState(false);
  const shown = (data?.packages ?? []).filter((p) => p.active !== archived);
  const hasArchived = data?.packages.some((p) => !p.active);

  return (
    <div>
      <PageHeader title="Packages" subtitle="What clients can buy. Saved in RepFlow and sold through the studio's payment processor." action={<LinkButton href="/admin/packages/new">New package</LinkButton>} />
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="space-y-4">
          {data.packages.some((p) => p.active && p.onlineSale === "off") && (
            <Notice tone="info">No payment processor is connected, so clients can&apos;t buy yet. Connect one in RepFlow under Settings → Payments.</Notice>
          )}
          {shown.length === 0 ? (
            <Empty>{archived ? "No archived packages." : "No packages yet."}</Empty>
          ) : (
            <ul className="card divide-y divide-line overflow-hidden">
              {shown.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/packages/${encodeURIComponent(p.id)}`} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-tint focus-visible:-outline-offset-2">
                    <span className="min-w-60 flex-1">
                      <span className="font-medium">{p.name}</span>
                      {SALE[p.onlineSale] && <span className="block text-sm text-muted">{SALE[p.onlineSale]}</span>}
                    </span>
                    {!p.listed && <Badge>Hidden</Badge>}
                    <span className="text-sm text-muted">{p.sessions === null ? "Unlimited" : `${p.sessions} ${p.sessions === 1 ? "session" : "sessions"}`}</span>
                    <span className="w-28 text-right font-medium tnum">{p.price ? priceWithInterval(p.price, p.interval) : "–"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(hasArchived || archived) && (
            <button type="button" className="text-sm text-primary hover:underline" onClick={() => setArchived(!archived)}>
              {archived ? "Show current packages" : "Show archived packages"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
