import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { DynamicLightPool } from '../src/scene/lightPool';

describe('DynamicLightPool', () => {
  it('pre-allocates fixed pool, recycles weakest light when saturated, decays flashes, and clears sustained keys', () => {
    const group = new THREE.Group();
    const pool = new DynamicLightPool(group, 10);
    expect(group.children.filter((c) => c instanceof THREE.PointLight)).toHaveLength(10);

    // Fill pool with 10 flashes, one weakest
    for (let i = 0; i < 10; i++) {
      pool.flash({ x: i, y: 10, z: 0 }, 0xffaa44, i === 3 ? 0.5 : 8, 30, 2);
    }
    pool.update(0.01);

    // 11th brighter flash should recycle the weakest slot (intensity ~0.5)
    pool.flash({ x: 99, y: 20, z: 0 }, 0x44aaff, 12, 40, 2);
    pool.update(0.01);
    const lights = group.children.filter((c): c is THREE.PointLight => c instanceof THREE.PointLight);
    expect(lights.some((l) => l.position.x === 99 && l.intensity > 10)).toBe(true);

    // Sustained light stays active until cleared
    pool.setSustained('strobe-1', { x: 2, y: 1, z: -10 }, 0xffffff, 6, 18);
    for (let i = 0; i < 60; i++) pool.update(0.04);
    expect(lights.some((l) => l.position.x === 2 && l.position.z === -10 && l.intensity === 6)).toBe(true);
    // Flashes should have decayed substantially after 2.4s at decayRate=2
    expect(lights.filter((l) => l.position.z !== -10).every((l) => l.intensity < 0.3)).toBe(true);

    pool.clearSustained('strobe-1');
    pool.update(0.05);
    expect(lights.some((l) => l.position.x === 2 && l.position.z === -10 && l.intensity > 0)).toBe(false);

    pool.flash({ x: 0, y: 5, z: 0 }, 0xff0000, 15, 25, 1);
    pool.resetAll();
    expect(lights.every((l) => l.intensity === 0)).toBe(true);
  });
});
