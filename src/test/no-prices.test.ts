import { describe, expect, it } from 'vitest';

/**
 * Owner decision (29 Nov 2026): the phone app never shows a price, currency amount or price comparison; plans are
 * bought only on the website. This scan fails the build if a price appears in the app's translations or in the
 * screens the native app uses. The website (src/features/website), the admin area and the browser-only account
 * panel of the Plans screen are the only places allowed to show money.
 */
const locales = import.meta.glob<string>('../locales/{en,hi,te,ta,es,pt,fr,de,ar,id}.json', { eager: true, query: '?raw', import: 'default' });
const screens = import.meta.glob<string>(['../features/**/*.tsx', '../app/**/*.tsx', '!../features/website/**', '!../features/admin/**'], { eager: true, query: '?raw', import: 'default' });

const MONEY = [/[₹$€£]\s?\d/, /\d\s?[₹€£]/, /\bINR\b/, /\bUSD\b/, /\bEUR\b/, /\bGBP\b/, /\brs\.?\s?\d/i, /\d+\s*(per|\/|a)\s*month/i];

describe('no prices in the phone app', () => {
  it('translations have no prices or currency amounts', () => {
    const bad: string[] = [];
    for (const [file, raw] of Object.entries(locales)) {
      const walk = (x: unknown, path: string) => {
        if (typeof x === 'string') {
          for (const re of MONEY) if (re.test(x)) bad.push(`${file} ${path}: ${x}`);
        } else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, path ? `${path}.${k}` : k);
      };
      walk(JSON.parse(raw), '');
    }
    expect(bad).toEqual([]);
  });
  it('app screens do not format prices (except the browser-only account panel)', () => {
    const bad: string[] = [];
    for (const [file, src] of Object.entries(screens)) {
      const code = file.endsWith('plans/PlansScreen.tsx') ? src.slice(0, src.indexOf('function AccountPanel')) : src;
      if (/formatPrice\(|style:\s*'currency'|\bquote\(/.test(code)) bad.push(file);
      for (const re of MONEY.slice(0, 2)) if (re.test(code)) bad.push(`${file}: ${re}`);
    }
    expect(bad).toEqual([]);
  });
  it('the account panel with amounts is shown only in a browser', async () => {
    const src = Object.entries(screens).find(([f]) => f.endsWith('plans/PlansScreen.tsx'))![1];
    expect(src).toMatch(/\{web && <AccountPanel/);
  });
});
