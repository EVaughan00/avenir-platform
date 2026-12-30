"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Empty, LinkButton, Loading, Notice, PageHeader } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { fullName } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { AccountToLink, Client } from "@/lib/types";

/** RepFlow searches clients by at least this many characters and has no route that lists them all. */
const MIN_SEARCH = 2;

const statusTone = { lead: "accent", trial: "accent", member: "primary", inactive: "neutral" } as const;

export default function ClientsPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const canLink = useSession().me?.areas.includes("messages");
  const waiting = useQuery<{ accounts: AccountToLink[] }>(canLink ? "/v1/admin/accounts" : null).data?.accounts.length ?? 0;
  const searching = search.length >= MIN_SEARCH;
  const { data, error, loading } = useQuery<{ clients: Client[] }>(searching ? `/v1/admin/clients?q=${encodeURIComponent(search)}` : null);

  return (
    <div>
      <PageHeader
        title="Clients"
        action={
          waiting > 0 && (
            <LinkButton href="/admin/accounts" variant="accent" size="sm">
              {waiting === 1 ? "1 account to connect" : `${waiting} accounts to connect`}
            </LinkButton>
          )
        }
      />
      <input className="field mb-5 max-w-md" type="search" placeholder="Search by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search clients" />
      {!searching ? (
        <Empty>Search by name, email or phone. Type at least {MIN_SEARCH} characters.</Empty>
      ) : error ? (
        <Notice>{errorText(error)}</Notice>
      ) : loading && !data ? (
        <Loading />
      ) : !data?.clients.length ? (
        <Empty>No clients match “{search}”.</Empty>
      ) : (
        <div className={loading ? "opacity-60 transition" : "transition"}>
          <ul className="card divide-y divide-line">
            {data.clients.map((c) => (
              <li key={c.id}>
                <Link href={`/admin/clients/${encodeURIComponent(c.id)}`} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5 hover:bg-tint">
                  <span className="min-w-40 flex-1 font-medium">{fullName(c)}</span>
                  <span className="w-60 truncate text-sm text-muted">{c.email ?? "No email"}</span>
                  <span className="w-36 text-sm text-muted tnum">{c.phone ?? "No phone"}</span>
                  <span className="w-20 text-right">
                    <Badge tone={statusTone[c.status]}>{c.status}</Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
