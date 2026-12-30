import { useEffect, useState } from "react";
import { useQuery } from "@/lib/api";
import type { Client } from "@/lib/types";

/** RepFlow searches clients by at least this many characters and has no route that lists them all. */
export const MIN_SEARCH = 2;

/** Clients matching what is typed, once typing pauses. */
export function useClientSearch(initial = "") {
  const [q, setQ] = useState(initial);
  const [search, setSearch] = useState(q.trim());
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const searching = search.length >= MIN_SEARCH;
  return { q, setQ, search, searching, ...useQuery<{ clients: Client[] }>(searching ? `/v1/admin/clients?q=${encodeURIComponent(search)}` : null) };
}
