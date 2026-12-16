import { describe, expect, it } from 'vitest';
import { fix, norm, samples } from './model';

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
