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
/** Card types: court cards, event cards, and the four red dominance check cards. */
export const KINDS = { court: 'Court card', event: 'Event', dominance: 'Dominance check' } as const;
/** What the bottom banner of an event says: most events can be bought, a few stay "until discarded". */
export const EV_MODES = { purchased: 'If purchased', until: 'Until discarded' } as const;
export const EVENT_ART_TOP = 286; // the event picture band, measured on the real cards
export const EVENT_ART_H = 428;

export type Suit = keyof typeof SUITS;
export type Faction = keyof typeof FACT;
export type Region = (typeof REGIONS)[number];
export type Action = keyof typeof ACTS;
/** An impact icon: a plain icon, or `fav-<suit>` for the favored-suit icon. */
export type Impact = keyof typeof IMP | `fav-${Suit}`;
export type Look = (typeof LOOKS)[number];
export type Kind = keyof typeof KINDS;
export type EvMode = keyof typeof EV_MODES;

/** Actions whose tile can show the icon more than once, with the most copies the real cards print. */
export const COUNTED = { tax: 2, move: 3, battle: 2 } as const;
export type CountedAction = keyof typeof COUNTED;
export const isCounted = (a: string): a is CountedAction => a in COUNTED;

export interface Card {
  id: string;
  kind: Kind;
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
  /** Show the special ability on the card (off keeps the text for later). */
  ability: boolean;
  photo: string;
  look: Look;
  blend: number;
  /** Photo size, in % of the size that just covers the picture area (below 100 leaves empty space). */
  zoom: number;
  /** Photo offset, in % of the picture area's width / height. */
  px: number;
  py: number;
  /** Photo rotation in degrees, and mirror image. */
  rot: number;
  flip: boolean;
  print: boolean;
  /* event and dominance check cards: "if discarded" half on top, "if purchased" half below (title = name) */
  evT: string;
  evX: string;
  /** Favored-suit icon shown instead of text in the top half (suit change events). */
  evIcon: Suit | '';
  evBX: string;
  evMode: EvMode;
}

/** Photo zoom limits, in %. */
export const ZOOM_MIN = 10;
export const ZOOM_MAX = 500;

export const MAX_IMPACTS = 4;
export const MAX_ACTIONS = 3;
export const MAX_ACTIONS_WITH_ABILITY = 1;

export const ACTION_ORDER = Object.keys(ACTS) as Action[];

export const uid = () => Math.random().toString(36).slice(2, 10);

export const blank = (): Card => ({
  id: uid(), kind: 'court', name: 'New card', region: 'Kabul', num: '', suit: 'political', rank: 1, patriot: '', prize: '',
  impacts: [], actions: [], actionCounts: {}, flavor: '', abT: '', abX: '', ability: false, photo: '', look: 'engraving', blend: 0, zoom: 100, px: 0, py: 0, rot: 0, flip: false, print: true,
  evT: '', evX: '', evIcon: '', evBX: '', evMode: 'purchased',
});

export const DC_TEXT = 'Resolve a Dominance Check.\nIf successful, clear blocks from map.';
/** A blank card of a given type, with the real cards' wording for dominance checks. */
export function blankOf(kind: Kind): Card {
  const c = { ...blank(), kind };
  if (kind === 'event') Object.assign(c, { name: 'New event', evT: 'Riots in Kabul', evX: 'Remove all tribes and armies in Kabul.', evBX: 'Describe what the buyer gets until the next Dominance Check.' });
  if (kind === 'dominance') Object.assign(c, { name: 'Dominance Check', evT: 'Dominance Check', evX: DC_TEXT, evBX: DC_TEXT });
  return c;
}

export const samples = (): Card[] => [
  { ...blank(), name: 'Caravan Master', region: 'Kabul', num: '1', suit: 'economic', rank: 2, prize: 'british', impacts: ['road', 'road', 'leverage'], actions: ['tax', 'gift'], actionCounts: { tax: 2 }, flavor: 'Every bale of silk that crosses the Khyber pays him twice: once going in, once coming out.' },
  { ...blank(), name: 'Bazaar Informant', region: 'Herat', num: '2', suit: 'intelligence', rank: 2, patriot: 'afghan', impacts: ['spy', 'army', 'fav-intelligence'], actions: ['move'], flavor: 'Hears every rumour before it is spoken.', ability: true, abT: 'Network of Whispers', abX: 'Your spies may move to any card in play.' },
  { ...blank(), name: 'Frontier Captain', region: 'Punjab', num: '3', suit: 'military', rank: 3, patriot: 'british', impacts: ['army', 'army', 'road', 'fav-military'], actions: ['move', 'battle'], actionCounts: { move: 2 }, flavor: 'He drew the border twice, and twice the mountains disagreed.' },
  { ...blank(), name: 'Khan of the Hills', region: 'Kandahar', num: '4', suit: 'political', rank: 1, prize: 'russian', impacts: ['tribe', 'army'], actions: ['build', 'betray'], flavor: 'His loyalty is a well-kept secret, mostly from himself.' },
  { ...blank(), name: 'Court Astrologer', region: 'Persia', num: '5', suit: 'intelligence', rank: 1, impacts: ['spy', 'leverage'], actions: ['gift'], flavor: 'The stars favour whoever pays for the reading.', ability: true, abT: 'Read the Omens', abX: 'Look at the top two cards of the market deck.' },
  { ...blank(), name: 'Cossack Outrider', region: 'Transcaspia', num: '6', suit: 'military', rank: 2, patriot: 'russian', impacts: ['army', 'road'], actions: ['move', 'battle'], actionCounts: { move: 3, battle: 2 }, flavor: 'Three horses, two rifles, one very long ride south.' },
  { ...blankOf('event'), name: 'Silk Road Revival', num: '7', evT: 'Snow in the Passes', evX: 'No one may move armies until the next Dominance Check.', evBX: 'Take two rupees from the bank for each road you have on the map.' },
  { ...blankOf('event'), name: 'Military Reform', num: '8', evT: '', evX: '', evIcon: 'military', evBX: 'Your military cards count double for influence until the next Dominance Check.' },
  { ...blankOf('dominance'), num: '9' },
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
export const hasAbility = (c: Pick<Card, 'abT' | 'abX'> & { ability?: boolean }) => c.ability !== false && !!(c.abT || c.abX);
export const maxActions = (c: Pick<Card, 'abT' | 'abX'> & { ability?: boolean }) => (hasAbility(c) ? MAX_ACTIONS_WITH_ABILITY : MAX_ACTIONS);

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
  // cards saved before the on/off switch show their ability whenever it has text
  d.ability = typeof d.ability === 'boolean' && x && typeof x === 'object' && 'ability' in x ? d.ability : !!(d.abT || d.abX);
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
  if (!(d.kind in KINDS)) d.kind = 'court';
  if (!(d.evMode in EV_MODES)) d.evMode = 'purchased';
  if (d.evIcon && !(d.evIcon in SUITS)) d.evIcon = '';
  for (const k of ['evT', 'evX', 'evBX'] as const) if (typeof d[k] !== 'string') d[k] = '';
  for (const k of ['zoom', 'px', 'py', 'rot'] as const) if (typeof d[k] !== 'number' || !Number.isFinite(d[k])) d[k] = k === 'zoom' ? 100 : 0;
  d.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, d.zoom));
  d.flip = d.flip === true;
  return d;
}
