/* Canvas renderer: draws one card at 300 dpi (744 x 1039), scaled by `s`.
 * Every coordinate here was measured from the real Pax Pamir 2e court cards. */
import { A, META, getImg, sp } from './assets';
import { ART, H, W, actionCount, actionSprite, hasAbility, maxActions, type Card, type Impact } from './model';

const INK = '#231f20';
type Ctx = CanvasRenderingContext2D;

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function wrapLines(c: Ctx, text: string, widthAt: (line: number) => number): string[] {
  const out: string[] = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${w}` : w;
      if (line && c.measureText(t).width > widthAt(out.length)) {
        out.push(line);
        line = w;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

function at(c: Ctx, im: HTMLImageElement | null, cx: number, cy: number, k = 1) {
  if (!im) return;
  const w = im.width * k, h = im.height * k;
  c.drawImage(im, cx - w / 2, cy - h / 2, w, h);
}

function place(c: Ctx, im: HTMLImageElement | null, name: string) {
  if (!im || !META[name]) return;
  const [x, y] = META[name];
  c.drawImage(im, x, y);
}

/** Right-aligned letter-spaced text ending at x. */
function spaced(c: Ctx, text: string, x: number, y: number, gap: number) {
  let w = 0;
  const ch = [...text];
  ch.forEach((t, i) => (w += c.measureText(t).width + (i < ch.length - 1 ? gap : 0)));
  let px = x - w;
  c.textAlign = 'left';
  for (const t of ch) {
    c.fillText(t, px, y);
    px += c.measureText(t).width + gap;
  }
}

const LOOK_FILTER: Record<Card['look'], string> = {
  engraving: 'grayscale(1) sepia(.18) contrast(1.15) brightness(1.03)',
  painted: 'sepia(.35) saturate(1.1) contrast(1.05)',
  natural: 'none',
};

export interface DrawOptions {
  /** Clip to rounded corners (default true). */
  round?: boolean;
  /** Show "Upload a photo" when there is no portrait (default true). */
  hint?: boolean;
}

export async function draw(cv: HTMLCanvasElement, card: Card, s: number, opt: DrawOptions = {}): Promise<void> {
  const c = cv.getContext('2d')!;
  const fac = card.patriot, su = card.suit;
  const impName = (t: Impact) => (t.startsWith('fav-') ? `fav_${t.slice(4)}` : (t === 'army' || t === 'road') && fac ? `${t}_${fac}` : t);
  const hasAb = hasAbility(card), acts = card.actions.slice(0, maxActions(card));
  const [parch, art, photo, band, bottom, badge, star, region, frame, ...rest] = await Promise.all([
    getImg(`${A}parchment.jpg`), getImg(`${A}art_${card.region}_${su}.jpg`), getImg(card.photo),
    sp(`band_${fac || 'plain'}`), sp(`bottom_${card.prize || 'none'}`), sp(`badge_${su}`), sp(`star_${su}`), sp(`region_${card.region}`), sp('frame'),
    ...card.impacts.slice(0, 4).map((t) => sp(impName(t))), ...acts.map((a) => sp(actionSprite(a, actionCount(card, a), su))),
  ]);
  const impI = rest.slice(0, Math.min(4, card.impacts.length)), actI = rest.slice(impI.length);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cv.width, cv.height);
  c.setTransform(s, 0, 0, s, 0, 0);
  c.save();
  if (opt.round !== false) {
    rr(c, 0, 0, W, H, 36);
    c.clip();
  }
  if (parch) c.drawImage(parch, 0, 0, W, H);
  else {
    c.fillStyle = '#f3ead0';
    c.fillRect(0, 0, W, H);
  }
  if (art) c.drawImage(art, 0, 0);

  /* portrait */
  if (photo) {
    const off = document.createElement('canvas');
    off.width = Math.ceil(W * s);
    off.height = Math.ceil(ART * s);
    const o = off.getContext('2d')!;
    const k = Math.max(W / photo.width, ART / photo.height) * (card.zoom / 100);
    const dw = photo.width * k, dh = photo.height * k;
    const dx = (W - dw) / 2 + (card.px / 100) * W, dy = (ART - dh) / 2 + (card.py / 100) * ART;
    o.filter = LOOK_FILTER[card.look] || 'none';
    o.drawImage(photo, dx * s, dy * s, dw * s, dh * s);
    o.filter = 'none';
    if (card.blend > 0) {
      o.globalCompositeOperation = 'destination-out';
      const g = o.createLinearGradient(0, 0, 0, ART * s * 0.75 * card.blend / 100 + 1);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = g;
      o.fillRect(0, 0, off.width, off.height);
    }
    c.drawImage(off, 0, 0, W, ART);
  } else if (opt.hint !== false) {
    c.fillStyle = 'rgba(35,31,32,.55)';
    c.font = 'italic 30px "Baskervville",serif';
    c.textAlign = 'center';
    c.fillText('Upload a photo', W / 2, ART - 40);
  }
  place(c, band, `band_${fac || 'plain'}`);
  place(c, bottom, `bottom_${card.prize || 'none'}`);

  /* suit, stars, region */
  place(c, badge, `badge_${su}`);
  const n = Math.max(1, Math.min(3, card.rank | 0)) as 1 | 2 | 3;
  const pos = {
    1: [[112, 221, 1]],
    2: [[78, 214, 1], [146, 214, 1]],
    3: [[66, 205, 0.9], [160, 207, 0.9], [112, 222, 0.9]],
  }[n];
  for (const [x, y, k] of pos) at(c, star, x, y, k);
  place(c, region, `region_${card.region}`);
  c.fillStyle = INK;
  c.font = '700 48px "Baskervville",serif';
  spaced(c, card.region.toUpperCase(), 612, 82, 5);

  /* impacts */
  let iy = 117;
  impI.forEach((im) => {
    if (!im) return;
    c.drawImage(im, 660 - im.width / 2, iy);
    iy += im.height + 9;
  });

  /* actions + ability */
  c.font = 'italic 28.5px "Baskervville",serif';
  const fl0 = wrapLines(c, card.flavor || '', () => 702 - 36);
  const centered = !hasAb && acts.length > 0 && (acts.length === 3 || 640 + 28.5 * 0.75 + (fl0.length - 1) * 28.5 * 1.12 <= 748);
  const cx: number[] = hasAb
    ? [595]
    : centered
      ? ({ 1: [372], 2: [277.5, 466.5], 3: [182.5, 371.5, 560.5] } as Record<number, number[]>)[acts.length]
      : ({ 1: [614.5], 2: [425.5, 614.5] } as Record<number, number[]>)[acts.length] || [];
  actI.forEach((im, i) => {
    if (im) c.drawImage(im, Math.round(cx[i] - 94), 752);
  });
  let fBot = 0;
  if (hasAb && frame) {
    const r = acts.length ? cx[0] - 94 - 6 : 696, l = 48, w = r - l, cap = 70;
    if (w >= frame.width - 12) c.drawImage(frame, l, 768);
    else {
      c.drawImage(frame, 0, 0, cap, frame.height, l, 768, cap, frame.height);
      c.drawImage(frame, cap, 0, frame.width - 2 * cap, frame.height, l + cap, 768, w - 2 * cap, frame.height);
      c.drawImage(frame, frame.width - cap, 0, cap, frame.height, l + w - cap, 768, cap, frame.height);
    }
    const tw = w - 60;
    c.textAlign = 'center';
    c.fillStyle = INK;
    let fs = 29, lines: string[] = [];
    for (; fs >= 20; fs--) {
      c.font = `400 ${fs}px "Baskervville",serif`;
      lines = wrapLines(c, card.abX || '', () => tw);
      c.font = `700 ${fs}px "Baskervville",serif`;
      if ((lines.length + (card.abT ? 1 : 0)) * fs * 1.14 <= 128 && c.measureText(card.abT || '').width <= tw) break;
    }
    const lh = fs * 1.14, tot = (lines.length + (card.abT ? 1 : 0)) * lh, mid = l + w / 2;
    let y = 851 - tot / 2 + lh * 0.78;
    if (card.abT) {
      c.font = `700 ${fs}px "Baskervville",serif`;
      c.fillText(card.abT, mid, y);
      y += lh;
    }
    c.font = `400 ${fs}px "Baskervville",serif`;
    lines.forEach((t) => {
      c.fillText(t, mid, y);
      y += lh;
    });
    fBot = 760;
  }

  /* name */
  c.fillStyle = INK;
  c.textAlign = 'left';
  let ns = 50;
  do {
    c.font = `400 ${ns}px "Baskervville",serif`;
    ns--;
  } while (c.measureText(card.name || '').width > (fac ? 560 : 660) && ns > 28);
  c.fillText(card.name || '', 38, 595);

  /* flavor */
  const actL = acts.length ? cx[0] - 94 + 8 : W;
  let fs = 28.5, lines: string[] = [], lh = 0;
  for (; fs >= 17; fs -= 0.5) {
    c.font = `italic ${fs}px "Baskervville",serif`;
    lh = fs * 1.12;
    const base = 640 + fs * 0.75;
    lines = wrapLines(c, card.flavor || '', (i) => {
      const y = base + i * lh;
      return !hasAb && !centered && acts.length && y > 752 ? actL - 12 - 36 : 702 - 36;
    });
    const last = base + (lines.length - 1) * lh;
    if (last <= (hasAb ? fBot : centered ? 748 : 938)) break;
  }
  const base = 640 + fs * 0.75;
  c.fillStyle = INK;
  lines.forEach((t, i) => c.fillText(t, 36, base + i * lh));
  if (card.num) {
    c.font = '400 21px "Libre Baskerville","Baskervville",serif';
    c.textAlign = 'right';
    c.fillText(card.num, 706, 1001);
  }
  c.restore();
}

/** A full-resolution (300 dpi) canvas of one card, for export. */
export async function cardCanvas(d: Card, round: boolean): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  await draw(c, d, 1, { round, hint: false });
  return c;
}
