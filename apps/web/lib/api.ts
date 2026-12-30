"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiBaseUrl } from "@/lib/env";
import { firebaseAuth } from "@/lib/firebase";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the API as the signed-in user. Errors arrive as `{ error: { code, message } }`. */
export async function api<T>(path: string, { method = "GET", body, idempotencyKey }: { method?: string; body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  if (!apiBaseUrl) throw new ApiError(0, "no_api", "The API address is not configured.");
  const headers: Record<string, string> = {};
  const user = firebaseAuth().currentUser;
  if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  let res: Response;
  try {
    res = await fetch(apiBaseUrl + path, { method, headers, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, "network", "Couldn't connect. Check your connection and try again.");
  }
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(res.status, err?.code ?? "upstream_error", err?.message ?? `Request failed (${res.status}).`);
  }
  return json as T;
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Runs an action for a button: which one is pending, and why the last one failed. */
export function useAction() {
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** `leaves` keeps it pending once it has worked, while the page changes. */
  const run = useCallback(async (action: () => Promise<unknown>, { key = "", leaves = false } = {}) => {
    setPending(key);
    setError("");
    try {
      await action();
      if (!leaves) setPending(null);
    } catch (err) {
      setError(errorText(err));
      setPending(null);
    }
  }, []);
  return { pending, busy: pending !== null, error, run };
}

/** Fetches a GET route; `path` null skips. Keeps the last result on screen while a new one loads. */
export function useQuery<T>(path: string | null) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: unknown } | null>(null);
  // A response for a path that is no longer current (the week changed mid-request) is dropped.
  const currentPath = useRef(path);
  useEffect(() => {
    currentPath.current = path;
  }, [path]);

  const load = useCallback(async (p: string) => {
    try {
      const data = await api<T>(p);
      if (currentPath.current === p) setResult({ path: p, data });
    } catch (error) {
      if (currentPath.current === p) setResult((prev) => ({ path: p, data: prev?.data, error }));
    }
  }, []);

  useEffect(() => {
    if (path !== null) void load(path);
  }, [path, load]);

  /** Loads the route again; resolves once the new result is in. */
  const refetch = useCallback(() => (path === null ? Promise.resolve() : load(path)), [path, load]);
  const current = result?.path === path ? result : null;
  return { data: result?.data, error: current?.error, loading: path !== null && !current, refetch };
}
