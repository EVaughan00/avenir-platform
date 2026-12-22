#!/usr/bin/env node
// Renames the template's placeholder identity across every app.
//
//   npm run kickoff -- --name "Acme Fitness" --bundle-id com.acmefitness.app [--dry-run]
//
// Placeholders replaced (longest first):
//   com.example.templatestudio  bundle id, Android applicationId and Kotlin package
//   TemplateStudio              Xcode target/scheme names and file names
//   template-studio             slug: Firebase demo project id, npm root package name
//   Template Studio             display name
// The Kotlin source directory moves to the new package, and files and folders under apps/ named TemplateStudio are
// renamed. This script, logs and build output are left alone.

import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const { values } = parseArgs({
  options: {
    name: { type: "string" },
    "bundle-id": { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const name = values.name?.trim();
if (!name) fail('Missing --name, e.g. --name "Acme Fitness"');
// ASCII identifiers: accents are dropped ("Café Luna" -> CafeLuna, cafe-luna).
const words = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean);
const pascal = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
const slug = words.join("-").toLowerCase();
const bundleId = values["bundle-id"] ?? `com.${slug.replaceAll("-", "")}.app`;
if (!/^[a-z][a-z0-9]*(\.[a-z][a-z0-9_]*)+$/.test(bundleId)) fail(`Invalid --bundle-id "${bundleId}" (use lowercase, e.g. com.acme.app)`);
if (!/^[A-Za-z]/.test(pascal)) fail("--name must start with a letter");

const replacements = [
  ["com.example.templatestudio", bundleId],
  ["com/example/templatestudio", bundleId.replaceAll(".", "/")],
  ["TemplateStudio", pascal],
  ["template-studio", slug],
  ["Template Studio", name],
];

const skipDirs = new Set([".git", "node_modules", ".next", "build", ".gradle", ".kotlin", "DerivedData", ".vercel", ".emulator-data"]);
const skipFiles = /\.(png|jpe?g|gif|webp|ico|icns|jar|keystore|ttf|otf|woff2?|pdf|mp4|zip|log)$/i;
const self = fileURLToPath(import.meta.url);
const dry = values["dry-run"];
let edited = 0;

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (skipDirs.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (!skipFiles.test(entry) && path !== self) rewrite(path);
  }
}

function rewrite(path) {
  const before = readFileSync(path, "utf8");
  let after = before;
  for (const [from, to] of replacements) after = after.replaceAll(from, to);
  if (after === before) return;
  edited++;
  console.log(`edit   ${relative(root, path)}`);
  if (!dry) writeFileSync(path, after);
}

function renamePaths(dir) {
  for (const entry of readdirSync(dir)) {
    if (skipDirs.has(entry)) continue;
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) renamePaths(path);
    if (entry.includes("TemplateStudio")) move(path, join(dir, entry.replaceAll("TemplateStudio", pascal)));
  }
}

function move(from, to) {
  console.log(`move   ${relative(root, from)} -> ${relative(root, to)}`);
  if (dry) return;
  mkdirSync(dirname(to), { recursive: true });
  renameSync(from, to);
}

function moveKotlinPackage() {
  const target = bundleId.replaceAll(".", "/");
  for (const set of ["main", "test", "androidTest"]) {
    for (const lang of ["java", "kotlin"]) {
      const base = join(root, "apps/android/app/src", set, lang);
      const from = join(base, "com/example/templatestudio");
      if (!exists(from)) continue;
      move(from, join(base, target));
      if (!dry) pruneEmpty(join(base, "com/example"), base);
    }
  }
}

function pruneEmpty(dir, stop) {
  while (dir.startsWith(stop) && dir !== stop && exists(dir) && readdirSync(dir).length === 0) {
    rmSync(dir, { recursive: true });
    dir = dirname(dir);
  }
}

function exists(path) {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

console.log(`${dry ? "[dry run] " : ""}Renaming to "${name}" (${pascal}, ${slug}, ${bundleId})\n`);
walk(root);
moveKotlinPackage();
renamePaths(join(root, "apps"));

if (!dry) {
  try {
    execFileSync("xcodegen", ["generate"], { cwd: join(root, "apps/ios"), stdio: "ignore" });
    console.log("\nRegenerated the Xcode project.");
  } catch {
    console.log("\nRun `xcodegen generate` in apps/ios to regenerate the Xcode project.");
  }
}
console.log(`\n${edited} files edited. Next: npm run business:create`);
