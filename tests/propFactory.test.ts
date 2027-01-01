import { describe, it, expect } from 'vitest';
import { FIREWORK_CATALOG } from '../src/sim/catalog';
import {
  createFireworkProp,
  createFuseSegmentVisual,
  createGhostProp,
  createPlacementPulse,
} from '../src/scene/propFactory';
import type { PlacedFirework } from '../src/types/fireworks';

describe('propFactory', () => {
  it('builds distinct 3D visuals for all 11 firework kinds with valid anchors, states, selection, and spin targets', () => {
    for (const item of FIREWORK_CATALOG) {
      const fw: PlacedFirework = {
        id: `test-${item.kind}`,
        kind: item.kind,
        x: 0,
        y: 0,
        z: 0,
        yawDeg: 15,
        tiltDeg: 15,
        palette: item.defaultPalette,
        burstShape: item.defaultBurstShape,
      };
      const visual = createFireworkProp(fw);
      expect(visual.group.userData.fireworkId).toBe(fw.id);
      expect(Number.isFinite(visual.fuseNozzleLocal.y)).toBe(true);
      expect(Number.isFinite(visual.launchOriginLocal.y)).toBe(true);
      expect(visual.group.children.length).toBeGreaterThanOrEqual(2);

      if (item.kind === 'spinner' || item.kind === 'wheel') {
        expect(visual.spinTarget).toBeDefined();
      }

      visual.setState('burning');
      visual.setState('firing');
      visual.setState('spent');
      visual.setState('armed');
      visual.setSelected(true);
      visual.setSelected(false);
      visual.setFirecrackerProgress?.(0.6);
      expect(() => visual.dispose()).not.toThrow();

      const ghost = createGhostProp(item.kind);
      expect(ghost.children.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('builds charring fuse segments and expanding placement pulse rings', () => {
    const fuse = createFuseSegmentVisual({ x: 0, y: 0.1, z: 0 }, { x: 4, y: 0.1, z: 1 });
    expect(fuse.group.children.length).toBeGreaterThanOrEqual(2);
    expect(() => fuse.updateBurn(0.4, 0.2)).not.toThrow();
    expect(() => fuse.dispose()).not.toThrow();

    const pulse = createPlacementPulse({ x: 1, y: 0.02, z: 2 });
    expect(pulse.update(0.1)).toBe(true);
    expect(pulse.update(1.0)).toBe(false);
    expect(() => pulse.dispose()).not.toThrow();
  });
});
