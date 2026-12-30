"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Empty, Loading, Notice, PageHeader } from "@/components/ui";
import { api, errorText, useQuery } from "@/lib/api";
import { offeringKind, offeringTerms, planTerms, priceWithInterval } from "@/lib/format";
import type { Offering } from "@/lib/types";

export default function OfferingsPage() {
  const { data, error, loading } = useQuery<{ offerings: Offering[] }>("/v1/offerings");
  const [pending, setPending] = useState<string | null>(null);
  const [buyError, setBuyError] = useState("");

  // Back from the hosted checkout can restore this page from the back-forward cache with a Buy still pending.
  useEffect(() => {
    const reset = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(null);
    };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  async function buy(offeringId: string, installments = false) {
    setPending(installments ? `${offeringId}:plan` : offeringId);
    setBuyError("");
    try {
      // The API adds `checkout=success` or `checkout=cancelled` to the return URL.
      const { url, checkoutId } = await api<{ url: string; checkoutId: string }>("/v1/checkout", { method: "POST", body: { offeringId, installments, returnUrl: `${window.location.origin}/` } });
      // The home page looks for the package with this id when the client comes back.
      sessionStorage.setItem("checkout_id", checkoutId);
      window.location.assign(url);
    } catch (err) {
      setBuyError(errorText(err));
      setPending(null);
    }
  }

  return (
    <div>
      <PageHeader title="Offerings" subtitle="Intro offers, class packs, memberships and appointments. Checkout opens on a secure payment page." />
      <div className="space-y-6">
        <Notice>{buyError}</Notice>
        {error ? (
          <Notice>{errorText(error)}</Notice>
        ) : loading ? (
          <Loading />
        ) : !data?.offerings.length ? (
          <Empty>No offerings are available right now.</Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.offerings.map((o) => (
              <div key={o.id} className="card flex flex-col p-5">
                <div>
                  <Badge tone={o.kind === "intro" ? "accent" : "neutral"}>{offeringKind[o.kind]}</Badge>
                </div>
                <h2 className="mt-3 text-lg font-semibold tracking-tight">{o.name}</h2>
                <div className="mt-1 text-2xl font-semibold tnum">{priceWithInterval(o.price, o.interval)}</div>
                {offeringTerms(o) && <div className="mt-1 text-sm text-muted">{offeringTerms(o)}</div>}
                {o.description && <p className="mt-3 text-sm leading-relaxed text-muted">{o.description}</p>}
                <div className="mt-auto pt-5">
                  <Button className="w-full" variant={o.kind === "intro" ? "accent" : "primary"} busy={pending === o.id} disabled={pending !== null} onClick={() => buy(o.id)}>
                    {o.interval ? "Join" : "Buy"}
                  </Button>
                  {o.paymentPlan && (
                    <Button variant="ghost" className="mt-2 w-full" busy={pending === `${o.id}:plan`} disabled={pending !== null} onClick={() => buy(o.id, true)}>
                      Or {planTerms(o.paymentPlan)}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
