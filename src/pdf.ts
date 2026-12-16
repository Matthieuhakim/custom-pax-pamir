/* Print files: PDF sheets with cut marks (tight, or print-shop with gaps and bleed),
 * optionally with mirrored pages of card backs for duplex printing, and a zip of card PNGs. */
import { A, getImg } from './assets';
import { cardCanvas } from './draw';
import { H, W, type Card } from './model';

export type Paper = 'a4' | 'letter' | 'a3';
export type Layout = 'shop' | 'tight';

const CW = 63, CH = 88; // card size in mm
/** Bleed: extra art around each card, so a cut a little off never shows a white edge. */
export const BLEED_PX = 35; // at 300 dpi
const BLEED = (BLEED_PX / 300) * 25.4; // ≈ 3 mm
const MARGIN = 1.5; // smallest paper margin around the cut lines, in mm (lets A4 and Letter hold 3 x 3)

/**
 * A copy of the card with `b` px of bleed on every side, made by mirroring the card's own edges
 * (the usual way to add bleed to art that has none).
 */
export function withBleed(src: HTMLCanvasElement | HTMLImageElement, b = BLEED_PX): HTMLCanvasElement {
  const w = src.width, h = src.height;
  const c = document.createElement('canvas');
  c.width = w + 2 * b;
  c.height = h + 2 * b;
  const x = c.getContext('2d')!;
  // mirrored copies all around (left/right, top/bottom and the corners), then the card on top
  for (const sx of [-1, 1, 3]) {
    for (const sy of [-1, 1, 3]) {
      if (sx === 1 && sy === 1) continue;
      x.save();
      x.translate(b + (sx === 1 ? 0 : sx === -1 ? 0 : 2 * w), b + (sy === 1 ? 0 : sy === -1 ? 0 : 2 * h));
      x.scale(sx === 1 ? 1 : -1, sy === 1 ? 1 : -1);
      x.drawImage(src, 0, 0, w, h);
      x.restore();
    }
  }
  x.drawImage(src, b, b, w, h);
  return c;
}

async function backCanvas(): Promise<HTMLCanvasElement> {
  const b = await getImg(`${A}back.jpg`);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  if (b) c.getContext('2d')!.drawImage(b, 0, 0, W, H);
  return c;
}

/** Where the cards go on a page: columns, rows, the gap between cards and the top-left corner. */
export function sheetLayout(pw: number, ph: number, layout: Layout) {
  if (layout === 'tight') return { cols: 3, rows: 3, gap: 0, bleed: 0, x0: (pw - CW * 3) / 2, y0: (ph - CH * 3) / 2 };
  const gap = 2 * BLEED; // the two cards' bleeds meet in the middle of the gap
  const fit = (room: number, size: number) => Math.max(1, Math.floor((room - 2 * MARGIN + gap) / (size + gap)));
  const cols = fit(pw, CW), rows = fit(ph, CH);
  return { cols, rows, gap, bleed: BLEED, x0: (pw - cols * CW - (cols - 1) * gap) / 2, y0: (ph - rows * CH - (rows - 1) * gap) / 2 };
}

export async function buildPdf(list: Card[], paper: Paper, backs: boolean, layout: Layout = 'shop'): Promise<Blob> {
  const { jsPDF } = await import('jspdf'); // loaded only when a sheet is printed
  const pdf = new jsPDF({ unit: 'mm', format: paper });
  const pw = pdf.internal.pageSize.getWidth(), ph = pdf.internal.pageSize.getHeight();
  const L = sheetLayout(pw, ph, layout);
  const per = L.cols * L.rows;
  const img = (c: HTMLCanvasElement) => (L.bleed ? withBleed(c) : c).toDataURL('image/jpeg', 0.93);
  const at = (col: number, row: number) => [L.x0 + col * (CW + L.gap), L.y0 + row * (CH + L.gap)] as const;
  const put = (data: string, col: number, row: number, alias?: string) => {
    const [x, y] = at(col, row);
    pdf.addImage(data, 'JPEG', x - L.bleed, y - L.bleed, CW + 2 * L.bleed, CH + 2 * L.bleed, alias);
  };
  const back = backs ? img(await backCanvas()) : null;

  /* cut marks on every cut line, in the paper margin outside the cards */
  const marks = () => {
    pdf.setLineWidth(0.2);
    pdf.setDrawColor(60);
    const left = L.x0 - L.bleed, right = L.x0 + L.cols * CW + (L.cols - 1) * L.gap + L.bleed;
    const top = L.y0 - L.bleed, bottom = L.y0 + L.rows * CH + (L.rows - 1) * L.gap + L.bleed;
    const len = (room: number) => Math.min(6, Math.max(0, room - 0.5));
    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i < L.cols; i++) xs.push(at(i, 0)[0], at(i, 0)[0] + CW);
    for (let j = 0; j < L.rows; j++) ys.push(at(0, j)[1], at(0, j)[1] + CH);
    const tl = len(top), bl = len(ph - bottom), ll = len(left), rl = len(pw - right);
    for (const x of new Set(xs)) {
      if (tl > 0.5) pdf.line(x, top - tl, x, top - 0.5);
      if (bl > 0.5) pdf.line(x, bottom + 0.5, x, bottom + bl);
    }
    for (const y of new Set(ys)) {
      if (ll > 0.5) pdf.line(left - ll, y, left - 0.5, y);
      if (rl > 0.5) pdf.line(right + 0.5, y, right + rl, y);
    }
  };

  for (let p = 0; p * per < list.length; p++) {
    if (p) pdf.addPage();
    const page = list.slice(p * per, p * per + per);
    for (let k = 0; k < page.length; k++) put(img(await cardCanvas(page[k], false)), k % L.cols, Math.floor(k / L.cols));
    marks();
    if (back) {
      pdf.addPage();
      // mirrored columns so each back lands behind its front when flipped on the long edge
      for (let k = 0; k < page.length; k++) put(back, L.cols - 1 - (k % L.cols), Math.floor(k / L.cols), 'back');
      marks();
    }
  }
  return pdf.output('blob');
}

const toPng = (c: HTMLCanvasElement) =>
  new Promise<Uint8Array>((ok, bad) =>
    c.toBlob((b) => (b ? b.arrayBuffer().then((a) => ok(new Uint8Array(a)), bad) : bad(new Error('png'))), 'image/png'),
  );

/**
 * A zip of every card as a 300 dpi PNG: `cards/` at the exact card size, and `cards-with-bleed/`
 * with 3 mm of extra art all around (what online card printers ask for), plus the card back.
 */
export async function buildZip(list: Card[], name: (c: Card, i: number) => string, progress?: (done: number) => void): Promise<Blob> {
  const { zipSync } = await import('fflate');
  const files: Record<string, [Uint8Array, { level: 0 }]> = {};
  const store = (path: string, data: Uint8Array) => (files[path] = [data, { level: 0 }]); // PNGs are already compressed
  for (let i = 0; i < list.length; i++) {
    const c = await cardCanvas(list[i], false);
    const n = name(list[i], i);
    store(`cards/${n}.png`, await toPng(c));
    store(`cards-with-bleed/${n}.png`, await toPng(withBleed(c)));
    progress?.(i + 1);
  }
  const b = await backCanvas();
  store('cards/back.png', await toPng(b));
  store('cards-with-bleed/back.png', await toPng(withBleed(b)));
  store(
    'READ ME.txt',
    new TextEncoder().encode(
      [
        'Cards at 300 dpi, 63 x 88 mm.',
        '',
        `cards/              exact card size (${W} x ${H} px), square corners.`,
        `cards-with-bleed/   ${W + 2 * BLEED_PX} x ${H + 2 * BLEED_PX} px: 3 mm of extra art on every side, to be trimmed off.`,
        '                    Use these for online card printers and print shops.',
        '',
        'Rounded corners: ask for a 3 mm corner radius (die-cut, or a corner punch after cutting).',
      ].join('\r\n'),
    ),
  );
  return new Blob([zipSync(files) as BlobPart], { type: 'application/zip' });
}
