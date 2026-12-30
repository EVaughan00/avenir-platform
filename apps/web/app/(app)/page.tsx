"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { staffHome } from "@/components/shell";
import { Badge, Button, Empty, LinkButton, Loading, Notice, PageHeader, Section } from "@/components/ui";
import { api, errorText, useQuery } from "@/lib/api";
import { dateTile, shortDate, timeRange } from "@/lib/format";
import { useSession, useTimezone } from "@/lib/session";
import type { Booking, ClientPackage, Me, Membership } from "@/lib/types";

export default function HomePage() {
  const { me } = useSession();
  const router = useRouter();
  const checkout = useSearchParams().get("checkout");
  // Staff with no client record of their own have nothing here.
  const staffPath = me?.client ? null : staffHome(me);

  useEffect(() => {
    if (staffPath) router.replace(staffPath);
  }, [staffPath, router]);

  if (staffPath) return <Loading />;
  const firstName = me?.client?.firstName || me?.displayName?.split(" ")[0];

  return (
    <div className="space-y-10">
      <PageHeader title={firstName ? `Hi, ${firstName}` : "Welcome"} subtitle="Your upcoming sessions and packages." action={<LinkButton href="/schedule">Book a session</LinkButton>} />
      {checkout === "success" && <Purchased />}
      {checkout === "cancelled" && <Notice tone="info">Checkout cancelled. You haven&apos;t been charged.</Notice>}
      {me?.clientLink.status === "no_email" && <Notice tone="info">Your account has no email address, so it isn&apos;t linked to a client profile yet. Contact us to finish setting it up.</Notice>}
      <UpcomingBookings />
      {me?.client?.membership && <MembershipCard membership={me.client.membership} />}
      <Packages />
    </div>
  );
}

const POLL_MS = 2000;
const POLL_TIMES = 10;

/** Thanks the client, and asks for the account again until RepFlow has granted the package. */
function Purchased() {
  const { me, refreshMe } = useSession();
  const [checkoutId] = useState(() => sessionStorage.getItem("checkout_id"));
  const [tries, setTries] = useState(0);
  const arrived = Boolean(checkoutId && me?.client?.packages.some((p) => p.id === checkoutId));

  useEffect(() => {
    if (arrived || tries >= POLL_TIMES) return;
    const timer = setTimeout(() => void refreshMe().catch(() => {}).finally(() => setTries((n) => n + 1)), POLL_MS);
    return () => clearTimeout(timer);
  }, [arrived, tries, refreshMe]);

  return <Notice tone="success">{arrived ? "Thanks for your purchase. Your package is ready to use." : "Thanks for your purchase. Your package shows here as soon as the payment is confirmed."}</Notice>;
}

function MembershipCard({ membership: m }: { membership: Membership }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openCardPage() {
    setBusy(true);
    setError("");
    try {
      const { url } = await api<{ url: string }>("/v1/me/payment-portal", { method: "POST", body: { returnUrl: `${window.location.origin}/` } });
      window.location.assign(url);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Section title="Membership">
      <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{m.name ?? m.label}</span>
            <Badge tone={m.state === "active" ? "primary" : m.state === "past_due" ? "accent" : "neutral"}>{m.label}</Badge>
          </div>
          {m.detail && <p className="mt-1 text-sm text-muted">{m.detail}</p>}
        </div>
        {(m.cardOnFile || m.action === "update_card") && (
          <Button variant={m.action === "update_card" ? "primary" : "secondary"} size="sm" onClick={openCardPage} busy={busy}>
            Update card
          </Button>
        )}
      </div>
      <Notice>{error}</Notice>
    </Section>
  );
}

function UpcomingBookings() {
  const timeZone = useTimezone();
  const { data, error, loading } = useQuery<{ bookings: Booking[] }>("/v1/me/bookings");
  const [now] = useState(() => Date.now());
  const upcoming = (data?.bookings ?? []).filter((b) => b.status === "booked" && new Date(b.endsAt).getTime() > now);

  return (
    <Section title="Upcoming" action={<LinkButton href="/schedule" variant="ghost" size="sm">View schedule</LinkButton>}>
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : loading && !data ? (
        <Loading />
      ) : upcoming.length === 0 ? (
        <Empty>Nothing booked yet. Find a class or appointment on the schedule.</Empty>
      ) : (
        <ul className="card divide-y divide-line">
          {upcoming.map((b) => {
            const tile = dateTile(b.startsAt, timeZone);
            return (
              <li key={b.id} className="flex items-center gap-4 px-5 py-4">
                <div className="w-16 shrink-0 rounded-lg bg-tint py-1.5 text-center">
                  <div className="eyebrow">{tile.weekday}</div>
                  <div className="text-sm font-semibold">{tile.date}</div>
                </div>
                <div className="min-w-0">
                  <div className="truncate font-medium">{b.name}</div>
                  <div className="text-sm text-muted tnum">{timeRange(b.startsAt, b.endsAt, timeZone)}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

function Packages() {
  const { me, updateMe } = useSession();
  const timeZone = useTimezone();
  const packages = me?.client?.packages ?? [];
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function setRenews(p: ClientPackage, renews: boolean) {
    if (!renews && !confirm(`Cancel ${p.name}? You keep it until ${p.renewsAt ? shortDate(p.renewsAt, timeZone) : "the end of the period you paid for"}.`)) return;
    setPending(p.id);
    setError("");
    try {
      updateMe(await api<Me>(`/v1/me/packages/${encodeURIComponent(p.id)}`, { method: "PATCH", body: { renews } }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <Section title="Your packages" action={<LinkButton href="/offerings" variant="ghost" size="sm">Buy more</LinkButton>}>
      <Notice>{error}</Notice>
      {packages.length === 0 ? (
        <Empty>No active packages. Pick one from the offerings to start booking.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((p) => (
            <div key={p.id} className="card p-5">
              <div className="font-medium">{p.name}</div>
              <div className="mt-4 text-3xl font-semibold tracking-tight tnum">{p.remainingSessions ?? "∞"}</div>
              <div className="text-sm text-muted">{p.remainingSessions == null ? "Unlimited sessions" : p.remainingSessions === 1 ? "session left" : "sessions left"}</div>
              {p.expiresAt && <div className="mt-4 border-t border-line pt-3 text-sm text-muted">Expires {shortDate(p.expiresAt, timeZone)}</div>}
              {p.renews !== null && (
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3 text-sm text-muted">
                  <span>{p.renewsAt && `${p.renews ? "Renews" : "Ends"} ${shortDate(p.renewsAt, timeZone)}`}</span>
                  <Button variant="ghost" size="sm" onClick={() => setRenews(p, !p.renews)} busy={pending === p.id} disabled={pending !== null}>
                    {p.renews ? "Cancel" : "Keep it"}
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
