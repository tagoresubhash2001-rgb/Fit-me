// Renders the app icons and the social preview image from public/favicon.svg with the bundled Chromium.
// Usage: node scripts/build-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

// Playwright is pre-installed globally in CI images and dev machines; resolve it like the e2e scripts do.
const { chromium } = createRequire(import.meta.url)('playwright');

const svg = readFileSync('public/favicon.svg', 'utf8');
const glyph = svg.replace(/<rect width="512" height="512" rx="112" fill="#1FA45B"\/>/, '');
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(html, w, h, path, transparent = false) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${transparent ? 'transparent' : '#F5F7F5'}">${html}</body></html>`);
  await page.screenshot({ path, omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
  console.log('wrote', path);
}
const sized = (s, size) => s.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);

for (const size of [192, 512]) await render(sized(svg, size), size, size, `public/icons/icon-${size}.png`, true);
// Maskable: full-bleed brand colour, the mark scaled into the 80% safe zone.
for (const size of [192, 512])
  await render(
    `<div style="width:${size}px;height:${size}px;background:#1FA45B;display:flex;align-items:center;justify-content:center">${sized(glyph.replace('viewBox="0 0 512 512"', 'viewBox="40 40 432 432"'), Math.round(size * 0.8))}</div>`,
    size,
    size,
    `public/icons/maskable-${size}.png`,
  );
await render(sized(svg.replace('rx="112"', 'rx="0"'), 180), 180, 180, 'public/icons/apple-touch-icon.png');
await render(sized(svg, 32), 32, 32, 'public/icons/favicon-32.png', true);
await render(
  `<div style="width:1200px;height:630px;background:#F5F7F5;display:flex;align-items:center;gap:56px;padding:0 96px;box-sizing:border-box;font-family:Inter,system-ui,sans-serif">
     ${sized(svg, 220)}
     <div><div style="font-size:96px;font-weight:800;color:#111613;letter-spacing:-2px">FitMe</div>
     <div style="font-size:34px;color:#5B616B;margin-top:16px;line-height:1.3">FitMe – For a Healthier Life.<br/>Food, steps, sleep, water and workouts.</div></div>
   </div>`,
  1200,
  630,
  'public/og-image.png',
);
await browser.close();

// ---------------------------------------------------------------- Native app assets (Android + iOS), same logo
// Everything below is drawn from public/favicon.svg only: the green rounded square, the white F and the orange dot.
{
  const { default: sharp } = await import('sharp');
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const RES = 'android/app/src/main/res';
  const BRAND = '#1FA45B';
  const CANVAS = '#F5F7F5';
  // The mark without its square, on a transparent 512 canvas.
  const mark = (fill = null) => {
    let s = glyph.replace(/<svg [^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">');
    if (fill) s = s.replace(/fill="#[0-9A-Fa-f]{6}"/g, `fill="${fill}"`);
    return s;
  };
  // A layer: `inner` (512-unit SVG) drawn at `scale` of the canvas, centred.
  const layer = (inner, size, scale, bg = null) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ''}<svg x="${(size * (1 - scale)) / 2}" y="${(size * (1 - scale)) / 2}" width="${size * scale}" height="${size * scale}" viewBox="0 0 512 512">${inner.replace(/<svg [^>]*>|<\/svg>/g, '')}</svg></svg>`;
  const png = (svgText, out) => {
    mkdirSync(out.slice(0, out.lastIndexOf('/')), { recursive: true });
    return sharp(Buffer.from(svgText)).png().toFile(out).then(() => console.log('wrote', out));
  };
  const full = svg; // logo with its rounded square
  const round = full.replace(/<rect width="512" height="512" rx="112"/, '<rect width="512" height="512" rx="256"');
  const D = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(D)) {
    // Legacy launcher icons (pre-Android 8 launchers and some OEM launchers).
    await png(layer(full, 48 * k, 0.92), `${RES}/mipmap-${d}/ic_launcher.png`);
    await png(layer(round, 48 * k, 0.92), `${RES}/mipmap-${d}/ic_launcher_round.png`);
    // Adaptive icon layers (108 dp, visible 72 dp, safe zone 66 dp): the mark at the logo's own proportions.
    await png(layer(mark(), 108 * k, 72 / 108), `${RES}/mipmap-${d}/ic_launcher_foreground.png`);
    await png(layer(mark('#FFFFFF'), 108 * k, 72 / 108), `${RES}/mipmap-${d}/ic_launcher_monochrome.png`);
    // Notification small icon: white silhouette of the mark (24 dp).
    await png(layer(mark('#FFFFFF'), 24 * k, 1.25), `${RES}/drawable-${d}/ic_stat_fitme.png`);
    // Android 12+ splash icon (288 dp canvas, icon inside the 192 dp circle): the full logo.
    await png(layer(full, 288 * k, 0.5), `${RES}/drawable-${d}/splash_icon.png`);
  }
  // Web notification badge (Android Chrome status bar): the same white silhouette.
  await png(layer(mark('#FFFFFF'), 96, 1.25), 'public/icons/badge-96.png');
  // Pre-Android 12 splash: the logo centred on the app canvas colour, every size the project ships.
  const splashes = { 'drawable/splash.png': [480, 320] };
  for (const [d, k] of Object.entries(D)) {
    const base = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] }[d];
    splashes[`drawable-port-${d}/splash.png`] = base;
    splashes[`drawable-land-${d}/splash.png`] = [base[1], base[0]];
    void k;
  }
  for (const [file, [w, h]] of Object.entries(splashes)) {
    const s = Math.round(Math.min(w, h) * 0.28);
    const logo = await sharp(Buffer.from(layer(full, s, 1))).png().toBuffer();
    await sharp({ create: { width: w, height: h, channels: 4, background: CANVAS } })
      .composite([{ input: logo, left: Math.round((w - s) / 2), top: Math.round((h - s) / 2) }])
      .png()
      .toFile(`${RES}/${file}`);
    console.log('wrote', `${RES}/${file}`);
  }
  writeFileSync(
    `${RES}/mipmap-anydpi-v26/ic_launcher.xml`,
    `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n</adaptive-icon>\n`,
  );
  writeFileSync(
    `${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`,
    `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/ic_launcher_background"/>\n    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n</adaptive-icon>\n`,
  );
  writeFileSync(`${RES}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BRAND}</color>\n    <color name="splash_background">${CANVAS}</color>\n</resources>\n`);

  // iOS: App icon (1024, no transparency: full-bleed green, iOS rounds the corners) and the launch image.
  const IOS = 'ios/App/App/Assets.xcassets';
  await png(layer(mark(), 1024, 1, BRAND), `${IOS}/AppIcon.appiconset/AppIcon-512@2x.png`);
  const iosLogo = await sharp(Buffer.from(layer(full, 600, 1))).png().toBuffer();
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
    await sharp({ create: { width: 2732, height: 2732, channels: 4, background: CANVAS } }).composite([{ input: iosLogo, left: 1066, top: 1066 }]).png().toFile(`${IOS}/Splash.imageset/${f}`);
    console.log('wrote', `${IOS}/Splash.imageset/${f}`);
  }
}
