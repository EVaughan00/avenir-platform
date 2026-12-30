import { db } from "./lib/firebase.js";
import type { Account } from "./types.js";

/** `users/{uid}`: how a Firebase account stands with its RepFlow client and staff member. RepFlow holds the links. */
export interface UserDoc {
  email: string | null;
  displayName: string | null;
  repflowClientId?: string | null;
  /**
   * `linked`; `needs_help` when RepFlow could not tell which client it is; `unlinked` when staff removed the link;
   * `none` when nobody matched. Without a value RepFlow has no link yet: it gets one to `repflowClientId` when that is
   * set, and is matched otherwise.
   */
  clientLink?: "linked" | "needs_help" | "unlinked" | "none" | null;
  /** When RepFlow last had no client for the account, in ms. */
  clientCheckedAt?: number;
  repflowStaffId?: string | null;
  /** As `clientLink`. */
  staffLink?: "linked" | "unlinked" | "none" | null;
  staffCheckedAt?: number;
}

const users = () => db().collection("users");

export const readUser = async (uid: string) => (await users().doc(uid).get()).data() as UserDoc | undefined;

export const saveUser = (uid: string, changes: Partial<UserDoc>) => users().doc(uid).set(changes, { merge: true });

/** Saves with the account's email and name, which staff see when they link it by hand. */
export const saveAccount = (user: Account, changes: Partial<UserDoc>) =>
  saveUser(user.uid, { email: user.email, displayName: user.displayName, ...changes });

export const deleteUser = (uid: string) => users().doc(uid).delete();

export const toAccount = (id: string, doc: UserDoc): Account => ({ uid: id, email: doc.email ?? null, displayName: doc.displayName ?? null });

/** Accounts whose field has this value, up to `limit`. */
export async function accountsWhere<K extends keyof UserDoc>(field: K, value: UserDoc[K], limit = 50): Promise<{ account: Account; doc: UserDoc }[]> {
  const found = await users().where(field, "==", value).limit(limit).get();
  return found.docs.map((d) => {
    const doc = d.data() as UserDoc;
    return { account: toAccount(d.id, doc), doc };
  });
}

export async function accountOfClient(clientId: string): Promise<Account | null> {
  return (await accountsWhere("repflowClientId", clientId)).find(({ doc }) => doc.clientLink === "linked")?.account ?? null;
}

export async function accountOfStaff(staffId: string): Promise<Account | null> {
  return (await accountsWhere("repflowStaffId", staffId)).find(({ doc }) => doc.staffLink === "linked")?.account ?? null;
}

/** The connected accounts of the whole team, by staff id. */
export async function staffAccounts(): Promise<Map<string, Account>> {
  return new Map((await accountsWhere("staffLink", "linked", 500)).map(({ account, doc }) => [doc.repflowStaffId!, account]));
}
