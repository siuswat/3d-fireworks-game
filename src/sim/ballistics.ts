import type { Vec3 } from '../types/fireworks';

export const MAX_SIM_DT = 0.05;
export const GRAVITY = 9.81;
export const SPEED_OF_SOUND = 343;

export function clampSimDt(dt: number): number {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(MAX_SIM_DT, dt);
}

/**
 * Computes initial launch velocity tilted off vertical (+Y) by tiltDeg,
 * rotated around +Y by yawDeg (0 deg tilts toward +X/-X fan plane).
 */
export function computeLaunchVelocity(speed: number, tiltDeg: number, yawDeg: number): Vec3 {
  const tiltRad = (tiltDeg * Math.PI) / 180;
  const yawRad = (yawDeg * Math.PI) / 180;
  const horiz = speed * Math.sin(tiltRad);
  const vert = speed * Math.cos(tiltRad);
  return {
    x: horiz * Math.cos(yawRad),
    y: vert,
    z: -horiz * Math.sin(yawRad),
  };
}

export function stepProjectile(
  pos: Vec3,
  vel: Vec3,
  drag: number,
  dt: number,
): { pos: Vec3; vel: Vec3 } {
  const stepDt = clampSimDt(dt);
  const damp = Math.exp(-Math.max(0, drag) * stepDt);
  const nextVx = vel.x * damp;
  const nextVz = vel.z * damp;
  const nextVy = vel.y * damp - GRAVITY * stepDt;
  return {
    pos: {
      x: pos.x + nextVx * stepDt,
      y: pos.y + nextVy * stepDt,
      z: pos.z + nextVz * stepDt,
    },
    vel: {
      x: nextVx,
      y: nextVy,
      z: nextVz,
    },
  };
}

export function computeAudioDelaySec(source: Vec3, listener: Vec3): number {
  const dx = source.x - listener.x;
  const dy = source.y - listener.y;
  const dz = source.z - listener.z;
  const dist = Math.hypot(dx, dy, dz);
  return Math.max(0.08, Math.min(0.45, dist / SPEED_OF_SOUND));
}
