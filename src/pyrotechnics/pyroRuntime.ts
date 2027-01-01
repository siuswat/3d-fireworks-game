import * as THREE from 'three';
import type {
  ColorPaletteId,
  MortarBurstShape,
  PlacedFirework,
  PyroSoundEvent,
  Vec3,
} from '../types/fireworks';
import { clampSimDt, computeLaunchVelocity, stepProjectile } from '../sim/ballistics';
import { getPalette } from '../sim/catalog';
import { generateMortarBurst } from './burstPatterns';
import type { PyroParticleSystem } from './particleSystem';

export interface PyroEventCallbacks {
  onSound: (evt: PyroSoundEvent) => void;
  onFlashLight: (pos: Vec3, color: number, intensity: number, dist: number, decay: number) => void;
  onSustainedLight: (key: string, pos: Vec3, color: number, intensity: number, dist: number) => void;
  onClearLight: (key: string) => void;
  onFireworkSpent: (id: string) => void;
  onPropSpinUpdate: (id: string, angleRad: number, offsetXZ?: { x: number; z: number }) => void;
  onFirecrackerProgress: (id: string, progress01: number) => void;
}

interface ActiveShell {
  pos: Vec3;
  vel: Vec3;
  fuseSec: number;
  age: number;
  drag: number;
  thrustSec: number;
  wobbleFreq: number;
  wobbleAmp: number;
  wobblePhase: number;
  shape: MortarBurstShape;
  palette: ColorPaletteId;
  scale: number;
  trailColor: number;
  isMini?: boolean;
  isRocket?: boolean;
  onDone?: () => void;
}

interface ActiveStar {
  pos: Vec3;
  vel: Vec3;
  colorHex: number;
  age: number;
  life: number;
  drag: number;
  trailRate: number;
  trailAccum: number;
  crackle?: boolean;
  splitAfterSec?: number;
  splitDone?: boolean;
}

interface ActiveEmitter {
  fw: PlacedFirework;
  origin: Vec3;
  age: number;
  duration: number;
  nextShotAt: number;
  shotIndex: number;
  totalShots: number;
  pendingChildren: number;
  spinAngle: number;
  completedShots: boolean;
}

const CAKE_SHAPES: readonly MortarBurstShape[] = ['peony', 'chrysanthemum', 'willow', 'spider', 'ring'];

export class PyroRuntime {
  private readonly particles: PyroParticleSystem;
  private readonly cb: PyroEventCallbacks;
  private shells: ActiveShell[] = [];
  private stars: ActiveStar[] = [];
  private emitters: ActiveEmitter[] = [];
  private flashColor = new THREE.Color(0xffcfa0);
  private flashStrength = 0;

  constructor(particles: PyroParticleSystem, callbacks: PyroEventCallbacks) {
    this.particles = particles;
    this.cb = callbacks;
  }

  getAmbientFlash(): { color: THREE.Color; strength: number } {
    return { color: this.flashColor, strength: this.flashStrength };
  }

  emitFuseSpark(worldPos: Vec3): void {
    const count = 2;
    for (let i = 0; i < count; i++) {
      this.particles.emitSpark({
        pos: worldPos,
        vel: {
          x: (Math.random() - 0.5) * 2.2,
          y: 0.9 + Math.random() * 1.8,
          z: (Math.random() - 0.5) * 2.2,
        },
        colorHex: Math.random() > 0.35 ? 0xffd278 : 0xffffff,
        life: 0.16 + Math.random() * 0.14,
        size: 0.32 + Math.random() * 0.18,
        drag: 2.2,
        gravityScale: 0.8,
      });
    }
  }

  triggerFirework(fw: PlacedFirework, nozzleWorldPos: Vec3): void {
    const palette = getPalette(fw.palette);
    const origin = { ...nozzleWorldPos };

    switch (fw.kind) {
      case 'mortar': {
        this.cb.onSound({ kind: 'mortarThump', pos: origin, gain: 0.95 });
        this.cb.onFlashLight(origin, 0xffc66e, 9.5, 16, 6.5);
        this.emitMuzzleBlast(origin, fw.tiltDeg, fw.yawDeg, 18);
        this.particles.emitSmoke(origin, { x: 0, y: 1.8, z: 0 }, 1.5, 3.2, 0.32);

        const vel = computeLaunchVelocity(26.5, fw.tiltDeg, fw.yawDeg);
        this.shells.push({
          pos: origin,
          vel,
          fuseSec: 1.55 + Math.random() * 0.2,
          age: 0,
          drag: 0.12,
          thrustSec: 0,
          wobbleFreq: 0,
          wobbleAmp: 0,
          wobblePhase: 0,
          shape: fw.burstShape ?? 'chrysanthemum',
          palette: fw.palette,
          scale: 1.15,
          trailColor: 0xffd078,
          onDone: () => this.cb.onFireworkSpent(fw.id),
        });
        break;
      }

      case 'rocket': {
        this.cb.onSound({ kind: 'rocketWhistle', pos: origin, gain: 0.72, durationSec: 1.15 });
        this.cb.onFlashLight(origin, 0xffb85c, 7, 14, 5);
        const vel = computeLaunchVelocity(12, fw.tiltDeg + (Math.random() - 0.5) * 4, fw.yawDeg);
        this.shells.push({
          pos: origin,
          vel,
          fuseSec: 1.25 + Math.random() * 0.2,
          age: 0,
          drag: 0.08,
          thrustSec: 0.85,
          wobbleFreq: 6.5,
          wobbleAmp: 2.2,
          wobblePhase: Math.random() * Math.PI * 2,
          shape: Math.random() > 0.45 ? 'chrysanthemum' : 'peony',
          palette: fw.palette,
          scale: 0.92,
          trailColor: 0xffca6c,
          isRocket: true,
          onDone: () => this.cb.onFireworkSpent(fw.id),
        });
        break;
      }

      case 'mine': {
        this.cb.onSound({ kind: 'mineBlast', pos: origin, gain: 1.0 });
        this.cb.onFlashLight(origin, palette.colors[0], 16, 26, 4.2);
        this.setFlash(palette.colors[0], 0.65);
        this.particles.emitSmoke(origin, { x: 0, y: 2.6, z: 0 }, 2.2, 4.0, 0.36);

        for (let i = 0; i < 48; i++) {
          const spreadX = (Math.random() - 0.5) * 24 + Math.sin((fw.tiltDeg * Math.PI) / 180) * 14;
          const spreadZ = (Math.random() - 0.5) * 24;
          const speedY = 14 + Math.random() * 14;
          const colorHex = palette.colors[i % palette.colors.length];
          this.stars.push({
            pos: { ...origin },
            vel: { x: spreadX * 0.52, y: speedY, z: spreadZ * 0.52 },
            colorHex,
            age: 0,
            life: 1.65 + Math.random() * 0.7,
            drag: 1.05,
            trailRate: 22,
            trailAccum: 0,
            crackle: i % 3 === 0,
          });
        }
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 1.2,
          nextShotAt: 99,
          shotIndex: 0,
          totalShots: 0,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: true,
        });
        break;
      }

      case 'cake': {
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 12,
          nextShotAt: 0.05,
          shotIndex: 0,
          totalShots: 16,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'candle': {
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 8,
          nextShotAt: 0.05,
          shotIndex: 0,
          totalShots: 8,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'fountain': {
        this.cb.onSound({ kind: 'fountainLoop', pos: origin, gain: 0.65, durationSec: 8.0 });
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 8.0,
          nextShotAt: 0.4,
          shotIndex: 0,
          totalShots: 0,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'spinner': {
        this.cb.onSound({ kind: 'wheelSpin', pos: origin, gain: 0.62, durationSec: 4.5 });
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 4.6,
          nextShotAt: 0.25,
          shotIndex: 0,
          totalShots: 0,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'firecracker': {
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 3.8,
          nextShotAt: 0.02,
          shotIndex: 0,
          totalShots: 28,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'saturn': {
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 6.5,
          nextShotAt: 0.04,
          shotIndex: 0,
          totalShots: 25,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'wheel': {
        this.cb.onSound({ kind: 'wheelSpin', pos: origin, gain: 0.72, durationSec: 8.8 });
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 8.8,
          nextShotAt: 0.2,
          shotIndex: 0,
          totalShots: 0,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }

      case 'strobe': {
        this.emitters.push({
          fw,
          origin,
          age: 0,
          duration: 9.8,
          nextShotAt: 0.02,
          shotIndex: 0,
          totalShots: 0,
          pendingChildren: 0,
          spinAngle: 0,
          completedShots: false,
        });
        break;
      }
    }
  }

  private setFlash(colorHex: number, strength: number): void {
    if (strength >= this.flashStrength * 0.75) {
      this.flashColor.setHex(colorHex);
      this.flashStrength = Math.min(1.0, Math.max(this.flashStrength, strength));
    }
  }

  private emitMuzzleBlast(origin: Vec3, tiltDeg: number, yawDeg: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const v = computeLaunchVelocity(
        4.5 + Math.random() * 6.5,
        tiltDeg + (Math.random() - 0.5) * 28,
        yawDeg + (Math.random() - 0.5) * 35,
      );
      this.particles.emitSpark({
        pos: origin,
        vel: v,
        colorHex: i % 2 === 0 ? 0xffd580 : 0xffffff,
        life: 0.22 + Math.random() * 0.18,
        size: 0.45 + Math.random() * 0.2,
        drag: 3.0,
        gravityScale: 0.8,
      });
    }
  }

  private detonateShell(shell: ActiveShell): void {
    const palette = getPalette(shell.palette);
    const primary = palette.colors[0];
    this.setFlash(primary, shell.isMini ? 0.52 : 0.92);
    this.cb.onSound({
      kind: 'burstBoom',
      pos: shell.pos,
      gain: shell.isMini ? 0.65 : 1.0,
      pitch: shell.isMini ? 1.25 : 0.92,
    });
    this.cb.onFlashLight(shell.pos, primary, shell.isMini ? 14 : 28, shell.isMini ? 42 : 68, 2.3);

    // Soft smoke puff cloud at burst origin
    const smokeCount = shell.isMini ? 3 : 6;
    for (let i = 0; i < smokeCount; i++) {
      this.particles.emitSmoke(
        {
          x: shell.pos.x + (Math.random() - 0.5) * 2.2,
          y: shell.pos.y + (Math.random() - 0.5) * 1.6,
          z: shell.pos.z + (Math.random() - 0.5) * 2.2,
        },
        { x: (Math.random() - 0.5) * 1.4, y: 0.8 + Math.random() * 1.2, z: (Math.random() - 0.5) * 1.4 },
        shell.isMini ? 2.4 : 4.2,
        4.5 + Math.random() * 2.0,
        0.24,
      );
    }

    // Core flash burst sparks
    for (let i = 0; i < 6; i++) {
      this.particles.emitSpark({
        pos: shell.pos,
        vel: {
          x: (Math.random() - 0.5) * 6,
          y: (Math.random() - 0.5) * 6,
          z: (Math.random() - 0.5) * 6,
        },
        colorHex: palette.accentHex,
        life: 0.12 + Math.random() * 0.06,
        size: shell.isMini ? 0.65 : 1.05,
        drag: 3.8,
        gravityScale: 0.1,
      });
    }

    const pattern = generateMortarBurst(shell.shape, shell.palette, shell.scale);
    for (const st of pattern) {
      this.stars.push({
        pos: { ...shell.pos },
        vel: st.vel,
        colorHex: st.colorHex,
        age: 0,
        life: st.life,
        drag: st.drag,
        trailRate: st.trailRate,
        trailAccum: 0,
        crackle: st.crackle,
        splitAfterSec: st.splitAfterSec,
      });
      // Immediately draw head star spark for crisp instant detonation frame
      this.particles.emitSpark({
        pos: shell.pos,
        vel: st.vel,
        colorHex: st.colorHex,
        life: st.life,
        size: st.size,
        drag: st.drag,
        gravityScale: 0.55,
        strobeHz: st.strobeHz,
      });
    }
    shell.onDone?.();
  }

  update(dt: number): void {
    const stepDt = clampSimDt(dt);
    if (stepDt <= 0) return;

    this.flashStrength *= Math.exp(-3.4 * stepDt);

    // 1. Update rising shells & rockets
    const nextShells: ActiveShell[] = [];
    for (const sh of this.shells) {
      sh.age += stepDt;
      if (sh.thrustSec > 0 && sh.age < sh.thrustSec) {
        const len = Math.max(0.01, Math.hypot(sh.vel.x, sh.vel.y, sh.vel.z));
        const accel = sh.isMini ? 22 : 24;
        sh.vel.x += (sh.vel.x / len) * accel * stepDt;
        sh.vel.y += (sh.vel.y / len) * accel * stepDt;
        sh.vel.z += (sh.vel.z / len) * accel * stepDt;
      }
      if (sh.wobbleAmp > 0) {
        sh.vel.x += Math.sin(sh.age * sh.wobbleFreq + sh.wobblePhase) * sh.wobbleAmp * stepDt * 6;
        sh.vel.z += Math.cos(sh.age * sh.wobbleFreq * 0.8 + sh.wobblePhase) * sh.wobbleAmp * stepDt * 6;
      }
      const stepped = stepProjectile(sh.pos, sh.vel, sh.drag, stepDt);
      sh.pos = stepped.pos;
      sh.vel = stepped.vel;

      // Tail sparks
      const tailCount = sh.isRocket ? 4 : sh.isMini ? 2 : 3;
      for (let i = 0; i < tailCount; i++) {
        this.particles.emitSpark({
          pos: sh.pos,
          vel: {
            x: (Math.random() - 0.5) * 1.4,
            y: -1.5 + (Math.random() - 0.5) * 1.2,
            z: (Math.random() - 0.5) * 1.4,
          },
          colorHex: sh.trailColor,
          life: sh.isMini ? 0.25 : 0.42 + Math.random() * 0.16,
          size: sh.isMini ? 0.42 : 0.65,
          drag: 2.2,
          gravityScale: 0.35,
        });
      }

      if (sh.age >= sh.fuseSec) {
        if (sh.isMini) {
          this.cb.onSound({ kind: 'crackle', pos: sh.pos, gain: 0.5 });
          this.cb.onFlashLight(sh.pos, 0xffe4b8, 9, 24, 5.5);
          for (let i = 0; i < 22; i++) {
            const a = Math.random() * Math.PI * 2;
            const b = (Math.random() - 0.5) * Math.PI;
            const sp = 6 + Math.random() * 7;
            this.particles.emitSpark({
              pos: sh.pos,
              vel: { x: Math.cos(a) * Math.cos(b) * sp, y: Math.sin(b) * sp, z: Math.sin(a) * Math.cos(b) * sp },
              colorHex: i % 2 === 0 ? 0xffffff : 0xffd088,
              life: 0.5 + Math.random() * 0.3,
              size: 0.72,
              drag: 2.4,
              gravityScale: 0.6,
            });
          }
          sh.onDone?.();
        } else {
          this.detonateShell(sh);
        }
      } else {
        nextShells.push(sh);
      }
    }
    this.shells = nextShells;

    // 2. Update trailing/splitting burst stars (crossettes & spider crackles)
    const nextStars: ActiveStar[] = [];
    for (const st of this.stars) {
      st.age += stepDt;
      if (st.age >= st.life) {
        if (st.crackle) {
          if (Math.random() < 0.35) {
            this.cb.onSound({ kind: 'crackle', pos: st.pos, gain: 0.35 });
          }
          for (let i = 0; i < 5; i++) {
            this.particles.emitSpark({
              pos: st.pos,
              vel: {
                x: (Math.random() - 0.5) * 9,
                y: (Math.random() - 0.5) * 9,
                z: (Math.random() - 0.5) * 9,
              },
              colorHex: 0xfff1cf,
              life: 0.14 + Math.random() * 0.12,
              size: 0.55,
              drag: 3.4,
              gravityScale: 0.4,
            });
          }
        }
        continue;
      }

      const stepped = stepProjectile(st.pos, st.vel, st.drag, stepDt);
      st.pos = stepped.pos;
      st.vel = stepped.vel;

      if (st.splitAfterSec && !st.splitDone && st.age >= st.splitAfterSec) {
        st.splitDone = true;
        this.cb.onSound({ kind: 'crackle', pos: st.pos, gain: 0.42 });
        const dirs = [
          { x: 1, y: 0.4, z: 0 },
          { x: -1, y: 0.4, z: 0 },
          { x: 0, y: 0.4, z: 1 },
          { x: 0, y: 0.4, z: -1 },
        ];
        for (const d of dirs) {
          const sv = { x: st.vel.x * 0.25 + d.x * 8.5, y: st.vel.y * 0.25 + d.y * 8.5, z: st.vel.z * 0.25 + d.z * 8.5 };
          nextStars.push({
            pos: { ...st.pos },
            vel: sv,
            colorHex: st.colorHex,
            age: 0,
            life: 0.9 + Math.random() * 0.3,
            drag: 1.5,
            trailRate: 20,
            trailAccum: 0,
          });
          this.particles.emitSpark({
            pos: st.pos,
            vel: sv,
            colorHex: 0xffffff,
            life: 0.18,
            size: 0.95,
            drag: 2.8,
            gravityScale: 0.2,
          });
        }
        continue;
      }

      st.trailAccum += st.trailRate * stepDt;
      while (st.trailAccum >= 1) {
        st.trailAccum -= 1;
        this.particles.emitSpark({
          pos: st.pos,
          vel: {
            x: st.vel.x * 0.08 + (Math.random() - 0.5) * 0.8,
            y: st.vel.y * 0.08 + (Math.random() - 0.5) * 0.8,
            z: st.vel.z * 0.08 + (Math.random() - 0.5) * 0.8,
          },
          colorHex: st.colorHex,
          life: 0.28 + Math.random() * 0.26,
          size: 0.42 + Math.random() * 0.22,
          drag: 2.4,
          gravityScale: 0.4,
        });
      }

      nextStars.push(st);
    }
    this.stars = nextStars;

    // 3. Update active ground emitters (fountain, cake, candle, spinner, firecracker, saturn, wheel, strobe, mine wait)
    const nextEmitters: ActiveEmitter[] = [];
    for (const em of this.emitters) {
      em.age += stepDt;
      const fw = em.fw;
      const palette = getPalette(fw.palette);

      if (fw.kind === 'cake') {
        if (!em.completedShots && em.age >= em.nextShotAt) {
          const isFinale = em.shotIndex >= 13;
          const volley = isFinale ? 3 : 1;
          for (let v = 0; v < volley && em.shotIndex < em.totalShots; v++) {
            const idx = em.shotIndex++;
            const fanTilt = fw.tiltDeg + ((idx % 3) - 1) * 10 + (isFinale ? (v - 1) * 14 : 0);
            const launchOrigin = {
              x: em.origin.x + ((idx % 4) - 1.5) * 0.08,
              y: em.origin.y,
              z: em.origin.z + (Math.floor(idx / 4) - 1.5) * 0.08,
            };
            this.cb.onSound({ kind: 'mortarThump', pos: launchOrigin, gain: 0.72, pitch: 1.15 });
            this.cb.onFlashLight(launchOrigin, 0xffcc70, 7, 14, 7);
            this.emitMuzzleBlast(launchOrigin, fanTilt, fw.yawDeg, 8);
            this.shells.push({
              pos: launchOrigin,
              vel: computeLaunchVelocity(22 + Math.random() * 3, fanTilt, fw.yawDeg),
              fuseSec: 1.15 + Math.random() * 0.25,
              age: 0,
              drag: 0.14,
              thrustSec: 0,
              wobbleFreq: 0,
              wobbleAmp: 0,
              wobblePhase: 0,
              shape: CAKE_SHAPES[idx % CAKE_SHAPES.length],
              palette: fw.palette,
              scale: 0.78,
              trailColor: palette.colors[idx % palette.colors.length],
            });
          }
          em.nextShotAt = em.age + 0.56;
          if (em.shotIndex >= em.totalShots) {
            em.completedShots = true;
            em.duration = em.age + 1.5;
          }
        }
      } else if (fw.kind === 'candle') {
        if (!em.completedShots && em.age >= em.nextShotAt) {
          const idx = em.shotIndex++;
          const vel = computeLaunchVelocity(20, fw.tiltDeg + (Math.random() - 0.5) * 3, fw.yawDeg);
          const colorHex = palette.colors[idx % palette.colors.length];
          this.cb.onSound({ kind: 'mortarThump', pos: em.origin, gain: 0.55, pitch: 1.45 });
          this.cb.onFlashLight(em.origin, colorHex, 6.5, 12, 8);
          this.stars.push({
            pos: { ...em.origin },
            vel,
            colorHex,
            age: 0,
            life: 1.7,
            drag: 0.35,
            trailRate: 28,
            trailAccum: 0,
            crackle: true,
          });
          em.nextShotAt = em.age + 0.68;
          if (idx + 1 >= em.totalShots) {
            em.completedShots = true;
            em.duration = em.age + 1.5;
          }
        }
      } else if (fw.kind === 'fountain') {
        const progress = em.age / em.duration;
        const stageHeight = progress < 0.35 ? 10 : progress < 0.72 ? 13 : 16.5;
        const count = progress > 0.72 ? 12 : 9;
        for (let i = 0; i < count; i++) {
          const isColored = progress > 0.32 && progress < 0.78 && i % 2 === 0;
          const colorHex = isColored
            ? palette.colors[i % palette.colors.length]
            : Math.random() > 0.3
              ? 0xffcf73
              : 0xffffff;
          this.particles.emitSpark({
            pos: em.origin,
            vel: {
              x: (Math.random() - 0.5) * (progress > 0.7 ? 4.4 : 3.2),
              y: stageHeight * (0.65 + Math.random() * 0.45),
              z: (Math.random() - 0.5) * (progress > 0.7 ? 4.4 : 3.2),
            },
            colorHex,
            life: 0.55 + Math.random() * 0.55,
            size: 0.45 + Math.random() * 0.28,
            drag: 1.25,
            gravityScale: 0.95,
          });
        }
        if (Math.random() < stepDt * 6) {
          this.particles.emitSmoke(em.origin, { x: (Math.random() - 0.5) * 0.8, y: 2.2, z: (Math.random() - 0.5) * 0.8 }, 1.2, 2.8, 0.22);
        }
        const flicker = 0.85 + 0.3 * Math.random();
        this.cb.onSustainedLight(fw.id, { x: em.origin.x, y: em.origin.y + 1.4, z: em.origin.z }, 0xffbe66, 9.5 * flicker, 18);
        if (em.age >= em.nextShotAt && progress > 0.35 && progress < 0.82) {
          this.cb.onSound({ kind: 'crackle', pos: em.origin, gain: 0.32 });
          em.nextShotAt = em.age + 0.45;
        }
      } else if (fw.kind === 'spinner') {
        const progress = em.age / em.duration;
        const speed = 10 + Math.sin(progress * Math.PI) * 26;
        em.spinAngle += speed * stepDt;
        const wanderR = Math.sin(progress * Math.PI) * 0.85;
        const ox = Math.cos(em.age * 1.9) * wanderR;
        const oz = Math.sin(em.age * 2.3) * wanderR;
        this.cb.onPropSpinUpdate(fw.id, em.spinAngle, { x: ox, z: oz });

        const yawRad = (fw.yawDeg * Math.PI) / 180;
        const cosY = Math.cos(yawRad);
        const sinY = Math.sin(yawRad);
        const wx = ox * cosY + oz * sinY;
        const wz = -ox * sinY + oz * cosY;
        const pos = { x: em.origin.x + wx, y: em.origin.y, z: em.origin.z + wz };
        for (let j = 0; j < 2; j++) {
          const a = em.spinAngle + j * Math.PI;
          this.particles.emitSpark({
            pos,
            vel: {
              x: Math.cos(a) * (8 + Math.random() * 4),
              y: 0.8 + Math.random() * 2.2,
              z: Math.sin(a) * (8 + Math.random() * 4),
            },
            colorHex: palette.colors[(Math.floor(em.age * 4) + j) % palette.colors.length],
            life: 0.42 + Math.random() * 0.25,
            size: 0.48,
            drag: 2.0,
            gravityScale: 0.85,
          });
        }
        this.cb.onSustainedLight(fw.id, { x: pos.x, y: pos.y + 0.4, z: pos.z }, palette.colors[0], 7.0, 14);
        if (em.age >= em.duration) {
          this.cb.onSound({ kind: 'crackle', pos, gain: 0.55 });
          this.cb.onFlashLight(pos, 0xffffff, 11, 16, 8);
          this.emitMuzzleBlast(pos, 0, 0, 16);
        }
      } else if (fw.kind === 'firecracker') {
        if (!em.completedShots && em.age >= em.nextShotAt) {
          const idx = em.shotIndex++;
          const p = idx / Math.max(1, em.totalShots - 1);
          this.cb.onFirecrackerProgress(fw.id, p);
          const lx = Math.sin(p * 10) * 0.35 + (p - 0.5) * 1.4;
          const lz = Math.cos(p * 8) * 0.28;
          const yawRad = (fw.yawDeg * Math.PI) / 180;
          const cosY = Math.cos(yawRad);
          const sinY = Math.sin(yawRad);
          const pos = {
            x: em.origin.x + lx * cosY + lz * sinY,
            y: em.origin.y + 0.06,
            z: em.origin.z - lx * sinY + lz * cosY,
          };
          this.cb.onSound({ kind: 'firecrackerSnap', pos, gain: 0.72, pitch: 0.85 + Math.random() * 0.35 });
          this.cb.onFlashLight(pos, 0xffd288, 11.5, 13, 14);
          this.setFlash(0xffc97a, 0.36);

          for (let k = 0; k < 10; k++) {
            const isPaper = k % 3 === 0;
            this.particles.emitSpark({
              pos,
              vel: {
                x: (Math.random() - 0.5) * 9,
                y: 2.0 + Math.random() * 5.2,
                z: (Math.random() - 0.5) * 9,
              },
              colorHex: isPaper ? 0xd9383a : k % 2 === 0 ? 0xffffff : 0xffb347,
              life: isPaper ? 0.65 + Math.random() * 0.4 : 0.14 + Math.random() * 0.1,
              size: isPaper ? 0.45 : 0.75,
              drag: isPaper ? 2.8 : 4.2,
              gravityScale: isPaper ? 0.75 : 0.4,
            });
          }
          if (idx % 3 === 0) {
            this.particles.emitSmoke(pos, { x: (Math.random() - 0.5) * 0.9, y: 1.4, z: (Math.random() - 0.5) * 0.9 }, 1.1, 3.0, 0.34);
          }

          em.nextShotAt = em.age + 0.08 + Math.random() * 0.07;
          if (em.shotIndex >= em.totalShots) {
            em.completedShots = true;
            em.duration = em.age + 0.6;
          }
        }
      } else if (fw.kind === 'saturn') {
        if (!em.completedShots && em.age >= em.nextShotAt) {
          const idx = em.shotIndex++;
          const launchPos = {
            x: em.origin.x + ((idx % 5) - 2) * 0.05,
            y: em.origin.y,
            z: em.origin.z + (Math.floor(idx / 5) - 2) * 0.05,
          };
          this.cb.onSound({ kind: 'saturnWhistle', pos: launchPos, gain: 0.55, pitch: 0.9 + Math.random() * 0.35, durationSec: 0.65 });
          this.cb.onFlashLight(launchPos, 0xffe4aa, 6.5, 11, 10);
          this.shells.push({
            pos: launchPos,
            vel: computeLaunchVelocity(15 + Math.random() * 5, fw.tiltDeg + (Math.random() - 0.5) * 20, fw.yawDeg + Math.random() * 360),
            fuseSec: 0.75 + Math.random() * 0.35,
            age: 0,
            drag: 0.1,
            thrustSec: 0.5,
            wobbleFreq: 14,
            wobbleAmp: 5.5,
            wobblePhase: Math.random() * Math.PI * 2,
            shape: 'peony',
            palette: fw.palette,
            scale: 0.35,
            trailColor: palette.colors[idx % palette.colors.length],
            isMini: true,
          });
          em.nextShotAt = em.age + 0.12 + Math.random() * 0.08;
          if (em.shotIndex >= em.totalShots) {
            em.completedShots = true;
            em.duration = em.age + 1.1;
          }
        }
      } else if (fw.kind === 'wheel') {
        const progress = em.age / em.duration;
        const spinRate = 6 + Math.sin(progress * Math.PI) * 20;
        em.spinAngle += spinRate * stepDt;
        this.cb.onPropSpinUpdate(fw.id, em.spinAngle);

        const radius = 0.42;
        const yawRad = (fw.yawDeg * Math.PI) / 180;
        const cosY = Math.cos(yawRad);
        const sinY = Math.sin(yawRad);
        for (let j = 0; j < 2; j++) {
          const theta = em.spinAngle + j * Math.PI;
          const lx = Math.cos(theta) * radius;
          const ly = Math.sin(theta) * radius;
          // Tangential vector in local XY plane
          const tx = -Math.sin(theta) * (11 + Math.random() * 4);
          const ty = Math.cos(theta) * (11 + Math.random() * 4);
          const pos = {
            x: em.origin.x + lx * cosY,
            y: em.origin.y + ly,
            z: em.origin.z - lx * sinY,
          };
          const vel = {
            x: tx * cosY + (Math.random() - 0.5) * 1.8,
            y: ty + (Math.random() - 0.5) * 1.8,
            z: -tx * sinY + (Math.random() - 0.5) * 1.8,
          };
          this.particles.emitSpark({
            pos,
            vel,
            colorHex: j === 0 ? 0xffd078 : palette.colors[Math.floor(em.age * 3) % palette.colors.length],
            life: 0.48 + Math.random() * 0.25,
            size: 0.56,
            drag: 1.9,
            gravityScale: 0.72,
          });
        }
        this.cb.onSustainedLight(fw.id, em.origin, palette.colors[0], 9.0, 16);
      } else if (fw.kind === 'strobe') {
        const pulseRate = 6.5;
        const wave = Math.sin(em.age * pulseRate * Math.PI * 2);
        const on = wave > 0.35;
        if (on) {
          const colorHex = fw.palette === 'silverStrobe' ? 0xf5f9ff : palette.colors[0];
          this.cb.onSustainedLight(fw.id, { x: em.origin.x, y: em.origin.y + 0.55, z: em.origin.z }, colorHex, 18.0, 28);
          this.setFlash(colorHex, 0.42);
          for (let i = 0; i < 6; i++) {
            this.particles.emitSpark({
              pos: em.origin,
              vel: {
                x: (Math.random() - 0.5) * 6,
                y: 2.0 + Math.random() * 4.5,
                z: (Math.random() - 0.5) * 6,
              },
              colorHex: i === 0 ? 0xffffff : colorHex,
              life: 0.14 + Math.random() * 0.08,
              size: 0.95 + Math.random() * 0.3,
              drag: 2.6,
              gravityScale: 0.4,
            });
          }
          if (em.age >= em.nextShotAt) {
            this.cb.onSound({ kind: 'strobePulse', pos: em.origin, gain: 0.35 });
            em.nextShotAt = em.age + 1 / pulseRate;
          }
        } else {
          this.cb.onSustainedLight(fw.id, em.origin, 0xffe4b8, 1.2, 8);
        }
      }

      if (em.age >= em.duration) {
        this.cb.onClearLight(fw.id);
        this.cb.onFireworkSpent(fw.id);
      } else {
        nextEmitters.push(em);
      }
    }
    this.emitters = nextEmitters;
  }

  reset(): void {
    for (const em of this.emitters) {
      this.cb.onClearLight(em.fw.id);
    }
    this.shells = [];
    this.stars = [];
    this.emitters = [];
    this.flashStrength = 0;
  }
}
