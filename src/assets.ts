/* Card art loading: sprite images and their placement metadata (assets/meta.json). */

/** Base URL of the card art, relative to wherever the site is served. */
export const A = `${import.meta.env.BASE_URL}assets/`;

/** Sprite name -> [x, y, w, h] at 300 dpi. */
export let META: Record<string, [number, number, number, number]> = {};

const imgs = new Map<string, Promise<HTMLImageElement | null>>();

export function getImg(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const hit = imgs.get(src);
  if (hit) return hit;
  const p = new Promise<HTMLImageElement | null>((r) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = () => r(null);
    i.src = src;
  });
  imgs.set(src, p);
  return p;
}

export const forgetImg = (src: string) => imgs.delete(src);

export const sp = (n: string) => getImg(`${A}${n}.png`);

export async function loadMeta(): Promise<void> {
  const r = await fetch(`${A}meta.json`);
  META = await r.json();
}

/** Wait for the card fonts so the first render measures text correctly. */
export async function loadFonts(): Promise<void> {
  if (!document.fonts) return;
  await Promise.all(
    ['400 50px "Baskervville"', '700 48px "Baskervville"', 'italic 27px "Baskervville"', '21px "Libre Baskerville"'].map((f) => document.fonts.load(f)),
  ).catch(() => {});
}
