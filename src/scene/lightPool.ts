import * as THREE from 'three';
import type { Vec3 } from '../types/fireworks';

interface LightSlot {
  light: THREE.PointLight;
  intensity: number;
  decayRate: number;
  sustainedKey: string | null;
}

export class DynamicLightPool {
  private readonly slots: LightSlot[] = [];
  private readonly sustained = new Map<
    string,
    { pos: Vec3; colorHex: number; intensity: number; distance: number }
  >();

  constructor(parent: THREE.Object3D, poolSize = 10) {
    for (let i = 0; i < poolSize; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 40, 1.4);
      light.position.set(0, -100, 0);
      parent.add(light);
      this.slots.push({
        light,
        intensity: 0,
        decayRate: 2.0,
        sustainedKey: null,
      });
    }
  }

  flash(
    pos: Vec3,
    colorHex: number,
    intensity: number,
    distance: number,
    decayRate: number,
  ): void {
    // Pick an idle flash slot first, otherwise recycle the weakest non-sustained slot
    let chosen: LightSlot | null = null;
    for (const slot of this.slots) {
      if (slot.sustainedKey !== null) continue;
      if (slot.intensity <= 0.01) {
        chosen = slot;
        break;
      }
      if (!chosen || slot.intensity < chosen.intensity) {
        chosen = slot;
      }
    }
    if (!chosen) {
      chosen = this.slots[0];
    }
    chosen.sustainedKey = null;
    chosen.intensity = intensity;
    chosen.decayRate = Math.max(0.25, decayRate);
    chosen.light.color.setHex(colorHex);
    chosen.light.position.set(pos.x, pos.y, pos.z);
    chosen.light.distance = distance;
    chosen.light.intensity = intensity;
  }

  setSustained(
    key: string,
    pos: Vec3,
    colorHex: number,
    intensity: number,
    distance: number,
  ): void {
    this.sustained.set(key, { pos: { ...pos }, colorHex, intensity, distance });
    let slot = this.slots.find((s) => s.sustainedKey === key);
    if (!slot) {
      slot = this.slots.find((s) => s.sustainedKey === null && s.intensity <= 0.05);
    }
    if (!slot) {
      slot = this.slots
        .filter((s) => s.sustainedKey === null)
        .sort((a, b) => a.intensity - b.intensity)[0];
    }
    if (!slot) {
      slot = this.slots[this.slots.length - 1];
    }
    slot.sustainedKey = key;
    slot.intensity = intensity;
    slot.decayRate = 0;
    slot.light.color.setHex(colorHex);
    slot.light.position.set(pos.x, pos.y, pos.z);
    slot.light.distance = distance;
    slot.light.intensity = intensity;
  }

  clearSustained(key: string): void {
    this.sustained.delete(key);
    for (const slot of this.slots) {
      if (slot.sustainedKey === key) {
        slot.sustainedKey = null;
        slot.intensity = 0;
        slot.light.intensity = 0;
      }
    }
  }

  resetAll(): void {
    this.sustained.clear();
    for (const slot of this.slots) {
      slot.sustainedKey = null;
      slot.intensity = 0;
      slot.light.intensity = 0;
      slot.light.position.set(0, -100, 0);
    }
  }

  update(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    for (const slot of this.slots) {
      if (slot.sustainedKey !== null) {
        const entry = this.sustained.get(slot.sustainedKey);
        if (!entry) {
          slot.sustainedKey = null;
          slot.intensity = 0;
          slot.light.intensity = 0;
        } else {
          slot.intensity = entry.intensity;
          slot.light.intensity = entry.intensity;
          slot.light.color.setHex(entry.colorHex);
          slot.light.position.set(entry.pos.x, entry.pos.y, entry.pos.z);
          slot.light.distance = entry.distance;
        }
        continue;
      }

      if (slot.intensity > 0) {
        slot.intensity *= Math.exp(-slot.decayRate * safeDt);
        if (slot.intensity < 0.02) {
          slot.intensity = 0;
        }
        slot.light.intensity = slot.intensity;
      }
    }
  }
}
