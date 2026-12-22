"use client";

import { useRouter } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { Shell } from "@/components/shell";
import { Button, Loading, Notice } from "@/components/ui";
import { useSession } from "@/lib/session";

/** Signed-in area: waits for the session, sends signed-out visitors to sign in. */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { status, error, retry, signOut } = useSession();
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
  return (
    <Shell>
      <Suspense fallback={<Loading />}>{children}</Suspense>
    </Shell>
  );
}
