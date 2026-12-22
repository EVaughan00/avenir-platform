/**
 * The template's `Session.id`, which names either a RepFlow class session or an open appointment slot, so that
 * `POST /v1/bookings { sessionId }` can book either. Opaque to the apps:
 *
 * - `c_<base64url(session_id)>`: a class session, booked with `{ session_id }`.
 * - `a_<base64url(JSON [offering_id, staff_user_id, start_at])>`: an appointment slot, booked with
 *   `{ offering_id, staff_user_id, start_at }`.
 */
export type SessionTarget =
  | { kind: "class"; sessionId: string }
  | { kind: "appointment"; offeringId: string; staffUserId: string; startAt: string };

const MAX_LENGTH = 1024;

const encode = (s: string) => Buffer.from(s, "utf8").toString("base64url");

export const classSessionId = (sessionId: string) => `c_${encode(sessionId)}`;

export const slotSessionId = (slot: { offering_id: string; staff_user_id: string; start_at: string }) =>
  `a_${encode(JSON.stringify([slot.offering_id, slot.staff_user_id, slot.start_at]))}`;

const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 256;

/** The RepFlow booking target named by a template session id, or null when the id is not one this API issued. */
export function decodeSessionId(id: string): SessionTarget | null {
  if (id.length > MAX_LENGTH || !/^[ac]_[A-Za-z0-9_-]+$/.test(id)) return null;
  const raw = Buffer.from(id.slice(2), "base64url").toString("utf8");
  if (encode(raw) !== id.slice(2)) return null;
  if (id.startsWith("c_")) return nonEmpty(raw) ? { kind: "class", sessionId: raw } : null;
  let parts: unknown;
  try {
    parts = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parts) || parts.length !== 3 || !parts.every(nonEmpty)) return null;
  const [offeringId, staffUserId, startAt] = parts as [string, string, string];
  if (Number.isNaN(Date.parse(startAt))) return null;
  return { kind: "appointment", offeringId, staffUserId, startAt };
}
