import { accountOfClient, accountsWhere, deleteUser, readUser, saveAccount, saveUser } from "./account-store.js";
import { env } from "./config/env.js";
import { badRequest, conflict, notFound } from "./lib/errors.js";
import { auth } from "./lib/firebase.js";
import type { User } from "./middleware/auth.js";
import { isApiError } from "./repflow/errors.js";
import { repflow, type ClientIdentity } from "./repflow/index.js";
import { areasFor, ALL_AREAS } from "./staff-access.js";
import type { AccountToLink, Area, Client, ClientLink, LinkInvite, Me } from "./types.js";

/** An account RepFlow could not match is looked up again after this long. */
const RECHECK_MS = 15 * 60_000;
const checkedLately = (at: number | undefined) => at !== undefined && Date.now() - at < RECHECK_MS;

function nameOf(user: User) {
  const [first, ...rest] = (user.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  return { firstName: first ?? user.email?.split("@")[0] ?? "Member", lastName: rest.join(" ") || undefined };
}

// --- staff ---------------------------------------------------------------------

/** An active staff member of the location, with what their RepFlow role allows. */
export interface Staff {
  id: string;
  roleName: string;
  permissions: string[];
  areas: Area[];
}

/**
 * The RepFlow staff member the account is linked to. An account with no link yet is matched by its verified email. One
 * that has been linked is not matched again, so a link removed in RepFlow stays removed until they redeem a new invite.
 */
async function staffIdOf(user: User): Promise<string | null> {
  const doc = await readUser(user.uid);
  if (doc?.staffLink === "linked" || (doc?.staffLink === "unlinked" && !checkedLately(doc.staffCheckedAt))) {
    const id = await repflow().linkedPerson(user.uid, "staff", doc.repflowStaffId);
    if (id && doc.staffLink !== "linked") await saveAccount(user, { staffLink: "linked", repflowStaffId: id });
    if (!id) await saveAccount(user, { staffLink: "unlinked", staffCheckedAt: Date.now() });
    return id;
  }
  if (doc?.staffLink === "unlinked" || !user.email || !user.emailVerified || checkedLately(doc?.staffCheckedAt)) return null;
  const answer = await repflow().link(user.uid, { person: "staff", email: user.email });
  await saveAccount(user, answer.staffId ? { staffLink: "linked", repflowStaffId: answer.staffId } : { staffLink: "none", staffCheckedAt: Date.now() });
  return answer.staffId;
}

export async function staffOf(user: User): Promise<Staff | null> {
  const id = await staffIdOf(user);
  const member = id ? await repflow().staffMember(id) : null;
  if (!member || member.status !== "active") return null;
  return { id: member.id, roleName: member.role_name, permissions: member.permissions, areas: areasFor(member.permissions) };
}

/** For an admin, whose access comes from Firebase: their staff member when RepFlow answers, else null. */
export const adminStaff = (user: User): Promise<Staff | null> =>
  staffOf(user).catch((error: unknown) => {
    if (isOutage(error)) return null;
    throw error;
  });

const isOutage = (error: unknown) => isApiError(error, "unavailable") || isApiError(error, "upstream_error");

// --- clients ---------------------------------------------------------------------

type LinkState = { clientId: string } | { clientId: null; status: ClientLink["status"] };

const MESSAGES: Record<Exclude<ClientLink["status"], "linked">, string> = {
  no_email: "Add an email address to your account first.",
  verify_email: "Verify your email address to use this account.",
  needs_help: "We couldn't tell which client record is yours. Ask the studio for a personal link to connect your account.",
  unlinked: "This account isn't connected to a client record. Ask the studio for a personal link.",
  none: "This account has no client record.",
};

/**
 * The RepFlow client the account is linked to. RepFlow does the matching: by the email, which Firebase must have
 * verified, and otherwise it creates a lead when `create` is set. When it cannot tell, or staff removed the link, the
 * account waits for a personal link or for staff to choose the client.
 */
async function linkClient(user: User, create: boolean): Promise<LinkState> {
  const doc = await readUser(user.uid);
  if (doc?.clientLink === "linked" && doc.repflowClientId) {
    const id = await repflow().linkedPerson(user.uid, "client", doc.repflowClientId);
    if (id) {
      // Merging two records in RepFlow moves the link to the one that stays.
      if (id !== doc.repflowClientId) await saveAccount(user, { repflowClientId: id });
      return { clientId: id };
    }
    // A client deleted in RepFlow takes the link along, and the account is matched afresh.
    if (await clientExists(doc.repflowClientId)) {
      await saveAccount(user, { clientLink: "unlinked", repflowClientId: null });
      return { clientId: null, status: "unlinked" };
    }
  }
  if (doc?.clientLink === "unlinked") return { clientId: null, status: "unlinked" };
  if (!user.email) return { clientId: null, status: "no_email" };
  if (!user.emailVerified) return { clientId: null, status: "verify_email" };
  if (doc?.clientLink === "needs_help" && checkedLately(doc.clientCheckedAt)) return { clientId: null, status: "needs_help" };
  if (doc?.clientLink === "none" && !create && checkedLately(doc.clientCheckedAt)) return { clientId: null, status: "none" };

  const answer = await repflow().link(user.uid, { person: "client", email: user.email, create: create ? nameOf(user) : undefined });
  // Of two first requests at once, the later is told the email is taken. The link is there by then.
  const clientId = answer.clientId ?? (answer.result === "needs_confirmation" ? await repflow().linkedPerson(user.uid, "client") : null);
  if (clientId) {
    await saveAccount(user, { clientLink: "linked", repflowClientId: clientId });
    return { clientId };
  }
  const status = answer.result === "needs_confirmation" ? "needs_help" : "none";
  await saveAccount(user, { clientLink: status, repflowClientId: null, clientCheckedAt: Date.now() });
  return { clientId: null, status };
}

const clientExists = (id: string) =>
  repflow()
    .client(id)
    .then(() => true)
    .catch((error: unknown) => {
      if (isApiError(error, "not_found")) return false;
      throw error;
    });

/**
 * The caller with their role, what they can open, and their client. Staff and admins are linked to a client record they
 * have, and get none created. An admin gets neither when RepFlow can't answer, so the blog stays open.
 */
export async function meOf(user: User): Promise<Me> {
  const admin = user.role === "admin";
  const staff = admin ? await adminStaff(user) : await staffOf(user);
  let state: LinkState = { clientId: null, status: "none" };
  let client: Client | null = null;
  try {
    state = await linkClient(user, !admin && !staff);
    client = state.clientId ? await repflow().client(state.clientId) : null;
  } catch (error) {
    if (!admin || !isOutage(error)) throw error;
  }
  const areas = admin ? ALL_AREAS : (staff?.areas ?? []);
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role: admin ? "admin" : areas.length ? "staff" : "client",
    areas,
    staff: staff && { id: staff.id, roleName: staff.roleName },
    client,
    clientLink: state.clientId === null ? { status: state.status, message: MESSAGES[state.status as keyof typeof MESSAGES] } : { status: "linked", message: null },
  };
}

/** The RepFlow client the caller acts as, or bad_request saying why the account has none. */
export async function clientOf(user: User): Promise<ClientIdentity> {
  const doc = await readUser(user.uid);
  // Only a first request has to find out whether the person is staff, who get no lead.
  const create = doc?.clientLink !== "linked" && user.role !== "admin" && !(await staffOf(user));
  const state = await linkClient(user, create);
  if (state.clientId === null) throw badRequest(MESSAGES[state.status as keyof typeof MESSAGES]);
  return { clientId: state.clientId };
}

// --- linking by hand ---------------------------------------------------------------

const TAKEN = "That record is already connected to another account. Ask the studio to help.";

/**
 * Links the account to whoever the code names, client or staff member. RepFlow keeps an existing client link, so one is
 * removed first, and given back when the code turns out not to name a client.
 */
export async function redeemCode(user: Pick<User, "uid" | "email" | "displayName">, code: string): Promise<void> {
  const rf = repflow();
  const doc = await readUser(user.uid);
  const held = doc?.clientLink === "linked" ? await rf.linkedPerson(user.uid, "client") : null;
  // Asked as the person the account is not linked to, so RepFlow reads the code before any link.
  let answer = await rf.link(user.uid, { person: doc?.staffLink === "linked" ? "client" : "staff", code });

  if (held && answer.clientId === held) {
    await rf.unlink(user.uid, "client");
    try {
      answer = await rf.link(user.uid, { person: "client", code });
    } finally {
      if (!answer.clientId || answer.clientId === held) await giveBack(user.uid, held);
    }
  }
  if (answer.clientId) await saveAccount(user, { clientLink: "linked", repflowClientId: answer.clientId });
  else if (answer.staffId) await saveAccount(user, { staffLink: "linked", repflowStaffId: answer.staffId });
  else if (answer.result === "needs_confirmation") throw conflict(TAKEN);
  else throw badRequest("This link has expired or was already used. Ask the studio for a new one.");
}

/** Restores the client link an account had. A no-op when RepFlow already has it. */
async function giveBack(uid: string, clientId: string) {
  const { code } = await repflow().linkCode({ clientId });
  await repflow().link(uid, { person: "client", code });
}

/** Accounts waiting for staff to say which client they are. */
export async function accountsToLink(): Promise<AccountToLink[]> {
  const statuses = ["needs_help", "unlinked"] as const;
  const found = await Promise.all(statuses.map(async (status) => (await accountsWhere("clientLink", status)).map(({ account }) => ({ ...account, status }))));
  return found.flat();
}

async function knownAccount(uid: string) {
  const doc = await readUser(uid);
  if (!doc) throw notFound("Account not found");
  return { doc, user: { uid, email: doc.email ?? null, displayName: doc.displayName ?? null } };
}

/** Staff choose the account's client. `actor` is the staff member, whom RepFlow records. */
export async function linkAccount(uid: string, clientId: string, actor: string | undefined): Promise<void> {
  const { user } = await knownAccount(uid);
  const taken = await accountOfClient(clientId);
  if (taken && taken.uid !== uid) throw conflict(`That client is already connected to ${taken.email ?? "another account"}. Disconnect it first.`);
  const { code } = await repflow().linkCode({ clientId }, actor);
  await redeemCode(user, code);
}

export async function unlinkAccount(uid: string): Promise<void> {
  await knownAccount(uid);
  await repflow().unlink(uid, "client");
  await saveUser(uid, { clientLink: "unlinked", repflowClientId: null });
}

export async function unlinkStaff(uid: string): Promise<void> {
  await repflow().unlink(uid, "staff");
  await saveUser(uid, { staffLink: "unlinked", staffCheckedAt: Date.now() });
}

/** A personal link to the web app that connects whoever signs in with it to this person. */
export async function inviteLink(person: { clientId: string } | { staffId: string }, actor: string | undefined): Promise<LinkInvite> {
  const { code, expiresAt } = await repflow().linkCode(person, actor);
  const url = new URL(`${env().WEB_BASE_URL.replace(/\/$/, "")}/link`);
  url.searchParams.set("link_code", code);
  return { url: url.href, expiresAt };
}

// --- closing an account ----------------------------------------------------------------

/**
 * Deletes the account. Memberships stop renewing first. RepFlow erases a client who only signed up, and keeps one with
 * purchases or bookings as the studio's record. Every step can be repeated, so a failed attempt can be tried again.
 */
export async function closeAccount(user: User): Promise<void> {
  const rf = repflow();
  const doc = await readUser(user.uid);
  const clientId = doc?.clientLink === "linked" ? await rf.linkedPerson(user.uid, "client") : null;
  if (clientId) {
    await rf.stopMemberships(clientId);
    await rf.eraseClient(clientId);
  }
  if (doc?.clientLink) await rf.unlink(user.uid, "client");
  if (doc?.staffLink) await rf.unlink(user.uid, "staff");
  await deleteUser(user.uid);
  await auth().deleteUser(user.uid);
}
