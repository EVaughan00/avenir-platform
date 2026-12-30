"use client";

import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { Button, Loading, Notice, PageHeader } from "@/components/ui";
import { errorText } from "@/lib/api";
import { firebaseAuth } from "@/lib/firebase";
import { useSession } from "@/lib/session";

/** Signed-in area: waits for the session, sends signed-out visitors to sign in. */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { status, error, linkError, me, retry, signOut } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === "signedOut") router.replace("/sign-in");
  }, [status, router]);

  if (status === "error") {
    return (
      <div className="mx-auto max-w-sm space-y-4 px-4 py-24 text-center">
        <Notice>{error}</Notice>
        <div className="flex justify-center gap-2">
          <Button onClick={retry}>Try again</Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }
  if (status !== "ready") return <Loading />;
  const mustVerify = me?.role === "client" && me.clientLink.status === "verify_email";
  const waiting = me?.role === "client" && (me.clientLink.status === "needs_help" || me.clientLink.status === "unlinked");
  return (
    <Shell>
      {(linkError || waiting) && (
        <div className="mb-6 space-y-2">
          <Notice>{linkError}</Notice>
          {waiting && <Notice tone="info">{me.clientLink.message}</Notice>}
        </div>
      )}
      <Suspense fallback={<Loading />}>{mustVerify ? <VerifyEmail email={me.email ?? "your email"} /> : children}</Suspense>
    </Shell>
  );
}

function VerifyEmail({ email }: { email: string }) {
  const { refreshMe } = useSession();
  const [busy, setBusy] = useState<"resend" | "check" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(kind: "resend" | "check", action: () => Promise<string | void>) {
    setBusy(kind);
    setResult(null);
    try {
      const text = await action();
      if (text) setResult({ ok: kind === "resend", text });
    } catch (err) {
      setResult({ ok: false, text: errorText(err) });
    } finally {
      setBusy(null);
    }
  }

  const resend = () =>
    run("resend", async () => {
      const user = firebaseAuth().currentUser;
      if (user) await sendEmailVerification(user);
      return "Verification email sent.";
    });

  const check = () =>
    run("check", async () => {
      const user = firebaseAuth().currentUser;
      if (!user) return;
      await user.reload();
      if (!user.emailVerified) return "Your email isn't verified yet. Open the link in the email, then try again.";
      await user.getIdToken(true);
      await refreshMe();
    });

  return (
    <div className="max-w-md">
      <PageHeader title="Verify your email" subtitle={`We sent a link to ${email}. Open it to connect this account to your client profile.`} />
      <div className="flex flex-wrap gap-2">
        <Button onClick={check} busy={busy === "check"} disabled={busy !== null}>
          I&apos;ve verified
        </Button>
        <Button variant="secondary" onClick={resend} busy={busy === "resend"} disabled={busy !== null}>
          Resend email
        </Button>
      </div>
      {result && (
        <div className="mt-4">
          <Notice tone={result.ok ? "success" : "error"}>{result.text}</Notice>
        </div>
      )}
    </div>
  );
}
