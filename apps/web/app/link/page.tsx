import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { LinkAccount } from "./link-account";

// The address carries a code that opens someone's record, so it is neither indexed nor sent on as a referrer.
export const metadata: Metadata = { title: "Connect your account", referrer: "no-referrer", robots: { index: false, follow: false } };

/** Where a personal link from the studio lands: `/link?link_code=…`. */
export default function LinkPage() {
  return (
    <Suspense fallback={<Loading />}>
      <LinkAccount />
    </Suspense>
  );
}
