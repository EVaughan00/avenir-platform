"use client";

import { useState } from "react";
import { InviteButton } from "@/components/invite";
import { Badge, Button, Loading, Notice, PageHeader } from "@/components/ui";
import { api, errorText, useQuery } from "@/lib/api";
import type { Area, TeamMember } from "@/lib/types";

const AREA_NAMES: Record<Area, string> = { clients: "Clients", messages: "Texts and accounts", schedule: "Roster", packages: "Packages", team: "Team", blog: "Blog" };

/** The studio's team from RepFlow, what each role opens here, and who is connected. */
export default function TeamPage() {
  const { data, error, refetch } = useQuery<{ team: TeamMember[] }>("/v1/admin/team");
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState("");

  async function disconnect(member: TeamMember) {
    if (!confirm(`Disconnect ${member.name}'s account? They lose the staff area until they open a new personal link.`)) return;
    setPending(member.id);
    setFailure("");
    try {
      await api(`/v1/admin/team/${encodeURIComponent(member.id)}/account`, { method: "DELETE" });
      await refetch();
    } catch (err) {
      setFailure(errorText(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <div>
      <PageHeader title="Team" subtitle="People and roles come from RepFlow, where you can add a role and choose its permissions. Changes show here within a minute." />
      <div className="space-y-4">
        <Notice>{failure}</Notice>
        {error ? (
          <Notice>{errorText(error)}</Notice>
        ) : !data ? (
          <Loading />
        ) : (
          <ul className="card divide-y divide-line">
            {data.team.map((m) => (
              <li key={m.id} className="grid gap-x-8 gap-y-3 px-5 py-4 md:grid-cols-[1fr_20rem]">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{m.name}</span>
                    <Badge tone="primary">{m.roleName}</Badge>
                    {!m.active && <Badge>Inactive</Badge>}
                  </div>
                  <div className="text-sm text-muted">{m.email}</div>
                  <div className="mt-1 text-sm text-muted">{m.areas.length ? `Can open: ${m.areas.map((a) => AREA_NAMES[a]).join(", ")}` : "This role opens nothing here"}</div>
                </div>
                {m.account ? (
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate text-muted">Signs in as {m.account.email ?? m.account.displayName}</span>
                    <Button variant="ghost" size="sm" onClick={() => disconnect(m)} busy={pending === m.id} disabled={pending !== null}>
                      Disconnect
                    </Button>
                  </div>
                ) : (
                  m.active && <InviteButton path={`/v1/admin/team/${encodeURIComponent(m.id)}/invite`} name={m.name} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
