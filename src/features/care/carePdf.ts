import { pagesToPdf } from '../reports/reportPdf';

/**
 * A simple A4 table report (glucose log, medicine report) drawn on a canvas with the browser's text engine, so
 * every launch language renders, then saved as PDF with the same helper as the progress reports.
 */
export interface TableReport {
  title: string;
  lines: string[];
  header: string[];
  rows: string[][];
  footer: string;
  rtl: boolean;
}

const W = 1240;
const H = 1754;
const M = 80;

export async function tableReportPdf(r: TableReport): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue('--brand-dark').trim() || 'black';
  const font = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const pages: HTMLCanvasElement[] = [];
  let ctx!: CanvasRenderingContext2D;
  let y = 0;
  const cols = r.header.length;
  const colW = (W - 2 * M) / cols;
  const x = (i: number) => (r.rtl ? W - M - i * colW : M + i * colW);
  const newPage = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    ctx = c.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ink;
    ctx.direction = r.rtl ? 'rtl' : 'ltr';
    ctx.textAlign = r.rtl ? 'right' : 'left';
    pages.push(c);
    y = M;
  };
  const fit = (s: string, w: number) => {
    let t = s;
    while (t.length > 1 && ctx.measureText(t).width > w) t = t.slice(0, -2);
    return t === s ? s : `${t}…`;
  };
  newPage();
  ctx.font = `700 44px ${font}`;
  ctx.fillText(r.title, r.rtl ? W - M : M, y + 44);
  y += 80;
  ctx.font = `400 26px ${font}`;
  for (const l of r.lines) {
    ctx.fillText(fit(l, W - 2 * M), r.rtl ? W - M : M, y + 26);
    y += 40;
  }
  y += 20;
  const head = () => {
    ctx.font = `700 24px ${font}`;
    r.header.forEach((h, i) => ctx.fillText(fit(h, colW - 12), x(i), y + 24));
    y += 44;
    ctx.font = `400 24px ${font}`;
  };
  head();
  for (const row of r.rows) {
    if (y > H - M - 80) {
      newPage();
      head();
    }
    row.forEach((cell, i) => ctx.fillText(fit(cell, colW - 12), x(i), y + 24));
    y += 38;
  }
  for (const c of pages) {
    const p = c.getContext('2d')!;
    p.font = `400 20px ${font}`;
    p.fillStyle = ink;
    p.textAlign = r.rtl ? 'right' : 'left';
    p.fillText(fit(r.footer, W - 2 * M), r.rtl ? W - M : M, H - M / 2);
  }
  return pagesToPdf(pages);
}
