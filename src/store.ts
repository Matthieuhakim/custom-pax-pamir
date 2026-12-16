/* Decks: several named decks of cards, kept in this browser (localStorage). */
import { fix, samples, uid, type Card } from './model';

export interface Deck {
  id: string;
  name: string;
  cards: Card[];
  updated: number;
}

interface Saved {
  decks: Deck[];
  current: string;
}

const KEY = 'pp-decks-v2';
const OLD_KEY = 'pp-family-deck-v1';

export const newDeck = (name: string, cards: Card[] = []): Deck => ({ id: uid(), name, cards, updated: Date.now() });

const cleanDeck = (x: unknown): Deck | null => {
  if (!x || typeof x !== 'object') return null;
  const d = x as Partial<Deck>;
  if (!Array.isArray(d.cards)) return null;
  return { id: typeof d.id === 'string' ? d.id : uid(), name: typeof d.name === 'string' && d.name ? d.name : 'Untitled deck', cards: d.cards.map(fix), updated: Number(d.updated) || Date.now() };
};

/** The first version shipped family-themed sample cards; they are not part of the app any more. */
const isOldSample = (c: Card) => /^cousin /i.test(c.name) && /^sample card\./i.test(c.flavor);
function tidy(d: Deck): Deck {
  d.cards = d.cards.filter((c) => !isOldSample(c));
  for (const c of d.cards) if (/^new cousin$/i.test(c.name)) c.name = 'New card';
  return d;
}

const SAMPLES_KEY = 'pp-samples-v3';
/** Give everyone the sample deck once (and new sample cards when they are added); deleted samples stay deleted. */
function withSamples(s: Saved): Saved {
  try {
    if (localStorage.getItem(SAMPLES_KEY)) return s;
    const had = !!localStorage.getItem('pp-samples-v2');
    localStorage.setItem(SAMPLES_KEY, '1');
    const deck = s.decks.find((d) => d.name === 'Sample deck');
    if (!deck) {
      if (!had) s.decks.push(newDeck('Sample deck', samples()));
      return s;
    }
    // v3 added event and dominance check samples: add the ones this deck lacks
    const names = new Set(deck.cards.map((c) => c.name));
    deck.cards.push(...samples().filter((c) => c.kind !== 'court' && !names.has(c.name)));
  } catch {
    /* no storage: nothing to remember */
  }
  return s;
}

function load(): Saved {
  const s = loadRaw();
  s.decks = s.decks.map(tidy).filter((d) => d.cards.length || d.name !== 'My first deck');
  if (!s.decks.length) s.decks.push(newDeck('Sample deck', samples()));
  if (!s.decks.some((d) => d.id === s.current)) s.current = s.decks[0].id;
  return withSamples(s);
}

function loadRaw(): Saved {
  const read = (k: string): unknown => {
    try {
      return JSON.parse(localStorage.getItem(k) || 'null');
    } catch {
      return null;
    }
  };
  const v2 = read(KEY) as Partial<Saved> | null;
  if (v2 && Array.isArray(v2.decks)) {
    const decks = v2.decks.map(cleanDeck).filter((d): d is Deck => !!d);
    if (decks.length) return { decks, current: decks.some((d) => d.id === v2.current) ? v2.current! : decks[0].id };
  }
  // First visit after the multi-deck update: keep the single deck made before it.
  const v1 = read(OLD_KEY);
  const first = Array.isArray(v1) && v1.length ? newDeck('My first deck', v1.map(fix)) : newDeck('Sample deck', samples());
  return { decks: [first], current: first.id };
}

export const state = load();

let saveT: number | undefined;
let onError: ((msg: string) => void) | undefined;
export const onSaveError = (f: (msg: string) => void) => (onError = f);

/** Save soon (debounced), after any change to a deck or card. */
export function persist(deck?: Deck) {
  if (deck) deck.updated = Date.now();
  clearTimeout(saveT);
  saveT = window.setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      onError?.('Browser storage is full: save a deck file to keep your work.');
    }
  }, 300);
}

export const deckById = (id: string) => state.decks.find((d) => d.id === id);
export const currentDeck = (): Deck => deckById(state.current) ?? state.decks[0];

export function findCard(id: string): { deck: Deck; card: Card } | undefined {
  for (const deck of state.decks) {
    const card = deck.cards.find((c) => c.id === id);
    if (card) return { deck, card };
  }
}

/** Parse a deck file: either this app's deck object or the older plain array of cards. */
export function parseDeckFile(text: string, fallbackName: string): Deck {
  const x = JSON.parse(text);
  if (Array.isArray(x)) {
    if (!x.length) throw new Error('empty');
    return newDeck(fallbackName, x.map((c) => ({ ...fix(c), id: uid() })));
  }
  const d = cleanDeck(x);
  if (!d || !d.cards.length) throw new Error('not a deck');
  // fresh ids, so a deck loaded twice never shares cards with the first copy
  return { ...d, id: uid(), cards: d.cards.map((c) => ({ ...c, id: uid() })) };
}
