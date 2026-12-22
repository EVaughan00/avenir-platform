/** Renew client access tokens this long before RepFlow says they expire. */
const MARGIN_MS = 60_000;

/**
 * RepFlow client access tokens, in memory per process and keyed by client id. A miss means a new server session.
 * Refresh tokens are not kept: they are single-use, so instances sharing one would race.
 */
export class ClientTokens {
  private readonly tokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(private readonly now: () => number = Date.now) {}

  private live(entry: { expiresAt: number }) {
    return entry.expiresAt - MARGIN_MS > this.now();
  }

  get(clientId: string): string | null {
    const entry = this.tokens.get(clientId);
    if (entry && this.live(entry)) return entry.token;
    this.tokens.delete(clientId);
    return null;
  }

  set(clientId: string, token: string, expiresAt: string) {
    for (const [id, entry] of this.tokens) if (!this.live(entry)) this.tokens.delete(id);
    const at = Date.parse(expiresAt);
    if (!Number.isNaN(at)) this.tokens.set(clientId, { token, expiresAt: at });
  }

  /** Forgets `token` if it is still the client's, so a newer one cached by a concurrent request survives. */
  drop(clientId: string, token: string) {
    if (this.tokens.get(clientId)?.token === token) this.tokens.delete(clientId);
  }
}
