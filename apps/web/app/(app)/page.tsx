"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Empty, LinkButton, Loading, Notice, PageHeader, Section } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { dateTile, shortDate, timeRange } from "@/lib/format";
import { useSession, useTimezone } from "@/lib/session";
import type { Booking } from "@/lib/types";

export default function HomePage() {
  const { me } = useSession();
  const router = useRouter();
  const checkout = useSearchParams().get("checkout");
  const isAdmin = me?.role === "admin";

  useEffect(() => {
    if (isAdmin) router.replace("/admin");
  }, [isAdmin, router]);

  if (isAdmin) return <Loading />;
  const firstName = me?.client?.firstName || me?.displayName?.split(" ")[0];

  return (
    <div className="space-y-10">
      <PageHeader title={firstName ? `Hi, ${firstName}` : "Welcome"} subtitle="Your upcoming sessions and packages." action={<LinkButton href="/schedule">Book a session</LinkButton>} />
      {checkout === "success" && <Notice tone="success">Thanks for your purchase. Your package shows here as soon as the payment is confirmed.</Notice>}
      {checkout === "cancelled" && <Notice tone="info">Checkout cancelled. You haven&apos;t been charged.</Notice>}
      {!me?.client && !me?.email && <Notice tone="info">Your account has no email address, so it isn&apos;t linked to a client profile yet. Contact us to finish setting it up.</Notice>}
      <UpcomingBookings />
      <Packages />
    </div>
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
  const { me } = useSession();
  const timeZone = useTimezone();
  const packages = me?.client?.packages ?? [];

  return (
    <Section title="Your packages" action={<LinkButton href="/offerings" variant="ghost" size="sm">Buy more</LinkButton>}>
      {packages.length === 0 ? (
        <Empty>No active packages. Pick one from the offerings to start booking.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {packages.map((p, i) => (
            <div key={`${p.offeringId}-${i}`} className="card p-5">
              <div className="font-medium">{p.name}</div>
              <div className="mt-4 text-3xl font-semibold tracking-tight tnum">{p.remainingSessions ?? "∞"}</div>
              <div className="text-sm text-muted">{p.remainingSessions == null ? "Unlimited sessions" : p.remainingSessions === 1 ? "session left" : "sessions left"}</div>
              {p.expiresAt && <div className="mt-4 border-t border-line pt-3 text-sm text-muted">Expires {shortDate(p.expiresAt, timeZone)}</div>}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
