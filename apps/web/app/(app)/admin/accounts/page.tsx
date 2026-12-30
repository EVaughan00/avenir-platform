"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, Empty, Loading, Notice, PageHeader } from "@/components/ui";
import { api, errorText, useAction, useQuery } from "@/lib/api";
import { MIN_SEARCH, useClientSearch } from "@/lib/client-search";
import { fullName } from "@/lib/format";
import type { AccountToLink, Client } from "@/lib/types";

const WHY: Record<AccountToLink["status"], string> = {
  needs_help: "More than one client could be this person, or the client is already connected to another account.",
  unlinked: "This account was disconnected from its client.",
};

/** App accounts RepFlow could not match to a client, for staff to connect by hand. */
export default function AccountsPage() {
  const { data, error, refetch } = useQuery<{ accounts: AccountToLink[] }>("/v1/admin/accounts");
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div>
      <Link href="/admin" className="text-sm text-muted hover:text-ink">
        ← Clients
      </Link>
      <div className="mt-3">
        <PageHeader title="Accounts to connect" subtitle="People who signed up in the app and aren't connected to a client yet." />
      </div>
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : !data ? (
        <Loading />
      ) : data.accounts.length === 0 ? (
        <Empty>Every account is connected.</Empty>
      ) : (
        <ul className="card divide-y divide-line">
          {data.accounts.map((a) => (
            <li key={a.uid} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="min-w-60 flex-1">
                  <div className="font-medium">{a.displayName ?? a.email ?? "No name"}</div>
                  <div className="text-sm text-muted">{a.email ?? "No email"}</div>
                  <div className="mt-1 text-sm text-muted">{WHY[a.status]}</div>
                </div>
                <Button variant="secondary" size="sm" aria-expanded={open === a.uid} onClick={() => setOpen(open === a.uid ? null : a.uid)}>
                  {open === a.uid ? "Close" : "Choose client"}
                </Button>
              </div>
              {open === a.uid && <ClientPicker account={a} onLinked={refetch} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ClientPicker({ account, onLinked }: { account: AccountToLink; onLinked: () => Promise<void> }) {
  const { q, setQ, search, searching, data, error, loading } = useClientSearch(account.email ?? account.displayName ?? "");
  const { pending, busy, error: failure, run } = useAction();

  const choose = (client: Client) =>
    run(
      async () => {
        await api(`/v1/admin/accounts/${encodeURIComponent(account.uid)}/client`, { method: "POST", body: { clientId: client.id } });
        await onLinked();
      },
      { key: client.id },
    );

  return (
    <div className="mt-4 space-y-3 border-t border-line pt-4">
      <input className="field max-w-md" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or phone" aria-label="Search clients" />
      <Notice>{failure || (error ? errorText(error) : "")}</Notice>
      {!searching ? (
        <p className="text-sm text-muted">Type at least {MIN_SEARCH} characters.</p>
      ) : loading && !data ? (
        <Loading />
      ) : !data?.clients.length ? (
        <p className="text-sm text-muted">No clients match “{search}”.</p>
      ) : (
        <ul className="divide-y divide-line">
          {data.clients.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
              <span className="min-w-40 flex-1">
                <Link href={`/admin/clients/${encodeURIComponent(c.id)}`} className="font-medium hover:underline">
                  {fullName(c)}
                </Link>
                <span className="block text-sm text-muted">
                  {[c.email, c.phone, c.packages.map((p) => p.name).join(", ") || "No packages"].filter(Boolean).join(" · ")}
                </span>
              </span>
              <Button size="sm" onClick={() => choose(c)} busy={pending === c.id} disabled={busy}>
                Connect
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
