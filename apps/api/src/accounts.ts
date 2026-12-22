import { FieldValue } from "firebase-admin/firestore";
import { badRequest } from "./lib/errors.js";
import { db } from "./lib/firebase.js";
import type { User } from "./middleware/auth.js";
import { isApiError } from "./repflow/errors.js";
import { repflow, type ClientIdentity } from "./repflow/index.js";
import type { Client } from "./types.js";

/** `users/{uid}`: the link from a Firebase account to its RepFlow client. */
interface UserDoc {
  repflowClientId: string;
  email: string;
}

/** The account's client, or why it has none (the message `clientOf` answers with). */
type Link = { client: Client } | { client: null; reason: string };

const userRef = (uid: string) => db().collection("users").doc(uid);

function splitName(user: User, email: string) {
  const [first, ...rest] = (user.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  return { firstName: first ?? email.split("@")[0] ?? "Member", lastName: rest.join(" ") || undefined };
}

/**
 * The caller's RepFlow client, linking the account on first use (or when the linked client is gone) through a RepFlow
 * server session for the account's email. A server session vouches that the caller owns the email, so it is opened
 * only for an email Firebase has verified. It signs in the client with that email, or creates one as a lead; an admin
 * account is only signed in, never created.
 */
async function link(user: User): Promise<Link> {
  const linked = (await userRef(user.uid).get()).data() as UserDoc | undefined;
  if (linked) {
    try {
      return { client: await repflow().client(linked.repflowClientId) };
    } catch (error) {
      if (!isApiError(error, "not_found")) throw error;
    }
  }
  const email = user.email;
  if (!email) return { client: null, reason: "Add an email address to your account first." };
  if (!user.emailVerified) return { client: null, reason: "Verify your email address to use this account." };
  const session = await repflow().startSession(email, user.role === "admin" ? undefined : splitName(user, email));
  if ("refused" in session) {
    return {
      client: null,
      reason: session.refused === "ambiguous" ? "More than one client record uses your email. Ask the studio to help." : "This account has no client record.",
    };
  }
  await userRef(user.uid).set({ repflowClientId: session.clientId, email, linkedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { client: await repflow().client(session.clientId) };
}

/**
 * The caller's RepFlow client, or null when the account has none. An admin gets null when RepFlow can't answer too, so
 * the parts of the admin area that do not need RepFlow, such as the blog, stay open.
 */
export async function linkedClient(user: User): Promise<Client | null> {
  try {
    return (await link(user)).client;
  } catch (error) {
    if (user.role === "admin" && (isApiError(error, "unavailable") || isApiError(error, "upstream_error"))) return null;
    throw error;
  }
}

/** The RepFlow client the caller acts as, or bad_request saying why the account has none. */
export async function clientOf(user: User): Promise<ClientIdentity> {
  const result = await link(user);
  if (!result.client) throw badRequest(result.reason);
  if (!result.client.email) throw badRequest("Your client record has no email address. Ask the studio to add one.");
  return { clientId: result.client.id, email: result.client.email };
}
