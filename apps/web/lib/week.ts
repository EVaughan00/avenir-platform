"use client";

import { useState } from "react";
import { addDays, dateKey } from "@/lib/format";
import { useTimezone } from "@/lib/session";

const label = (key: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(new Date(`${key}T12:00:00Z`));

/** A seven-day window starting today in the studio's timezone, paged a week at a time. `to` is inclusive. */
export function useWeek({ allowPast = false } = {}) {
  const timeZone = useTimezone();
  const [today] = useState(() => dateKey(new Date(), timeZone));
  const [offset, setOffset] = useState(0);
  const from = addDays(today, offset * 7);
  const to = addDays(from, 6);
  return {
    query: `from=${from}&to=${to}`,
    label: `${label(from)} – ${label(to)}`,
    canGoBack: allowPast || offset > 0,
    prev: () => setOffset((o) => (allowPast ? o - 1 : Math.max(0, o - 1))),
    next: () => setOffset((o) => o + 1),
  };
}
