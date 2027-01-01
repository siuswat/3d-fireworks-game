import { describe, it, expect } from 'vitest';
import {
  FP_MAX_PITCH_RAD,
  FP_MIN_PITCH_RAD,
  clampFirstPersonPitch,
  isTapGesture,
  stepFirstPersonWalk,
} from '../src/controls/cameraControls';
import { getSurfaceAt, PIER_END_Z, SHORELINE_Z } from '../src/sim/terrain';

describe('cameraControls pure helpers', () => {
  it('distinguishes short taps from drags (< 8px and < 350ms)', () => {
    expect(isTapGesture(5, 180)).toBe(true);
    expect(isTapGesture(0, 50)).toBe(true);
    expect(isTapGesture(8, 180)).toBe(false);
    expect(isTapGesture(12, 120)).toBe(false);
    expect(isTapGesture(4, 350)).toBe(false);
    expect(isTapGesture(4, 400)).toBe(false);
  });

  it('clamps First-Person pitch between -65 deg and +85 deg', () => {
    expect(FP_MAX_PITCH_RAD).toBeCloseTo((85 * Math.PI) / 180, 5);
    expect(FP_MIN_PITCH_RAD).toBeCloseTo((-65 * Math.PI) / 180, 5);
    expect(clampFirstPersonPitch(Math.PI)).toBeCloseTo(FP_MAX_PITCH_RAD, 5);
    expect(clampFirstPersonPitch(-Math.PI)).toBeCloseTo(FP_MIN_PITCH_RAD, 5);
    expect(clampFirstPersonPitch(0.3)).toBeCloseTo(0.3, 5);
  });

  it('clamps First-Person walking so players never step off the shoreline or pier into the lake', () => {
    // Walk straight forward off shoreline off-pier (x=10, yaw=0 faces -Z)
    let pos = { x: 10, y: 0, z: SHORELINE_Z + 0.5 };
    for (let i = 0; i < 40; i++) {
      pos = stepFirstPersonWalk(pos.x, pos.z, 0, 0, 1, 0.05, 5.5);
      expect(getSurfaceAt(pos.x, pos.z)).not.toBe('water');
    }

    // Walk sideways off the wooden pier
    let pierPos = { x: 2.0, y: 0.52, z: -15 };
    for (let i = 0; i < 40; i++) {
      pierPos = stepFirstPersonWalk(pierPos.x, pierPos.z, 0, 1, 0, 0.05, 5.5);
      expect(getSurfaceAt(pierPos.x, pierPos.z)).toBe('pier');
    }

    // Walk straight off the tip of the wooden pier
    let tipPos = { x: 0, y: 0.52, z: PIER_END_Z + 0.5 };
    for (let i = 0; i < 40; i++) {
      tipPos = stepFirstPersonWalk(tipPos.x, tipPos.z, 0, 0, 1, 0.05, 5.5);
      expect(getSurfaceAt(tipPos.x, tipPos.z)).toBe('pier');
    }
  });
});
