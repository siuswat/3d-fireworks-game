import { describe, it, expect } from 'vitest';
import {
  FIREWORK_CATALOG,
  MORTAR_SHAPES,
  COLOR_PALETTES,
  FUSE_SPEEDS_MPS,
  getCatalogItem,
  getPalette,
} from '../src/sim/catalog';

describe('pyrotechnic catalog', () => {
  it('defines all 11 ground-placed fireworks with positive fuse and duration parameters', () => {
    expect(FIREWORK_CATALOG).toHaveLength(11);
    const kinds = FIREWORK_CATALOG.map((c) => c.kind);
    expect(kinds).toEqual([
      'mortar', 'cake', 'rocket', 'fountain', 'candle', 'spinner',
      'firecracker', 'saturn', 'mine', 'wheel', 'strobe',
    ]);
    for (const item of FIREWORK_CATALOG) {
      expect(getCatalogItem(item.kind).label.length).toBeGreaterThan(0);
      expect(item.durationSec).toBeGreaterThan(0);
    }
  });

  it('defines all 10 mortar burst shapes including heart and star, 7 palettes, and 3 fuse speeds', () => {
    expect(MORTAR_SHAPES.map((s) => s.id)).toEqual([
      'peony', 'chrysanthemum', 'willow', 'palm', 'ring',
      'crossette', 'spider', 'doubleRing', 'heart', 'star',
    ]);
    expect(COLOR_PALETTES).toHaveLength(7);
    expect(getPalette('goldBrocade').colors.length).toBeGreaterThanOrEqual(2);
    expect(FUSE_SPEEDS_MPS).toEqual({ slow: 1.0, standard: 2.0, fast: 4.0 });
  });
});
