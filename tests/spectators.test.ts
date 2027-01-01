import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS } from '../src/sim/presets';
import { getSurfaceAt } from '../src/sim/terrain';
import {
  SPECTATOR_SPECS,
  LakesideSpectators,
  computeHeadLookAngles,
} from '../src/scene/spectators';

describe('LakesideSpectators', () => {
  it('includes both adults and kids holding all four handheld light kinds', () => {
    const adults = SPECTATOR_SPECS.filter((s) => s.age === 'adult');
    const kids = SPECTATOR_SPECS.filter((s) => s.age === 'kid');
    expect(adults.length).toBeGreaterThanOrEqual(15);
    expect(kids.length).toBeGreaterThanOrEqual(10);

    const lightKinds = new Set(SPECTATOR_SPECS.map((s) => s.lightKind));
    expect(lightKinds.has('lantern')).toBe(true);
    expect(lightKinds.has('glowstick')).toBe(true);
    expect(lightKinds.has('flashlight')).toBe(true);
    expect(lightKinds.has('sparkler')).toBe(true);
  });

  it('places near-shore and flank spectators on grass outside gravel pad and pier/ramp', () => {
    for (const s of SPECTATOR_SPECS) {
      if (s.zone === 'near-shore' || s.zone === 'flank') {
        expect(getSurfaceAt(s.x, s.z), `spectator ${s.id} at (${s.x}, ${s.z})`).toBe('grass');
        const onGravel = Math.abs(s.x) <= 11.2 && s.z >= -4.6 && s.z <= 6.6;
        expect(onGravel, `spectator ${s.id} overlaps gravel pad`).toBe(false);
        const onPierOrRamp = Math.abs(s.x) <= 3.8 && s.z <= -3.5 && s.z >= -24.5;
        expect(onPierOrRamp, `spectator ${s.id} overlaps pier/ramp`).toBe(false);
      }
    }
  });

  it('keeps every spectator at least 1.2m away from all built-in preset fireworks', () => {
    for (const preset of BUILT_IN_PRESETS) {
      for (const fw of preset.fireworks) {
        for (const s of SPECTATOR_SPECS) {
          const dist = Math.hypot(s.x - fw.x, s.z - fw.z);
          expect(
            dist,
            `${s.id} too close to ${preset.id}/${fw.id} (${dist.toFixed(2)}m)`,
          ).toBeGreaterThanOrEqual(1.2);
        }
      }
    }
  });

  it('computes neutral head angles when idle and clamped upward look angles during aerial bursts', () => {
    const idleNoBurst = computeHeadLookAngles(-6, 0, -5.2, 0.2, null, 0.8);
    expect(idleNoBurst.pitch).toBeCloseTo(0, 5);
    expect(idleNoBurst.yaw).toBeCloseTo(0, 5);

    const idleZeroExc = computeHeadLookAngles(-6, 0, -5.2, 0.2, { x: 0, y: 32, z: -18 }, 0);
    expect(idleZeroExc.pitch).toBeCloseTo(0, 5);
    expect(idleZeroExc.yaw).toBeCloseTo(0, 5);

    const looking = computeHeadLookAngles(-6, 0, -5.2, 0.2, { x: 0, y: 32, z: -18 }, 1);
    expect(looking.pitch).toBeGreaterThan(0.3);
    expect(looking.pitch).toBeLessThanOrEqual(0.78);
    expect(looking.yaw).toBeGreaterThanOrEqual(-0.6);
    expect(looking.yaw).toBeLessThanOrEqual(0.6);
  });

  it('constructs, updates, toggles quality, and disposes cleanly in Node', () => {
    const spectators = new LakesideSpectators();
    const stats = spectators.getStats();
    expect(stats.total).toBe(SPECTATOR_SPECS.length);
    expect(stats.adults).toBeGreaterThanOrEqual(15);
    expect(stats.kids).toBeGreaterThanOrEqual(10);
    expect(stats.farShore).toBeGreaterThan(0);

    expect(() => {
      spectators.update(0.03, 1.5, { burstPos: { x: 0, y: 28, z: -16 }, excitement: 0.9 });
      spectators.setQuality('balanced');
      spectators.update(0.03, 1.6, { burstPos: null, excitement: 0 });
      spectators.setQuality('high');
      spectators.dispose();
    }).not.toThrow();
  });
});
