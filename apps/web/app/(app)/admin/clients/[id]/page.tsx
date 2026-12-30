"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { InviteButton } from "@/components/invite";
import { Badge, Button, Empty, Loading, Notice, PageHeader, Section } from "@/components/ui";
import { api, errorText, useQuery } from "@/lib/api";
import { day, fullName, shortDate, timeRange } from "@/lib/format";
import { useSession, useTimezone } from "@/lib/session";
import type { Account, Booking, Client } from "@/lib/types";

export default function ClientDetailPage() {
  // useParams returns the segment still URL-encoded.
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const timeZone = useTimezone();
  const canMessage = useSession().me?.areas.includes("messages");
  const { data, error, loading, refetch } = useQuery<{ client: Client; bookings: Booking[]; account: Account | null }>(`/v1/admin/clients/${encodeURIComponent(id)}`);

  if (error) return <Notice>{errorText(error)}</Notice>;
  if (loading || !data) return <Loading />;
  const { client, bookings, account } = data;

  return (
    <div>
      <Link href="/admin" className="text-sm text-muted hover:text-ink">
        ← Clients
      </Link>
      <div className="mt-3">
        <PageHeader title={fullName(client)} subtitle={[client.email, client.phone].filter(Boolean).join(" · ") || "No contact details"} action={<Badge>{client.status}</Badge>} />
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <div className="space-y-10">
          <Section title="Packages">
            {client.packages.length === 0 ? (
              <Empty>No active packages.</Empty>
            ) : (
              <ul className="card divide-y divide-line">
                {client.packages.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-4 px-5 py-3.5">
                    <span className="font-medium">{p.name}</span>
                    <span className="text-sm text-muted tnum">
                      {p.remainingSessions == null ? "Unlimited" : `${p.remainingSessions} left`}
                      {p.expiresAt && ` · expires ${shortDate(p.expiresAt, timeZone)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Bookings">
            {bookings.length === 0 ? (
              <Empty>No bookings.</Empty>
            ) : (
              <ul className="card divide-y divide-line">
                {bookings.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 px-5 py-3.5">
                    <span className="min-w-40 flex-1 font-medium">{b.name}</span>
                    <span className="text-sm text-muted tnum">
                      {day(b.startsAt, timeZone)}, {timeRange(b.startsAt, b.endsAt, timeZone)}
                    </span>
                    {b.status === "cancelled" && <Badge>Cancelled</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        {canMessage && (
          <div className="space-y-10">
            <Section title="App account">
              <AppAccount client={client} account={account} onChange={refetch} />
            </Section>
            <Section title="Send a text">{client.phone ? <SmsForm clientId={client.id} /> : <Empty>No phone number on file.</Empty>}</Section>
          </div>
        )}
      </div>
    </div>
  );
}

function AppAccount({ client, account, onChange }: { client: Client; account: Account | null; onChange: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function disconnect() {
    if (!confirm(`Disconnect ${account!.email ?? "this account"} from ${fullName(client)}? They lose access to these bookings and packages in the app.`)) return;
    setBusy(true);
    setError("");
    try {
      await api(`/v1/admin/accounts/${encodeURIComponent(account!.uid)}/client`, { method: "DELETE" });
      await onChange();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3 p-5">
      {account ? (
        <>
          <p className="text-sm">
            Connected to <span className="font-medium">{account.email ?? account.displayName ?? "an account"}</span>.
          </p>
          <Button variant="secondary" size="sm" onClick={disconnect} busy={busy}>
            Disconnect
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Not connected yet. Signing up with {client.email ?? "their email on file"} connects them. If they use another email, send them a personal link.</p>
          <InviteButton path={`/v1/admin/clients/${encodeURIComponent(client.id)}/invite`} name={fullName(client)} />
        </>
      )}
      <Notice>{error}</Notice>
    </div>
  );
}

function SmsForm({ clientId }: { clientId: string }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      await api(`/v1/admin/clients/${encodeURIComponent(clientId)}/sms`, { method: "POST", body: { body: body.trim() } });
      setBody("");
      setResult({ ok: true, text: "Message queued." });
    } catch (err) {
      setResult({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-5">
      <textarea className="field min-h-32 resize-y" value={body} onChange={(e) => setBody(e.target.value)} maxLength={480} required placeholder="Write a message" aria-label="Message" />
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-muted tnum">{body.length}/480</span>
        <Button type="submit" busy={busy} disabled={!body.trim()}>
          Send
        </Button>
      </div>
      {result && <Notice tone={result.ok ? "success" : "error"}>{result.text}</Notice>}
    </form>
  );
}
