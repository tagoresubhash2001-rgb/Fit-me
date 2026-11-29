#!/usr/bin/env node
/**
 * Build guard: a web or Android build must carry the real Firebase web config (project fit-me1), never the
 * "demo-key" fallback that makes the app say "Sign-in is not set up for this build yet".
 *
 *   node scripts/check-firebase-env.mjs [mode]        mode = production (default) | development
 *
 * If no env file sets the values, it writes .env.<mode>.local from deploy/web-config.dev.json (public identifiers,
 * see docs/BUILD.md), then checks every VITE_FIREBASE_* value. Exit 1 (build stops) when anything is missing,
 * a placeholder, or for a different project. Emulator builds (VITE_USE_EMULATORS=true) are skipped.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mode = process.argv[2] || 'production';
const EXPECTED_PROJECT = 'fit-me1';
const KEYS = ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID'];

let env = { ...loadEnv(mode, root, 'VITE_'), ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('VITE_'))) };
if (env.VITE_USE_EMULATORS === 'true') {
  console.log(`Firebase config check: ${mode} uses the emulators, skipped.`);
  process.exit(0);
}

if (!env.VITE_FIREBASE_API_KEY) {
  const cfg = JSON.parse(readFileSync(join(root, 'deploy/web-config.dev.json'), 'utf8'));
  const file = join(root, `.env.${mode}.local`);
  if (!existsSync(file)) {
    const lines = ['VITE_USE_EMULATORS=false', ...Object.entries(cfg).filter(([k]) => k.startsWith('VITE_')).map(([k, v]) => `${k}=${v}`)];
    writeFileSync(file, `${lines.join('\n')}\n`);
    console.log(`Firebase config check: wrote .env.${mode}.local from deploy/web-config.dev.json (project ${cfg.VITE_FIREBASE_PROJECT_ID}).`);
    env = { ...loadEnv(mode, root, 'VITE_'), ...env };
  }
}

const problems = [];
for (const k of KEYS) {
  const v = (env[k] || '').trim();
  if (!v) problems.push(`${k} is missing`);
  else if (/^(demo|your|changeme|xxx|todo)/i.test(v) || v === 'demo-key') problems.push(`${k} is a placeholder ("${v}")`);
}
if (env.VITE_FIREBASE_API_KEY && !/^AIza[0-9A-Za-z_-]{35}$/.test(env.VITE_FIREBASE_API_KEY)) problems.push('VITE_FIREBASE_API_KEY does not look like a Firebase web API key');
if (env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_PROJECT_ID !== EXPECTED_PROJECT) problems.push(`VITE_FIREBASE_PROJECT_ID is "${env.VITE_FIREBASE_PROJECT_ID}", expected "${EXPECTED_PROJECT}"`);
if (env.VITE_FIREBASE_APP_ID && !/^1:\d+:web:[0-9a-f]+$/.test(env.VITE_FIREBASE_APP_ID)) problems.push('VITE_FIREBASE_APP_ID is not a web app id (1:<number>:web:<hex>)');

if (problems.length) {
  console.error(`\nFirebase config check FAILED for "${mode}" build:\n  - ${problems.join('\n  - ')}\nSee docs/BUILD.md. The build was stopped so a release without sign-in cannot ship.\n`);
  process.exit(1);
}
console.log(`Firebase config check: ${mode} build uses project ${env.VITE_FIREBASE_PROJECT_ID}.`);
