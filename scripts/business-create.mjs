#!/usr/bin/env node
const USAGE = `Starts a new client business on this template.

  npm run business:create -- [--name "Studio"] [--timezone America/Denver] [--phone +1...] [--email hi@...]
  npm run business:create -- ... --repflow-dir ~/Projects/repflow-live-fastapi --env local|dev|prod
                                 [--location-id <uuid> --location-slug <slug>] [--repflow-url https://...]

Writes the identity into seed/business.json and the name into brand.config.json, prompting for anything not given.
With --repflow-dir it also creates the location in RepFlow (unless --location-id is given), mints its lead webhook key
and writes REPFLOW_URL, REPFLOW_LOCATION and REPFLOW_LEAD_KEY into apps/api/.env. RepFlow has no script that mints
booking API keys, so it prints how to mint the server key for REPFLOW_APP_KEY.`;

import { spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  seed: resolve(root, "seed/business.json"),
  brand: resolve(root, "brand.config.json"),
  env: resolve(root, "apps/api/.env"),
  envExample: resolve(root, "apps/api/.env.example"),
};
const LOCAL_REPFLOW_URL = "http://localhost:8080";

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const text = { type: "string" };
let values;
try {
  ({ values } = parseArgs({
    options: {
      name: text,
      timezone: text,
      phone: text,
      email: text,
      "repflow-dir": text,
      env: text,
      "location-id": text,
      "location-slug": text,
      "repflow-url": text,
      help: { type: "boolean", short: "h" },
    },
  }));
} catch (error) {
  fail(`${error.message}\n\n${USAGE}`);
}
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
const option = (name) => values[name]?.trim() || undefined;

/** Replaces the first match of `pattern` in the file, keeping the rest of its hand formatting. */
function patchFile(path, pattern, replacement) {
  const text = readFileSync(path, "utf8");
  if (!pattern.test(text)) fail(`Could not find ${pattern} in ${path}.`);
  writeFileSync(path, text.replace(pattern, () => replacement));
}

const repflowDir = option("repflow-dir");
const repflowEnv = option("env");
if (repflowDir && !["local", "dev", "prod"].includes(repflowEnv ?? "")) fail("--env must be local, dev or prod with --repflow-dir");
if (repflowDir && !existsSync(resolve(repflowDir, "scripts/create_location.py"))) {
  fail(`--repflow-dir ${repflowDir} is not a RepFlow checkout (no scripts/create_location.py).`);
}

const seed = JSON.parse(readFileSync(paths.seed, "utf8"));
// Prompts only on a terminal; otherwise a missing option keeps the current value.
const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null;
const ask = async (label, current) => (rl ? (await rl.question(`${label}${current ? ` [${current}]` : ""}: `)).trim() : "") || current || null;

const name = option("name") ?? (await ask("Business name", seed.location.name));
const timezone = option("timezone") ?? (await ask("Timezone (IANA)", seed.location.timezone));
const phone = option("phone") ?? (await ask("Phone (E.164, e.g. +13035550100)", seed.location.phone));
const email = option("email") ?? (await ask("Email", seed.location.email));
const repflowUrl = repflowDir ? (option("repflow-url") ?? (await ask("RepFlow API URL", repflowEnv === "local" ? LOCAL_REPFLOW_URL : null))) : null;
rl?.close();

if (!name) fail("A business name is required.");
if (repflowDir && !repflowUrl) fail("A RepFlow API URL is required (--repflow-url).");
try {
  new Intl.DateTimeFormat("en-US", { timeZone: timezone ?? "" });
} catch {
  fail(`Unknown timezone: ${timezone}`);
}

const location = JSON.stringify({ ...seed.location, name, timezone, phone, email }, null, 2).replaceAll("\n", "\n  ");
patchFile(paths.seed, /"location": \{[\s\S]*?\n  \}/, `"location": ${location}`);
patchFile(paths.brand, /^  "name": "(?:[^"\\]|\\.)*"/m, `  "name": ${JSON.stringify(name)}`);
console.log(`Updated seed/business.json and brand.config.json for ${name}.`);

if (!repflowDir) process.exit(0);

/** Runs a command in the RepFlow repo with stdin and stderr attached to this terminal, returning its stdout. */
function run(command, commandArgs, { echo }) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, commandArgs, {
      cwd: resolve(repflowDir),
      stdio: ["inherit", "pipe", "inherit"],
      env: { ...process.env, PYTHONUNBUFFERED: "1" },
    });
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      if (echo) process.stdout.write(chunk);
    });
    child.on("error", (error) => reject(error.code === "ENOENT" ? new Error(`${command} is not installed or not on PATH.`) : error));
    child.on("close", (code) => (code === 0 ? resolvePromise(out) : reject(new Error(`${commandArgs.join(" ")} exited with ${code}`))));
  });
}

let locationId = option("location-id");
let locationSlug = option("location-slug");
if (locationId && !locationSlug) fail("--location-id needs --location-slug (or pass the id as both).");
if (!locationId) {
  console.log(`\nCreating the location in RepFlow (${repflowEnv}). Answer its prompts; use "${name}", ${timezone}, ${phone ?? "no phone"}, ${email ?? "no email"}.\n`);
  const out = await run("uv", ["run", "python", "scripts/create_location.py", repflowEnv], { echo: true }).catch((e) => fail(e.message));
  // create_location.py ends with "  <name> (<slug>) -> <id>".
  const created = out.match(/\(([a-z0-9-]+)\)\s*->\s*([0-9a-f-]{36})/i);
  if (!created) fail("Could not find the new location in create_location.py's output. Rerun with --location-id <id> --location-slug <slug>.");
  [, locationSlug, locationId] = created;
}

const token = (
  await run("uv", ["run", "python", "scripts/create_lead_webhook_key.py", repflowEnv, locationId, `${name} template API`, "--token-only"], {
    echo: false,
  }).catch((e) => fail(e.message))
).trim();
if (!token.startsWith("rfl_")) fail("create_lead_webhook_key.py did not return a key.");

if (!existsSync(paths.env)) copyFileSync(paths.envExample, paths.env);
let envText = readFileSync(paths.env, "utf8");
for (const [key, value] of [["REPFLOW_URL", repflowUrl], ["REPFLOW_LOCATION", locationSlug], ["REPFLOW_LEAD_KEY", token]]) {
  const line = new RegExp(`^#?\\s*${key}=.*$`, "m");
  envText = line.test(envText) ? envText.replace(line, () => `${key}=${value}`) : `${envText.trimEnd()}\n${key}=${value}\n`;
}
writeFileSync(paths.env, envText);
chmodSync(paths.env, 0o600);
// Single-quoted for the shell: a quote in the business name closes and reopens the string around an escaped one.
const keyRequest = JSON.stringify({ label: `${name} template API`, app_kind: "server" }).replaceAll("'", "'\\''");
console.log(`\nLocation ${locationSlug} (${locationId}): wrote REPFLOW_URL, REPFLOW_LOCATION and REPFLOW_LEAD_KEY to apps/api/.env.

One step left: REPFLOW_APP_KEY, a booking API server key. RepFlow has no script for it, so the location owner mints
it with the staff API (or the dashboard) and it is shown once:

  curl -X POST ${repflowUrl.replace(/\/$/, "")}/api/locations/${locationId}/booking-api-keys \\
    -H "Authorization: Bearer <owner's Firebase ID token>" -H "Content-Type: application/json" \\
    -d '${keyRequest}'

Put the returned token (rfk_...) in apps/api/.env as REPFLOW_APP_KEY. Server keys need RepFlow PR #19. Until it is set,
the API serves /v1/health and /v1/leads and answers 503 elsewhere.`);
