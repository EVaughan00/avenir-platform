/**
 * Gives an account the admin role (custom claim `role: "admin"`), or takes it away.
 *   npm run admin:grant -- --email owner@example.com [--revoke]
 * The person's apps pick up the change the next time their ID token refreshes (sign out and in to force it).
 */
import { env } from "../src/config/env.js";
import { auth } from "../src/lib/firebase.js";

const args = process.argv.slice(2);
const at = args.indexOf("--email");
const email = at >= 0 ? args[at + 1] : undefined;
const revoke = args.includes("--revoke");
if (!email) {
  console.error("Usage: npm run admin:grant -- --email <email> [--revoke]");
  process.exit(1);
}

const user = await auth()
  .getUserByEmail(email.toLowerCase())
  .catch(() => null);
if (!user) {
  console.error(`No account for ${email}. The person signs in once before the role can be granted.`);
  process.exit(1);
}
const { role: _role, ...claims } = user.customClaims ?? {};
await auth().setCustomUserClaims(user.uid, revoke ? claims : { ...claims, role: "admin" });
console.log(`${revoke ? "Revoked" : "Granted"} admin ${revoke ? "from" : "to"} ${email} (${user.uid}) on ${env().FIREBASE_PROJECT_ID}.`);
process.exit(0);
