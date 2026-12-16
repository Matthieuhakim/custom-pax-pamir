import { describe, expect, it } from 'vitest';
import { ART, W } from './model';
import { realFit, type RealCard } from './portraits';

describe('realFit', () => {
  it('puts a real portrait where the printed card has it', () => {
    const c: RealCard = { n: 1, name: 'Mohan Lal', region: 'Kabul', suit: 'intelligence', dx: -36, dy: -32, w: 815, h: 567 };
    const f = realFit(c);
    // replay the editor's placement: cover the portrait area, then zoom and offset
    const k = Math.max(W / c.w, ART / c.h) * (f.zoom / 100);
    const x = (W - c.w * k) / 2 + (f.px / 100) * W, y = (ART - c.h * k) / 2 + (f.py / 100) * ART;
    expect(k).toBeCloseTo(1, 2);
    expect(Math.abs(x - c.dx)).toBeLessThan(1.5);
    expect(Math.abs(y - c.dy)).toBeLessThan(1.5);
  });
});
