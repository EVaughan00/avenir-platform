"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, LinkButton, Loading, Notice } from "@/components/ui";
import { errorText } from "@/lib/api";
import { brand } from "@/lib/brand";
import { fullName } from "@/lib/format";
import { keepLinkCode } from "@/lib/link-code";
import { useSession } from "@/lib/session";

/**
 * Signed out, the code waits while the person signs in or creates an account, and is used right after. Signed in, they
 * confirm the account first, since a shared device may be signed in as someone else.
 */
export function LinkAccount() {
  const code = useSearchParams().get("link_code");
  const { status, me, redeemLink, signOut } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function signIn() {
    keepLinkCode(code!);
    router.replace("/sign-in");
  }

  async function connect() {
    setBusy(true);
    setError("");
    try {
      await redeemLink(code!);
      router.replace("/");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  async function switchAccount() {
    setBusy(true);
    await signOut();
    signIn();
  }

  if (status === "loading") return <Loading />;
  const connected = me?.client ? fullName(me.client) : null;

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="card w-full max-w-sm space-y-5 p-6 text-center">
        <h1 className="text-xl font-semibold tracking-tight">Connect your account</h1>
        {!code ? (
          <Notice tone="info">This link is incomplete. Open it again from the message you got, or ask for a new one.</Notice>
        ) : me ? (
          <>
            <p className="text-sm text-muted">
              You&apos;re signed in as <span className="font-medium text-ink">{me.email ?? me.displayName}</span>. Connect this account to your record at {brand.name}?
            </p>
            {error && <Notice>{error}</Notice>}
            {error && connected && <p className="text-sm text-muted">Your account is still connected to {connected}.</p>}
            <div className="space-y-2">
              <Button size="lg" className="w-full" onClick={connect} busy={busy}>
                Connect this account
              </Button>
              <Button variant="secondary" size="lg" className="w-full" onClick={switchAccount} disabled={busy}>
                Use another account
              </Button>
              {error && (
                <LinkButton href="/" variant="ghost">
                  Go to the app
                </LinkButton>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">Sign in or create an account to see your bookings and packages at {brand.name}. Any email works.</p>
            <Button size="lg" className="w-full" onClick={signIn}>
              Continue
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
