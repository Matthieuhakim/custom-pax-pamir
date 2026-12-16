import { describe, expect, it } from 'vitest';
import { actionCount, actionSprite, blankOf, fix, norm, samples } from './model';
import { ZOOM_MAX } from './model';

describe('impact order (norm)', () => {
  it('puts tribe first, groups same icons, leverage then favored suit last', () => {
    expect(norm(['spy', 'army', 'fav-military', 'spy', 'tribe'], 'political')).toEqual(['tribe', 'spy', 'spy', 'fav-military']);
    expect(norm(['leverage', 'road', 'army', 'road'], 'economic')).toEqual(['road', 'road', 'army', 'leverage']);
  });
  it('drops tribe on non-political cards', () => {
    expect(norm(['tribe', 'spy'], 'military')).toEqual(['spy']);
  });
  it('keeps only the last favored suit, and at most 4 icons with favored kept', () => {
    expect(norm(['fav-economic', 'spy', 'fav-political'], 'political')).toEqual(['spy', 'fav-political']);
    expect(norm(['spy', 'spy', 'army', 'army', 'road', 'fav-military'], 'military')).toEqual(['spy', 'spy', 'army', 'fav-military']);
  });
});

describe('repairing loaded cards (fix)', () => {
  it('limits actions to 1 when the card has a special ability, else 3', () => {
    expect(fix({ actions: ['tax', 'gift', 'move', 'battle'] }).actions).toEqual(['tax', 'gift', 'move']);
    expect(fix({ abT: 'X', actions: ['tax', 'gift'] }).actions).toEqual(['tax']);
    expect(fix({ abT: 'X', ability: false, actions: ['tax', 'gift'] }).actions).toEqual(['tax', 'gift']);
    expect(fix({ abT: 'X' }).ability).toBe(true);
    expect(fix({}).ability).toBe(false);
  });
  it('drops unknown values', () => {
    const c = fix({ region: 'Paris', suit: 'magic', patriot: 'french', look: 'neon', impacts: ['spy', 'dragon', 'fav-magic'], actions: ['fly'] });
    expect(c).toMatchObject({ region: 'Kabul', suit: 'political', patriot: '', look: 'engraving', impacts: ['spy'], actions: [] });
  });
  it('ships sample cards that already follow every rule', () => {
    for (const s of samples()) expect(fix(s)).toEqual(s);
  });
  it('is stable: fixing a fixed card changes nothing', () => {
    for (const s of samples()) expect(fix(fix(s))).toEqual(fix(s));
  });
});

describe('action icon counts', () => {
  it('caps counts at the real cards: tax 2, move 3, battle 2, others 1', () => {
    const c = fix({ actions: ['tax', 'move', 'battle'], actionCounts: { tax: 5, move: 3, battle: 0 } });
    expect(c.actionCounts).toEqual({ tax: 2, move: 3 });
    expect(actionCount(c, 'battle')).toBe(1);
    expect(actionCount({ actionCounts: { gift: 3 } as never }, 'gift')).toBe(1);
  });
  it('drops counts for actions the card does not have', () => {
    expect(fix({ actions: ['tax'], actionCounts: { move: 2, tax: 2 } }).actionCounts).toEqual({ tax: 2 });
  });
  it('names the sprite with the count only when above 1', () => {
    expect(actionSprite('move', 3, 'military')).toBe('act_move3_military');
    expect(actionSprite('tax', 1, 'economic')).toBe('act_tax_economic');
  });
});

describe('event and dominance check cards', () => {
  it('keeps the card type and event fields, and repairs bad ones', () => {
    const c = fix({ kind: 'event', evIcon: 'military', evMode: 'until', evT: 'A', evX: 'B', evBX: 'C' });
    expect(c).toMatchObject({ kind: 'event', evIcon: 'military', evMode: 'until', evT: 'A', evX: 'B', evBX: 'C' });
    expect(fix({ kind: 'joker', evIcon: 'magic', evMode: 'never' })).toMatchObject({ kind: 'court', evIcon: '', evMode: 'purchased' });
  });
  it('starts dominance checks with the real wording on both halves', () => {
    const d = blankOf('dominance');
    expect(d.name).toBe('Dominance Check');
    expect(d.evX).toBe(d.evBX);
    expect(d.evX).toContain('Resolve a Dominance Check.');
  });
});

describe('photo settings', () => {
  it('repairs old or broken photo settings', () => {
    const d = fix({ zoom: 2000, px: 'x', rot: undefined, flip: 'yes' });
    expect(d.zoom).toBe(ZOOM_MAX);
    expect(d.px).toBe(0);
    expect(d.rot).toBe(0);
    expect(d.flip).toBe(false);
    expect(fix({ zoom: 40 }).zoom).toBe(40);
  });
});
