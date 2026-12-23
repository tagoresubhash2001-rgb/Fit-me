/**
 * Release gate: the website home page (/) and the web app sign-in screen (/app/) must render in a real browser
 * with no page errors and no CSP violations, and the service worker must register. Used before and after every Hosting deploy.
 * Usage: node e2e/render-check.cjs <url>
 */
const { chromium } = require('playwright');

const url = process.argv[2];
async function check() {
  const browser = await chromium.launch();
  const problems = [];
  for (const [name, viewport] of [
    ['phone', { width: 390, height: 844 }],
    ['tablet', { width: 1180, height: 820 }],
    ['desktop', { width: 1920, height: 1080 }],
  ]) {
    const page = await browser.newPage({ viewport });
    page.on('pageerror', (e) => problems.push(`${name}: page error: ${e.message}`));
    page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && problems.push(`${name}: ${m.text().slice(0, 200)}`));
    const base = url.replace(/\/$/, '');
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page
      .locator('main h1')
      .first()
      .waitFor({ timeout: 30000 })
      .catch(() => problems.push(`${name}: website home did not render`));
    if ((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) > 1) problems.push(`${name}: horizontal scroll on /`);
    await page.goto(`${base}/app/`, { waitUntil: 'load' });
    // A new device sees the language screen first; either screen proves the app rendered.
    await page
      .locator('#language-continue')
      .or(page.getByRole('button', { name: 'Continue with email' }))
      .first()
      .waitFor({ timeout: 30000 })
      .catch(() => problems.push(`${name}: sign-in screen did not render`));
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    if (sw > cw + 1) problems.push(`${name}: horizontal scroll`);
    if (name === 'desktop') {
      const reg = await page.evaluate(async () => {
        if (!('serviceWorker' in navigator)) return 'unsupported';
        const r = await Promise.race([navigator.serviceWorker.ready, new Promise((res) => setTimeout(() => res(null), 60000))]);
        return r ? 'ready' : 'none';
      });
      if (reg !== 'ready' && !url.startsWith('http://localhost') && !url.startsWith('http://127.0.0.1')) problems.push(`service worker: ${reg}`);
      console.log('service worker:', reg);
    }
    await page.close();
  }
  await browser.close();
  return problems;
}

(async () => {
  let problems = await check();
  // Right after a Hosting release the CDN can briefly serve a page whose new files are not everywhere yet
  // ("Failed to fetch dynamically imported module"). A live URL gets one more try after 30 s before failing.
  const live = !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url);
  if (problems.length && live) {
    console.warn(`Render check: first try found problems, trying again in 30 s:\n${problems.join('\n')}`);
    await new Promise((r) => setTimeout(r, 30000));
    problems = await check();
  }
  if (problems.length) {
    console.error(`RENDER CHECK FAILED for ${url}:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log(`Render check OK: ${url}`);
})();
