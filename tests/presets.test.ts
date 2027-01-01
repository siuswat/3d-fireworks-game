import { describe, it, expect } from 'vitest';
import {
  BUILT_IN_PRESETS,
  computeNextIdCounter,
  deserializePreset,
  getBuiltInPreset,
  serializePreset,
} from '../src/sim/presets';
import { isPlaceableAt } from '../src/sim/terrain';

describe('show presets and serialization', () => {
  it('places every firework in all 3 built-in presets on valid terrain with valid segments', () => {
    expect(BUILT_IN_PRESETS.map((p) => p.id)).toEqual([
      'welcome-trio',
      'pier-fan-finale',
      'grand-lake-symphony',
    ]);

    for (const preset of BUILT_IN_PRESETS) {
      const ids = new Set(preset.fireworks.map((f) => f.id));
      expect(preset.fireworks.length).toBeGreaterThanOrEqual(3);
      for (const fw of preset.fireworks) {
        expect(isPlaceableAt(fw.x, fw.z)).toBe(true);
      }
      for (const seg of preset.segments) {
        if (seg.a.type === 'firework') expect(ids.has(seg.a.id)).toBe(true);
        if (seg.b.type === 'firework') expect(ids.has(seg.b.id)).toBe(true);
      }
    }

    const welcome = getBuiltInPreset('welcome-trio');
    expect(welcome.fireworks).toHaveLength(3);
    expect(welcome.segments).toHaveLength(2);

    const grand = getBuiltInPreset('grand-lake-symphony');
    const kinds = new Set(grand.fireworks.map((f) => f.kind));
    expect(kinds.has('firecracker')).toBe(true);
    expect(kinds.has('mine')).toBe(true);
    expect(kinds.has('strobe')).toBe(true);
    expect(kinds.has('wheel')).toBe(true);
    expect(kinds.has('saturn')).toBe(true);
    expect(kinds.has('cake')).toBe(true);
    const shapes = new Set(grand.fireworks.map((f) => f.burstShape).filter(Boolean));
    expect(shapes.has('heart')).toBe(true);
    expect(shapes.has('star')).toBe(true);
  });

  it('round-trips valid presets and safely rejects corrupt or invalid payloads', () => {
    const preset = getBuiltInPreset('pier-fan-finale');
    const json = serializePreset(preset);
    const restored = deserializePreset(json);
    expect(restored).not.toBeNull();
    expect(restored?.fireworks.length).toBe(preset.fireworks.length);

    expect(deserializePreset(null)).toBeNull();
    expect(deserializePreset('{bad json')).toBeNull();
    expect(deserializePreset(JSON.stringify({ id: 'x', fireworks: 'nope' }))).toBeNull();

    // Unknown kind and water coordinates are sanitized safely
    const dirty = JSON.stringify({
      id: 'custom',
      name: 'Dirty',
      description: 'test',
      fireworks: [
        { id: 'ok', kind: 'mortar', x: 0, y: 0, z: 0, yawDeg: 0, tiltDeg: 0, palette: 'crimson', burstShape: 'heart' },
        { id: 'badKind', kind: 'nuke', x: 1, y: 0, z: 0, yawDeg: 0, tiltDeg: 0, palette: 'crimson' },
        { id: 'inWater', kind: 'rocket', x: 15, y: 0, z: -20, yawDeg: 0, tiltDeg: 0, palette: 'sapphire' },
      ],
      segments: [
        { id: 's1', a: { type: 'firework', id: 'ok' }, b: { type: 'firework', id: 'badKind' } },
      ],
    });
    const sanitized = deserializePreset(dirty);
    expect(sanitized?.fireworks.map((f) => f.id)).toEqual(['ok']);
    expect(sanitized?.segments).toEqual([]);
  });

  it('computes nextIdCounter strictly past loaded numeric firework, segment, and waypoint IDs', () => {
    const next = computeNextIdCounter(
      [{ id: 'fw-12', kind: 'mortar', x: 0, y: 0, z: 0, yawDeg: 0, tiltDeg: 0, palette: 'crimson' }],
      [{ id: 'seg-27', a: { type: 'firework', id: 'fw-12' }, b: { type: 'waypoint', id: 'wp-34', pos: { x: 1, y: 0, z: 1 } } }],
    );
    expect(next).toBe(35);
    expect(computeNextIdCounter([], [])).toBe(1);
  });
});
