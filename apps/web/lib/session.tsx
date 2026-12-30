"use client";

import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, signOut as firebaseSignOut, updateProfile, type User } from "firebase/auth";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError, errorText } from "@/lib/api";
import { firebaseConfigured } from "@/lib/env";
import { firebaseAuth } from "@/lib/firebase";
import { forgetLinkCode, keptLinkCode } from "@/lib/link-code";
import type { Business, Me } from "@/lib/types";

type SessionState = {
  status: "loading" | "signedOut" | "ready" | "error";
  me: Me | null;
  business: Business | null;
  error: string | null;
  /** Why the personal link the person signed in with could not be used. */
  linkError: string | null;
  /** Creates an email account and sets its display name before the API first sees it. */
  signUp: (name: string, email: string, password: string) => Promise<void>;
  refreshMe: () => Promise<void>;
  /** Connects the account to whoever a personal link names. */
  redeemLink: (code: string) => Promise<void>;
  /** Shows the account as a route just returned it. */
  updateMe: (me: Me) => void;
  retry: () => void;
  signOut: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionState["status"]>(firebaseConfigured ? "loading" : "signedOut");
  const [me, setMe] = useState<Me | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  // Counts auth changes so a load that finishes after a sign-out or account switch is ignored.
  const seq = useRef(0);
  // True while signUp sets the display name, so the first /v1/me call carries it.
  const signingUp = useRef(false);

  const load = useCallback(async (user: User | null) => {
    const current = ++seq.current;
    if (!user) {
      setMe(null);
      setStatus("signedOut");
      return;
    }
    setStatus("loading");
    try {
      // A personal link goes first: GET /v1/me would give a new account a client record of its own.
      // Without an answer the code is kept, for Try again.
      const code = keptLinkCode();
      let linked: Me | null = null;
      if (code) {
        let problem: string | null = null;
        linked = await api<Me>("/v1/me/link", { method: "POST", body: { code } }).catch((err: unknown) => {
          if (!(err instanceof ApiError) || err.status === 0 || err.status >= 500) throw err;
          problem = err.message;
          return null;
        });
        forgetLinkCode();
        if (current === seq.current) setLinkError(problem);
      }
      // GET /v1/me links the account to a RepFlow client on first call.
      const [m, b] = await Promise.all([linked ?? api<Me>("/v1/me"), api<Business>("/v1/business").catch((error: unknown) => ({ error }))]);
      if (current !== seq.current) return;
      // Without RepFlow an admin can still write the blog; a client has nothing to do.
      if ("error" in b && m.role !== "admin") throw b.error;
      setMe(m);
      setBusiness("error" in b ? null : b);
      setError(null);
      setStatus("ready");
    } catch (err) {
      if (current !== seq.current) return;
      setError(errorText(err));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    if (!firebaseConfigured) return;
    return onAuthStateChanged(firebaseAuth(), (user) => {
      if (!signingUp.current) void load(user);
    });
  }, [load]);

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      signingUp.current = true;
      try {
        const { user } = await createUserWithEmailAndPassword(firebaseAuth(), email, password);
        // A name that fails to save is not worth failing the sign-up over.
        if (name) await updateProfile(user, { displayName: name }).then(() => user.getIdToken(true)).catch(() => {});
        // The API links an existing studio client only once the email is verified.
        await sendEmailVerification(user).catch(() => {});
      } finally {
        signingUp.current = false;
      }
      await load(firebaseAuth().currentUser);
    },
    [load],
  );

  const refreshMe = useCallback(async () => setMe(await api<Me>("/v1/me")), []);

  const redeemLink = useCallback(async (code: string) => {
    setMe(await api<Me>("/v1/me/link", { method: "POST", body: { code } }));
    setLinkError(null);
  }, []);

  const retry = useCallback(() => void load(firebaseAuth().currentUser), [load]);
  const signOut = useCallback(() => firebaseSignOut(firebaseAuth()), []);

  const value = useMemo(() => ({ status, me, business, error, linkError, signUp, refreshMe, redeemLink, updateMe: setMe, retry, signOut }), [status, me, business, error, linkError, signUp, refreshMe, redeemLink, retry, signOut]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession outside SessionProvider");
  return ctx;
}

/** The studio's timezone; dates and times show in it so they match the front desk. */
export function useTimezone(): string {
  return useSession().business?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
}
