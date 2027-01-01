import type {
  ColorPaletteId,
  FireworkKind,
  FuseNodeRef,
  FuseSegment,
  FuseSpeedId,
  MortarBurstShape,
  PlacedFirework,
  ShowPreset,
} from '../types/fireworks';
import { COLOR_PALETTES, FIREWORK_CATALOG, FUSE_SPEEDS_MPS, MORTAR_SHAPES } from './catalog';
import { getSurfaceHeight, isPlaceableAt } from './terrain';

const VALID_KINDS = new Set<FireworkKind>(FIREWORK_CATALOG.map((c) => c.kind));
const VALID_SHAPES = new Set<MortarBurstShape>(MORTAR_SHAPES.map((s) => s.id));
const VALID_PALETTES = new Set<ColorPaletteId>(COLOR_PALETTES.map((p) => p.id));
const VALID_SPEEDS = new Set<FuseSpeedId>(Object.keys(FUSE_SPEEDS_MPS) as FuseSpeedId[]);

function fw(
  id: string,
  kind: FireworkKind,
  x: number,
  z: number,
  palette: ColorPaletteId,
  opts?: { yawDeg?: number; tiltDeg?: number; burstShape?: MortarBurstShape },
): PlacedFirework {
  return {
    id,
    kind,
    x,
    y: getSurfaceHeight(x, z),
    z,
    yawDeg: opts?.yawDeg ?? 0,
    tiltDeg: opts?.tiltDeg ?? 0,
    palette,
    ...(opts?.burstShape ? { burstShape: opts.burstShape } : {}),
  };
}

function seg(id: string, aFwId: string, bFwId: string): FuseSegment {
  return {
    id,
    a: { type: 'firework', id: aFwId },
    b: { type: 'firework', id: bFwId },
  };
}

export const BUILT_IN_PRESETS: readonly ShowPreset[] = [
  {
    id: 'welcome-trio',
    name: 'Welcome Trio',
    description: 'Ready-to-light fuse chain: Fountain → 16-Shot Cake → Chrysanthemum Mortar.',
    fuseSpeed: 'standard',
    fireworks: [
      fw('w-fountain', 'fountain', -2.8, 0.8, 'goldBrocade'),
      fw('w-cake', 'cake', 0.0, 0.2, 'rainbow'),
      fw('w-mortar', 'mortar', 3.0, -0.4, 'goldBrocade', { burstShape: 'chrysanthemum' }),
    ],
    segments: [
      seg('w-seg-1', 'w-fountain', 'w-cake'),
      seg('w-seg-2', 'w-cake', 'w-mortar'),
    ],
  },
  {
    id: 'pier-fan-finale',
    name: 'Pier Fan Finale',
    description: 'Symmetrical angled mortars, rockets, and Catherine wheels lighting up the lake.',
    fuseSpeed: 'fast',
    fireworks: [
      fw('pf-wheel-l', 'wheel', -2.3, -12.5, 'goldBrocade', { yawDeg: 0 }),
      fw('pf-wheel-r', 'wheel', 2.3, -12.5, 'amberCrackler', { yawDeg: 0 }),
      fw('pf-m1', 'mortar', -2.1, -18.5, 'sapphire', { tiltDeg: -22, burstShape: 'willow' }),
      fw('pf-m2', 'mortar', -0.9, -19.5, 'crimson', { tiltDeg: -10, burstShape: 'peony' }),
      fw('pf-m3', 'mortar', 0.0, -20.5, 'goldBrocade', { tiltDeg: 0, burstShape: 'doubleRing' }),
      fw('pf-m4', 'mortar', 0.9, -19.5, 'emerald', { tiltDeg: 10, burstShape: 'peony' }),
      fw('pf-m5', 'mortar', 2.1, -18.5, 'sapphire', { tiltDeg: 22, burstShape: 'willow' }),
      fw('pf-rocket-l', 'rocket', -2.2, -9.5, 'crimson', { tiltDeg: -12 }),
      fw('pf-rocket-r', 'rocket', 2.2, -9.5, 'emerald', { tiltDeg: 12 }),
      fw('pf-strobe-c', 'strobe', 0.0, -14.5, 'silverStrobe'),
    ],
    segments: [
      seg('pf-s1', 'pf-strobe-c', 'pf-wheel-l'),
      seg('pf-s2', 'pf-strobe-c', 'pf-wheel-r'),
      seg('pf-s3', 'pf-wheel-l', 'pf-rocket-l'),
      seg('pf-s4', 'pf-wheel-r', 'pf-rocket-r'),
      seg('pf-s5', 'pf-strobe-c', 'pf-m3'),
      seg('pf-s6', 'pf-m3', 'pf-m2'),
      seg('pf-s7', 'pf-m2', 'pf-m1'),
      seg('pf-s8', 'pf-m3', 'pf-m4'),
      seg('pf-s9', 'pf-m4', 'pf-m5'),
    ],
  },
  {
    id: 'grand-lake-symphony',
    name: 'Grand Lake Symphony',
    description: 'Full 11-piece lakeside showcase with firecrackers, mines, strobes, Saturn missiles, heart & star shells.',
    fuseSpeed: 'fast',
    fireworks: [
      fw('gs-cracker', 'firecracker', -5.4, 2.5, 'crimson'),
      fw('gs-spinner', 'spinner', 5.2, 2.5, 'emerald'),
      fw('gs-fount-l', 'fountain', -4.2, -0.8, 'goldBrocade'),
      fw('gs-fount-r', 'fountain', 4.2, -0.8, 'amberCrackler'),
      fw('gs-mine-l', 'mine', -6.8, -1.6, 'amberCrackler', { tiltDeg: -12 }),
      fw('gs-mine-r', 'mine', 6.8, -1.6, 'crimson', { tiltDeg: 12 }),
      fw('gs-strobe-l', 'strobe', -2.3, -10.5, 'silverStrobe'),
      fw('gs-strobe-r', 'strobe', 2.3, -10.5, 'silverStrobe'),
      fw('gs-wheel-l', 'wheel', -2.4, -15.5, 'goldBrocade'),
      fw('gs-wheel-r', 'wheel', 2.4, -15.5, 'sapphire'),
      fw('gs-saturn', 'saturn', 0.0, 1.4, 'silverStrobe'),
      fw('gs-candle-l', 'candle', -2.2, 1.6, 'sapphire', { tiltDeg: -15 }),
      fw('gs-candle-r', 'candle', 2.2, 1.6, 'emerald', { tiltDeg: 15 }),
      fw('gs-cake-l', 'cake', -3.0, -2.6, 'rainbow', { tiltDeg: -10 }),
      fw('gs-cake-r', 'cake', 3.0, -2.6, 'rainbow', { tiltDeg: 10 }),
      fw('gs-rocket', 'rocket', 0.0, -13.0, 'crimson', { tiltDeg: 0 }),
      fw('gs-heart', 'mortar', -1.8, -20.5, 'crimson', { tiltDeg: -10, burstShape: 'heart' }),
      fw('gs-star', 'mortar', 1.8, -20.5, 'goldBrocade', { tiltDeg: 10, burstShape: 'star' }),
      fw('gs-spider', 'mortar', 0.0, -21.8, 'silverStrobe', { tiltDeg: 0, burstShape: 'spider' }),
      fw('gs-crossette', 'mortar', -8.0, -3.2, 'emerald', { tiltDeg: -20, burstShape: 'crossette' }),
      fw('gs-willow', 'mortar', 8.0, -3.2, 'goldBrocade', { tiltDeg: 20, burstShape: 'willow' }),
    ],
    segments: [
      seg('gs-s1', 'gs-cracker', 'gs-fount-l'),
      seg('gs-s2', 'gs-fount-l', 'gs-mine-l'),
      seg('gs-s3', 'gs-fount-l', 'gs-cake-l'),
      seg('gs-s4', 'gs-cake-l', 'gs-crossette'),
      seg('gs-s5', 'gs-spinner', 'gs-fount-r'),
      seg('gs-s6', 'gs-fount-r', 'gs-mine-r'),
      seg('gs-s7', 'gs-fount-r', 'gs-cake-r'),
      seg('gs-s8', 'gs-cake-r', 'gs-willow'),
      seg('gs-s9', 'gs-saturn', 'gs-candle-l'),
      seg('gs-s10', 'gs-saturn', 'gs-candle-r'),
      seg('gs-s11', 'gs-strobe-l', 'gs-wheel-l'),
      seg('gs-s12', 'gs-strobe-r', 'gs-wheel-r'),
      seg('gs-s13', 'gs-rocket', 'gs-heart'),
      seg('gs-s14', 'gs-rocket', 'gs-star'),
      seg('gs-s15', 'gs-heart', 'gs-spider'),
      seg('gs-s16', 'gs-star', 'gs-spider'),
    ],
  },
];

export function getBuiltInPreset(id: string): ShowPreset {
  const found = BUILT_IN_PRESETS.find((p) => p.id === id) ?? BUILT_IN_PRESETS[0];
  return {
    ...found,
    fireworks: found.fireworks.map((f) => ({ ...f })),
    segments: found.segments.map((s) => ({
      id: s.id,
      a: s.a.type === 'firework' ? { ...s.a } : { ...s.a, pos: { ...s.a.pos } },
      b: s.b.type === 'firework' ? { ...s.b } : { ...s.b, pos: { ...s.b.pos } },
    })),
  };
}

export function serializePreset(preset: ShowPreset): string {
  return JSON.stringify(preset);
}

export function computeNextIdCounter(
  fireworks: ReadonlyArray<PlacedFirework>,
  segments: ReadonlyArray<FuseSegment>,
): number {
  let maxId = 0;
  const bump = (id: string) => {
    const m = id.match(/(\d+)$/);
    if (m) {
      const n = Number.parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxId) maxId = n;
    }
  };
  for (const fw of fireworks) bump(fw.id);
  for (const seg of segments) {
    bump(seg.id);
    if (seg.a.type === 'waypoint') bump(seg.a.id);
    if (seg.b.type === 'waypoint') bump(seg.b.id);
  }
  return maxId + 1;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function sanitizeNodeRef(raw: unknown, validFwIds: Set<string>): FuseNodeRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.type === 'firework' && typeof r.id === 'string' && validFwIds.has(r.id)) {
    return { type: 'firework', id: r.id };
  }
  if (r.type === 'waypoint' && typeof r.id === 'string' && r.pos && typeof r.pos === 'object') {
    const p = r.pos as Record<string, unknown>;
    if (isFiniteNum(p.x) && isFiniteNum(p.y) && isFiniteNum(p.z) && isPlaceableAt(p.x, p.z)) {
      return {
        type: 'waypoint',
        id: r.id,
        pos: { x: p.x, y: getSurfaceHeight(p.x, p.z), z: p.z },
      };
    }
  }
  return null;
}

export function deserializePreset(raw: string | null): ShowPreset | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.fireworks)) return null;

  const fireworks: PlacedFirework[] = [];
  const validFwIds = new Set<string>();
  for (const item of obj.fireworks) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    if (typeof f.id !== 'string' || validFwIds.has(f.id)) continue;
    if (typeof f.kind !== 'string' || !VALID_KINDS.has(f.kind as FireworkKind)) continue;
    if (!isFiniteNum(f.x) || !isFiniteNum(f.z) || !isPlaceableAt(f.x, f.z)) continue;

    const palette: ColorPaletteId =
      typeof f.palette === 'string' && VALID_PALETTES.has(f.palette as ColorPaletteId)
        ? (f.palette as ColorPaletteId)
        : 'goldBrocade';
    const burstShape: MortarBurstShape | undefined =
      typeof f.burstShape === 'string' && VALID_SHAPES.has(f.burstShape as MortarBurstShape)
        ? (f.burstShape as MortarBurstShape)
        : undefined;
    const tiltDeg = isFiniteNum(f.tiltDeg) ? Math.max(-35, Math.min(35, f.tiltDeg)) : 0;
    const yawDeg = isFiniteNum(f.yawDeg) ? ((f.yawDeg % 360) + 360) % 360 : 0;

    fireworks.push({
      id: f.id,
      kind: f.kind as FireworkKind,
      x: f.x,
      y: getSurfaceHeight(f.x, f.z),
      z: f.z,
      yawDeg,
      tiltDeg,
      palette,
      ...(burstShape ? { burstShape } : {}),
    });
    validFwIds.add(f.id);
  }

  const segments: FuseSegment[] = [];
  if (Array.isArray(obj.segments)) {
    for (const sRaw of obj.segments) {
      if (!sRaw || typeof sRaw !== 'object') continue;
      const s = sRaw as Record<string, unknown>;
      if (typeof s.id !== 'string') continue;
      const a = sanitizeNodeRef(s.a, validFwIds);
      const b = sanitizeNodeRef(s.b, validFwIds);
      if (!a || !b) continue;
      segments.push({ id: s.id, a, b });
    }
  }

  const fuseSpeed: FuseSpeedId =
    typeof obj.fuseSpeed === 'string' && VALID_SPEEDS.has(obj.fuseSpeed as FuseSpeedId)
      ? (obj.fuseSpeed as FuseSpeedId)
      : 'standard';

  return {
    id: typeof obj.id === 'string' ? obj.id : 'saved-show',
    name: typeof obj.name === 'string' ? obj.name : 'Saved Show',
    description: typeof obj.description === 'string' ? obj.description : 'Custom saved layout',
    fuseSpeed,
    fireworks,
    segments,
  };
}
