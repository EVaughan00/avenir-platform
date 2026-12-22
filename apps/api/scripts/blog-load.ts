/**
 * Creates the posts in seed/blog/*.md as drafts in the API's Firestore. A slug the blog already has is skipped, so it
 * is safe to rerun, and nothing is ever published.
 *   npm run blog:load -- [--project <firebase project id>] [--dry-run]
 * Without --project it writes where the local API does: the Firestore emulator. With one, it signs in with
 * FIREBASE_SERVICE_ACCOUNT, or the Google application default credentials when that is unset.
 */
import { parseArgs } from "node:util";
import { env } from "../src/config/env.js";
import { createSeedPosts } from "./seed-posts.js";

const usage = "Usage: npm run blog:load -- [--project <firebase project id>] [--dry-run]";
let options: { project?: string; "dry-run"?: boolean } = {};
try {
  options = parseArgs({ options: { project: { type: "string" }, "dry-run": { type: "boolean" } } }).values;
} catch {
  console.error(usage);
  process.exit(1);
}

// This uses only the Firebase settings; APP_ENV=local fills in the rest of what the API's environment requires.
process.env.APP_ENV = "local";
if (options.project) {
  process.env.FIREBASE_PROJECT_ID = options.project;
  process.env.FIRESTORE_EMULATOR_HOST = "";
}

const { FIREBASE_PROJECT_ID, FIREBASE_SERVICE_ACCOUNT } = env();
if (options.project && FIREBASE_SERVICE_ACCOUNT && FIREBASE_SERVICE_ACCOUNT.project_id !== options.project) {
  console.error(`FIREBASE_SERVICE_ACCOUNT belongs to project ${FIREBASE_SERVICE_ACCOUNT.project_id}, not ${options.project}.`);
  process.exit(1);
}
// An emulator host set to nothing would otherwise send the posts to the real project.
if (!options.project && !process.env.FIRESTORE_EMULATOR_HOST) {
  console.error("FIRESTORE_EMULATOR_HOST is empty. Unset it to use the local emulator, or pass --project.");
  process.exit(1);
}
const dryRun = options["dry-run"] ?? false;
console.log(`${dryRun ? "Dry run on" : "Loading posts into"} ${FIREBASE_PROJECT_ID}${process.env.FIRESTORE_EMULATOR_HOST ? " (emulator)" : ""}`);
await createSeedPosts({ dryRun });
process.exit(0);
