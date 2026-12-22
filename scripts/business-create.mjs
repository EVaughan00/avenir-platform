#!/usr/bin/env node
/**
 * Starts a new client business on this template.
 *
 *   npm run business:create -- [--name "Studio"] [--timezone America/Denver] [--phone +1...] [--email hi@...]
 *   npm run business:create -- ... --repflow-dir ~/Projects/repflow-live-fastapi --env local|dev|prod
 *                                  [--studio-id <uuid>] [--repflow-url https://...]
 *
 * Writes the identity into seed/business.json and the name into brand.config.json. With --repflow-dir it also creates
 * the studio in RepFlow (unless --studio-id is given), mints its integration key and writes REPFLOW_URL and
 * REPFLOW_KEY into apps/api/.env.
 */
import { spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  seed: resolve(root, "seed/business.json"),
  brand: resolve(root, "brand.config.json"),
  env: resolve(root, "apps/api/.env"),
  envExample: resolve(root, "apps/api/.env.example"),
};
const LOCAL_REPFLOW_URL = "http://localhost:8080";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, data) => writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);

const repflowDir = option("repflow-dir");
const repflowEnv = option("env");
if (repflowDir && !["local", "dev", "prod"].includes(repflowEnv ?? "")) fail("--env must be local, dev or prod with --repflow-dir");

const seed = readJson(paths.seed);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (label, current) => (await rl.question(`${label}${current ? ` [${current}]` : ""}: `)).trim() || current || null;

const name = option("name") ?? (await ask("Business name", seed.studio.name));
const timezone = option("timezone") ?? (await ask("Timezone (IANA)", seed.studio.timezone));
const phone = option("phone") ?? (await ask("Phone (E.164, e.g. +13035550100)", seed.studio.phone));
const email = option("email") ?? (await ask("Email", seed.studio.email));
let repflowUrl = repflowDir ? (option("repflow-url") ?? (await ask("RepFlow API URL", repflowEnv === "local" ? LOCAL_REPFLOW_URL : null))) : null;
rl.close();

if (!name) fail("A business name is required.");
try {
  new Intl.DateTimeFormat("en-US", { timeZone: timezone ?? "" });
} catch {
  fail(`Unknown timezone: ${timezone}`);
}

seed.studio = { ...seed.studio, name, timezone, phone, email };
writeJson(paths.seed, seed);
const brand = readJson(paths.brand);
writeJson(paths.brand, { ...brand, name });
console.log(`Updated seed/business.json and brand.config.json for ${name}.`);

if (!repflowDir) process.exit(0);
if (!repflowUrl) fail("A RepFlow API URL is required (--repflow-url).");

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
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolvePromise(out) : reject(new Error(`${commandArgs.join(" ")} exited with ${code}`))));
  });
}

let studioId = option("studio-id");
if (!studioId) {
  console.log(`\nCreating the studio in RepFlow (${repflowEnv}). Answer its prompts; use "${name}", ${timezone}, ${phone ?? "no phone"}, ${email ?? "no email"}.\n`);
  const out = await run("uv", ["run", "python", "scripts/create_studio.py", repflowEnv], { echo: true }).catch((e) => fail(e.message));
  studioId = out.match(/->\s*([0-9a-f-]{36})/i)?.[1];
  if (!studioId) fail("Could not find the new studio id in create_studio.py's output. Rerun with --studio-id <id>.");
}

const token = (
  await run("uv", ["run", "python", "scripts/create_lead_webhook_key.py", repflowEnv, studioId, `${name} template API`, "--token-only"], {
    echo: false,
  }).catch((e) => fail(e.message))
).trim();
if (!token.startsWith("rfl_")) fail("create_lead_webhook_key.py did not return a key.");

if (!existsSync(paths.env)) copyFileSync(paths.envExample, paths.env);
let envText = readFileSync(paths.env, "utf8");
for (const [key, value] of [["REPFLOW_URL", repflowUrl], ["REPFLOW_KEY", token]]) {
  const line = new RegExp(`^#?\\s*${key}=.*$`, "m");
  envText = line.test(envText) ? envText.replace(line, `${key}=${value}`) : `${envText.trimEnd()}\n${key}=${value}\n`;
}
writeFileSync(paths.env, envText);
chmodSync(paths.env, 0o600);
console.log(`\nStudio ${studioId}: wrote REPFLOW_URL and REPFLOW_KEY to apps/api/.env.`);
