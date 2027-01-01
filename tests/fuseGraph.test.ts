import { describe, it, expect } from 'vitest';
import { LEAD_IN_FUSE_SECONDS } from '../src/sim/catalog';
import { FuseSimulation } from '../src/sim/fuseGraph';
import type { FuseSegment, PlacedFirework } from '../src/types/fireworks';

function makeFw(id: string, x: number, z = 0): PlacedFirework {
  return { id, kind: 'mortar', x, y: 0, z, yawDeg: 0, tiltDeg: 0, palette: 'goldBrocade', burstShape: 'peony' };
}

function advance(sim: FuseSimulation, totalSec: number, speed: 'slow' | 'standard' | 'fast' = 'standard') {
  const triggered: string[] = [];
  let t = 0;
  while (t < totalSec - 1e-6) {
    const dt = Math.min(0.04, totalSec - t);
    const ev = sim.step(dt, speed);
    triggered.push(...ev.triggeredFireworkIds);
    t += dt;
  }
  return triggered;
}

describe('FuseSimulation', () => {
  it('burns down the 1.8s lead-in fuse before triggering and clamps dt spikes', () => {
    const sim = new FuseSimulation();
    sim.setLayout([makeFw('a', 0)], []);
    expect(sim.igniteFirework('a')).toBe(true);
    expect(sim.getFireworkState('a')).toBe('burning');

    // Review Focus #3: a huge dt spike (5.0s) must clamp to <= 0.05s so lead-in never vanishes in 1 step
    const spiked = sim.step(5.0, 'standard');
    expect(spiked.triggeredFireworkIds).toEqual([]);
    expect(sim.getFireworkState('a')).toBe('burning');

    const before = advance(sim, LEAD_IN_FUSE_SECONDS - 0.15);
    expect(before).toEqual([]);
    const after = advance(sim, 0.25);
    expect(after).toEqual(['a']);
    expect(sim.getFireworkState('a')).toBe('firing');
  });

  it('propagates linear chains at slow, standard, and fast fuse speeds', () => {
    const fws = [makeFw('a', 0), makeFw('b', 4), makeFw('c', 8)];
    const segs: FuseSegment[] = [
      { id: 's1', a: { type: 'firework', id: 'a' }, b: { type: 'firework', id: 'b' } },
      { id: 's2', a: { type: 'firework', id: 'b' }, b: { type: 'firework', id: 'c' } },
    ];

    const simSlow = new FuseSimulation();
    simSlow.setLayout(fws, segs);
    simSlow.igniteFirework('a', true);
    expect(simSlow.getFireworkState('a')).toBe('firing');
    // At 1.0 m/s, 4m takes 4s to reach B, plus 1.8s lead-in = ~5.8s
    expect(advance(simSlow, 3.5, 'slow')).toEqual([]);
    expect(advance(simSlow, 3.0, 'slow')).toContain('b');

    const simFast = new FuseSimulation();
    simFast.setLayout(fws, segs);
    simFast.igniteFirework('a', true);
    expect(simFast.getFireworkState('a')).toBe('firing');
    // At 4.0 m/s, 4m takes 1s to reach B (+1.8s lead-in), 8m reaches C at 2s (+1.8s lead-in = 3.8s)
    const fastTriggers = advance(simFast, 4.5, 'fast');
    expect(fastTriggers).toEqual(['b', 'c']);
  });

  it('handles cyclic and branching fuse graphs without infinite loops or double firing', () => {
    const fws = [makeFw('a', 0, 0), makeFw('b', 2, 0), makeFw('c', 1, 2)];
    const segs: FuseSegment[] = [
      { id: 'ab', a: { type: 'firework', id: 'a' }, b: { type: 'firework', id: 'b' } },
      { id: 'bc', a: { type: 'firework', id: 'b' }, b: { type: 'firework', id: 'c' } },
      { id: 'ca', a: { type: 'firework', id: 'c' }, b: { type: 'firework', id: 'a' } },
    ];
    const sim = new FuseSimulation();
    sim.setLayout(fws, segs);
    sim.igniteFirework('a');
    const triggers = advance(sim, 10, 'fast');
    expect(triggers.sort()).toEqual(['a', 'b', 'c']);
    expect(new Set(triggers).size).toBe(3);
  });

  it('fires left-to-right waves at 0.35s stagger and cancels everything cleanly on reArmAll', () => {
    const fws = [makeFw('right', 6), makeFw('left', -6), makeFw('mid', 0)];
    const sim = new FuseSimulation();
    sim.setLayout(fws, []);
    sim.fireWave(0.35);

    const waveTriggers = advance(sim, 1.0, 'standard');
    expect(waveTriggers).toEqual(['left', 'mid', 'right']);

    // Review Focus #4: reArmAll mid-burn restores clean armed state
    sim.reArmAll();
    expect(sim.getFireworkState('left')).toBe('armed');
    expect(sim.getFireworkState('mid')).toBe('armed');
    expect(sim.getFireworkState('right')).toBe('armed');

    sim.igniteFirework('left');
    sim.step(0.04, 'standard');
    expect(sim.getFireworkState('left')).toBe('burning');

    sim.reArmAll();
    expect(sim.getFireworkState('left')).toBe('armed');
    expect(advance(sim, 3.0, 'standard')).toEqual([]);

    // Can re-ignite cleanly after reArmAll
    expect(sim.igniteFirework('left')).toBe(true);
    expect(advance(sim, 2.2, 'standard')).toEqual(['left']);
  });
});
