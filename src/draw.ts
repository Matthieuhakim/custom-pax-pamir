/* Canvas renderer: draws one card at 300 dpi (744 x 1039), scaled by `s`.
 * Every coordinate here was measured from the real Pax Pamir 2e court cards. */
import { A, META, getImg, sp } from './assets';
import { ART, DC_TEXT, EVENT_ART_H, EVENT_ART_TOP, H, W, actionCount, actionSprite, hasAbility, maxActions, type Card, type Impact } from './model';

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

/**
 * Draw the photo in a picture area of aw x ah: scaled to cover the area at zoom 100,
 * then moved by px / py (% of the area), turned by rot degrees and mirrored if flip.
 */
export function placePhoto(o: CanvasRenderingContext2D, img: HTMLImageElement, aw: number, ah: number, card: Card, s: number) {
  const k = Math.max(aw / img.width, ah / img.height) * (card.zoom / 100);
  const dw = img.width * k, dh = img.height * k;
  o.save();
  o.translate((aw / 2 + (card.px / 100) * aw) * s, (ah / 2 + (card.py / 100) * ah) * s);
  if (card.rot) o.rotate((card.rot * Math.PI) / 180);
  if (card.flip) o.scale(-1, 1);
  o.drawImage(img, (-dw / 2) * s, (-dh / 2) * s, dw * s, dh * s);
  o.restore();
}

export interface DrawOptions {
  /** Clip to rounded corners (default true). */
  round?: boolean;
  /** Show "Upload a photo" when there is no portrait (default true). */
  hint?: boolean;
}

export async function draw(cv: HTMLCanvasElement, card: Card, s: number, opt: DrawOptions = {}): Promise<void> {
  if (card.kind === 'event' || card.kind === 'dominance') return drawEvent(cv, card, s, opt);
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
    o.filter = LOOK_FILTER[card.look] || 'none';
    placePhoto(o, photo, W, ART, card, s);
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

/** Wrap like a typesetter: same number of lines as at maxW, but lines as even as possible. */
function balanced(c: Ctx, text: string, maxW: number): string[] {
  const n = wrapLines(c, text, () => maxW).length;
  let lo = 200, hi = maxW;
  while (hi - lo > 4) {
    const mid = (lo + hi) / 2;
    if (wrapLines(c, text, () => mid).length > n) lo = mid;
    else hi = mid;
  }
  return wrapLines(c, text, () => hi);
}

/* ---------- event and dominance check cards ----------
 * Top half "if discarded", picture band, bottom half "if purchased" / "until discarded".
 * Backgrounds, banners and their lettering are cut from the print-and-play cards;
 * text sizes and centers were measured on cards 101, 105, 109 and 111. */
async function drawEvent(cv: HTMLCanvasElement, card: Card, s: number, opt: DrawOptions): Promise<void> {
  const c = cv.getContext('2d')!;
  const k = card.kind === 'dominance' ? 'dominance' : 'event';
  const mode = k === 'dominance' ? 'purchased' : card.evMode;
  const [top, bot, art, photo, wTop, wBot, icon] = await Promise.all([
    getImg(`${A}ev_top_${k}.jpg`), getImg(`${A}ev_bot_${k}.jpg`), getImg(`${A}ev_art_${k}.jpg`), getImg(card.photo),
    sp(`ev_w_discarded_${k}`), sp(`ev_w_${mode}_${k}`), card.evIcon && k === 'event' ? sp(`fav_${card.evIcon}`) : Promise.resolve(null),
  ]);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, cv.width, cv.height);
  c.setTransform(s, 0, 0, s, 0, 0);
  c.save();
  if (opt.round !== false) {
    rr(c, 0, 0, W, H, 36);
    c.clip();
  }
  /* picture band: the uploaded photo, or the real card's engraving */
  const pic = photo || art;
  if (pic) {
    const off = document.createElement('canvas');
    off.width = Math.ceil(W * s);
    off.height = Math.ceil(EVENT_ART_H * s);
    const o = off.getContext('2d')!;
    if (photo) {
      o.filter = LOOK_FILTER[card.look] || 'none';
      placePhoto(o, photo, W, EVENT_ART_H, card, s);
    } else {
      const kk = Math.max(W / pic.width, EVENT_ART_H / pic.height);
      o.drawImage(pic, ((W - pic.width * kk) / 2) * s, ((EVENT_ART_H - pic.height * kk) / 2) * s, pic.width * kk * s, pic.height * kk * s);
    }
    c.drawImage(off, 0, EVENT_ART_TOP, W, EVENT_ART_H);
  }
  if (top) c.drawImage(top, 0, 0, W, EVENT_ART_TOP);
  else {
    c.fillStyle = k === 'dominance' ? '#8b121e' : '#f1d6d3';
    c.fillRect(0, 0, W, EVENT_ART_TOP);
  }
  if (bot) c.drawImage(bot, 0, EVENT_ART_TOP + EVENT_ART_H, W, H - EVENT_ART_TOP - EVENT_ART_H);
  if (wTop) c.drawImage(wTop, 125, 219);
  if (wBot) c.drawImage(wBot, 125, 720);

  const ink = k === 'dominance' ? '#fff' : INK;
  c.fillStyle = ink;
  c.textAlign = 'center';
  /** A bold title over regular text, centered on cy and shrunk to fit maxLines. */
  const block = (title: string, text: string, cy: number, maxH: number) => {
    let fs = 37, lines: string[] = [], tf = 46;
    for (; fs >= 22; fs -= 1) {
      tf = fs * 1.24;
      c.font = `400 ${fs}px "Baskervville",serif`;
      lines = text.trim() ? balanced(c, text.trim(), 672) : [];
      c.font = `700 ${tf}px "Baskervville",serif`;
      const n = lines.length + (title ? 1 : 0);
      if (n * fs * 1.15 <= maxH && c.measureText(title).width <= 690) break;
    }
    const lh = fs * 1.15, n = lines.length + (title ? 1 : 0);
    let y = cy - (n * lh) / 2 + fs * 0.92;
    if (title) {
      c.font = `700 ${tf}px "Baskervville",serif`;
      c.fillText(title, W / 2, y);
      y += lh;
    }
    c.font = `400 ${fs}px "Baskervville",serif`;
    for (const t of lines) {
      c.fillText(t, W / 2, y);
      y += lh;
    }
  };
  if (k === 'dominance') {
    // dominance checks always carry the real cards' wording
    block('Dominance Check', DC_TEXT, 127, 175);
    block('Dominance Check', DC_TEXT, 886, 190);
  } else {
    if (icon) at(c, icon, W / 2, 127, 1.22);
    else block(card.evT, card.evX, 127, 175);
    block(card.name, card.evBX, 886, 190);
  }
  if (card.num) {
    c.fillStyle = ink;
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
