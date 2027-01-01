import { describe, it, expect } from 'vitest';
import {
  GROUND_Y,
  PIER_END_Z,
  PIER_HALF_WIDTH,
  PIER_SURFACE_Y,
  SHORELINE_Z,
  clampWalkablePosition,
  getSurfaceAt,
  getSurfaceHeight,
  isPlaceableAt,
} from '../src/sim/terrain';

describe('terrain bounds and heights', () => {
  it('classifies gravel pad, grass meadow, wooden pier, and lake water', () => {
    expect(getSurfaceAt(0, 0)).toBe('gravel');
    expect(getSurfaceAt(-10, 5)).toBe('gravel');
    expect(getSurfaceAt(18, 8)).toBe('grass');
    expect(getSurfaceAt(0, -14)).toBe('pier');
    expect(getSurfaceAt(10, -15)).toBe('water');
    expect(getSurfaceAt(0, PIER_END_Z - 1)).toBe('water');

    expect(getSurfaceHeight(0, 0)).toBe(GROUND_Y);
    expect(getSurfaceHeight(0, -14)).toBe(PIER_SURFACE_Y);
    expect(isPlaceableAt(0, 0)).toBe(true);
    expect(isPlaceableAt(0, -14)).toBe(true);
    expect(isPlaceableAt(10, -15)).toBe(false);
    expect(isPlaceableAt(40, 0)).toBe(false);
  });

  it('clamps and slides First-Person walking safely away from lake water', () => {
    // Walking past shoreline off to the side of the pier clamps z back to shore
    const shoreClamp = clampWalkablePosition(10, SHORELINE_Z - 4, 10, 0);
    expect(getSurfaceAt(shoreClamp.x, shoreClamp.z)).not.toBe('water');
    expect(shoreClamp.z).toBeGreaterThanOrEqual(SHORELINE_Z);
    expect(shoreClamp.y).toBe(GROUND_Y);

    // Walking sideways off the pier slides along the pier edge safely
    const pierSide = clampWalkablePosition(PIER_HALF_WIDTH + 2, -14, 0, -14);
    expect(getSurfaceAt(pierSide.x, pierSide.z)).toBe('pier');
    expect(pierSide.x).toBeLessThanOrEqual(PIER_HALF_WIDTH);
    expect(pierSide.y).toBe(PIER_SURFACE_Y);

    // Walking diagonally past the pier tip stays on pier
    const pierTip = clampWalkablePosition(0.5, PIER_END_Z - 5, 0.5, -18);
    expect(getSurfaceAt(pierTip.x, pierTip.z)).toBe('pier');
    expect(pierTip.z).toBeGreaterThanOrEqual(PIER_END_Z);
    expect(pierTip.y).toBe(PIER_SURFACE_Y);
  });
});
