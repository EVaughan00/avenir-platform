#!/usr/bin/env node
const USAGE = `Starts a new client business on this template.

  npm run business:create -- [--name "Studio"] [--timezone America/Denver] [--phone +1...] [--email hi@...]
  npm run business:create -- ... --repflow-dir ~/Projects/repflow-live-fastapi --env local|dev|prod

Writes the identity into seed/business.json and the name into brand.config.json, prompting for anything not given.
With --repflow-dir it also creates the location in RepFlow. Then \`npm run repflow:connect\` gets the API its keys.`;

import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  seed: resolve(root, "seed/business.json"),
  brand: resolve(root, "brand.config.json"),
};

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
rl?.close();

if (!name) fail("A business name is required.");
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

/** Runs a command in the RepFlow repo, attached to this terminal. */
function run(command, commandArgs) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, commandArgs, { cwd: resolve(repflowDir), stdio: "inherit" });
    child.on("error", (error) => reject(error.code === "ENOENT" ? new Error(`${command} is not installed or not on PATH.`) : error));
    child.on("close", (code) => (code === 0 ? resolvePromise() : reject(new Error(`${commandArgs.join(" ")} exited with ${code}`))));
  });
}

console.log(`\nCreating the location in RepFlow (${repflowEnv}). Answer its prompts; use "${name}", ${timezone}, ${phone ?? "no phone"}, ${email ?? "no email"}.\n`);
await run("uv", ["run", "python", "scripts/create_location.py", repflowEnv]).catch((e) => fail(e.message));
console.log("\nNext: npm run repflow:connect -- --url <RepFlow API URL>. A RepFlow admin approves the request for this location.");
