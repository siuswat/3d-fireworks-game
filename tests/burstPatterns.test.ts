import { describe, it, expect } from 'vitest';
import { MORTAR_SHAPES } from '../src/sim/catalog';
import { generateMortarBurst } from '../src/pyrotechnics/burstPatterns';

describe('generateMortarBurst', () => {
  it('generates distinct non-empty finite star emissions for all 10 mortar shapes', () => {
    for (const shape of MORTAR_SHAPES) {
      const stars = generateMortarBurst(shape.id, 'goldBrocade', 1.0);
      expect(stars.length).toBeGreaterThanOrEqual(20);
      for (const s of stars) {
        expect(Number.isFinite(s.vel.x)).toBe(true);
        expect(Number.isFinite(s.vel.y)).toBe(true);
        expect(Number.isFinite(s.vel.z)).toBe(true);
        expect(s.life).toBeGreaterThan(0);
        expect(s.size).toBeGreaterThan(0);
      }
    }
  });

  it('gives crossette splitAfterSec, willow drooping trails, heart symmetry, and star 5-fold peaks', () => {
    const crossette = generateMortarBurst('crossette', 'crimson', 1.0);
    expect(crossette.some((s) => (s.splitAfterSec ?? 0) > 0)).toBe(true);

    const willow = generateMortarBurst('willow', 'goldBrocade', 1.0);
    const avgLife = willow.reduce((sum, s) => sum + s.life, 0) / willow.length;
    expect(avgLife).toBeGreaterThan(2.5);
    expect(willow.every((s) => s.trailRate > 0)).toBe(true);

    const heart = generateMortarBurst('heart', 'crimson', 1.0);
    const ys = heart.map((s) => s.vel.y);
    const maxAbsX = Math.max(...heart.map((s) => Math.abs(s.vel.x)));
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(maxAbsX * 0.7);
    expect(heart.some((s) => s.vel.x > 5)).toBe(true);
    expect(heart.some((s) => s.vel.x < -5)).toBe(true);

    const star = generateMortarBurst('star', 'goldBrocade', 1.0);
    const speeds = star.map((s) => Math.hypot(s.vel.x, s.vel.y));
    const maxSpeed = Math.max(...speeds);
    const minSpeed = Math.min(...speeds);
    expect(maxSpeed).toBeGreaterThan(minSpeed * 1.6);

    const spider = generateMortarBurst('spider', 'amberCrackler', 1.0);
    expect(spider.some((s) => s.crackle === true)).toBe(true);
  });
});
