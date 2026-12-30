"use client";

import { useRouter } from "next/navigation";
import { Button, Notice, PageHeader, Section } from "@/components/ui";
import { api, useAction } from "@/lib/api";
import { fullName } from "@/lib/format";
import { useSession } from "@/lib/session";

export default function AccountPage() {
  const { me, signOut } = useSession();
  const router = useRouter();
  const { busy, error, run } = useAction();
  if (!me) return null;

  function deleteAccount() {
    if (!confirm("Delete your account? Your upcoming bookings are cancelled, any membership stops renewing and you can no longer sign in. This can't be undone.")) return;
    void run(
      async () => {
        await api("/v1/me", { method: "DELETE" });
        await signOut();
        router.replace("/sign-in");
      },
      { leaves: true },
    );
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
        <p className="text-sm text-muted">Upcoming bookings are cancelled and any membership stops renewing. The studio keeps its records of past purchases and visits.</p>
        <Notice>{error}</Notice>
        <Button variant="secondary" className="text-danger!" onClick={deleteAccount} busy={busy}>
          Delete account
        </Button>
      </Section>
    </div>
  );
}
