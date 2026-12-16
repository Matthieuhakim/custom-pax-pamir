/* The 100 real court card portraits, cut out of the print-and-play files (public/cards/). */
import { ART, W, type Card, type Region, type Suit } from './model';

/** Base URL of the real card pictures. */
export const CARDS = `${import.meta.env.BASE_URL}cards/`;

export interface RealCard {
  /** Card number on the real card (1-100). */
  n: number;
  name: string;
  region: Region;
  suit: Suit;
  /** Where the portrait sits on the real card, in px at 300 dpi (top-left corner). */
  dx: number;
  dy: number;
  /** Portrait size in px at 300 dpi. */
  w: number;
  h: number;
}

const pad = (n: number) => String(n).padStart(3, '0');
/** The character cut out on a transparent background (WebP with alpha, 300 dpi). */
export const cutUrl = (c: RealCard) => `${CARDS}cut/${pad(c.n)}.webp`;
/** The whole printed card front, 150 dpi. */
export const fullUrl = (c: RealCard) => `${CARDS}full/${pad(c.n)}.jpg`;
export const thumbUrl = (c: RealCard) => `${CARDS}thumb/${pad(c.n)}.jpg`;

let list: Promise<RealCard[]> | null = null;
export function realCards(): Promise<RealCard[]> {
  list ??= fetch(`${CARDS}cards.json`)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => []);
  return list;
}

/**
 * Photo settings that put a real portrait exactly where the printed card has it.
 * The editor scales a photo to cover the portrait area (W x ART), then applies zoom and offsets.
 */
export function realFit(c: RealCard): Pick<Card, 'zoom' | 'px' | 'py'> {
  const cover = Math.max(W / c.w, ART / c.h);
  return {
    zoom: Math.round((100 / cover) * 10) / 10,
    px: Math.round((((c.dx - (W - c.w) / 2) * 100) / W) * 10) / 10,
    py: Math.round((((c.dy - (ART - c.h) / 2) * 100) / ART) * 10) / 10,
  };
}

/** A short prompt to repaint a photo in the style of the real portraits, for ChatGPT or Gemini. */
export const AI_PROMPT = `Repaint the person in my photo as a 19th-century hand-colored engraving, in the style of the reference portrait from the board game Pax Pamir.
Keep their face, expression and likeness exactly. Dress them in clothing from 1820s-1840s Central Asia, Persia, Afghanistan or British India, like the reference.
Same framing as the reference: head and upper body, facing slightly to the side, fine engraved line work, soft watercolor tints.
Show only the person: no background, no frame, no text. Output a PNG with a transparent background (or a plain white background if you can't do transparency).`;
