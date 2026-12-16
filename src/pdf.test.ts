import { describe, expect, it } from 'vitest';
import { sheetLayout } from './pdf';

describe('sheetLayout', () => {
  it('fits 9 cards with gaps on A4 and Letter, 16 on A3', () => {
    for (const [w, h, n] of [[210, 297, 9], [215.9, 279.4, 9], [297, 420, 16]]) {
      const L = sheetLayout(w, h, 'shop');
      expect(L.cols * L.rows).toBe(n);
      // the cut lines stay on the page (on Letter, part of the outer bleed falls off the edge)
      expect(L.x0).toBeGreaterThanOrEqual(1.5);
      expect(L.y0).toBeGreaterThanOrEqual(1.5);
      expect(L.gap).toBeCloseTo(2 * L.bleed);
    }
  });
  it('keeps the tight sheet as it was', () => {
    expect(sheetLayout(210, 297, 'tight')).toMatchObject({ cols: 3, rows: 3, gap: 0, bleed: 0 });
  });
});
