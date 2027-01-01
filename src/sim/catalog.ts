import type {
  ColorPaletteId,
  FireworkCatalogItem,
  FireworkKind,
  FuseSpeedId,
  MortarBurstShape,
  PaletteDefinition,
} from '../types/fireworks';

export const LEAD_IN_FUSE_SECONDS = 1.8;

export const FUSE_SPEEDS_MPS: Record<FuseSpeedId, number> = {
  slow: 1.0,
  standard: 2.0,
  fast: 4.0,
};

export const TILT_OPTIONS_DEG = [-30, -15, 0, 15, 30] as const;

export const FIREWORK_CATALOG: readonly FireworkCatalogItem[] = [
  {
    kind: 'mortar',
    label: 'Mortar Tube',
    shortLabel: 'Mortar',
    description: 'Single high-altitude aerial shell with selectable burst shape and palette.',
    durationSec: 4.5,
    defaultPalette: 'goldBrocade',
    defaultBurstShape: 'chrysanthemum',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: true,
  },
  {
    kind: 'cake',
    label: '16-Shot Cake',
    shortLabel: 'Cake',
    description: '4x4 taped battery firing a choreographed volley with a 3-shot finale.',
    durationSec: 10.5,
    defaultPalette: 'rainbow',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'rocket',
    label: 'Stick Rocket',
    shortLabel: 'Rocket',
    description: 'Staked guide-stick rocket with bright tail sparks, whistle, and break.',
    durationSec: 4.2,
    defaultPalette: 'crimson',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'fountain',
    label: 'Ground Fountain',
    shortLabel: 'Fountain',
    description: 'Conical fountain erupting in a 3-stage dense vertical spark shower.',
    durationSec: 8.2,
    defaultPalette: 'goldBrocade',
    supportsTilt: false,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'candle',
    label: 'Roman Candle',
    shortLabel: 'Candle',
    description: 'Staked tube launching 8 sequential crackling comet balls.',
    durationSec: 6.2,
    defaultPalette: 'sapphire',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'spinner',
    label: 'Ground Spinner',
    shortLabel: 'Spinner',
    description: 'Ground disc spinning across the pad emitting spiral sparks and a final pop.',
    durationSec: 5.0,
    defaultPalette: 'emerald',
    supportsTilt: false,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'firecracker',
    label: 'Red Firecracker String',
    shortLabel: 'Crackers',
    description: 'Coiled red paper string rippling with sharp pops, flashes, and confetti.',
    durationSec: 4.0,
    defaultPalette: 'crimson',
    supportsTilt: false,
    supportsPalette: false,
    supportsShape: false,
  },
  {
    kind: 'saturn',
    label: 'Saturn Missile Battery',
    shortLabel: 'Saturn',
    description: '25-shot micro-tube block launching whistling erratic mini-rockets.',
    durationSec: 5.2,
    defaultPalette: 'silverStrobe',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'mine',
    label: 'Ground Mine',
    shortLabel: 'Mine',
    description: 'Wide stubby mortar pot erupting in an explosive V-cone plume of stars.',
    durationSec: 3.4,
    defaultPalette: 'amberCrackler',
    supportsTilt: true,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'wheel',
    label: 'Catherine Wheel',
    shortLabel: 'Wheel',
    description: 'Post-mounted vertical wheel spinning a glowing 360-degree spark ring.',
    durationSec: 9.0,
    defaultPalette: 'goldBrocade',
    supportsTilt: false,
    supportsPalette: true,
    supportsShape: false,
  },
  {
    kind: 'strobe',
    label: 'Strobe Flare',
    shortLabel: 'Strobe',
    description: 'Foil-topped ground flare pulsing intense rhythmic light across the lake.',
    durationSec: 10.0,
    defaultPalette: 'silverStrobe',
    supportsTilt: false,
    supportsPalette: true,
    supportsShape: false,
  },
];

export const MORTAR_SHAPES: readonly { id: MortarBurstShape; label: string }[] = [
  { id: 'peony', label: 'Peony' },
  { id: 'chrysanthemum', label: 'Chrysanthemum' },
  { id: 'willow', label: 'Willow' },
  { id: 'palm', label: 'Palm' },
  { id: 'ring', label: 'Ring' },
  { id: 'crossette', label: 'Crossette' },
  { id: 'spider', label: 'Crackling Spider' },
  { id: 'doubleRing', label: 'Double Ring' },
  { id: 'heart', label: 'Heart' },
  { id: 'star', label: 'Star' },
];

export const COLOR_PALETTES: readonly PaletteDefinition[] = [
  {
    id: 'goldBrocade',
    label: 'Gold Brocade',
    swatchHex: '#f4c56a',
    colors: [0xffdf9a, 0xf2b44f, 0xd98a2b],
    accentHex: 0xfff3cf,
  },
  {
    id: 'crimson',
    label: 'Crimson',
    swatchHex: '#ff4f5e',
    colors: [0xff3b4e, 0xff7355, 0xffd0c0],
    accentHex: 0xffd8aa,
  },
  {
    id: 'sapphire',
    label: 'Sapphire',
    swatchHex: '#4f9dff',
    colors: [0x3b8eff, 0x73c2ff, 0xe4f3ff],
    accentHex: 0xdff2ff,
  },
  {
    id: 'emerald',
    label: 'Emerald',
    swatchHex: '#3ce08e',
    colors: [0x2cd47f, 0x8ef5a8, 0xf2ffdc],
    accentHex: 0xeafff0,
  },
  {
    id: 'silverStrobe',
    label: 'Silver Strobe',
    swatchHex: '#e6eef8',
    colors: [0xffffff, 0xcfdff5, 0xa8c2e6],
    accentHex: 0xffffff,
  },
  {
    id: 'amberCrackler',
    label: 'Amber Crackler',
    swatchHex: '#ff9c38',
    colors: [0xff952b, 0xffcc5c, 0xff5a24],
    accentHex: 0xffe9b5,
  },
  {
    id: 'rainbow',
    label: 'Rainbow',
    swatchHex: '#e8a849',
    colors: [0xff4b5c, 0xffb347, 0xffe066, 0x4de08a, 0x4ca6ff, 0xff75c3],
    accentHex: 0xfff4d6,
  },
];

const CATALOG_MAP = new Map<FireworkKind, FireworkCatalogItem>(
  FIREWORK_CATALOG.map((item) => [item.kind, item]),
);

const PALETTE_MAP = new Map<ColorPaletteId, PaletteDefinition>(
  COLOR_PALETTES.map((p) => [p.id, p]),
);

export function getCatalogItem(kind: FireworkKind): FireworkCatalogItem {
  const item = CATALOG_MAP.get(kind);
  if (!item) {
    throw new Error(`Unknown firework kind: ${String(kind)}`);
  }
  return item;
}

export function getPalette(id: ColorPaletteId): PaletteDefinition {
  return PALETTE_MAP.get(id) ?? COLOR_PALETTES[0];
}
