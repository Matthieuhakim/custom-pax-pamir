/* Card data model and the card rules (impact order, icon and action limits). */

export const W = 744; // card width in px at 300 dpi (63 mm)
export const H = 1039; // card height in px at 300 dpi (88 mm)
export const ART = 540; // height of the portrait / landscape area

export const SUITS = {
  political: 'Political',
  intelligence: 'Intelligence',
  economic: 'Economic',
  military: 'Military',
} as const;
export const FACT = { afghan: 'Afghan', british: 'British', russian: 'Russian' } as const;
export const REGIONS = ['Kabul', 'Punjab', 'Kandahar', 'Herat', 'Persia', 'Transcaspia'] as const;
export const ACTS = { tax: 'Tax', gift: 'Gift', build: 'Build', move: 'Move', betray: 'Betray', battle: 'Battle' } as const;
export const IMP = { army: 'Army', road: 'Road', tribe: 'Tribe', spy: 'Spy', leverage: 'Leverage' } as const;
export const LOOKS = ['engraving', 'painted', 'natural'] as const;

export type Suit = keyof typeof SUITS;
export type Faction = keyof typeof FACT;
export type Region = (typeof REGIONS)[number];
export type Action = keyof typeof ACTS;
/** An impact icon: a plain icon, or `fav-<suit>` for the favored-suit icon. */
export type Impact = keyof typeof IMP | `fav-${Suit}`;
export type Look = (typeof LOOKS)[number];

/** Actions whose tile can show the icon more than once, with the most copies the real cards print. */
export const COUNTED = { tax: 2, move: 3, battle: 2 } as const;
export type CountedAction = keyof typeof COUNTED;
export const isCounted = (a: string): a is CountedAction => a in COUNTED;

export interface Card {
  id: string;
  name: string;
  region: Region;
  num: string;
  suit: Suit;
  rank: number;
  patriot: Faction | '';
  prize: Faction | '';
  impacts: Impact[];
  actions: Action[];
  /** Icon count for tax / move / battle tiles; missing means 1. */
  actionCounts: Partial<Record<CountedAction, number>>;
  flavor: string;
  abT: string;
  abX: string;
  photo: string;
  look: Look;
  blend: number;
  zoom: number;
  px: number;
  py: number;
  print: boolean;
}

export const MAX_IMPACTS = 4;
export const MAX_ACTIONS = 3;
export const MAX_ACTIONS_WITH_ABILITY = 1;

export const ACTION_ORDER = Object.keys(ACTS) as Action[];

export const uid = () => Math.random().toString(36).slice(2, 10);

export const blank = (): Card => ({
  id: uid(), name: 'New card', region: 'Kabul', num: '', suit: 'political', rank: 1, patriot: '', prize: '',
  impacts: [], actions: [], actionCounts: {}, flavor: '', abT: '', abX: '', photo: '', look: 'engraving', blend: 0, zoom: 100, px: 0, py: 0, print: true,
});

export const samples = (): Card[] => [
  { ...blank(), name: 'Caravan Master', region: 'Kabul', num: '1', suit: 'economic', rank: 2, prize: 'british', impacts: ['road', 'road', 'leverage'], actions: ['tax', 'gift'], flavor: 'Sample card. Every bale of silk that crosses the Khyber pays him twice: once going in, once coming out.' },
  { ...blank(), name: 'Bazaar Informant', region: 'Herat', num: '2', suit: 'intelligence', rank: 2, patriot: 'afghan', impacts: ['spy', 'army', 'fav-intelligence'], actions: ['move'], flavor: 'Sample card. Hears every rumour before it is spoken.', abT: 'Network of Whispers', abX: 'Your spies may move to any card in play.' },
];

/** How many icons an action tile shows on this card (always 1 for gift, build, betray). */
export function actionCount(c: Pick<Card, 'actionCounts'>, a: Action): number {
  if (!isCounted(a)) return 1;
  const n = Math.round(Number(c.actionCounts?.[a]) || 1);
  return Math.max(1, Math.min(COUNTED[a], n));
}

/** Sprite name of an action tile, e.g. act_move3_military. */
export const actionSprite = (a: Action, count: number, suit: Suit) => `act_${a}${count > 1 ? count : ''}_${suit}`;

export const isFav = (t: string): t is `fav-${Suit}` => t.startsWith('fav-');
export const hasAbility = (c: Pick<Card, 'abT' | 'abX'>) => !!(c.abT || c.abX);
export const maxActions = (c: Pick<Card, 'abT' | 'abX'>) => (hasAbility(c) ? MAX_ACTIONS_WITH_ABILITY : MAX_ACTIONS);

/**
 * Real-card impact order: tribe first (political cards only), same icons grouped,
 * leverage next, favored suit always last (at most one). Capped at 4 icons.
 */
export function norm(list: Impact[], suit: Suit): Impact[] {
  let a = list.filter((t) => t !== 'tribe' || suit === 'political');
  const fav = a.filter(isFav).slice(-1);
  a = a.filter((t) => !isFav(t));
  const groups: Impact[] = [];
  for (const t of a) if (t !== 'tribe' && t !== 'leverage' && !groups.includes(t)) groups.push(t);
  return [
    ...[...a.filter((t) => t === 'tribe'), ...groups.flatMap((g) => a.filter((t) => t === g)), ...a.filter((t) => t === 'leverage')].slice(0, MAX_IMPACTS - fav.length),
    ...fav,
  ];
}

const isImpact = (t: unknown): t is Impact => typeof t === 'string' && (t in IMP || (isFav(t) && t.slice(4) in SUITS));
const isAction = (a: unknown): a is Action => typeof a === 'string' && a in ACTS;
const isFaction = (f: unknown): f is Faction => typeof f === 'string' && f in FACT;

/** Repair a card loaded from storage or a deck file so it obeys every rule. */
export function fix(x: unknown): Card {
  const d = { ...blank(), ...(x && typeof x === 'object' ? x : {}) } as Card;
  if (!REGIONS.includes(d.region)) d.region = 'Kabul';
  if (!(d.suit in SUITS)) d.suit = 'political';
  d.impacts = (Array.isArray(d.impacts) ? d.impacts : []).filter(isImpact);
  d.actions = (Array.isArray(d.actions) ? d.actions : []).filter(isAction);
  d.impacts = norm(d.impacts, d.suit);
  d.actions = d.actions.slice(0, maxActions(d));
  const counts: Card['actionCounts'] = {};
  for (const a of d.actions) if (isCounted(a) && actionCount(d, a) > 1) counts[a] = actionCount(d, a);
  d.actionCounts = counts;
  if (!isFaction(d.patriot)) d.patriot = '';
  if (!isFaction(d.prize)) d.prize = '';
  if (!LOOKS.includes(d.look)) d.look = 'engraving';
  return d;
}
