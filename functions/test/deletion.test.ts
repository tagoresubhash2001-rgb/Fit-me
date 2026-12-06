import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DELETED_USER_DOCS, DELETED_USER_QUERIES, KEPT_AFTER_DELETE } from '../src/account/deleteAccount';

/** Every .ts file under functions/src. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
  });
}

describe('account deletion covers every per-user server record', () => {
  const src = files(join(__dirname, '..', 'src'))
    .filter((f) => !f.includes(`${join('src', 'scripts')}`))
    .map((f) => readFileSync(f, 'utf8'))
    .join('\n');

  it('every top-level document keyed by a uid is deleted or kept on purpose', () => {
    const keyed = new Set([...src.matchAll(/doc\(`([A-Za-z_]+)\/\$\{(?:uid|u\.uid|user\.uid|req\.auth\.uid)\}`\)/g)].map((m) => m[1]));
    const covered = new Set<string>(['users', 'billing', 'staff', ...DELETED_USER_DOCS, ...KEPT_AFTER_DELETE]);
    const missing = [...keyed].filter((c) => !covered.has(c));
    expect(keyed.size).toBeGreaterThan(5);
    expect(missing).toEqual([]);
  });

  it('collections that store a uid field are deleted or kept on purpose', () => {
    const withUid = new Set([...src.matchAll(/collection\('([A-Za-z_]+)'\)\.add\(\{\s*uid\b/g)].map((m) => m[1]));
    const covered = new Set<string>([...DELETED_USER_QUERIES.map(([c]) => c), ...KEPT_AFTER_DELETE]);
    expect([...withUid].filter((c) => !covered.has(c))).toEqual([]);
    expect(withUid.size).toBeGreaterThan(0);
  });

  it('the kept list holds only payment, anti-abuse and audit records', () => {
    expect([...KEPT_AFTER_DELETE].sort()).toEqual(['adminLogs', 'billingOrders', 'careAccessLogs', 'couponRedemptions', 'payments', 'trialRegistry']);
  });
});
