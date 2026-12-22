import { FieldValue } from "firebase-admin/firestore";
import { ApiError, badRequest } from "./lib/errors.js";
import { db } from "./lib/firebase.js";
import type { User } from "./middleware/auth.js";
import { repflow } from "./repflow/index.js";
import type { Client } from "./types.js";

/** `users/{uid}`: the link from a Firebase account to its RepFlow client. */
interface UserDoc {
  repflowClientId: string;
  email: string;
}

const userRef = (uid: string) => db().collection("users").doc(uid);

function splitName(user: User & { email: string }) {
  const [first, ...rest] = (user.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  return { firstName: first ?? user.email.split("@")[0] ?? "Member", lastName: rest.join(" ") || undefined };
}

/**
 * The caller's RepFlow client, linking the account on first use: an existing client with the same email, otherwise a
 * new lead with source `App sign-up`. Null when the account has no email, or is an admin with no client of its own.
 */
export async function linkedClient(user: User): Promise<Client | null> {
  const linked = (await userRef(user.uid).get()).data() as UserDoc | undefined;
  if (linked) {
    try {
      return await repflow().client(linked.repflowClientId);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "not_found")) throw error;
    }
  }
  if (!user.email) return null;
  const existing = (await repflow().findClients({ email: user.email }))[0];
  if (!existing && user.role === "admin") return null;
  const clientId = existing?.id ?? (await repflow().submitLead({ ...splitName({ ...user, email: user.email }), email: user.email, source: "App sign-up" })).clientId;
  await userRef(user.uid).set({ repflowClientId: clientId, email: user.email, linkedAt: FieldValue.serverTimestamp() }, { merge: true });
  return existing ?? (await repflow().client(clientId));
}

/** The caller's RepFlow client id, linking first if needed. */
export async function clientIdOf(user: User): Promise<string> {
  const linked = (await userRef(user.uid).get()).data() as UserDoc | undefined;
  const id = linked?.repflowClientId ?? (await linkedClient(user))?.id;
  if (!id) throw badRequest(user.email ? "This account has no client record." : "Add an email address to your account first.");
  return id;
}
