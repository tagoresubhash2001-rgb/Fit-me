import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * A Capacitor plugin answers every property, "then" included. Returned from an async function (or resolved through a
 * promise) it is taken for a promise and the await never ends: this froze Google sign-in, phone sign-in, sign-out
 * and Health Connect on Android until December 2026. Load a plugin and use it in place, or return it in an object.
 */
const ROOT = join(__dirname, '..');
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(p) && !/\.test\./.test(p)) out.push(p);
  }
  return out;
}

describe('Capacitor plugins are never awaited as promises', () => {
  it('no async function returns a plugin it imported', () => {
    const bad: string[] = [];
    for (const f of walk(ROOT)) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/const \{([^}]+)\} = await import\('(@capacitor[^']*|@capgo[^']*)'\);([\s\S]{0,400}?)\n\}/g)) {
        const names = m[1].split(',').map((n) => n.trim().split(':').pop()!.trim()).filter(Boolean);
        for (const n of names) if (new RegExp(`\\breturn ${n}\\s*;`).test(m[3])) bad.push(`${relative(ROOT, f)}: returns ${n}`);
      }
      if (/\.then\(\s*\(?\w+\)?\s*=>\s*\w+\.(FirebaseAuthentication|Health|LocalNotifications|FirebaseMessaging|FirebaseAppCheck|Browser|Camera|Geolocation)\s*\)/.test(src))
        bad.push(`${relative(ROOT, f)}: resolves a plugin through .then()`);
    }
    expect(bad).toEqual([]);
  });
});
