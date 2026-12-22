"use client";

import { useState } from "react";
import { Badge, Button, Empty, Loading, Notice, PageHeader, WeekNav } from "@/components/ui";
import { api, errorText, useQuery } from "@/lib/api";
import { byDay, timeRange } from "@/lib/format";
import { useSession, useTimezone } from "@/lib/session";
import type { Booking, Session } from "@/lib/types";
import { useWeek } from "@/lib/week";

export default function SchedulePage() {
  const timeZone = useTimezone();
  const { refreshMe } = useSession();
  const week = useWeek();
  const schedule = useQuery<{ sessions: Session[] }>(`/v1/schedule?${week.query}`);
  const bookings = useQuery<{ bookings: Booking[] }>("/v1/me/bookings");
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [now] = useState(() => Date.now());

  const booked = new Map((bookings.data?.bookings ?? []).filter((b) => b.status === "booked").map((b) => [b.sessionId, b]));
  const days = byDay(schedule.data?.sessions ?? [], timeZone);
  // Book and Cancel depend on knowing what is already booked.
  const canAct = bookings.data !== undefined && pending === null;

  async function act(sessionId: string, action: () => Promise<unknown>) {
    setPending(sessionId);
    setActionError("");
    try {
      await action();
    } catch (err) {
      setActionError(errorText(err));
    } finally {
      // Spots left and package balances change either way, so refresh after a failure too.
      await Promise.all([schedule.refetch(), bookings.refetch(), refreshMe().catch(() => {})]);
      setPending(null);
    }
  }

  return (
    <div>
      <PageHeader title="Schedule" subtitle={`Times shown in ${timeZone.replace(/_/g, " ")}.`} action={<WeekNav label={week.label} onPrev={week.prev} onNext={week.next} prevDisabled={!week.canGoBack} />} />
      <div className="space-y-6">
        <Notice>{actionError || (bookings.error ? errorText(bookings.error) : "")}</Notice>
        {schedule.error ? (
          <Notice>{errorText(schedule.error)}</Notice>
        ) : schedule.loading && !schedule.data ? (
          <Loading />
        ) : days.length === 0 ? (
          <Empty>Nothing on the schedule this week.</Empty>
        ) : (
          days.map((group) => (
            <section key={group.key} className="space-y-2">
              <h2 className="eyebrow">{group.label}</h2>
              <ul className="card divide-y divide-line">
                {group.items.map((s) => {
                  const booking = booked.get(s.id);
                  const started = new Date(s.startsAt).getTime() <= now;
                  return (
                    <li key={s.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-4 sm:grid-cols-[10rem_minmax(0,1fr)_auto_6rem] sm:gap-x-5">
                      <div className="text-sm font-medium tnum">{timeRange(s.startsAt, s.endsAt, timeZone)}</div>
                      <div className="min-w-0 max-sm:order-1 max-sm:col-span-2">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium">{s.name}</span>
                          {s.kind === "appointment" && <Badge>Appointment</Badge>}
                          {booking && <Badge tone="primary">Booked</Badge>}
                        </div>
                        <div className="text-sm text-muted">{[s.staffName, s.location].filter(Boolean).join(" · ")}</div>
                      </div>
                      <div className="text-sm text-muted tnum max-sm:order-2 max-sm:col-span-2">{s.spotsLeft > 0 ? `${s.spotsLeft} of ${s.capacity} open` : "Full"}</div>
                      <div className="text-right">
                        {booking ? (
                          <Button variant="secondary" size="sm" busy={pending === s.id} disabled={started || !canAct} onClick={() => act(s.id, () => api(`/v1/bookings/${booking.id}`, { method: "DELETE" }))}>
                            Cancel
                          </Button>
                        ) : (
                          <Button size="sm" busy={pending === s.id} disabled={started || s.spotsLeft === 0 || !canAct} onClick={() => act(s.id, () => api("/v1/bookings", { method: "POST", body: { sessionId: s.id } }))}>
                            Book
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
