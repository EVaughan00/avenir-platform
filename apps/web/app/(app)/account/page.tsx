"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Notice, PageHeader, Section } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import { fullName } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function AccountPage() {
  const { me, signOut } = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!me) return null;

  async function deleteAccount() {
    if (!confirm("Delete your account? Any membership stops renewing and you can no longer sign in. This can't be undone.")) return;
    setBusy(true);
    setError("");
    try {
      await api("/v1/me", { method: "DELETE" });
      await signOut();
      router.replace("/sign-in");
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const rows = [
    ["Name", me.client ? fullName(me.client) : me.displayName],
    ["Sign-in email", me.email],
    ["Email on file", me.client?.email],
    ["Phone on file", me.client?.phone],
    ["Staff role", me.staff?.roleName],
  ].filter(([, value]) => value);

  return (
    <div className="max-w-xl space-y-10">
      <PageHeader title="Account" />
      <dl className="card divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-6 px-5 py-3.5 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="truncate font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      <Section title="Delete account">
        <p className="text-sm text-muted">Any membership stops renewing. The studio keeps its records of past purchases and visits.</p>
        <Notice>{error}</Notice>
        <Button variant="secondary" className="text-danger!" onClick={deleteAccount} busy={busy}>
          Delete account
        </Button>
      </Section>
    </div>
  );
}
