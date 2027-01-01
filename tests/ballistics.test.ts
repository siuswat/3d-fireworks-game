import { describe, it, expect } from 'vitest';
import {
  GRAVITY,
  MAX_SIM_DT,
  clampSimDt,
  computeAudioDelaySec,
  computeLaunchVelocity,
  stepProjectile,
} from '../src/sim/ballistics';

describe('ballistics simulation', () => {
  it('clamps simulation dt spikes to <= 0.05s and handles non-finite inputs', () => {
    expect(MAX_SIM_DT).toBe(0.05);
    expect(clampSimDt(4.0)).toBe(0.05);
    expect(clampSimDt(0.016)).toBeCloseTo(0.016);
    expect(clampSimDt(-1)).toBe(0);
    expect(clampSimDt(Number.NaN)).toBe(0);
  });

  it('computes launch velocities accurately for tilt -30/0/+30 and yaw', () => {
    const straight = computeLaunchVelocity(40, 0, 0);
    expect(straight.x).toBeCloseTo(0, 4);
    expect(straight.z).toBeCloseTo(0, 4);
    expect(straight.y).toBeCloseTo(40, 4);

    const right = computeLaunchVelocity(40, 30, 0);
    expect(right.x).toBeCloseTo(20, 4);
    expect(right.y).toBeCloseTo(40 * Math.cos((30 * Math.PI) / 180), 4);
    expect(right.z).toBeCloseTo(0, 4);

    const left = computeLaunchVelocity(40, -30, 0);
    expect(left.x).toBeCloseTo(-20, 4);
    expect(left.y).toBeCloseTo(right.y, 4);

    const yawed = computeLaunchVelocity(40, 30, 90);
    expect(yawed.x).toBeCloseTo(0, 4);
    expect(Math.abs(yawed.z)).toBeCloseTo(20, 4);
    expect(yawed.y).toBeCloseTo(right.y, 4);
  });

  it('applies gravity and exponential drag when stepping projectiles', () => {
    const next = stepProjectile({ x: 0, y: 1, z: 0 }, { x: 10, y: 20, z: 0 }, 0.5, 0.05);
    expect(next.vel.y).toBeLessThan(20 - GRAVITY * 0.05 + 0.01);
    expect(next.vel.x).toBeLessThan(10);
    expect(next.pos.y).toBeGreaterThan(1);
    expect(next.pos.x).toBeGreaterThan(0);
  });

  it('computes speed-of-sound audio delays clamped to [0.08, 0.45] seconds', () => {
    expect(computeAudioDelaySec({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 })).toBe(0.08);
    expect(computeAudioDelaySec({ x: 0, y: 0, z: 0 }, { x: 68.6, y: 0, z: 0 })).toBeCloseTo(0.2, 3);
    expect(computeAudioDelaySec({ x: 0, y: 0, z: 0 }, { x: 500, y: 0, z: 0 })).toBe(0.45);
  });
});
