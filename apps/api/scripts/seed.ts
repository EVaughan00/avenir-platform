/**
 * Creates the demo accounts in the Firebase emulators, links them to their RepFlow client or staff member as a first
 * sign-in does, and fills the blog from seed/blog with a couple of posts published. Idempotent.
 *   npm run seed
 * Needs the emulators and the RepFlow mock running.
 */
import { deleteUser } from "../src/account-store.js";
import { meOf } from "../src/accounts.js";
import { env } from "../src/config/env.js";
import { auth } from "../src/lib/firebase.js";
import { setPostStatus } from "../src/posts.js";
import { createSeedPosts } from "./seed-posts.js";

const PASSWORD = "template-123";
const ACCOUNTS = [
  { email: "admin@template.test", displayName: "Avery Admin", role: "admin" },
  { email: "maya@template.test", displayName: "Maya Chen", role: null },
  { email: "sam@template.test", displayName: "Sam Ortiz", role: null },
  { email: "client@template.test", displayName: "Jordan Rivera", role: null },
] as const;

const { FIREBASE_PROJECT_ID } = env();
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error("The seed only runs against the emulators. Set APP_ENV=local or FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST.");
  process.exit(1);
}

for (const account of ACCOUNTS) {
  const props = { email: account.email, password: PASSWORD, displayName: account.displayName, emailVerified: true };
  const existing = await auth().getUserByEmail(account.email).catch(() => null);
  const user = existing ? await auth().updateUser(existing.uid, props) : await auth().createUser(props);
  await auth().setCustomUserClaims(user.uid, account.role ? { role: account.role } : null);

  // A restarted mock has lost the links, which the API would take for staff having removed them.
  await deleteUser(user.uid);
  const me = await meOf({ uid: user.uid, email: account.email, emailVerified: true, displayName: account.displayName, role: account.role ?? "client" });
  if (!me.client && !me.staff) throw new Error(`Nobody in RepFlow has the email ${account.email}. Is the RepFlow mock running with seed/business.json?`);
  console.log(`${account.email}: ${me.staff ? `staff, ${me.staff.roleName}` : `client ${me.client!.id}`}${me.role === "admin" ? ", admin" : ""}`);
}

for (const { id, slug, updatedAt } of (await createSeedPosts()).slice(0, 2)) {
  await setPostStatus(id, "published", updatedAt);
  console.log(`published ${slug}`);
}
console.log(`Seeded ${FIREBASE_PROJECT_ID}. Password for every account: ${PASSWORD}`);
process.exit(0);
