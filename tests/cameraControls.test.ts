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

  it('suppresses onTapCanvas when releasing the final finger of a 2-finger pinch gesture', async () => {
    const THREE = await import('three');
    const { HybridCameraController } = await import('../src/controls/cameraControls');

    const listeners = new Map<string, Array<(e: unknown) => void>>();
    const fakeCanvas = {
      addEventListener: (t: string, fn: (e: unknown) => void) => {
        const arr = listeners.get(t) ?? [];
        arr.push(fn);
        listeners.set(t, arr);
      },
      removeEventListener: () => {},
    } as unknown as HTMLCanvasElement;

    const prevWin = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: { addEventListener: () => {}, removeEventListener: () => {} },
      configurable: true,
    });

    try {
      const cam = new THREE.PerspectiveCamera(54, 1.4, 0.1, 200);
      let taps = 0;
      const ctrl = new HybridCameraController(cam, fakeCanvas, {
        onTapCanvas: () => {
          taps++;
        },
        onHoverCanvas: () => {},
        onHoverLeave: () => {},
      });

      const emit = (type: string, ev: Record<string, unknown>) => {
        for (const fn of listeners.get(type) ?? []) fn(ev);
      };

      // Touch finger 1 & finger 2 down, then release finger 2, then quickly release finger 1 at start pos
      emit('pointerdown', { pointerId: 1, clientX: 200, clientY: 200, button: 0, pointerType: 'touch' });
      emit('pointerdown', { pointerId: 2, clientX: 350, clientY: 200, button: 0, pointerType: 'touch' });
      emit('pointerup', { pointerId: 2, clientX: 380, clientY: 200, button: 0, pointerType: 'touch' });
      emit('pointerup', { pointerId: 1, clientX: 200, clientY: 200, button: 0, pointerType: 'touch' });

      expect(taps).toBe(0);

      // A subsequent normal 1-finger tap should still fire
      emit('pointerdown', { pointerId: 3, clientX: 240, clientY: 260, button: 0, pointerType: 'touch' });
      emit('pointerup', { pointerId: 3, clientX: 242, clientY: 261, button: 0, pointerType: 'touch' });
      expect(taps).toBe(1);
      ctrl.dispose();
    } finally {
      Object.defineProperty(globalThis, 'window', { value: prevWin, configurable: true });
    }
  });
});
