import { accountOfClient, accountsWhere, deleteUser, readUser, saveAccount, saveUser, toAccount, type UserDoc } from "./account-store.js";
import { trimSlash } from "./checkout-return.js";
import { env } from "./config/env.js";
import { badRequest, conflict, notFound } from "./lib/errors.js";
import { auth } from "./lib/firebase.js";
import type { User } from "./middleware/auth.js";
import { isApiError, nullIfNotFound } from "./repflow/errors.js";
import { repflow, type ClientIdentity, type LinkAnswer } from "./repflow/index.js";
import { areasFor, ALL_AREAS } from "./staff-access.js";
import type { Account, AccountToLink, Area, Client, ClientLink, LinkInvite, Me } from "./types.js";

/** An account RepFlow could not match is looked up again after this long. */
const RECHECK_MS = 15 * 60_000;
const checkedLately = (at: number | undefined) => at !== undefined && Date.now() - at < RECHECK_MS;

function nameOf(user: User) {
  const [first, ...rest] = (user.displayName ?? "").trim().split(/\s+/).filter(Boolean);
  return { firstName: first ?? user.email?.split("@")[0] ?? "Member", lastName: rest.join(" ") || undefined };
}

/** Links the account to a person this API already knows it belongs to, past any matching. */
async function linkTo(uid: string, person: { clientId: string } | { staffId: string }): Promise<LinkAnswer | null> {
  const issued = await repflow().linkCode(person).catch(nullIfNotFound);
  return issued && repflow().link(uid, { person: "clientId" in person ? "client" : "staff", code: issued.code });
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
async function staffIdOf(user: User, doc: UserDoc | undefined): Promise<string | null> {
  if (doc?.repflowStaffId && !doc.staffLink) {
    const id = (await linkTo(user.uid, { staffId: doc.repflowStaffId }))?.staffId;
    if (id) {
      await saveAccount(user, { staffLink: "linked", repflowStaffId: id });
      return id;
    }
  }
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

export async function staffOf(user: User, doc?: UserDoc): Promise<Staff | null> {
  const id = await staffIdOf(user, doc ?? (await readUser(user.uid)));
  const member = id ? await repflow().staffMember(id) : null;
  if (!member || member.status !== "active") return null;
  return { id: member.id, roleName: member.role_name, permissions: member.permissions, areas: areasFor(member.permissions) };
}

/** For an admin, whose access comes from Firebase: their staff member when RepFlow answers, else null. */
export const adminStaff = (user: User, doc?: UserDoc): Promise<Staff | null> =>
  staffOf(user, doc).catch((error: unknown) => {
    if (isOutage(error)) return null;
    throw error;
  });

const isOutage = (error: unknown) => isApiError(error, "unavailable") || isApiError(error, "upstream_error");

// --- clients ---------------------------------------------------------------------

type Unlinked = Exclude<ClientLink["status"], "linked">;
type LinkState = { clientId: string } | { clientId: null; status: Unlinked };

const MESSAGES: Record<Unlinked, string> = {
  no_email: "Add an email address to your account first.",
  verify_email: "Verify your email address to use this account.",
  needs_help: "We couldn't tell which client record is yours. Ask the studio for a personal link to connect your account.",
  unlinked: "This account isn't connected to a client record. Ask the studio for a personal link.",
  none: "This account has no client record. Ask the studio for a personal link.",
};

/**
 * The RepFlow client the account is linked to. RepFlow does the matching: by the email, which Firebase must have
 * verified, and otherwise it creates a lead when `mayCreate` says so. When it cannot tell, or staff removed the link,
 * the account waits for a personal link or for staff to choose the client.
 */
async function linkClient(user: User, doc: UserDoc | undefined, mayCreate: () => Promise<boolean>): Promise<LinkState> {
  const linked = async (clientId: string): Promise<LinkState> => {
    if (doc?.clientLink !== "linked" || doc.repflowClientId !== clientId) await saveAccount(user, { clientLink: "linked", repflowClientId: clientId });
    return { clientId };
  };
  if (doc?.repflowClientId && !doc.clientLink) {
    const id = (await linkTo(user.uid, { clientId: doc.repflowClientId }))?.clientId;
    if (id) return linked(id);
  }
  if (doc?.clientLink === "linked" || (doc?.clientLink === "unlinked" && !checkedLately(doc.clientCheckedAt))) {
    // Merging two records in RepFlow moves the link to the one that stays.
    const id = await repflow().linkedPerson(user.uid, "client", doc.repflowClientId);
    if (id) return linked(id);
    // A client deleted in RepFlow takes the link along, and the account is matched afresh.
    if (doc.clientLink === "unlinked" || (doc.repflowClientId && (await repflow().client(doc.repflowClientId).catch(nullIfNotFound)))) {
      await saveAccount(user, { clientLink: "unlinked", repflowClientId: null, clientCheckedAt: Date.now() });
      return { clientId: null, status: "unlinked" };
    }
  }
  if (doc?.clientLink === "unlinked") return { clientId: null, status: "unlinked" };
  if (!user.email) return { clientId: null, status: "no_email" };
  if (!user.emailVerified) return { clientId: null, status: "verify_email" };
  if (doc?.clientLink === "needs_help" && checkedLately(doc.clientCheckedAt)) return { clientId: null, status: "needs_help" };
  const create = await mayCreate();
  if (doc?.clientLink === "none" && !create && checkedLately(doc.clientCheckedAt)) return { clientId: null, status: "none" };

  const answer = await repflow().link(user.uid, { person: "client", email: user.email, create: create ? nameOf(user) : undefined });
  // Of two first requests at once, the later is told the email is taken. The link is there by then.
  const clientId = answer.clientId ?? (answer.result === "needs_confirmation" ? await repflow().linkedPerson(user.uid, "client") : null);
  if (clientId) return linked(clientId);
  const status = answer.result === "needs_confirmation" ? "needs_help" : "none";
  await saveAccount(user, { clientLink: status, repflowClientId: null, clientCheckedAt: Date.now() });
  return { clientId: null, status };
}

/** Staff and admins get no lead made for them. */
const mayCreateLead = (user: User, staff: () => Promise<Staff | null>) => async () => user.role !== "admin" && !(await staff());

/**
 * The caller with their role, what they can open, and their client. Staff and admins are linked to a client record they
 * have, and get none created. An admin gets neither when RepFlow can't answer, so the blog stays open.
 */
export async function meOf(user: User): Promise<Me> {
  const admin = user.role === "admin";
  const doc = await readUser(user.uid);
  const finding = admin ? adminStaff(user, doc) : staffOf(user, doc);
  const findClient = async (): Promise<{ state: LinkState; client: Client | null }> => {
    try {
      const state = await linkClient(user, doc, mayCreateLead(user, () => finding));
      return { state, client: state.clientId === null ? null : await repflow().client(state.clientId) };
    } catch (error) {
      if (!admin || !isOutage(error)) throw error;
      return { state: { clientId: null, status: "none" }, client: null };
    }
  };
  const [staff, { state, client }] = await Promise.all([finding, findClient()]);
  const areas = admin ? ALL_AREAS : (staff?.areas ?? []);
  const role = admin ? "admin" : areas.length ? "staff" : "client";
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    role,
    areas,
    staff: staff && { id: staff.id, roleName: staff.roleName },
    client,
    clientLink: state.clientId === null ? { status: state.status, message: role === "client" ? MESSAGES[state.status] : null } : { status: "linked", message: null },
  };
}

/** The RepFlow client the caller acts as, or bad_request saying why the account has none. */
export async function clientOf(user: User): Promise<ClientIdentity> {
  const doc = await readUser(user.uid);
  const state = await linkClient(user, doc, mayCreateLead(user, () => staffOf(user, doc)));
  if (state.clientId === null) throw badRequest(MESSAGES[state.status]);
  return { clientId: state.clientId };
}

// --- linking by hand ---------------------------------------------------------------

const TAKEN = "That record is already connected to another account. Ask the studio to help.";

/**
 * Links the account to whoever the code names, client or staff member. RepFlow answers with a link the account has
 * without using the code, so that link is removed and the code tried again. Until the code has worked the removed link
 * is saved as one to make (`UserDoc.clientLink`), so an attempt that fails at any point costs nobody their record.
 */
export async function redeemCode(user: Account, code: string): Promise<void> {
  const rf = repflow();
  const doc = await readUser(user.uid);
  const [client, staff] = await Promise.all([
    doc?.clientLink === "linked" ? rf.linkedPerson(user.uid, "client") : null,
    doc?.staffLink === "linked" ? rf.linkedPerson(user.uid, "staff") : null,
  ]);
  // Asked as the person the account is not linked to, so RepFlow reads the code before any link.
  let answer = await rf.link(user.uid, { person: staff ? "client" : "staff", code });
  if (client && answer.clientId === client) {
    await saveAccount(user, { clientLink: null, repflowClientId: client });
    await rf.unlink(user.uid, "client");
    answer = await rf.link(user.uid, { person: "client", code });
  }
  if (staff && answer.staffId === staff) {
    await saveAccount(user, { staffLink: null, repflowStaffId: staff });
    await rf.unlink(user.uid, "staff");
    answer = await rf.link(user.uid, { person: "staff", code });
  }
  if (answer.clientId) await saveAccount(user, { clientLink: "linked", repflowClientId: answer.clientId });
  else if (answer.staffId) await saveAccount(user, { staffLink: "linked", repflowStaffId: answer.staffId });
  else if (answer.result === "needs_confirmation") throw conflict(TAKEN);
  else throw badRequest("This link has expired or was already used. Ask the studio for a new one.");
}

/** Accounts waiting for staff to say which client they are. */
export async function accountsToLink(): Promise<AccountToLink[]> {
  const statuses = ["needs_help", "unlinked"] as const;
  const found = await Promise.all(statuses.map(async (status) => (await accountsWhere("clientLink", status, 500)).map(({ account }) => ({ ...account, status }))));
  return found.flat();
}

async function knownAccount(uid: string): Promise<Account> {
  const doc = await readUser(uid);
  if (!doc) throw notFound("Account not found");
  return toAccount(uid, doc);
}

/** Staff choose the account's client. `actor` is the staff member, whom RepFlow records. */
export async function linkAccount(uid: string, clientId: string, actor: string | undefined): Promise<void> {
  const user = await knownAccount(uid);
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
  const url = new URL(`${trimSlash(env().WEB_BASE_URL)}/link`);
  url.searchParams.set("link_code", code);
  return { url: url.href, expiresAt };
}

// --- closing an account ----------------------------------------------------------------

/**
 * Deletes the account. Upcoming bookings are cancelled and memberships stop renewing first. RepFlow erases a client who only signed up, and keeps one with
 * purchases or bookings as the studio's record. Every step can be repeated, so a failed attempt can be tried again.
 */
export async function closeAccount(user: User): Promise<void> {
  const rf = repflow();
  const doc = await readUser(user.uid);
  const { clientId } = doc?.repflowClientId ? await linkClient(user, doc, async () => false) : { clientId: null };
  if (clientId) {
    await rf.cancelUpcoming(clientId);
    await rf.stopMemberships(clientId);
    await rf.eraseClient(clientId);
  }
  await Promise.all([rf.unlink(user.uid, "client"), rf.unlink(user.uid, "staff")]);
  await deleteUser(user.uid);
  await auth().deleteUser(user.uid);
}
