#!/usr/bin/env node
// Connects the marketing site to the API on Vercel: one shared LEAD_INTAKE_SECRET on both projects, and the
// site's API_URL. Uses the Vercel CLI login (or VERCEL_TOKEN) and never prints the secret.
//
//   npm run connect -- --scope <vercel team slug> [--api-url https://api.example.com]
//                      [--api-project <name>] [--site-project <name>] [--dry-run]
//
// Project names default to <slug>-api and <slug>, where <slug> is the root package name.
// Vercel applies new values on the next deploy of each project. Local development needs nothing: the API and the
// site share a built-in development secret.

import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const usage = `Usage: npm run connect -- --scope <team> [--api-url <https url>] [--api-project <name>] [--site-project <name>] [--dry-run]`;

let values;
try {
  ({ values } = parseArgs({
    options: {
      scope: { type: "string" },
      "api-url": { type: "string" },
      "api-project": { type: "string" },
      "site-project": { type: "string" },
      "dry-run": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  }));
} catch (err) {
  fail(`${err.message}\n${usage}`);
}
if (values.help) {
  console.log(usage);
  process.exit(0);
}

const slug = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).name;
const apiProject = values["api-project"] ?? `${slug}-api`;
const siteProject = values["site-project"] ?? slug;
const apiUrl = values["api-url"]?.replace(/\/+$/, "");
if (apiUrl && !/^https:\/\/[^/]+$/.test(apiUrl)) fail("--api-url must be an https origin, e.g. https://api.example.com");
if (!values.scope) fail(`Missing --scope (your Vercel team slug, see \`vercel teams ls\`).\n${usage}`);

const secret = randomBytes(24).toString("hex");
const siteVars = { LEAD_INTAKE_SECRET: secret, ...(apiUrl && { API_URL: apiUrl }) };
const apiVars = { LEAD_INTAKE_SECRET: secret };

if (values["dry-run"]) {
  console.log(`[dry run] Would set on ${values.scope}/${apiProject}: ${Object.keys(apiVars).join(", ")}`);
  console.log(`[dry run] Would set on ${values.scope}/${siteProject}: ${Object.keys(siteVars).join(", ")}`);
  process.exit(0);
}

const token = process.env.VERCEL_TOKEN ?? cliToken() ?? fail("No Vercel login found. Run `vercel login` or set VERCEL_TOKEN.");
const teamId = await teamIdFor(values.scope);
await setVars(apiProject, apiVars);
await setVars(siteProject, siteVars);

console.log(`\nConnected ${siteProject} to ${apiProject}. Redeploy both (push to main, or \`vercel redeploy\`) to apply.`);

async function setVars(project, vars) {
  for (const [key, value] of Object.entries(vars)) {
    const secretValue = key === "LEAD_INTAKE_SECRET";
    await vercel(`/v10/projects/${encodeURIComponent(project)}/env?upsert=true`, {
      method: "POST",
      body: { key, value, type: secretValue ? "encrypted" : "plain", target: ["production", "preview"] },
    });
    console.log(`set ${project} ${key}`);
  }
}

async function vercel(path, { method = "GET", body } = {}) {
  const url = new URL(`https://api.vercel.com${path}`);
  if (teamId) url.searchParams.set("teamId", teamId);
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) fail(`Vercel ${method} ${path.split("?")[0]}: ${data.error?.message ?? res.status}`);
  return data;
}

async function teamIdFor(scope) {
  const res = await fetch(`https://api.vercel.com/v2/teams?slug=${encodeURIComponent(scope)}`, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id) fail(`Vercel team "${scope}" not found for this login.`);
  return data.id;
}

/** The token the Vercel CLI stored at `vercel login` (macOS, Linux and Windows locations). */
function cliToken() {
  const candidates = [
    join(homedir(), "Library/Application Support/com.vercel.cli/auth.json"),
    join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), "com.vercel.cli/auth.json"),
    join(process.env.APPDATA ?? "", "com.vercel.cli/Data/auth.json"),
  ];
  for (const file of candidates) {
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")).token;
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
