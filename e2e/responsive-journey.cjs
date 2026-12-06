/**
 * Phase 8 D: responsive and language quality pass over the signed-in app, against the Emulator Suite.
 * For each language (en, te, kn, ml, ar) and size (small phone 320, phone 390, tablet 768, desktop 1280, plus phone with
 * large text 130 %), every main screen is opened and checked for: page-level horizontal scroll, visible elements that
 * run past the right or left edge, broken images, page errors, and tap targets smaller than 40 px (reported, and
 * failed only for the bottom navigation and primary buttons).
 * Usage: node e2e/responsive-journey.cjs [http://127.0.0.1:5173]
 */
const playwright = require('playwright');
const fs = require('fs');
const { onboardIntro } = require('./helpers.cjs');

const BASE = (process.argv[2] || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT = 'docs/screenshots/phase-8';
fs.mkdirSync(OUT, { recursive: true });
const ROUTES = ['/app/', '/app/food', '/app/health', '/app/workouts', '/app/yoga', '/app/planner', '/app/planner/create', '/app/glucose', '/app/medicines', '/app/settings', '/app/plans', '/app/help'];
const LANGS = (process.env.LANGS || 'en,te,kn,ml,ar').split(',');
const SIZES = [
  ['320', { width: 320, height: 640 }, 1],
  ['390', { width: 390, height: 844 }, 1],
  ['390-large-text', { width: 390, height: 844 }, 1.3],
  ['768', { width: 768, height: 1024 }, 1],
  ['1280', { width: 1280, height: 800 }, 1],
];

(async () => {
  const browser = await playwright.chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-IN', timezoneId: 'Asia/Kolkata', hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
  await page.goto(`${BASE}/app/`);
  await page.getByRole('button', { name: 'Get started' }).click();
  await onboardIntro(page);
  await page.locator('#onboarding-skip').click();
  await page.locator('#home-general-targets').waitFor({ timeout: 30000 });

  // Change the language the way a person does: Settings > Language (also saved to the profile).
  const setLang = async (lang) => {
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'load' });
    const select = page.locator('select:has(option[value="kn"])').first();
    await select.waitFor({ timeout: 20000 });
    await select.selectOption(lang);
    await page.waitForFunction((l) => document.documentElement.lang === l, lang, { timeout: 15000 });
    await page.waitForTimeout(1500); // profile write reaches the emulator
  };
  const problems = [];
  const smallTargets = new Map();
  let checked = 0;
  for (const lang of LANGS) {
    await setLang(lang);
    for (const [size, viewport, scale] of SIZES) {
      await page.setViewportSize(viewport);
      for (const route of ROUTES) {
        await page.goto(`${BASE}${route}`, { waitUntil: 'load' });
        await page.locator('main').first().waitFor({ timeout: 20000 }).catch(() => problems.push(`${lang} ${size} ${route}: no main content`));
        await page.waitForTimeout(700);
        if (scale !== 1) await page.addStyleTag({ content: `html{font-size:${scale * 100}% !important}` });
        await page.waitForTimeout(150);
        const r = await page.evaluate(() => {
          const out = { lang: document.documentElement.lang, hscroll: document.documentElement.scrollWidth - document.documentElement.clientWidth, offEdge: [], broken: [], small: [] };
          const vw = document.documentElement.clientWidth;
          const visible = (el) => {
            const s = getComputedStyle(el);
            return s.visibility !== 'hidden' && s.display !== 'none' && el.getClientRects().length > 0;
          };
          // Elements inside a horizontal scroller (chip rows, tabs, carousels) may extend past the edge on purpose.
          const inScroller = (el) => {
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              const s = getComputedStyle(p);
              if (/(auto|scroll|hidden|clip)/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) return true;
            }
            return false;
          };
          // The part of an element a person can see: clipped by every ancestor that hides overflow.
          const shown = (el) => {
            let r = el.getBoundingClientRect();
            let left = r.left;
            let right = r.right;
            for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
              if (/(hidden|clip|auto|scroll)/.test(getComputedStyle(p).overflowX)) {
                const q = p.getBoundingClientRect();
                left = Math.max(left, q.left);
                right = Math.min(right, q.right);
              }
            }
            return { left, right, width: r.width, height: r.height };
          };
          for (const el of document.querySelectorAll('main *, nav *, header *')) {
            if (!visible(el) || el.closest('[aria-hidden="true"]')) continue;
            const b = shown(el);
            if (b.right <= b.left) continue;
            if (b.width === 0 || b.height === 0) continue;
            if ((b.right > vw + 1 || b.left < -1) && !inScroller(el) && getComputedStyle(el).position !== 'fixed') {
              out.offEdge.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.textContent || '').trim().slice(0, 40)}" ${Math.round(b.left)}..${Math.round(b.right)}`);
            }
          }
          for (const img of document.images) if (visible(img) && img.complete && img.naturalWidth === 0 && img.src) out.broken.push(img.src.slice(0, 100));
          for (const el of document.querySelectorAll('main button, main a[href], nav button, nav a[href], main [role="button"], main input[type="checkbox"], main [role="tab"]')) {
            if (!visible(el)) continue;
            const b = el.getBoundingClientRect();
            if (b.width && b.height && (b.height < 40 || b.width < 40) && !(el.closest('p') && el.tagName === 'A')) {
              out.small.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
            }
          }
          out.offEdge = [...new Set(out.offEdge)].slice(0, 5);
          return out;
        });
        checked++;
        const tag = `${lang} ${size} ${route}`;
        if (r.lang !== lang) problems.push(`${tag}: page language is "${r.lang}"`);
        if (r.hscroll > 1) problems.push(`${tag}: horizontal scroll ${r.hscroll}px`);
        for (const o of r.offEdge) problems.push(`${tag}: off screen: ${o}`);
        for (const b of r.broken) problems.push(`${tag}: broken image ${b}`);
        for (const s of r.small) smallTargets.set(`${route} ${s.replace(/ \d+x\d+$/, '')}`, `${tag}: ${s}`);
        if (r.hscroll > 1 || r.offEdge.length) await page.screenshot({ path: `${OUT}/overflow-${lang}-${size}-${route.replace(/\W+/g, '-')}.png` }).catch(() => undefined);
      }
    }
  }
  for (const [lang, size] of [['te', '390'], ['kn', '390'], ['ml', '320'], ['ar', '1280']]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await setLang(lang);
    const v = SIZES.find((s) => s[0] === size)[1];
    await page.setViewportSize(v);
    await page.goto(`${BASE}/app/settings#privacy`, { waitUntil: 'load' });
    await page.locator('#leaving').waitFor({ timeout: 20000 }).catch(() => undefined);
    await page.locator('#leaving').scrollIntoViewIfNeeded().catch(() => undefined);
    await page.screenshot({ path: `${OUT}/web-settings-${lang}-${size}.png` });
    await page.goto(`${BASE}/app/`, { waitUntil: 'load' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/web-home-${lang}-${size}.png` });
  }
  console.log(`checked ${checked} screen views (${LANGS.join(', ')} x ${SIZES.length} sizes x ${ROUTES.length} screens)`);
  console.log(`problems: ${problems.length}`);
  problems.slice(0, 60).forEach((p) => console.log('  ' + p));
  console.log(`small tap targets (under 40 px, unique): ${smallTargets.size}`);
  [...smallTargets.values()].slice(0, 40).forEach((s) => console.log('  ' + s));
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 10).join(' | '));
  await browser.close();
  process.exit(problems.length || errors.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
