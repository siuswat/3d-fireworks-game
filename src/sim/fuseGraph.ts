import type {
  FireworkState,
  FuseNodeRef,
  FuseSegment,
  FuseSpeedId,
  PlacedFirework,
  Vec3,
} from '../types/fireworks';
import { clampSimDt } from './ballistics';
import { FUSE_SPEEDS_MPS, LEAD_IN_FUSE_SECONDS } from './catalog';

export interface FuseStepEvents {
  startedBurningIds: string[];
  triggeredFireworkIds: string[];
  activeSparks: Vec3[];
  segmentProgress: Map<string, { fromA: number; fromB: number }>;
}

interface SegmentRuntime {
  segment: FuseSegment;
  posA: Vec3;
  posB: Vec3;
  lengthM: number;
  burnA: boolean;
  burnB: boolean;
  progressA: number; // 0..1 from A toward B
  progressB: number; // 0..1 from B toward A
  reachedA: boolean;
  reachedB: boolean;
}

interface WaveEntry {
  id: string;
  remainingSec: number;
}

function refKey(ref: FuseNodeRef): string {
  return ref.type === 'firework' ? `fw:${ref.id}` : `wp:${ref.id}`;
}

export class FuseSimulation {
  private fireworks = new Map<string, PlacedFirework>();
  private states = new Map<string, FireworkState>();
  private leadInRemaining = new Map<string, number>();
  private segments = new Map<string, SegmentRuntime>();
  private waveQueue: WaveEntry[] = [];
  private waypointLit = new Set<string>();

  setLayout(fireworks: PlacedFirework[], segments: FuseSegment[]): void {
    this.fireworks.clear();
    this.states.clear();
    this.leadInRemaining.clear();
    this.segments.clear();
    this.waveQueue = [];
    this.waypointLit.clear();

    for (const fw of fireworks) {
      this.fireworks.set(fw.id, { ...fw });
      this.states.set(fw.id, 'armed');
    }

    for (const seg of segments) {
      const posA = this.resolveNodePos(seg.a);
      const posB = this.resolveNodePos(seg.b);
      if (!posA || !posB) continue;
      const dx = posB.x - posA.x;
      const dy = posB.y - posA.y;
      const dz = posB.z - posA.z;
      const lengthM = Math.max(0.25, Math.hypot(dx, dy, dz));
      this.segments.set(seg.id, {
        segment: seg,
        posA,
        posB,
        lengthM,
        burnA: false,
        burnB: false,
        progressA: 0,
        progressB: 0,
        reachedA: false,
        reachedB: false,
      });
    }
  }

  private resolveNodePos(ref: FuseNodeRef): Vec3 | null {
    if (ref.type === 'waypoint') {
      return { x: ref.pos.x, y: ref.pos.y, z: ref.pos.z };
    }
    const fw = this.fireworks.get(ref.id);
    if (!fw) return null;
    return { x: fw.x, y: fw.y + 0.08, z: fw.z };
  }

  addFirework(fw: PlacedFirework): void {
    this.fireworks.set(fw.id, { ...fw });
    if (!this.states.has(fw.id)) {
      this.states.set(fw.id, 'armed');
    }
  }

  removeFirework(id: string): void {
    this.fireworks.delete(id);
    this.states.delete(id);
    this.leadInRemaining.delete(id);
    this.waveQueue = this.waveQueue.filter((e) => e.id !== id);
    for (const [segId, rt] of [...this.segments.entries()]) {
      if (
        (rt.segment.a.type === 'firework' && rt.segment.a.id === id) ||
        (rt.segment.b.type === 'firework' && rt.segment.b.id === id)
      ) {
        this.segments.delete(segId);
      }
    }
  }

  addSegment(seg: FuseSegment): void {
    const posA = this.resolveNodePos(seg.a);
    const posB = this.resolveNodePos(seg.b);
    if (!posA || !posB) return;
    const lengthM = Math.max(0.25, Math.hypot(posB.x - posA.x, posB.y - posA.y, posB.z - posA.z));
    this.segments.set(seg.id, {
      segment: seg,
      posA,
      posB,
      lengthM,
      burnA: false,
      burnB: false,
      progressA: 0,
      progressB: 0,
      reachedA: false,
      reachedB: false,
    });
  }

  getSegmentProgress(segmentId: string): { fromA: number; fromB: number } {
    const rt = this.segments.get(segmentId);
    if (!rt) return { fromA: 0, fromB: 0 };
    return { fromA: rt.progressA, fromB: rt.progressB };
  }

  getFireworkState(id: string): FireworkState {
    return this.states.get(id) ?? 'armed';
  }

  markSpent(fireworkId: string): void {
    if (this.states.has(fireworkId)) {
      this.states.set(fireworkId, 'spent');
    }
  }

  igniteFirework(id: string, immediate = false): boolean {
    const state = this.states.get(id);
    if (state !== 'armed') return false;

    if (immediate) {
      this.states.set(id, 'firing');
      this.igniteAdjacentSegments(`fw:${id}`);
      return true;
    }

    this.states.set(id, 'burning');
    this.leadInRemaining.set(id, LEAD_IN_FUSE_SECONDS);
    this.igniteAdjacentSegments(`fw:${id}`);
    return true;
  }

  igniteSegmentEnd(segmentId: string, fromEnd: 'a' | 'b'): boolean {
    const rt = this.segments.get(segmentId);
    if (!rt) return false;
    const ref = fromEnd === 'a' ? rt.segment.a : rt.segment.b;
    const alreadyLit = fromEnd === 'a' ? rt.burnA : rt.burnB;
    if (alreadyLit || rt.progressA + rt.progressB >= 1) return false;
    if (fromEnd === 'a') {
      rt.burnA = true;
      rt.reachedA = true;
    } else {
      rt.burnB = true;
      rt.reachedB = true;
    }
    const key = refKey(ref);
    if (ref.type === 'waypoint') {
      this.waypointLit.add(key);
    }
    this.igniteAdjacentSegments(key);
    return true;
  }

  fireAll(): string[] {
    const triggered: string[] = [];
    for (const id of this.fireworks.keys()) {
      if (this.states.get(id) === 'armed' || this.states.get(id) === 'burning') {
        this.states.set(id, 'firing');
        this.leadInRemaining.delete(id);
        this.igniteAdjacentSegments(`fw:${id}`);
        triggered.push(id);
      }
    }
    this.waveQueue = [];
    return triggered;
  }

  fireWave(staggerSec = 0.35): void {
    this.waveQueue = [];
    const sorted = [...this.fireworks.values()]
      .filter((fw) => this.states.get(fw.id) === 'armed')
      .sort((a, b) => a.x - b.x || a.z - b.z);
    sorted.forEach((fw, index) => {
      this.waveQueue.push({
        id: fw.id,
        remainingSec: index * Math.max(0.05, staggerSec),
      });
    });
  }

  reArmAll(): void {
    this.waveQueue = [];
    this.leadInRemaining.clear();
    this.waypointLit.clear();
    for (const id of this.fireworks.keys()) {
      this.states.set(id, 'armed');
    }
    for (const rt of this.segments.values()) {
      rt.burnA = false;
      rt.burnB = false;
      rt.progressA = 0;
      rt.progressB = 0;
      rt.reachedA = false;
      rt.reachedB = false;
    }
  }

  private igniteAdjacentSegments(nodeKey: string): void {
    for (const rt of this.segments.values()) {
      if (refKey(rt.segment.a) === nodeKey && !rt.burnA && rt.progressA + rt.progressB < 1) {
        rt.burnA = true;
        rt.reachedA = true;
      }
      if (refKey(rt.segment.b) === nodeKey && !rt.burnB && rt.progressA + rt.progressB < 1) {
        rt.burnB = true;
        rt.reachedB = true;
      }
    }
  }

  private reachNode(ref: FuseNodeRef, startedBurningIds: string[]): void {
    if (ref.type === 'firework') {
      if (this.states.get(ref.id) === 'armed') {
        this.states.set(ref.id, 'burning');
        this.leadInRemaining.set(ref.id, LEAD_IN_FUSE_SECONDS);
        startedBurningIds.push(ref.id);
        this.igniteAdjacentSegments(refKey(ref));
      }
      return;
    }

    const key = refKey(ref);
    if (!this.waypointLit.has(key)) {
      this.waypointLit.add(key);
      this.igniteAdjacentSegments(key);
    }
  }

  step(dt: number, fuseSpeed: FuseSpeedId): FuseStepEvents {
    const stepDt = clampSimDt(dt);
    const speedMps = FUSE_SPEEDS_MPS[fuseSpeed] ?? FUSE_SPEEDS_MPS.standard;
    const startedBurningIds: string[] = [];
    const triggeredFireworkIds: string[] = [];
    const activeSparks: Vec3[] = [];
    const segmentProgress = new Map<string, { fromA: number; fromB: number }>();

    if (stepDt <= 0) {
      return { startedBurningIds, triggeredFireworkIds, activeSparks, segmentProgress };
    }

    // 1. Advance remote wave triggers
    if (this.waveQueue.length > 0) {
      const nextQueue: WaveEntry[] = [];
      for (const entry of this.waveQueue) {
        entry.remainingSec -= stepDt;
        if (entry.remainingSec <= 0) {
          if (this.igniteFirework(entry.id, true)) {
            triggeredFireworkIds.push(entry.id);
          }
        } else {
          nextQueue.push(entry);
        }
      }
      this.waveQueue = nextQueue;
    }

    // 2. Advance firework lead-in fuses
    for (const [id, rem] of [...this.leadInRemaining.entries()]) {
      if (this.states.get(id) !== 'burning') {
        this.leadInRemaining.delete(id);
        continue;
      }
      const nextRem = rem - stepDt;
      const fw = this.fireworks.get(id);
      if (nextRem <= 0) {
        this.leadInRemaining.delete(id);
        this.states.set(id, 'firing');
        triggeredFireworkIds.push(id);
      } else {
        this.leadInRemaining.set(id, nextRem);
        if (fw) {
          const frac = nextRem / LEAD_IN_FUSE_SECONDS;
          activeSparks.push({ x: fw.x + 0.08 * frac, y: fw.y + 0.14, z: fw.z + 0.08 * frac });
        }
      }
    }

    // 3. Advance burning visco fuse cords (handles loops & collisions safely)
    for (const [segId, rt] of this.segments.entries()) {
      const deltaFrac = (speedMps * stepDt) / rt.lengthM;
      if (rt.burnA && rt.progressA + rt.progressB < 1) {
        rt.progressA = Math.min(1 - rt.progressB, rt.progressA + deltaFrac);
        const t = rt.progressA;
        activeSparks.push({
          x: rt.posA.x + (rt.posB.x - rt.posA.x) * t,
          y: rt.posA.y + (rt.posB.y - rt.posA.y) * t + 0.03,
          z: rt.posA.z + (rt.posB.z - rt.posA.z) * t,
        });
        if (rt.progressA >= 1 && !rt.reachedB) {
          rt.reachedB = true;
          rt.burnA = false;
          this.reachNode(rt.segment.b, startedBurningIds);
        } else if (rt.progressA + rt.progressB >= 1) {
          rt.burnA = false;
          rt.burnB = false;
        }
      }

      if (rt.burnB && rt.progressA + rt.progressB < 1) {
        rt.progressB = Math.min(1 - rt.progressA, rt.progressB + deltaFrac);
        const t = 1 - rt.progressB;
        activeSparks.push({
          x: rt.posA.x + (rt.posB.x - rt.posA.x) * t,
          y: rt.posA.y + (rt.posB.y - rt.posA.y) * t + 0.03,
          z: rt.posA.z + (rt.posB.z - rt.posA.z) * t,
        });
        if (rt.progressB >= 1 && !rt.reachedA) {
          rt.reachedA = true;
          rt.burnB = false;
          this.reachNode(rt.segment.a, startedBurningIds);
        } else if (rt.progressA + rt.progressB >= 1) {
          rt.burnA = false;
          rt.burnB = false;
        }
      }

      segmentProgress.set(segId, { fromA: rt.progressA, fromB: rt.progressB });
    }

    return { startedBurningIds, triggeredFireworkIds, activeSparks, segmentProgress };
  }
}
