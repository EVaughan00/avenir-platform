"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { api, useAction } from "@/lib/api";
import { shortDate } from "@/lib/format";
import { useTimezone } from "@/lib/session";
import type { LinkInvite } from "@/lib/types";

/** Makes a personal link for a client or team member and shows it to copy. `path` is the invite route. */
export function InviteButton({ path, name }: { path: string; name: string }) {
  const [invite, setInvite] = useState<LinkInvite | null>(null);
  const [copied, setCopied] = useState(false);
  const timeZone = useTimezone();
  const { busy, error, run } = useAction();

  const create = () => run(async () => setInvite(await api<LinkInvite>(path, { method: "POST" })));
  const copy = (url: string) =>
    run(async () => {
      await navigator.clipboard.writeText(url).catch(() => {
        throw new Error("Couldn't copy. Select the link and copy it.");
      });
      setCopied(true);
    });

  if (!invite) {
    return (
      <div className="space-y-2">
        <Button variant="secondary" size="sm" onClick={create} busy={busy}>
          Create personal link
        </Button>
        <Notice>{error}</Notice>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className="field min-w-0 text-sm" readOnly value={invite.url} onFocus={(e) => e.target.select()} aria-label={`Personal link for ${name}`} />
        <Button onClick={() => copy(invite.url)}>{copied ? "Copied" : "Copy"}</Button>
      </div>
      <p className="text-xs text-muted">Only for {name}: whoever opens it first is connected as them. Works once, until {shortDate(invite.expiresAt, timeZone)}.</p>
      <Notice>{error}</Notice>
    </div>
  );
}
