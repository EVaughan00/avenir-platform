#!/usr/bin/env node
const USAGE = `Connects this project's API to RepFlow.

  npm run repflow:connect -- [--url https://...] [--web-url https://...] [--contact-name "..."] [--contact-email ...]
                             [--note "..."] [--no-wait] [--new]

Asks RepFlow for a connection and prints a code. Once a RepFlow admin has approved it, the script writes REPFLOW_URL,
REPFLOW_LOCATION, REPFLOW_APP_KEY and REPFLOW_LEAD_KEY to apps/api/.env. It can be stopped while it waits: running it
again continues the same request. --no-wait checks once, and --new drops the open request and sends another.

  --url      The RepFlow API. Defaults to REPFLOW_URL in apps/api/.env, then the local mock.
  --web-url  The deployed web app. Personal links to connect an account open its /link page.`;

import { chmodSync, copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

/** What apps/api asks RepFlow for (docs/repflow.md, Scopes). */
const SCOPES = [
  "clients:sign_in",
  "clients:read",
  "clients:write",
  "links:write",
  "messages:write",
  "bookings:read",
  "packages:read",
  "packages:write",
  "purchases:write",
  "staff:read",
];
const LOCAL_URL = "http://localhost:8811";
const POLL_MS = 5000;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const paths = {
  env: resolve(root, "apps/api/.env"),
  envExample: resolve(root, "apps/api/.env.example"),
  brand: resolve(root, "brand.config.json"),
  // The open request with its claim token, so it is not in git.
  request: resolve(root, ".repflow-connection.json"),
};

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const text = { type: "string" };
const flag = { type: "boolean", default: false };
let values;
try {
  ({ values } = parseArgs({
    options: { url: text, "web-url": text, "contact-name": text, "contact-email": text, note: text, "no-wait": flag, new: flag, help: { ...flag, short: "h" } },
  }));
} catch (error) {
  fail(`${error.message}\n\n${USAGE}`);
}
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
const option = (name) => values[name]?.trim() || undefined;

/** An http(s) origin; plain http only on this machine, since keys come back over it. */
function origin(value, name) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail(`${name} must be a URL, e.g. https://api.example.com`);
  }
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !local) fail(`${name} must be https`);
  return url.origin;
}

const envValue = (key) => (existsSync(paths.env) ? readFileSync(paths.env, "utf8").match(new RegExp(`^${key}=(.+)$`, "m"))?.[1].trim() : undefined);

async function post(url, path, body) {
  let res;
  try {
    res = await fetch(`${url}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  } catch {
    return { status: 0, data: {} };
  }
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

const manualSteps = (url) => `${url} does not take connection requests. Connect the app by hand:

  1. In the RepFlow dashboard, open the location's connected apps and add one with these scopes:
     ${SCOPES.join(", ")}
     Set its landing page to <your web app>/link.
  2. Create a server key for it (rfk_...), and ask a RepFlow admin for a lead webhook key (rfl_...).
  3. Set REPFLOW_URL, REPFLOW_LOCATION, REPFLOW_APP_KEY and REPFLOW_LEAD_KEY in apps/api/.env.`;

async function sendRequest(url) {
  const { name } = JSON.parse(readFileSync(paths.brand, "utf8"));
  const rl = process.stdin.isTTY ? createInterface({ input: process.stdin, output: process.stdout }) : null;
  const ask = async (key, label) => option(key) ?? ((rl && (await rl.question(`${label}: `)).trim()) || fail(`--${key} is required.`));
  const contact_name = await ask("contact-name", "Your name");
  const contact_email = await ask("contact-email", "Your email, for the RepFlow admin");
  rl?.close();

  const web = option("web-url") && origin(option("web-url"), "--web-url");
  // RepFlow only takes https landing pages.
  const landing_url = web?.startsWith("https:") ? `${web}/link` : null;
  const { status, data } = await post(url, "/api/public/app-connections", { app_name: name, business: name, contact_name, contact_email, note: option("note") ?? null, scopes: SCOPES, landing_url });
  if (status === 0) fail(`Could not reach ${url}.`);
  if (status === 404 || status === 405) fail(manualSteps(url));
  if (status === 429) fail("Too many requests. Try again in a few minutes.");
  if (status !== 201) {
    const details = Array.isArray(data.detail) ? data.detail.map((d) => `${d.loc?.slice(1).join(".")}: ${d.msg}`).join("\n") : data.detail;
    fail(`RepFlow refused the request (${status}).${details ? `\n${details}` : ""}`);
  }
  const request = { url, id: data.id, code: data.code, claimToken: data.claim_token };
  writeFileSync(paths.request, `${JSON.stringify(request, null, 2)}\n`, { mode: 0o600 });
  if (!landing_url) console.log("Without an https --web-url, personal links have no page to open. Add it to the app in RepFlow once the web app is deployed.");
  return request;
}

function saveEnv(entries) {
  if (!existsSync(paths.env)) copyFileSync(paths.envExample, paths.env);
  let env = readFileSync(paths.env, "utf8");
  for (const [key, value] of Object.entries(entries)) {
    const line = new RegExp(`^#?[ \\t]*${key}=.*$`, "m");
    env = line.test(env) ? env.replace(line, () => `${key}=${value}`) : `${env.trimEnd()}\n${key}=${value}\n`;
  }
  writeFileSync(paths.env, env);
  chmodSync(paths.env, 0o600);
}

let request = !values.new && existsSync(paths.request) ? JSON.parse(readFileSync(paths.request, "utf8")) : null;
if (request && option("url") && origin(option("url"), "--url") !== request.url) fail(`A request to ${request.url} is open. Pass --new to drop it.`);
request ??= await sendRequest(origin(option("url") ?? envValue("REPFLOW_URL") ?? LOCAL_URL, "--url"));

console.log(`\nConnection code: ${request.code}\nGive it to a RepFlow admin, who approves the request on the dashboard's admin Access page.`);
if (request.url === LOCAL_URL) console.log(`With the mock, approve it at ${LOCAL_URL}/dev/app-connections.`);
if (!values["no-wait"]) console.log("Waiting for approval. You can stop this and run it again later.");

for (;;) {
  const { status, data } = await post(request.url, `/api/public/app-connections/${request.id}/claim`, { claim_token: request.claimToken });
  // Anything but an answer or an unknown request is worth another try.
  const state = status === 200 ? data.status : status === 404 ? "unknown" : "pending";
  if (state === "approved") {
    saveEnv({ REPFLOW_URL: request.url, REPFLOW_LOCATION: data.location.slug ?? data.location.id, REPFLOW_APP_KEY: data.app_key, REPFLOW_LEAD_KEY: data.lead_key });
    rmSync(paths.request);
    console.log(`\nConnected to ${data.location.name}. apps/api/.env has the keys; restart the API to use them.
For a deployed API, set the same four REPFLOW_ variables on its host.`);
    break;
  }
  if (state !== "pending") {
    rmSync(paths.request);
    const reasons = {
      declined: "A RepFlow admin declined the request.",
      expired: "The request expired.",
      claimed: "The keys were already collected. If they are lost, create new ones on the app in the RepFlow dashboard.",
      unknown: "RepFlow does not know this request.",
    };
    fail(`\n${reasons[state] ?? `The request is ${state}.`} Run the command again to send a new one.`);
  }
  if (values["no-wait"]) {
    console.log("Not approved yet.");
    break;
  }
  await new Promise((done) => setTimeout(done, POLL_MS));
}
