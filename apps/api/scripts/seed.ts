/**
 * Creates the demo accounts in the Firebase emulators, links the client account to its RepFlow client, and fills the
 * blog from seed/blog with a couple of posts published. Idempotent.
 *   npm run seed
 * Needs the emulators and the RepFlow mock running.
 */
import { FieldValue } from "firebase-admin/firestore";
import { env } from "../src/config/env.js";
import { auth, db } from "../src/lib/firebase.js";
import { setPostStatus } from "../src/posts.js";
import { repflow } from "../src/repflow/index.js";
import { createSeedPosts } from "./seed-posts.js";

const PASSWORD = "template-123";
const ACCOUNTS = [
  { email: "admin@template.test", displayName: "Avery Admin", role: "admin" },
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

  if (account.role === null) {
    const session = await repflow().startSession(account.email);
    if ("refused" in session) throw new Error(`No single RepFlow client with email ${account.email}. Is the RepFlow mock running with seed/business.json?`);
    const { clientId } = session;
    await db().collection("users").doc(user.uid).set({ repflowClientId: clientId, email: account.email, linkedAt: FieldValue.serverTimestamp() }, { merge: true });
    console.log(`${account.email} (${user.uid}) linked to RepFlow client ${clientId}`);
  } else {
    console.log(`${account.email} (${user.uid}) role=${account.role}`);
  }
}

for (const { id, slug, updatedAt } of (await createSeedPosts()).slice(0, 2)) {
  await setPostStatus(id, "published", updatedAt);
  console.log(`published ${slug}`);
}
console.log(`Seeded ${FIREBASE_PROJECT_ID}. Password for both accounts: ${PASSWORD}`);
process.exit(0);
