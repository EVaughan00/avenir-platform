"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Empty, Loading, Notice, PageHeader } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { fullName } from "@/lib/format";
import type { Client } from "@/lib/types";

const statusTone = { lead: "accent", trial: "accent", member: "primary", inactive: "neutral" } as const;

export default function ClientsPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  const { data, error, loading } = useQuery<{ clients: Client[] }>(`/v1/admin/clients${search ? `?q=${encodeURIComponent(search)}` : ""}`);

  return (
    <div>
      <PageHeader title="Clients" />
      <input className="field mb-5 max-w-md" type="search" placeholder="Search by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search clients" />
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : loading && !data ? (
        <Loading />
      ) : !data?.clients.length ? (
        <Empty>{search ? `No clients match “${search}”.` : "No clients yet."}</Empty>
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
