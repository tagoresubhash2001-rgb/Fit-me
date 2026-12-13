import type { Report, SeriesPoint } from '../../domain/report';

/**
 * Draws a report as A4 pages on a canvas, then puts the page images in a PDF (jsPDF, loaded only when a report is
 * made). Drawing with the browser's own text engine renders every launch language (Telugu, Hindi, Tamil, Arabic)
 * with the app's fonts; a PDF font table would not. Colours follow the light theme tokens in src/index.css.
 */
export interface ReportText {
  t: (key: string, o?: Record<string, unknown>) => string;
  lang: string;
  rtl: boolean;
  name: string;
  n: (v: number, digits?: number) => string;
  wt: (kg: number) => string;
  vol: (ml: number) => string;
  date: (iso: string) => string;
  label: (p: SeriesPoint) => string;
}

const W = 1240;
const H = 1754;
const M = 80;
/** Colours from the design tokens (src/index.css); the brand palette is the same in light and dark mode. */
function palette() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--brand-white', 'white'),
    ink: v('--brand-dark', 'black'),
    /** Secondary text: the dark brand colour at 64 % (drawn with globalAlpha). */
    muted: 'muted',
    line: v('--brand-sage', 'lightgray'),
    raised: v('--brand-cream', 'whitesmoke'),
    brand: v('--brand-green', 'green'),
    calories: v('--data-calories', 'orange'),
    water: v('--data-water', 'blue'),
    steps: v('--data-steps', 'green'),
    sleep: v('--data-sleep', 'purple'),
    heart: v('--data-heart', 'red'),
  };
}
let C = palette();
const FONT = 'Inter, "Noto Sans Telugu", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Arabic", system-ui, sans-serif';

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/favicon.svg';
  });
}

/** Fill colour; "muted" is the ink colour at 64 % so no extra colour value is needed. */
function setFill(g: CanvasRenderingContext2D, color: string) {
  g.globalAlpha = color === 'muted' ? 0.64 : 1;
  g.fillStyle = color === 'muted' ? C.ink : color;
}

function page(): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = C.bg;
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  return { c, g };
}

export async function renderReportPages(r: Report, x: ReportText): Promise<HTMLCanvasElement[]> {
  await document.fonts?.ready;
  C = palette();
  const logo = await loadLogo();
  const { t, n } = x;
  const text = (g: CanvasRenderingContext2D, s: string, px: number, y: number, o: { size?: number; weight?: number; color?: string; align?: CanvasTextAlign; max?: number } = {}) => {
    g.font = `${o.weight ?? 400} ${o.size ?? 26}px ${FONT}`;
    setFill(g, o.color ?? C.ink);
    g.direction = x.rtl ? 'rtl' : 'ltr';
    let align = o.align ?? 'left';
    let at = px;
    if (x.rtl) {
      at = W - px;
      align = align === 'left' ? 'right' : align === 'right' ? 'left' : align;
    }
    g.textAlign = align;
    g.fillText(s, at, y, o.max);
    g.globalAlpha = 1;
  };
  const wrap = (g: CanvasRenderingContext2D, s: string, px: number, y: number, width: number, size: number, color = C.muted) => {
    g.font = `400 ${size}px ${FONT}`;
    const words = s.split(' ');
    let line = '';
    let yy = y;
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (g.measureText(next).width > width && line) {
        text(g, line, px, yy, { size, color });
        line = w;
        yy += size * 1.4;
      } else line = next;
    }
    if (line) text(g, line, px, yy, { size, color });
    return yy;
  };
  const header = (g: CanvasRenderingContext2D, pageNo: number) => {
    if (logo) g.drawImage(logo, x.rtl ? W - M - 72 : M, M - 10, 72, 72);
    text(g, t('reports.pdfTitle', { kind: t(`reports.kind.${r.kind}`) }), M + 92, M + 22, { size: 36, weight: 700 });
    text(g, `${x.date(r.from)} – ${x.date(r.to)} · ${x.name}`, M + 92, M + 58, { size: 22, color: C.muted });
    g.fillStyle = C.line;
    g.fillRect(M, M + 90, W - 2 * M, 2);
    // Footer: not a medical device, page number.
    wrap(g, t('reports.disclaimer'), M, H - M + 6, W - 2 * M - 120, 18);
    text(g, String(pageNo), W - M, H - M + 6, { size: 18, color: C.muted, align: 'right' });
  };
  const noData = t('reports.noData');

  // ---------------- Page 1: summary tiles
  const p1 = page();
  header(p1.g, 1);
  const g = p1.g;
  text(g, t('reports.summary'), M, M + 150, { size: 30, weight: 700 });
  text(g, t('reports.loggedDays', { days: n(r.loggedDays), total: n(r.days) }), M, M + 190, { size: 22, color: C.muted });
  const sleepH = (min: number) => t('reports.hoursMin', { h: Math.floor(min / 60), m: Math.round(min % 60) });
  const tiles: Array<[string, string, string, string]> = [
    [t('reports.calories'), r.calories.avg !== null ? `${n(r.calories.avg)} ${t('common.kcal')}` : noData, t('reports.target', { v: `${n(r.calories.target)} ${t('common.kcal')}` }), C.calories],
    [t('reports.protein'), r.macros.proteinG !== null ? `${n(r.macros.proteinG)} g` : noData, t('reports.target', { v: `${n(r.macros.target.proteinG)} g` }), C.brand],
    [t('reports.carbsFat'), r.macros.carbsG !== null ? `${n(r.macros.carbsG)} g · ${n(r.macros.fatG ?? 0)} g` : noData, t('reports.target', { v: `${n(r.macros.target.carbsG)} g · ${n(r.macros.target.fatG)} g` }), C.calories],
    [t('reports.water'), r.water.avgMl !== null ? x.vol(r.water.avgMl) : noData, t('reports.daysOnTarget', { days: n(r.water.daysOnTarget) }), C.water],
    [t('reports.steps'), r.steps.avg !== null ? n(r.steps.avg) : noData, t('reports.total', { v: n(r.steps.total) }), C.steps],
    [t('reports.sleep'), r.sleep.avgMin !== null ? sleepH(r.sleep.avgMin) : noData, t('reports.perNight'), C.sleep],
    [t('reports.heart'), r.heart.avg !== null ? `${n(r.heart.avg)} ${t('reports.bpm')}` : noData, r.heart.resting !== null ? t('reports.resting', { v: n(r.heart.resting) }) : '', C.heart],
    [t('reports.weight'), r.weight.end !== null ? x.wt(r.weight.end) : noData, r.weight.change !== null ? t('reports.change', { v: `${r.weight.change > 0 ? '+' : ''}${x.wt(r.weight.change).replace(/^-/, '−')}` }) : '', C.brand],
    [t('reports.workouts'), n(r.workouts.count), t('reports.minutes', { v: n(r.workouts.minutes) }), C.brand],
    [t('reports.burned'), r.burned.avg !== null ? `${n(r.burned.avg)} ${t('common.kcal')}` : noData, t('reports.burnedNote'), C.calories],
    [t('reports.stress'), r.stress.avg !== null ? `${n(r.stress.avg)} / 100` : noData, r.stress.kind ? t(`provenance.${r.stress.kind}`) : '', C.heart],
    [t('reports.streak'), t('reports.days', { v: n(r.streak) }), t('reports.streakNote'), C.calories],
  ];
  const tw = (W - 2 * M - 30) / 2;
  tiles.forEach(([label, value, sub, color], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = M + col * (tw + 30);
    // Six rows of tiles fit with a slightly tighter spacing.
    const pitch = tiles.length > 10 ? 200 : 230;
    const ty = M + 230 + row * pitch;
    g.fillStyle = C.raised;
    g.beginPath();
    g.roundRect(x.rtl ? W - tx - tw : tx, ty, tw, pitch - 25, 24);
    g.fill();
    g.fillStyle = color;
    g.fillRect(x.rtl ? W - tx - 10 : tx, ty + 30, 6, 140);
    text(g, label, tx + 32, ty + 56, { size: 24, color: C.muted, max: tw - 60 });
    text(g, value, tx + 32, ty + 118, { size: 46, weight: 700, max: tw - 60 });
    if (sub) text(g, sub, tx + 32, ty + 162, { size: 22, color: C.muted, max: tw - 60 });
  });

  // ---------------- Page 2: charts
  const p2 = page();
  header(p2.g, 2);
  const g2 = p2.g;
  const chart = (title: string, s: SeriesPoint[], top: number, color: string, opts: { target?: number; line?: boolean; fmt: (v: number) => string }) => {
    const left = M + 90;
    const right = W - M;
    const h = 220;
    text(g2, title, M, top, { size: 26, weight: 700 });
    const vals = s.map((p) => p.value).filter((v): v is number => v !== null);
    if (!vals.length) {
      text(g2, noData, M, top + 60, { size: 22, color: C.muted });
      return;
    }
    const lo = opts.line ? Math.min(...vals) * 0.98 : 0;
    const hi = Math.max(...vals, opts.target ?? 0) * 1.05 || 1;
    const y0 = top + 30 + h;
    const yOf = (v: number) => y0 - ((v - lo) / (hi - lo || 1)) * h;
    g2.strokeStyle = C.line;
    g2.lineWidth = 2;
    g2.beginPath();
    g2.moveTo(left, y0);
    g2.lineTo(right, y0);
    g2.stroke();
    // Axis labels left of the chart (numbers stay left-to-right in every language).
    g2.font = `400 18px ${FONT}`;
    setFill(g2, C.muted);
    g2.textAlign = 'right';
    g2.direction = 'ltr';
    g2.fillText(opts.fmt(hi), left - 12, top + 40);
    g2.fillText(opts.fmt(lo), left - 12, y0);
    g2.globalAlpha = 1;
    const step = (right - left) / s.length;
    if (opts.line) {
      g2.strokeStyle = color;
      g2.lineWidth = 4;
      g2.beginPath();
      let started = false;
      s.forEach((p, i) => {
        if (p.value === null) return;
        const px = left + step * (i + 0.5);
        if (started) g2.lineTo(px, yOf(p.value));
        else g2.moveTo(px, yOf(p.value));
        started = true;
      });
      g2.stroke();
    } else {
      g2.fillStyle = color;
      s.forEach((p, i) => {
        if (p.value === null) return;
        const bw = Math.max(2, step * 0.62);
        g2.beginPath();
        g2.roundRect(left + step * i + (step - bw) / 2, yOf(p.value), bw, y0 - yOf(p.value), Math.min(8, bw / 2));
        g2.fill();
      });
    }
    if (opts.target) {
      g2.setLineDash([10, 8]);
      g2.strokeStyle = C.ink;
      g2.lineWidth = 2;
      g2.beginPath();
      g2.moveTo(left, yOf(opts.target));
      g2.lineTo(right, yOf(opts.target));
      g2.stroke();
      g2.setLineDash([]);
    }
    // First and last labels under the axis.
    g2.font = `400 18px ${FONT}`;
    setFill(g2, C.muted);
    g2.textAlign = 'left';
    g2.fillText(x.label(s[0]), left, y0 + 28);
    g2.textAlign = 'right';
    g2.fillText(x.label(s[s.length - 1]), right, y0 + 28);
    g2.globalAlpha = 1;
  };
  chart(t('reports.calories'), r.calories.series, M + 150, C.calories, { target: r.calories.target, fmt: (v) => n(v) });
  chart(t('reports.water'), r.water.series, M + 450, C.water, { target: r.water.targetMl, fmt: (v) => x.vol(v) });
  chart(t('reports.steps'), r.steps.series, M + 750, C.steps, { target: r.steps.target, fmt: (v) => n(v) });
  chart(t('reports.sleep'), r.sleep.series, M + 1050, C.sleep, { fmt: (v) => `${n(v / 60, 1)} h` });
  chart(t('reports.weight'), r.weight.series, M + 1350, C.brand, { line: true, fmt: (v) => x.wt(v) });
  return [p1.c, p2.c];
}

/** The pages as a PDF file (A4 portrait, one image per page). */
export async function pagesToPdf(pages: HTMLCanvasElement[]): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
  pages.forEach((c, i) => {
    if (i) pdf.addPage();
    pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 210, 297);
  });
  return pdf.output('blob');
}
