"use client";

import Link from "next/link";
import { Badge, Empty, Loading, Notice, PageHeader, WeekNav } from "@/components/ui";
import { errorText, useQuery } from "@/lib/api";
import { byDay, timeRange } from "@/lib/format";
import { useTimezone } from "@/lib/session";
import type { RosterSession } from "@/lib/types";
import { useWeek } from "@/lib/week";

export default function RosterPage() {
  const timeZone = useTimezone();
  const week = useWeek({ allowPast: true });
  const { data, error, loading } = useQuery<{ sessions: RosterSession[] }>(`/v1/admin/schedule?${week.query}`);
  const days = byDay(data?.sessions ?? [], timeZone);

  return (
    <div>
      <PageHeader title="Roster" subtitle={`Who is booked into each session. Times in ${timeZone.replace(/_/g, " ")}.`} action={<WeekNav label={week.label} onPrev={week.prev} onNext={week.next} />} />
      {error ? (
        <Notice>{errorText(error)}</Notice>
      ) : loading && !data ? (
        <Loading />
      ) : days.length === 0 ? (
        <Empty>Nothing on the schedule this week.</Empty>
      ) : (
        <div className={loading ? "space-y-6 opacity-60 transition" : "space-y-6 transition"}>
          {days.map((group) => (
            <section key={group.key} className="space-y-2">
              <h2 className="eyebrow">{group.label}</h2>
              <ul className="card divide-y divide-line">
                {group.items.map((s) => (
                  <li key={s.id} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-4 sm:grid-cols-[10rem_minmax(0,1fr)_auto] sm:gap-x-5">
                    <div className="text-sm font-medium tnum">{timeRange(s.startsAt, s.endsAt, timeZone)}</div>
                    <div className="min-w-0 max-sm:order-1 max-sm:col-span-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-medium">{s.name}</span>
                        {s.kind === "appointment" && <Badge>Appointment</Badge>}
                      </div>
                      <div className="text-sm text-muted">{[s.staffName, s.location].filter(Boolean).join(" · ")}</div>
                      {s.attendees.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {s.attendees.map((a) => (
                            <Link key={a.clientId} href={`/admin/clients/${encodeURIComponent(a.clientId)}`} className="rounded-full bg-tint px-2.5 py-1 text-xs font-medium hover:bg-accent-soft">
                              {a.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-sm text-muted tnum">
                      {s.capacity - s.spotsLeft} / {s.capacity} booked
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
