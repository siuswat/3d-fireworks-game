import { describe, it, expect } from 'vitest';
import { FIREWORK_CATALOG } from '../src/sim/catalog';
import { PyroParticleSystem } from '../src/pyrotechnics/particleSystem';
import { PyroRuntime } from '../src/pyrotechnics/pyroRuntime';
import type { PlacedFirework, PyroSoundEvent } from '../src/types/fireworks';
import * as THREE from 'three';

describe('PyroRuntime', () => {
  it('triggers and completes every one of the 11 firework kinds with sparks, lights, and audio', () => {
    for (const item of FIREWORK_CATALOG) {
      const particles = new PyroParticleSystem(4000, 120);
      const sounds: PyroSoundEvent[] = [];
      let flashCount = 0;
      let sustainedCount = 0;
      const spentIds: string[] = [];
      let spinUpdates = 0;
      let crackerUpdates = 0;

      const runtime = new PyroRuntime(particles, {
        onSound: (e) => sounds.push(e),
        onFlashLight: () => {
          flashCount++;
        },
        onSustainedLight: () => {
          sustainedCount++;
        },
        onClearLight: () => {},
        onFireworkSpent: (id) => spentIds.push(id),
        onPropSpinUpdate: () => {
          spinUpdates++;
        },
        onFirecrackerProgress: () => {
          crackerUpdates++;
        },
      });

      const fw: PlacedFirework = {
        id: `fw-${item.kind}`,
        kind: item.kind,
        x: 0,
        y: 0,
        z: 0,
        yawDeg: 0,
        tiltDeg: 0,
        palette: item.defaultPalette,
        burstShape: item.defaultBurstShape,
      };
      runtime.triggerFirework(fw, { x: 0, y: 0.4, z: 0 });

      let maxSparks = 0;
      const flashColor = new THREE.Color(0xffffff);
      for (let i = 0; i < 400; i++) {
        runtime.update(0.04);
        particles.update(0.04, flashColor, 0.2);
        maxSparks = Math.max(maxSparks, particles.getActiveSparkCount());
        if (spentIds.includes(fw.id)) break;
      }

      expect(maxSparks, `kind=${item.kind} emitted sparks`).toBeGreaterThan(10);
      expect(sounds.length, `kind=${item.kind} emitted sounds`).toBeGreaterThan(0);
      expect(flashCount + sustainedCount, `kind=${item.kind} emitted light`).toBeGreaterThan(0);
      expect(spentIds, `kind=${item.kind} completed`).toContain(fw.id);

      if (item.kind === 'spinner' || item.kind === 'wheel') {
        expect(spinUpdates).toBeGreaterThan(5);
      }
      if (item.kind === 'firecracker') {
        expect(crackerUpdates).toBeGreaterThan(5);
      }

      particles.dispose();
    }
  });

  it('cancels all active shots immediately when reset() is called mid-cake', () => {
    const particles = new PyroParticleSystem(2000, 60);
    const sounds: PyroSoundEvent[] = [];
    const spentIds: string[] = [];
    const runtime = new PyroRuntime(particles, {
      onSound: (e) => sounds.push(e),
      onFlashLight: () => {},
      onSustainedLight: () => {},
      onClearLight: () => {},
      onFireworkSpent: (id) => spentIds.push(id),
      onPropSpinUpdate: () => {},
      onFirecrackerProgress: () => {},
    });

    runtime.triggerFirework(
      { id: 'cake-1', kind: 'cake', x: 0, y: 0, z: 0, yawDeg: 0, tiltDeg: 0, palette: 'rainbow' },
      { x: 0, y: 0.3, z: 0 },
    );
    for (let i = 0; i < 15; i++) runtime.update(0.04);

    sounds.length = 0;
    runtime.reset();
    particles.clear();
    expect(particles.getActiveSparkCount()).toBe(0);

    for (let i = 0; i < 300; i++) runtime.update(0.04);
    expect(sounds).toEqual([]);
    expect(spentIds).toEqual([]);
    particles.dispose();
  });

  it('rotates firecracker pop positions by yawDeg so effects stay aligned with rotated props', () => {
    const particles = new PyroParticleSystem(1000, 30);
    const snapPositions: Array<{ x: number; z: number }> = [];
    const runtime = new PyroRuntime(particles, {
      onSound: (e) => {
        if (e.kind === 'firecrackerSnap') snapPositions.push({ x: e.pos.x, z: e.pos.z });
      },
      onFlashLight: () => {},
      onSustainedLight: () => {},
      onClearLight: () => {},
      onFireworkSpent: () => {},
      onPropSpinUpdate: () => {},
      onFirecrackerProgress: () => {},
    });

    // At yawDeg = 90, local +X rotates to world -Z, so Z span must exceed X span significantly
    runtime.triggerFirework(
      { id: 'fc-90', kind: 'firecracker', x: 0, y: 0, z: 0, yawDeg: 90, tiltDeg: 0, palette: 'crimson' },
      { x: 0, y: 0.06, z: 0 },
    );
    for (let i = 0; i < 120; i++) runtime.update(0.04);
    expect(snapPositions.length).toBeGreaterThan(10);
    const xSpan = Math.max(...snapPositions.map((p) => p.x)) - Math.min(...snapPositions.map((p) => p.x));
    const zSpan = Math.max(...snapPositions.map((p) => p.z)) - Math.min(...snapPositions.map((p) => p.z));
    expect(zSpan).toBeGreaterThan(xSpan * 1.4);
    particles.dispose();
  });
});
