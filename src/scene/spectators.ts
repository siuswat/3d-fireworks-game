import * as THREE from 'three';
import type { GraphicsQuality, Vec3 } from '../types/fireworks';
import { GROUND_Y, WATER_Y } from '../sim/terrain';

export type SpectatorAge = 'adult' | 'kid';
export type HandheldLightKind = 'lantern' | 'glowstick' | 'flashlight' | 'sparkler';
export type SpectatorZone = 'near-shore' | 'flank' | 'side-cove';

export interface SpectatorSpec {
  id: string;
  age: SpectatorAge;
  zone: SpectatorZone;
  x: number;
  z: number;
  baseYaw: number;
  heightScale: number;
  coatColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  beanieColor?: number;
  lightKind: HandheldLightKind;
  lightColor: number;
  handSide: -1 | 1;
  phase: number;
}

export interface SpectatorWatchFocus {
  burstPos: Vec3 | null;
  excitement: number;
}

export interface SpectatorStats {
  total: number;
  adults: number;
  kids: number;
  farShore: number;
}

function makeYawTowardLake(x: number, z: number, offsetRad: number): number {
  return Math.atan2(-(0 - x), -(-16 - z)) + offsetRad;
}

function createGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.28, 'rgba(255, 245, 224, 0.78)');
  grad.addColorStop(0.65, 'rgba(255, 215, 165, 0.2)');
  grad.addColorStop(1.0, 'rgba(255, 200, 140, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKIN_TONES = [0xe8c4a2, 0xd4a47e, 0xf1d2b6, 0xb8815b, 0x936243];
const HAIR_COLORS = [0x1c1715, 0x3b281c, 0x61442a, 0x262121, 0x8a5b32];

type RawSpec = {
  id: string;
  age: SpectatorAge;
  zone: SpectatorZone;
  x: number;
  z: number;
  yawOff: number;
  heightScale: number;
  coat: number;
  pants: number;
  beanie?: number;
  lightKind: HandheldLightKind;
  lightColor: number;
  handSide: -1 | 1;
};

const RAW_SPECS: readonly RawSpec[] = [
  // Hero Left Pier-Side Family
  { id: 'ls-1', age: 'adult', zone: 'near-shore', x: -5.8, z: -5.28, yawOff: -0.06, heightScale: 1.02, coat: 0x3b4d6b, pants: 0x1e2430, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: -1 },
  { id: 'ls-2', age: 'kid', zone: 'near-shore', x: -6.55, z: -5.18, yawOff: 0.08, heightScale: 0.62, coat: 0xd96b43, pants: 0x233044, beanie: 0x38b6d4, lightKind: 'glowstick', lightColor: 0x55f2ff, handSide: 1 },
  { id: 'ls-3', age: 'adult', zone: 'near-shore', x: -7.35, z: -5.32, yawOff: 0.12, heightScale: 0.97, coat: 0x6b3e42, pants: 0x222229, lightKind: 'lantern', lightColor: 0xff9a76, handSide: -1 },

  // Left Mid-Shore Family
  { id: 'lm-1', age: 'adult', zone: 'near-shore', x: -9.6, z: -5.25, yawOff: -0.08, heightScale: 1.04, coat: 0x2e4c44, pants: 0x1f2226, lightKind: 'lantern', lightColor: 0xffd078, handSide: -1 },
  { id: 'lm-2', age: 'kid', zone: 'near-shore', x: -10.35, z: -5.15, yawOff: 0.05, heightScale: 0.65, coat: 0xe3b13c, pants: 0x243140, beanie: 0xc94a58, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },
  { id: 'lm-3', age: 'adult', zone: 'near-shore', x: -11.2, z: -5.30, yawOff: 0.11, heightScale: 0.98, coat: 0x4b425c, pants: 0x1c1e24, lightKind: 'flashlight', lightColor: 0xfff0cf, handSide: -1 },

  // Hero Right Pier-Side Family
  { id: 'rs-1', age: 'adult', zone: 'near-shore', x: 5.7, z: -5.28, yawOff: 0.05, heightScale: 1.01, coat: 0x4f4338, pants: 0x1f242e, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: 1 },
  { id: 'rs-2', age: 'kid', zone: 'near-shore', x: 6.45, z: -5.18, yawOff: -0.09, heightScale: 0.6, coat: 0x3b9b8e, pants: 0x262e3d, beanie: 0xf2c94c, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },
  { id: 'rs-3', age: 'kid', zone: 'near-shore', x: 7.2, z: -5.26, yawOff: 0.07, heightScale: 0.66, coat: 0xc95f92, pants: 0x222638, beanie: 0xf5a6c8, lightKind: 'glowstick', lightColor: 0xff6bb5, handSide: -1 },
  { id: 'rs-4', age: 'adult', zone: 'near-shore', x: 8.0, z: -5.22, yawOff: -0.1, heightScale: 1.05, coat: 0x2f435c, pants: 0x1a1e24, lightKind: 'lantern', lightColor: 0xffaa64, handSide: 1 },

  // Right Mid-Shore Family
  { id: 'rm-1', age: 'adult', zone: 'near-shore', x: 10.0, z: -5.25, yawOff: 0.06, heightScale: 0.96, coat: 0x5d3d4a, pants: 0x202229, lightKind: 'flashlight', lightColor: 0xfff0cf, handSide: 1 },
  { id: 'rm-2', age: 'kid', zone: 'near-shore', x: 10.75, z: -5.15, yawOff: -0.07, heightScale: 0.63, coat: 0x4ca66b, pants: 0x242c38, beanie: 0x8ef29e, lightKind: 'glowstick', lightColor: 0x8cff66, handSide: 1 },
  { id: 'rm-3', age: 'adult', zone: 'near-shore', x: 11.6, z: -5.30, yawOff: -0.12, heightScale: 1.03, coat: 0x3b4958, pants: 0x1d1f24, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: 1 },

  // Left Grass Flank
  { id: 'lf-1', age: 'adult', zone: 'flank', x: -13.1, z: -3.4, yawOff: -0.08, heightScale: 1.0, coat: 0x425343, pants: 0x1e2228, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: -1 },
  { id: 'lf-2', age: 'kid', zone: 'flank', x: -13.85, z: -2.9, yawOff: 0.1, heightScale: 0.64, coat: 0x4d84d6, pants: 0x1f2838, beanie: 0x72d6ff, lightKind: 'glowstick', lightColor: 0x55f2ff, handSide: 1 },
  { id: 'lf-3', age: 'adult', zone: 'flank', x: -14.3, z: -0.4, yawOff: 0.04, heightScale: 0.99, coat: 0x624438, pants: 0x1d1f24, lightKind: 'lantern', lightColor: 0xffd078, handSide: -1 },
  { id: 'lf-4', age: 'kid', zone: 'flank', x: -13.6, z: 0.2, yawOff: -0.06, heightScale: 0.59, coat: 0xd97352, pants: 0x262c38, beanie: 0xffbe6b, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },

  // Right Grass Flank
  { id: 'rf-1', age: 'adult', zone: 'flank', x: 13.1, z: -3.2, yawOff: 0.07, heightScale: 1.02, coat: 0x3b4963, pants: 0x1f2228, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: 1 },
  { id: 'rf-2', age: 'kid', zone: 'flank', x: 13.85, z: -2.7, yawOff: -0.09, heightScale: 0.61, coat: 0xd15d7b, pants: 0x242a38, beanie: 0xffa3be, lightKind: 'glowstick', lightColor: 0xff7aa2, handSide: -1 },
  { id: 'rf-3', age: 'adult', zone: 'flank', x: 14.2, z: -0.2, yawOff: -0.04, heightScale: 0.98, coat: 0x454e3c, pants: 0x1e2026, lightKind: 'flashlight', lightColor: 0xfff0cf, handSide: 1 },
  { id: 'rf-4', age: 'kid', zone: 'flank', x: 13.5, z: 0.4, yawOff: 0.08, heightScale: 0.65, coat: 0xe39e3b, pants: 0x222938, beanie: 0x5fb8d9, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },

  // Outer Shoreline Left
  { id: 'ol-1', age: 'adult', zone: 'near-shore', x: -16.8, z: -5.25, yawOff: -0.05, heightScale: 1.01, coat: 0x4a3d52, pants: 0x1f222a, lightKind: 'lantern', lightColor: 0xffb860, handSide: -1 },
  { id: 'ol-2', age: 'kid', zone: 'near-shore', x: -17.55, z: -5.18, yawOff: 0.09, heightScale: 0.62, coat: 0x3b8ec4, pants: 0x212936, beanie: 0x79e8ff, lightKind: 'glowstick', lightColor: 0x6cf0ff, handSide: 1 },
  { id: 'ol-3', age: 'adult', zone: 'near-shore', x: -18.4, z: -5.30, yawOff: 0.12, heightScale: 0.97, coat: 0x594236, pants: 0x1c1e24, lightKind: 'lantern', lightColor: 0xffd280, handSide: -1 },

  // Outer Shoreline Right
  { id: 'or-1', age: 'adult', zone: 'near-shore', x: 16.8, z: -5.22, yawOff: 0.06, heightScale: 1.03, coat: 0x334e48, pants: 0x1c2026, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: 1 },
  { id: 'or-2', age: 'kid', zone: 'near-shore', x: 17.55, z: -5.15, yawOff: -0.08, heightScale: 0.63, coat: 0xc98a38, pants: 0x222938, beanie: 0xe66556, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },
  { id: 'or-3', age: 'adult', zone: 'near-shore', x: 18.4, z: -5.28, yawOff: -0.1, heightScale: 0.99, coat: 0x453e59, pants: 0x1e2028, lightKind: 'glowstick', lightColor: 0xa388ff, handSide: -1 },

  // Left Lakeside Cove
  { id: 'lc-1', age: 'adult', zone: 'side-cove', x: -21.2, z: -10.2, yawOff: -0.12, heightScale: 1.02, coat: 0x4d4048, pants: 0x1d2028, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: -1 },
  { id: 'lc-2', age: 'kid', zone: 'side-cove', x: -21.9, z: -10.7, yawOff: 0.06, heightScale: 0.64, coat: 0x4aa3b8, pants: 0x202a36, beanie: 0xffd078, lightKind: 'glowstick', lightColor: 0x55f2ff, handSide: 1 },
  { id: 'lc-3', age: 'adult', zone: 'side-cove', x: -23.0, z: -12.4, yawOff: 0.08, heightScale: 0.98, coat: 0x3b4d3e, pants: 0x1d1f24, lightKind: 'lantern', lightColor: 0xff9a76, handSide: -1 },
  { id: 'lc-4', age: 'kid', zone: 'side-cove', x: -23.6, z: -13.1, yawOff: -0.08, heightScale: 0.6, coat: 0xd96b52, pants: 0x232a36, beanie: 0xffe28a, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },

  // Right Lakeside Cove
  { id: 'rc-1', age: 'adult', zone: 'side-cove', x: 21.2, z: -10.2, yawOff: 0.12, heightScale: 1.01, coat: 0x3e4d5e, pants: 0x1c2026, lightKind: 'lantern', lightColor: 0xffbe6b, handSide: 1 },
  { id: 'rc-2', age: 'kid', zone: 'side-cove', x: 21.9, z: -10.7, yawOff: -0.06, heightScale: 0.63, coat: 0xc95f92, pants: 0x212936, beanie: 0xffa6d0, lightKind: 'glowstick', lightColor: 0xff6bb5, handSide: -1 },
  { id: 'rc-3', age: 'adult', zone: 'side-cove', x: 23.0, z: -12.4, yawOff: -0.07, heightScale: 0.99, coat: 0x574337, pants: 0x1e2026, lightKind: 'lantern', lightColor: 0xffd078, handSide: 1 },
  { id: 'rc-4', age: 'kid', zone: 'side-cove', x: 23.6, z: -13.1, yawOff: 0.08, heightScale: 0.61, coat: 0x59a667, pants: 0x212a36, beanie: 0xffdf78, lightKind: 'sparkler', lightColor: 0xffe28a, handSide: 1 },
];

export const SPECTATOR_SPECS: readonly SpectatorSpec[] = RAW_SPECS.map((r, idx) => ({
  id: r.id,
  age: r.age,
  zone: r.zone,
  x: r.x,
  z: r.z,
  baseYaw: makeYawTowardLake(r.x, r.z, r.yawOff),
  heightScale: r.heightScale,
  coatColor: r.coat,
  pantsColor: r.pants,
  skinColor: SKIN_TONES[idx % SKIN_TONES.length],
  hairColor: HAIR_COLORS[(idx * 3) % HAIR_COLORS.length],
  ...(r.beanie !== undefined ? { beanieColor: r.beanie } : {}),
  lightKind: r.lightKind,
  lightColor: r.lightColor,
  handSide: r.handSide,
  phase: idx * 1.17 + 0.3,
}));

const FAR_SHORE_COUNT = 28;
const FAR_SHORE_PALETTE = [0xffc97a, 0xffae64, 0x62f2ff, 0xff85c0, 0xfff0c8, 0x9eff7a];

function wrapAngleRad(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

export function computeHeadLookAngles(
  sx: number,
  sy: number,
  sz: number,
  baseYaw: number,
  burstPos: Vec3 | null,
  excitement: number,
): { pitch: number; yaw: number } {
  if (!burstPos || excitement <= 0.01) {
    return { pitch: 0, yaw: 0 };
  }
  const ex = Math.min(1, Math.max(0, excitement));
  const dx = burstPos.x - sx;
  const dy = burstPos.y - (sy + 1.2);
  const dz = burstPos.z - sz;
  const targetYaw = Math.atan2(-dx, -dz);
  const relYaw = wrapAngleRad(targetYaw - baseYaw);
  const clampedYaw = Math.max(-0.58, Math.min(0.58, relYaw)) * ex;
  const horizDist = Math.max(2, Math.hypot(dx, dz));
  const rawPitch = Math.atan2(Math.max(0, dy), horizDist);
  const clampedPitch = Math.max(0, Math.min(0.76, rawPitch)) * ex;
  return { pitch: clampedPitch, yaw: clampedYaw };
}

interface SpectatorRig {
  spec: SpectatorSpec;
  root: THREE.Group;
  headPivot: THREE.Group;
  lightArmPivot: THREE.Group;
  lightTip: THREE.Object3D;
  emissiveMat: THREE.MeshStandardMaterial;
  baseEmissiveIntensity: number;
  baseArmX: number;
  baseArmZ: number;
  headPitch: number;
  headYaw: number;
  armX: number;
  hopOffset: number;
}

interface FarShoreEntry {
  x: number;
  y: number;
  z: number;
  heightScale: number;
  lightColor: number;
  phase: number;
}

export class LakesideSpectators {
  readonly group = new THREE.Group();

  private readonly rigs: SpectatorRig[] = [];
  private readonly farEntries: FarShoreEntry[] = [];
  private readonly farBodyMesh: THREE.InstancedMesh;
  private readonly farLightMesh: THREE.InstancedMesh;
  private readonly haloPositions: Float32Array;
  private readonly haloAttr: THREE.BufferAttribute;
  private readonly clusterLights: THREE.PointLight[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tmpVec = new THREE.Vector3();

  constructor() {
    this.group.name = 'lakeside-spectators';

    // 1. Decorative stone-edged grassy side-cove peninsulas connecting seamlessly into the shoreline
    const bankTopGeo = new THREE.CylinderGeometry(3.8, 4.3, 0.28, 16);
    const bankStoneGeo = new THREE.CylinderGeometry(4.05, 4.55, 0.42, 16);
    const bankGrassMat = new THREE.MeshStandardMaterial({ color: 0x1a261b, roughness: 0.96 });
    const bankStoneMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.94 });
    for (const side of [-1, 1]) {
      const top = new THREE.Mesh(bankTopGeo, bankGrassMat);
      top.position.set(side * 22.5, GROUND_Y - 0.145, -9.6);
      top.scale.set(1.15, 1, 1.38);
      const stone = new THREE.Mesh(bankStoneGeo, bankStoneMat);
      stone.position.set(side * 22.5, WATER_Y - 0.05, -9.6);
      stone.scale.set(1.15, 1, 1.38);
      this.group.add(stone, top);
    }
    this.disposables.push(bankTopGeo, bankStoneGeo, bankGrassMat, bankStoneMat);

    // 2. Shared character geometries (low-poly stylized figures)
    const legGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.72, 8);
    const shoeGeo = new THREE.BoxGeometry(0.11, 0.075, 0.2);
    const torsoGeo = new THREE.CylinderGeometry(0.165, 0.205, 0.62, 10);
    const armGeo = new THREE.CylinderGeometry(0.052, 0.044, 0.54, 8);
    const handGeo = new THREE.SphereGeometry(0.05, 8, 6);
    const headGeo = new THREE.SphereGeometry(0.145, 12, 10);
    const hairGeo = new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
    const beanieGeo = new THREE.SphereGeometry(0.156, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const pomGeo = new THREE.SphereGeometry(0.046, 8, 6);

    // Shared handheld light geometries
    const lanternGlobeGeo = new THREE.SphereGeometry(0.105, 10, 8);
    const lanternCapGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.032, 8);
    const lanternHandleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.14, 6);
    const glowStickGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8);
    const flashBodyGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.19, 8);
    const flashTipGeo = new THREE.SphereGeometry(0.042, 8, 6);
    const sparkStickGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.34, 6);
    const sparkStarGeo = new THREE.OctahedronGeometry(0.072, 0);

    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.72, metalness: 0.3 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.9 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x45403b, roughness: 0.6, metalness: 0.4 });
    this.disposables.push(
      legGeo,
      shoeGeo,
      torsoGeo,
      armGeo,
      handGeo,
      headGeo,
      hairGeo,
      beanieGeo,
      pomGeo,
      lanternGlobeGeo,
      lanternCapGeo,
      lanternHandleGeo,
      glowStickGeo,
      flashBodyGeo,
      flashTipGeo,
      sparkStickGeo,
      sparkStarGeo,
      darkMetalMat,
      shoeMat,
      handleMat,
    );

    const totalHalos = SPECTATOR_SPECS.length + FAR_SHORE_COUNT;
    this.haloPositions = new Float32Array(totalHalos * 3);
    const haloColors = new Float32Array(totalHalos * 3);
    const tmpColor = new THREE.Color();

    // 3. Build 35 detailed foreground / mid / flank / cove spectators
    SPECTATOR_SPECS.forEach((spec, idx) => {
      const root = new THREE.Group();
      root.name = `spectator-${spec.id}`;
      root.position.set(spec.x, GROUND_Y, spec.z);
      root.rotation.y = spec.baseYaw;

      const body = new THREE.Group();
      body.scale.setScalar(spec.heightScale);
      root.add(body);

      const coatMat = new THREE.MeshStandardMaterial({
        color: spec.coatColor,
        emissive: spec.lightColor,
        emissiveIntensity: 0.16,
        roughness: 0.88,
      });
      const pantsMat = new THREE.MeshStandardMaterial({
        color: spec.pantsColor,
        roughness: 0.92,
      });
      const skinMat = new THREE.MeshStandardMaterial({
        color: spec.skinColor,
        emissive: spec.lightColor,
        emissiveIntensity: 0.12,
        roughness: 0.78,
      });
      const hairMat = new THREE.MeshStandardMaterial({
        color: spec.hairColor,
        roughness: 0.9,
      });
      this.disposables.push(coatMat, pantsMat, skinMat, hairMat);

      // Legs & shoes
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, pantsMat);
        leg.position.set(side * 0.095, 0.36, 0);
        const shoe = new THREE.Mesh(shoeGeo, shoeMat);
        shoe.position.set(side * 0.095, 0.038, -0.045);
        body.add(leg, shoe);
      }

      // Torso jacket
      const torso = new THREE.Mesh(torsoGeo, coatMat);
      torso.position.set(0, 1.0, 0);
      body.add(torso);

      // Head pivot (slightly larger head ratio for kids)
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 1.38, 0);
      const headScale = spec.age === 'kid' ? 1.16 : 1.0;
      const headWrap = new THREE.Group();
      headWrap.scale.setScalar(headScale);
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.set(0, 0.1, 0);
      headWrap.add(head);

      if (spec.beanieColor !== undefined) {
        const beanieMat = new THREE.MeshStandardMaterial({
          color: spec.beanieColor,
          emissive: spec.lightColor,
          emissiveIntensity: 0.1,
          roughness: 0.92,
        });
        const beanie = new THREE.Mesh(beanieGeo, beanieMat);
        beanie.position.set(0, 0.12, 0.015);
        const pom = new THREE.Mesh(pomGeo, beanieMat);
        pom.position.set(0, 0.285, 0.02);
        headWrap.add(beanie, pom);
        this.disposables.push(beanieMat);
      } else {
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.set(0, 0.115, 0.02);
        headWrap.add(hair);
      }
      headPivot.add(headWrap);
      body.add(headPivot);

      // Relaxed opposite arm
      const otherSide = -spec.handSide;
      const otherArm = new THREE.Group();
      otherArm.position.set(otherSide * 0.215, 1.24, 0);
      otherArm.rotation.z = otherSide * -0.16;
      otherArm.rotation.x = 0.08;
      const oArmMesh = new THREE.Mesh(armGeo, coatMat);
      oArmMesh.position.set(0, -0.24, 0);
      const oHand = new THREE.Mesh(handGeo, skinMat);
      oHand.position.set(0, -0.5, 0);
      otherArm.add(oArmMesh, oHand);
      body.add(otherArm);

      // Light-holding arm pivot (positive rotation.x lifts arm forward toward -Z and upward)
      const lightArmPivot = new THREE.Group();
      lightArmPivot.position.set(spec.handSide * 0.215, 1.24, 0);
      const baseArmX = spec.age === 'kid' ? 1.55 : 1.38;
      const baseArmZ = spec.handSide * 0.28;
      lightArmPivot.rotation.set(baseArmX, 0, baseArmZ);
      const lArmMesh = new THREE.Mesh(armGeo, coatMat);
      lArmMesh.position.set(0, -0.24, 0);
      const lHand = new THREE.Mesh(handGeo, skinMat);
      lHand.position.set(0, -0.5, 0);
      lightArmPivot.add(lArmMesh, lHand);

      // Mount handheld light prop at hand tip
      const lightTip = new THREE.Object3D();
      const baseEmissiveIntensity =
        spec.lightKind === 'glowstick'
          ? 2.5
          : spec.lightKind === 'flashlight'
            ? 2.4
            : spec.lightKind === 'sparkler'
              ? 2.9
              : 2.2;
      const emissiveMat = new THREE.MeshStandardMaterial({
        color: spec.lightColor,
        emissive: spec.lightColor,
        emissiveIntensity: baseEmissiveIntensity,
        roughness: 0.22,
      });
      this.disposables.push(emissiveMat);

      if (spec.lightKind === 'lantern') {
        const lantern = new THREE.Group();
        lantern.position.set(0, -0.52, 0.02);
        // Keep lantern hanging roughly upright when arm is raised forward
        lantern.rotation.x = -baseArmX;
        const handle = new THREE.Mesh(lanternHandleGeo, handleMat);
        handle.position.set(0, -0.07, 0);
        const capTop = new THREE.Mesh(lanternCapGeo, darkMetalMat);
        capTop.position.set(0, -0.145, 0);
        const globe = new THREE.Mesh(lanternGlobeGeo, emissiveMat);
        globe.position.set(0, -0.255, 0);
        const capBot = new THREE.Mesh(lanternCapGeo, darkMetalMat);
        capBot.position.set(0, -0.365, 0);
        lightTip.position.set(0, -0.255, 0);
        lantern.add(handle, capTop, globe, capBot, lightTip);
        lightArmPivot.add(lantern);
      } else if (spec.lightKind === 'glowstick') {
        const stick = new THREE.Mesh(glowStickGeo, emissiveMat);
        stick.position.set(0, -0.62, 0.01);
        lightTip.position.set(0, -0.66, 0.01);
        lightArmPivot.add(stick, lightTip);
      } else if (spec.lightKind === 'flashlight') {
        const flashBody = new THREE.Mesh(flashBodyGeo, darkMetalMat);
        flashBody.position.set(0, -0.54, 0.01);
        const flashTip = new THREE.Mesh(flashTipGeo, emissiveMat);
        flashTip.position.set(0, -0.64, 0.01);
        lightTip.position.set(0, -0.65, 0.01);
        lightArmPivot.add(flashBody, flashTip, lightTip);
      } else {
        const wire = new THREE.Mesh(sparkStickGeo, handleMat);
        wire.position.set(0, -0.63, 0.01);
        const star = new THREE.Mesh(sparkStarGeo, emissiveMat);
        star.position.set(0, -0.8, 0.01);
        lightTip.position.set(0, -0.8, 0.01);
        lightArmPivot.add(wire, star, lightTip);
      }

      body.add(lightArmPivot);
      this.group.add(root);

      tmpColor.setHex(spec.lightColor);
      haloColors[idx * 3] = tmpColor.r;
      haloColors[idx * 3 + 1] = tmpColor.g;
      haloColors[idx * 3 + 2] = tmpColor.b;

      this.rigs.push({
        spec,
        root,
        headPivot,
        lightArmPivot,
        lightTip,
        emissiveMat,
        baseEmissiveIntensity,
        baseArmX,
        baseArmZ,
        headPitch: 0,
        headYaw: 0,
        armX: baseArmX,
        hopOffset: 0,
      });
    });

    // 4. Far-shore lightweight instanced crowd wrapping around the bay (2 draw calls)
    const farBodyGeo = new THREE.CylinderGeometry(0.45, 0.6, 2.4, 6);
    const farBodyMat = new THREE.MeshStandardMaterial({
      color: 0x0e141c,
      roughness: 0.95,
    });
    const farLightGeo = new THREE.SphereGeometry(0.38, 6, 5);
    const farLightMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
    });
    this.farBodyMesh = new THREE.InstancedMesh(farBodyGeo, farBodyMat, FAR_SHORE_COUNT);
    this.farLightMesh = new THREE.InstancedMesh(farLightGeo, farLightMat, FAR_SHORE_COUNT);
    this.farBodyMesh.name = 'far-shore-crowd';
    this.farLightMesh.name = 'far-shore-lights';
    this.disposables.push(farBodyGeo, farBodyMat, farLightGeo, farLightMat);

    for (let i = 0; i < FAR_SHORE_COUNT; i++) {
      const t = i / (FAR_SHORE_COUNT - 1);
      const angle = -Math.PI * 0.44 + t * Math.PI * 0.88;
      const rad = 84 + ((i * 7) % 4);
      const x = Math.sin(angle) * rad;
      const z = -18 - Math.cos(angle) * rad * 0.92;
      const isKid = i % 3 === 1;
      const heightScale = isKid ? 0.68 : 1.0 + (i % 4) * 0.05;
      const lightColor = FAR_SHORE_PALETTE[(i * 5) % FAR_SHORE_PALETTE.length];
      const phase = i * 1.41 + 0.5;
      this.farEntries.push({ x, y: GROUND_Y, z, heightScale, lightColor, phase });

      this.dummy.position.set(x, GROUND_Y + 1.2 * heightScale, z);
      this.dummy.rotation.set(0, -angle, 0);
      this.dummy.scale.set(heightScale, heightScale, heightScale);
      this.dummy.updateMatrix();
      this.farBodyMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(x + 0.45, GROUND_Y + 1.75 * heightScale, z + 0.2);
      this.dummy.scale.setScalar(isKid ? 0.85 : 1.0);
      this.dummy.updateMatrix();
      this.farLightMesh.setMatrixAt(i, this.dummy.matrix);

      tmpColor.setHex(lightColor);
      this.farLightMesh.setColorAt(i, tmpColor);

      const hIdx = SPECTATOR_SPECS.length + i;
      this.haloPositions[hIdx * 3] = x + 0.45;
      this.haloPositions[hIdx * 3 + 1] = GROUND_Y + 1.75 * heightScale;
      this.haloPositions[hIdx * 3 + 2] = z + 0.2;
      haloColors[hIdx * 3] = tmpColor.r;
      haloColors[hIdx * 3 + 1] = tmpColor.g;
      haloColors[hIdx * 3 + 2] = tmpColor.b;
    }
    this.farBodyMesh.instanceMatrix.needsUpdate = true;
    this.farLightMesh.instanceMatrix.needsUpdate = true;
    if (this.farLightMesh.instanceColor) {
      this.farLightMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.farBodyMesh, this.farLightMesh);

    // 5. Shared soft halo Points glow mesh
    const glowTex = createGlowTexture();
    const haloGeo = new THREE.BufferGeometry();
    this.haloAttr = new THREE.BufferAttribute(this.haloPositions, 3);
    haloGeo.setAttribute('position', this.haloAttr);
    haloGeo.setAttribute('color', new THREE.BufferAttribute(haloColors, 3));
    const haloMat = new THREE.PointsMaterial({
      size: 1.28,
      sizeAttenuation: true,
      ...(glowTex ? { map: glowTex } : {}),
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const halos = new THREE.Points(haloGeo, haloMat);
    halos.name = 'spectator-light-halos';
    this.group.add(halos);
    this.disposables.push(haloGeo, haloMat);
    if (glowTex) this.disposables.push(glowTex);

    // 6. Four subtle warm cluster lights illuminating the foreground families & grass
    const clusterCoords: Array<[number, number, number]> = [
      [-7.2, 1.45, -5.0],
      [7.2, 1.45, -5.0],
      [-13.2, 1.45, -3.8],
      [13.2, 1.45, -3.8],
    ];
    for (const [cx, cy, cz] of clusterCoords) {
      const light = new THREE.PointLight(0xffcb88, 2.6, 7.5, 1.7);
      light.position.set(cx, cy, cz);
      this.group.add(light);
      this.clusterLights.push(light);
    }

    // Initialize halo positions from resting pose
    this.group.updateMatrixWorld(true);
    this.syncHaloPositions();
  }

  getStats(): SpectatorStats {
    let adults = 0;
    let kids = 0;
    for (const s of SPECTATOR_SPECS) {
      if (s.age === 'adult') adults++;
      else kids++;
    }
    return {
      total: SPECTATOR_SPECS.length,
      adults,
      kids,
      farShore: FAR_SHORE_COUNT,
    };
  }

  setQuality(quality: GraphicsQuality): void {
    for (let i = 0; i < this.clusterLights.length; i++) {
      // In balanced mode keep only the inner 2 pier-side family cluster lights
      this.clusterLights[i].visible = quality === 'high' || i < 2;
    }
  }

  update(dt: number, elapsedSec: number, focus: SpectatorWatchFocus): void {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    const lerpAlpha = 1 - Math.exp(-5.0 * safeDt);
    const excitement = Math.min(1, Math.max(0, focus.excitement));

    for (const rig of this.rigs) {
      const { spec } = rig;
      const target = computeHeadLookAngles(
        spec.x,
        GROUND_Y,
        spec.z,
        spec.baseYaw,
        focus.burstPos,
        excitement,
      );
      rig.headPitch += (target.pitch - rig.headPitch) * lerpAlpha;
      rig.headYaw += (target.yaw - rig.headYaw) * lerpAlpha;
      rig.headPivot.rotation.set(rig.headPitch, rig.headYaw, 0);

      // Arm lift & cheering wave during bursts (kids wave wider and hop excitedly)
      const isKid = spec.age === 'kid';
      const waveAmp = (isKid ? 0.24 : 0.1) * (0.35 + excitement * 0.65);
      const waveFreq = isKid ? 4.6 : 2.1;
      const wave = Math.sin(elapsedSec * waveFreq + spec.phase) * waveAmp;
      const targetArmX = rig.baseArmX + (isKid ? 0.42 : 0.28) * excitement;
      rig.armX += (targetArmX - rig.armX) * lerpAlpha;
      rig.lightArmPivot.rotation.set(rig.armX + wave * 0.45, 0, rig.baseArmZ + wave * spec.handSide);

      // Cute excited hops for kids when fireworks burst
      const targetHop =
        isKid && excitement > 0.35
          ? Math.abs(Math.sin(elapsedSec * 7.5 + spec.phase)) * 0.08 * excitement
          : 0;
      rig.hopOffset += (targetHop - rig.hopOffset) * Math.min(1, lerpAlpha * 2.0);
      rig.root.position.y = GROUND_Y + rig.hopOffset;

      // Subtle light shimmer & lively sparkler twinkle
      if (spec.lightKind === 'sparkler') {
        const twinkle =
          2.2 +
          0.7 * Math.sin(elapsedSec * 23.0 + spec.phase * 3.0) +
          0.7 * Math.abs(Math.sin(elapsedSec * 37.0 + spec.phase));
        rig.emissiveMat.emissiveIntensity = twinkle;
      } else if (spec.lightKind === 'lantern') {
        const flicker = 0.9 + 0.12 * Math.sin(elapsedSec * 4.8 + spec.phase);
        rig.emissiveMat.emissiveIntensity = rig.baseEmissiveIntensity * flicker;
      } else {
        const pulse = 0.94 + 0.08 * Math.sin(elapsedSec * 3.2 + spec.phase);
        rig.emissiveMat.emissiveIntensity = rig.baseEmissiveIntensity * pulse;
      }
    }

    // Gentle sway for far-shore lights
    for (let i = 0; i < this.farEntries.length; i++) {
      const f = this.farEntries[i];
      const sway = Math.sin(elapsedSec * 2.0 + f.phase) * (0.28 + excitement * 0.42);
      const lift = excitement * 0.35;
      const lx = f.x + 0.45 + sway;
      const ly = f.y + 1.75 * f.heightScale + lift;
      const lz = f.z + 0.2;
      this.dummy.position.set(lx, ly, lz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(f.heightScale < 0.8 ? 0.85 : 1.0);
      this.dummy.updateMatrix();
      this.farLightMesh.setMatrixAt(i, this.dummy.matrix);

      const hIdx = SPECTATOR_SPECS.length + i;
      this.haloPositions[hIdx * 3] = lx;
      this.haloPositions[hIdx * 3 + 1] = ly;
      this.haloPositions[hIdx * 3 + 2] = lz;
    }
    this.farLightMesh.instanceMatrix.needsUpdate = true;

    // Gentle flicker on foreground family cluster lights
    for (let i = 0; i < this.clusterLights.length; i++) {
      const f = 0.92 + 0.08 * Math.sin(elapsedSec * 4.2 + i * 1.9);
      this.clusterLights[i].intensity = 2.6 * f;
    }

    this.group.updateMatrixWorld(true);
    this.syncHaloPositions();
  }

  private syncHaloPositions(): void {
    for (let i = 0; i < this.rigs.length; i++) {
      this.rigs[i].lightTip.getWorldPosition(this.tmpVec);
      this.haloPositions[i * 3] = this.tmpVec.x;
      this.haloPositions[i * 3 + 1] = this.tmpVec.y;
      this.haloPositions[i * 3 + 2] = this.tmpVec.z;
    }
    this.haloAttr.needsUpdate = true;
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
