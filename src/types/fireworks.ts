export type FireworkKind =
  | 'mortar'
  | 'cake'
  | 'rocket'
  | 'fountain'
  | 'candle'
  | 'spinner'
  | 'firecracker'
  | 'saturn'
  | 'mine'
  | 'wheel'
  | 'strobe';

export type MortarBurstShape =
  | 'peony'
  | 'chrysanthemum'
  | 'willow'
  | 'palm'
  | 'ring'
  | 'crossette'
  | 'spider'
  | 'doubleRing'
  | 'heart'
  | 'star';

export type ColorPaletteId =
  | 'goldBrocade'
  | 'crimson'
  | 'sapphire'
  | 'emerald'
  | 'silverStrobe'
  | 'amberCrackler'
  | 'rainbow';

export type FuseSpeedId = 'slow' | 'standard' | 'fast';

export type FireworkState = 'armed' | 'burning' | 'firing' | 'spent';

export type SkyMood = 'midnight' | 'twilight' | 'mist';

export type CameraMode = 'orbit' | 'spectator' | 'firstPerson';

export type GraphicsQuality = 'high' | 'balanced';

export type ToolMode =
  | { type: 'place'; kind: FireworkKind }
  | { type: 'fuse' }
  | { type: 'light' }
  | { type: 'edit' };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface PlacedFirework {
  id: string;
  kind: FireworkKind;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  tiltDeg: number;
  palette: ColorPaletteId;
  burstShape?: MortarBurstShape;
}

export interface FuseWaypoint {
  id: string;
  x: number;
  y: number;
  z: number;
}

export type FuseNodeRef =
  | { type: 'firework'; id: string }
  | { type: 'waypoint'; id: string; pos: Vec3 };

export interface FuseSegment {
  id: string;
  a: FuseNodeRef;
  b: FuseNodeRef;
}

export interface ShowPreset {
  id: string;
  name: string;
  description: string;
  fuseSpeed?: FuseSpeedId;
  fireworks: PlacedFirework[];
  segments: FuseSegment[];
}

export interface FireworkCatalogItem {
  kind: FireworkKind;
  label: string;
  shortLabel: string;
  description: string;
  durationSec: number;
  defaultPalette: ColorPaletteId;
  defaultBurstShape?: MortarBurstShape;
  supportsTilt: boolean;
  supportsPalette: boolean;
  supportsShape: boolean;
}

export interface PaletteDefinition {
  id: ColorPaletteId;
  label: string;
  swatchHex: string;
  colors: readonly number[];
  accentHex: number;
}

export type PyroSoundKind =
  | 'place'
  | 'ignite'
  | 'fuseSizzle'
  | 'mortarThump'
  | 'rocketWhistle'
  | 'burstBoom'
  | 'crackle'
  | 'fountainLoop'
  | 'firecrackerSnap'
  | 'saturnWhistle'
  | 'mineBlast'
  | 'wheelSpin'
  | 'strobePulse';

export interface PyroSoundEvent {
  kind: PyroSoundKind;
  pos: Vec3;
  gain?: number;
  pitch?: number;
  durationSec?: number;
}
