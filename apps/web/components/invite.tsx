"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { api, errorText } from "@/lib/api";
import type { LinkInvite } from "@/lib/types";

/** Makes a personal link for a client or team member and shows it to copy. `path` is the invite route. */
export function InviteButton({ path, name }: { path: string; name: string }) {
  const [invite, setInvite] = useState<LinkInvite | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    setBusy(true);
    setError("");
    try {
      setInvite(await api<LinkInvite>(path, { method: "POST" }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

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
        <Button
          onClick={() =>
            navigator.clipboard.writeText(invite.url).then(
              () => setCopied(true),
              () => setError("Couldn't copy. Select the link and copy it."),
            )
          }
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="text-xs text-muted">Only for {name}: whoever opens it first is connected as them. Works once, until {new Date(invite.expiresAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.</p>
      <Notice>{error}</Notice>
    </div>
  );
}
