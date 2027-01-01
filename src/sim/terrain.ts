export type TerrainSurface = 'grass' | 'gravel' | 'pier' | 'water';

export const SHORELINE_Z = -6.0;
export const PARK_HALF_WIDTH = 28.0;
export const PARK_BACK_Z = 20.0;

export const GRAVEL_HALF_WIDTH = 11.0;
export const GRAVEL_MIN_Z = -4.5;
export const GRAVEL_MAX_Z = 6.5;

export const PIER_HALF_WIDTH = 3.2;
export const PIER_START_Z = -5.5;
export const PIER_END_Z = -24.0;
export const PIER_SURFACE_Y = 0.52;
export const GROUND_Y = 0.0;
export const WATER_Y = -0.14;

export function getSurfaceAt(x: number, z: number): TerrainSurface {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 'water';

  // Wooden pier extends out over the lake
  if (Math.abs(x) <= PIER_HALF_WIDTH && z <= PIER_START_Z && z >= PIER_END_Z) {
    return 'pier';
  }

  // Lake water beyond the shoreline
  if (z < SHORELINE_Z) {
    return 'water';
  }

  // Gravel launch pad centered behind the pier entrance
  if (Math.abs(x) <= GRAVEL_HALF_WIDTH && z >= GRAVEL_MIN_Z && z <= GRAVEL_MAX_Z) {
    return 'gravel';
  }

  if (Math.abs(x) <= PARK_HALF_WIDTH && z <= PARK_BACK_Z) {
    return 'grass';
  }

  return 'water';
}

export function getSurfaceHeight(x: number, z: number): number {
  const surface = getSurfaceAt(x, z);
  if (surface === 'pier') return PIER_SURFACE_Y;
  if (surface === 'water') return WATER_Y;
  return GROUND_Y;
}

export function isPlaceableAt(x: number, z: number): boolean {
  const surface = getSurfaceAt(x, z);
  return surface === 'grass' || surface === 'gravel' || surface === 'pier';
}

/**
 * Keeps First-Person walking safely on the park lawn, gravel pad, or wooden pier.
 * Slides cleanly along edges instead of stepping into the lake or getting stuck.
 */
export function clampWalkablePosition(
  targetX: number,
  targetZ: number,
  prevX: number,
  prevZ: number,
): { x: number; z: number; y: number } {
  const clampedX = Math.max(-PARK_HALF_WIDTH + 0.4, Math.min(PARK_HALF_WIDTH - 0.4, targetX));
  const clampedZ = Math.max(PIER_END_Z, Math.min(PARK_BACK_Z - 0.4, targetZ));

  if (isPlaceableAt(clampedX, clampedZ)) {
    return { x: clampedX, z: clampedZ, y: getSurfaceHeight(clampedX, clampedZ) };
  }

  // Try sliding independently along X or Z
  const tryX = isPlaceableAt(clampedX, prevZ);
  const tryZ = isPlaceableAt(prevX, clampedZ);
  if (tryX && !tryZ) {
    return { x: clampedX, z: prevZ, y: getSurfaceHeight(clampedX, prevZ) };
  }
  if (tryZ && !tryX) {
    return { x: prevX, z: clampedZ, y: getSurfaceHeight(prevX, clampedZ) };
  }

  // Clamp directly to nearest valid shore or pier boundary
  if (prevZ < SHORELINE_Z || (Math.abs(prevX) <= PIER_HALF_WIDTH && clampedZ < SHORELINE_Z)) {
    const px = Math.max(-PIER_HALF_WIDTH, Math.min(PIER_HALF_WIDTH, clampedX));
    const pz = Math.max(PIER_END_Z, Math.min(PIER_START_Z, clampedZ));
    return { x: px, z: pz, y: getSurfaceHeight(px, pz) };
  }

  const shoreZ = Math.max(SHORELINE_Z, clampedZ);
  return { x: clampedX, z: shoreZ, y: GROUND_Y };
}
