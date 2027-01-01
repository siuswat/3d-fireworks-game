import type { ColorPaletteId, MortarBurstShape, Vec3 } from '../types/fireworks';
import { getPalette } from '../sim/catalog';

export interface StarEmission {
  vel: Vec3;
  colorHex: number;
  life: number;
  drag: number;
  size: number;
  trailRate: number;
  strobeHz?: number;
  crackle?: boolean;
  splitAfterSec?: number;
}

function pickColor(colors: readonly number[], i: number): number {
  return colors[i % colors.length];
}

function fibonacciSphereDir(index: number, count: number): Vec3 {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (index / Math.max(1, count - 1)) * 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = goldenAngle * index;
  return { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r };
}

function randJitter(amount: number): number {
  return (Math.random() * 2 - 1) * amount;
}

export function generateMortarBurst(
  shape: MortarBurstShape,
  paletteId: ColorPaletteId,
  scale = 1.0,
): StarEmission[] {
  const palette = getPalette(paletteId);
  const colors = palette.colors;
  const stars: StarEmission[] = [];

  switch (shape) {
    case 'peony': {
      const count = Math.round(135 * Math.max(0.6, scale));
      for (let i = 0; i < count; i++) {
        const d = fibonacciSphereDir(i, count);
        const speed = (14.5 + randJitter(1.6)) * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed, z: d.z * speed },
          colorHex: pickColor(colors, i),
          life: 1.9 + Math.random() * 0.5,
          drag: 1.35,
          size: 0.95 + Math.random() * 0.25,
          trailRate: 0.0,
          strobeHz: paletteId === 'silverStrobe' ? 10 + Math.random() * 4 : undefined,
        });
      }
      // Bright pistil core
      for (let i = 0; i < 24; i++) {
        const d = fibonacciSphereDir(i, 24);
        const speed = 5.5 * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed, z: d.z * speed },
          colorHex: palette.accentHex,
          life: 1.2 + Math.random() * 0.3,
          drag: 1.6,
          size: 0.85,
          trailRate: 0.0,
        });
      }
      break;
    }

    case 'chrysanthemum': {
      const count = Math.round(150 * Math.max(0.6, scale));
      for (let i = 0; i < count; i++) {
        const d = fibonacciSphereDir(i, count);
        const speed = (16.5 + randJitter(1.4)) * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed, z: d.z * speed },
          colorHex: pickColor(colors, i),
          life: 2.3 + Math.random() * 0.6,
          drag: 1.15,
          size: 1.15 + Math.random() * 0.2,
          trailRate: 18,
          strobeHz: paletteId === 'silverStrobe' ? 11 : undefined,
        });
      }
      break;
    }

    case 'willow': {
      const count = Math.round(110 * Math.max(0.6, scale));
      for (let i = 0; i < count; i++) {
        const d = fibonacciSphereDir(i, count);
        const speed = (12.0 + randJitter(2.4)) * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed + 1.8, z: d.z * speed },
          colorHex: i % 4 === 0 ? 0xffe4ad : 0xdba04a,
          life: 3.1 + Math.random() * 1.1,
          drag: 1.55,
          size: 0.95,
          trailRate: 24,
        });
      }
      break;
    }

    case 'palm': {
      const fronds = 8;
      for (let f = 0; f < fronds; f++) {
        const az = (f / fronds) * Math.PI * 2 + randJitter(0.15);
        const elev = 0.25 + Math.random() * 0.55;
        const dx = Math.cos(az) * Math.cos(elev);
        const dy = Math.sin(elev) + 0.35;
        const dz = Math.sin(az) * Math.cos(elev);
        const len = Math.hypot(dx, dy, dz);
        for (let k = 0; k < 5; k++) {
          const speed = (11.5 + k * 2.2) * scale;
          stars.push({
            vel: {
              x: (dx / len) * speed + randJitter(0.8),
              y: (dy / len) * speed + randJitter(0.6),
              z: (dz / len) * speed + randJitter(0.8),
            },
            colorHex: k === 4 ? palette.accentHex : 0xf4c164,
            life: 2.3 + Math.random() * 0.5,
            drag: 1.05,
            size: 1.35 - k * 0.08,
            trailRate: 30,
          });
        }
      }
      // Rising palm trunk cluster
      for (let i = 0; i < 20; i++) {
        const d = fibonacciSphereDir(i, 20);
        stars.push({
          vel: { x: d.x * 5.2 * scale, y: d.y * 5.2 * scale, z: d.z * 5.2 * scale },
          colorHex: palette.accentHex,
          life: 1.1 + Math.random() * 0.4,
          drag: 1.4,
          size: 1.05,
          trailRate: 12,
        });
      }
      break;
    }

    case 'ring': {
      const count = 68;
      const tilt = 0.38;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const speed = (15.5 + randJitter(0.5)) * scale;
        const rx = Math.cos(a) * speed;
        const ry = Math.sin(a) * speed * Math.cos(tilt);
        const rz = Math.sin(a) * speed * Math.sin(tilt);
        stars.push({
          vel: { x: rx, y: ry, z: rz },
          colorHex: pickColor(colors, i),
          life: 2.2 + Math.random() * 0.25,
          drag: 1.25,
          size: 1.15,
          trailRate: 10,
        });
      }
      break;
    }

    case 'crossette': {
      const count = 26;
      for (let i = 0; i < count; i++) {
        const d = fibonacciSphereDir(i, count);
        const speed = (15.0 + randJitter(1.2)) * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed, z: d.z * speed },
          colorHex: pickColor(colors, i),
          life: 1.35 + Math.random() * 0.2,
          drag: 1.0,
          size: 1.55,
          trailRate: 24,
          splitAfterSec: 0.72 + Math.random() * 0.14,
        });
      }
      break;
    }

    case 'spider': {
      const count = 72;
      for (let i = 0; i < count; i++) {
        const d = fibonacciSphereDir(i, count);
        const speed = (20.5 + randJitter(1.6)) * scale;
        stars.push({
          vel: { x: d.x * speed, y: d.y * speed, z: d.z * speed },
          colorHex: i % 3 === 0 ? 0xffe6ba : pickColor(colors, i),
          life: 1.55 + Math.random() * 0.35,
          drag: 1.9,
          size: 1.1,
          trailRate: 26,
          crackle: true,
        });
      }
      break;
    }

    case 'doubleRing': {
      const outer = 68;
      const inner = 40;
      for (let i = 0; i < outer; i++) {
        const a = (i / outer) * Math.PI * 2;
        const speed = (17.0 + randJitter(0.4)) * scale;
        stars.push({
          vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed, z: randJitter(0.5) },
          colorHex: colors[0],
          life: 2.3 + Math.random() * 0.2,
          drag: 1.28,
          size: 1.15,
          trailRate: 11,
        });
      }
      for (let i = 0; i < inner; i++) {
        const a = (i / inner) * Math.PI * 2;
        const speed = (9.6 + randJitter(0.35)) * scale;
        stars.push({
          vel: { x: Math.cos(a) * speed, y: Math.sin(a) * speed, z: randJitter(0.4) },
          colorHex: colors.length > 1 ? colors[1] : palette.accentHex,
          life: 2.1 + Math.random() * 0.2,
          drag: 1.32,
          size: 1.05,
          trailRate: 9,
        });
      }
      break;
    }

    case 'heart': {
      // Parametric heart silhouette facing viewer (+Z)
      const count = 88;
      for (let i = 0; i < count; i++) {
        const t = (i / count) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy =
          13 * Math.cos(t) -
          5 * Math.cos(2 * t) -
          2 * Math.cos(3 * t) -
          Math.cos(4 * t);
        const s = 0.92 * scale;
        stars.push({
          vel: { x: hx * s, y: (hy + 2.0) * s, z: randJitter(0.8) },
          colorHex: i % 5 === 0 ? palette.accentHex : colors[0],
          life: 2.4 + Math.random() * 0.25,
          drag: 1.22,
          size: 1.25,
          trailRate: 8,
        });
      }
      // Subtle inner outline echo
      for (let i = 0; i < 36; i++) {
        const t = (i / 36) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const s = 0.56 * scale;
        stars.push({
          vel: { x: hx * s, y: (hy + 2.0) * s, z: randJitter(0.6) },
          colorHex: colors.length > 1 ? colors[1] : palette.accentHex,
          life: 1.85 + Math.random() * 0.2,
          drag: 1.26,
          size: 0.95,
          trailRate: 4,
        });
      }
      break;
    }

    case 'star': {
      // 5-pointed star contour facing viewer (+Z)
      const points = 5;
      const outerR = 17.5 * scale;
      const innerR = 7.4 * scale;
      const verts: Array<{ x: number; y: number }> = [];
      for (let k = 0; k < points * 2; k++) {
        const angle = Math.PI / 2 + (k * Math.PI) / points;
        const r = k % 2 === 0 ? outerR : innerR;
        verts.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
      }
      const perEdge = 10;
      for (let e = 0; e < verts.length; e++) {
        const a = verts[e];
        const b = verts[(e + 1) % verts.length];
        for (let s = 0; s < perEdge; s++) {
          const f = s / perEdge;
          stars.push({
            vel: {
              x: a.x + (b.x - a.x) * f + randJitter(0.35),
              y: a.y + (b.y - a.y) * f + randJitter(0.35),
              z: randJitter(0.7),
            },
            colorHex: s === 0 ? palette.accentHex : colors[e % colors.length],
            life: 2.3 + Math.random() * 0.25,
            drag: 1.24,
            size: s === 0 ? 1.45 : 1.12,
            trailRate: 8,
          });
        }
      }
      // Small bright center sparkle
      for (let i = 0; i < 16; i++) {
        const d = fibonacciSphereDir(i, 16);
        stars.push({
          vel: { x: d.x * 3.8 * scale, y: d.y * 3.8 * scale, z: d.z * 3.8 * scale },
          colorHex: palette.accentHex,
          life: 1.4,
          drag: 1.4,
          size: 0.9,
          trailRate: 4,
        });
      }
      break;
    }
  }

  return stars;
}
