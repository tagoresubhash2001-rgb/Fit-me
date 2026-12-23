/**
 * UI element audit: signs up a test account on the emulators, opens every member screen at phone size, lists every
 * interactive element (name, size, state) and presses each one on a fresh copy of the screen to see whether anything
 * happens (navigation, dialog, DOM change or a network call). Writes docs/ui-audit.json.
 * Usage: node e2e/ui-audit.cjs [base] [--lang te] [--no-press]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { signUp, onboard, DEVICES } = require('./helpers.cjs');
const BASE = (process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'http://127.0.0.1:5173').replace(/\/$/, '');
const PRESS = !process.argv.includes('--no-press');
const ROUTES = ['', 'food', 'planner', 'planner/create', 'health/water', 'health/weight', 'health/sleep', 'health/steps', 'health/heart', 'health/progress', 'workouts', 'yoga', 'breathe', 'glucose', 'medicines', 'store', 'settings', 'plans', 'stories', 'help', 'ai'];
/** Never pressed by the robot: they end the session or the account. */
const SKIP = /sign out|log out|delete (my )?account|delete everything|delete my data|disconnect|create account|leave/i;
const ONLY = (process.argv.find((a) => a.startsWith('--routes=')) || '').slice(9);
const SEL = 'button, a[href], input, select, textarea, [role=button], [role=tab], [role=radio], [role=checkbox], [role=switch], [role=menuitem], [role=link], summary, [tabindex]:not([tabindex="-1"])';

const collect = (page) =>
  page.evaluate((sel) => {
    const vis = (e) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };
    const name = (e) => {
      const lb = e.getAttribute('aria-labelledby');
      const byId = lb && lb.split(' ').map((i) => document.getElementById(i)?.textContent ?? '').join(' ');
      const label = e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)?.textContent;
      return (e.getAttribute('aria-label') || byId || label || e.closest('label')?.textContent || e.textContent || e.getAttribute('title') || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    };
    return [...document.querySelectorAll(sel)].filter(vis).map((e, i) => {
      const r = e.getBoundingClientRect();
      // Marked so that the press goes to exactly this element, never to a neighbour.
      e.setAttribute('data-audit', String(i));
      // A small control inside a larger label or with padding from ::before still has a larger tap area; report the raw box.
      return { i, tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', type: e.getAttribute('type') || '', id: e.id || '', name: name(e), w: Math.round(r.width), h: Math.round(r.height), disabled: e.disabled === true || e.getAttribute('aria-disabled') === 'true', inMain: !!e.closest('main'), href: e.getAttribute('href') || '' };
    });
  }, SEL);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...DEVICES['pixel-7'], locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push({ url: page.url(), error: e.message.slice(0, 200) }));
  await signUp(page, BASE, `fitme-e2e-uiaudit-${Date.now()}@example.com`);
  await onboard(page);
  // In-app navigation (no page reload) through a neutral screen, so the screen under test is mounted fresh each time.
  const hop = (to) =>
    page.evaluate((path) => {
      history.pushState({}, '', path);
      dispatchEvent(new PopStateEvent('popstate', { state: {} }));
    }, to);
  let loaded = false;
  const open = async (route) => {
    const inApp = loaded && new URL(page.url()).pathname.startsWith('/app') && (await page.locator('main').count());
    let hopped = false;
    if (inApp) {
      try {
        await page.keyboard.press('Escape').catch(() => undefined);
        await hop('/app/help');
        await page.waitForTimeout(150);
        await hop(`/app/${route}`);
        hopped = true;
      } catch {
        // The last press started a page load: wait for it and open the screen with a normal load instead.
        await page.waitForLoadState('domcontentloaded').catch(() => undefined);
      }
    }
    if (!hopped) {
      await page.goto(`${BASE}/app/${route}`, { waitUntil: 'domcontentloaded' });
      loaded = true;
    }
    await page.locator('main').first().waitFor({ timeout: 30000 });
    // The screen's own code may still be loading: wait for its first heading or control, then let it settle.
    await page.locator('main h1, main h2, main button, main a[href]').first().waitFor({ timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(inApp ? 700 : 1500);
    if (await page.getByRole('dialog').count()) await page.keyboard.press('Escape').catch(() => undefined);
    // Tips and banners that cover the page are closed the way a person would.
    for (const n of ['Later', 'Not now']) if (await page.getByRole('button', { name: n, exact: true }).count()) await page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 500 }).catch(() => undefined);
  };
  const out = { base: BASE, at: new Date().toISOString(), viewport: 'Pixel 7', screens: [] };
  const save = () => fs.writeFileSync(path.join(__dirname, '..', 'docs', `ui-audit${ONLY ? '-part' : ''}.json`), JSON.stringify(out, null, 1));
  for (const route of ONLY ? ONLY.split(',').map((x) => (x === 'home' ? '' : x)) : ROUTES) {
    let els = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await open(route);
        els = await collect(page);
        break;
      } catch {
        loaded = false;
        await page.waitForTimeout(1500);
      }
    }
    const screen = { route: `/${route}`, landed: new URL(page.url()).pathname, elements: els };
    if (PRESS)
      for (const el of els) {
        // The shell (header, bottom bar, coach button) is pressed once, on Home.
        if ((!el.inMain && route !== '') || el.disabled || SKIP.test(el.name) || ['input', 'select', 'textarea'].includes(el.tag)) continue;
        try {
          await open(route);
        } catch {
          el.press = 'screen did not open again after the previous press';
          loaded = false;
          continue;
        }
        try {
          const again = await collect(page);
          const same = again[el.i] && again[el.i].name === el.name && again[el.i].tag === el.tag ? again[el.i] : again.find((x) => x.name === el.name && x.tag === el.tag && x.id === el.id);
          if (!same) { el.press = 'not found again'; continue; }
          // A call to a Cloud Function counts as an effect; the database's own background channel does not.
          let net = 0;
          const onReq = (r) => { if (/cloudfunctions|\/demo-fitmeai\/asia-south1\//.test(r.url())) net++; };
          page.on('request', onReq);
          const snap = () =>
            page.evaluate(() => ({
              url: location.href,
              text: document.body.innerText,
              states: [...document.querySelectorAll('[aria-pressed],[aria-checked],[aria-selected],[aria-expanded],details,input,select,textarea')].map((e) => `${e.getAttribute('aria-pressed')}${e.getAttribute('aria-checked')}${e.getAttribute('aria-selected')}${e.getAttribute('aria-expanded')}${e.open ?? ''}${e.value ?? ''}${e.checked ?? ''}`).join('|'),
              dialogs: document.querySelectorAll('[role=dialog],[role=menu],[role=listbox]').length,
              scroll: scrollY,
              toasts: document.querySelectorAll('[role=status],[role=alert]').length,
            }));
          // Screens with a running clock or counter change by themselves: there, digits are ignored in the comparison.
          const idle1 = await snap();
          await page.waitForTimeout(350);
          const before = await snap();
          const noisy = idle1.text !== before.text;
          const norm = (t) => (noisy ? t.replace(/\d+/g, '#') : t);
          const popup = ctx.waitForEvent('page', { timeout: 900 }).then((p) => p.close().then(() => true)).catch(() => false);
          try {
            if (SKIP.test(same.name)) throw new Error('refused: a control that ends the session');
          await page.locator(`[data-audit="${same.i}"]`).first().click({ timeout: 2500 });
          } catch (e) {
            el.press = `cannot be pressed: ${e.message.split('\n')[0].slice(0, 80)}`;
            page.off('request', onReq);
            continue;
          }
          await page.waitForTimeout(700);
          const after = await snap();
          page.off('request', onReq);
          const what = [];
          if (after.url !== before.url) what.push(`goes to ${new URL(after.url).pathname.replace('/app', '') || '/'}${new URL(after.url).hash}`);
          if (await popup) what.push('opens a new tab');
          if (after.dialogs > before.dialogs) what.push('opens a sheet or menu');
          if (norm(after.text) !== norm(before.text) || after.states !== before.states) what.push('changes the screen');
          if (after.toasts > before.toasts) what.push('shows a message');
          if (net) what.push('calls the server');
          if (Math.abs(after.scroll - before.scroll) > 40) what.push('scrolls');
          if (same.href && /^(mailto:|tel:|https?:)/.test(same.href)) what.push('external link');
          el.press = what.length ? what.join(', ') : 'NOTHING HAPPENED';
        } catch (e) {
          // The press left the app or reloaded it: that is an effect, and the next element starts from a fresh load.
          el.press = `leaves or reloads the app (${e.message.split('\n')[0].slice(0, 60)})`;
          page.removeAllListeners('request');
          loaded = false;
        }
      }
    out.screens.push(screen);
    out.pageErrors = errors;
    save();
    console.log(`/${route}: ${els.length} elements${PRESS ? `, nothing happened: ${els.filter((e) => e.press === 'NOTHING HAPPENED').length}` : ''}`);
  }
  save();
  await browser.close();
})().catch((e) => {
  console.error('UI AUDIT FAILED:', e.message.split('\n')[0]);
  process.exit(1);
});
