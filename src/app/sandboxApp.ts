import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  CameraMode,
  ColorPaletteId,
  FireworkKind,
  FuseNodeRef,
  FuseSegment,
  FuseSpeedId,
  GraphicsQuality,
  MortarBurstShape,
  PlacedFirework,
  ShowPreset,
  SkyMood,
  ToolMode,
  Vec3,
} from '../types/fireworks';
import { getCatalogItem } from '../sim/catalog';
import { clampSimDt } from '../sim/ballistics';
import { FuseSimulation } from '../sim/fuseGraph';
import {
  computeNextIdCounter,
  deserializePreset,
  getBuiltInPreset,
  serializePreset,
} from '../sim/presets';
import { getSurfaceHeight, isPlaceableAt } from '../sim/terrain';
import { LakesideEnvironment } from '../scene/environment';
import { LakesideSpectators, type SpectatorStats } from '../scene/spectators';
import { LakeWater } from '../scene/waterReflection';
import { DynamicLightPool } from '../scene/lightPool';
import {
  type FireworkPropVisual,
  createFireworkProp,
  createFuseSegmentVisual,
  createGhostProp,
  createPlacementPulse,
} from '../scene/propFactory';
import { PyroParticleSystem } from '../pyrotechnics/particleSystem';
import { PyroRuntime } from '../pyrotechnics/pyroRuntime';
import { PyroAudioEngine } from '../audio/pyroAudio';
import { HybridCameraController } from '../controls/cameraControls';
import { SandboxHud } from '../ui/hud';

const LOCAL_SAVE_KEY = 'pyrobay3d.savedShow.v1';

export interface PyrobayDebugHandle {
  getSummary: () => {
    fireworks: number;
    segments: number;
    armed: number;
    burning: number;
    firing: number;
    spent: number;
    activeSparks: number;
    cameraMode: CameraMode;
    spectators: SpectatorStats;
  };
  getFireworks: () => Array<{ id: string; kind: FireworkKind; state: string; x: number; z: number }>;
  getCameraMode: () => CameraMode;
  igniteById: (id: string, immediate?: boolean) => boolean;
  loadPreset: (id: string) => void;
  placeAtWorld: (kind: FireworkKind, x: number, z: number) => boolean;
  fireAll: () => number;
  reArmAll: () => void;
  setCameraMode: (mode: CameraMode) => void;
  setPaused: (paused: boolean) => void;
  stepSim: (seconds: number) => void;
  renderFrame: () => void;
}

declare global {
  interface Window {
    __pyrobay?: PyrobayDebugHandle;
  }
}

export class PyroBaySandboxApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly env: LakesideEnvironment;
  private readonly spectators: LakesideSpectators;
  private readonly water: LakeWater;
  private readonly lights: DynamicLightPool;
  private readonly particles: PyroParticleSystem;
  private readonly pyro: PyroRuntime;
  private readonly fuseSim = new FuseSimulation();
  private readonly audio = new PyroAudioEngine();
  private readonly controls: HybridCameraController;
  private readonly hud: SandboxHud;

  private readonly propsGroup = new THREE.Group();
  private readonly fusesGroup = new THREE.Group();
  private readonly pulsesGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();

  private fireworks: PlacedFirework[] = [];
  private segments: FuseSegment[] = [];
  private propVisuals = new Map<string, FireworkPropVisual>();
  private fuseVisuals = new Map<
    string,
    { group: THREE.Group; updateBurn: (fromA: number, fromB: number) => void; dispose: () => void }
  >();
  private pulses: Array<{ mesh: THREE.Mesh; update: (dt: number) => boolean; dispose: () => void }> = [];

  private presetShape: MortarBurstShape = 'chrysanthemum';
  private presetPalette: ColorPaletteId = 'goldBrocade';
  private presetTilt = 0;
  private fuseSpeed: FuseSpeedId = 'standard';
  private graphicsQuality: GraphicsQuality = 'high';
  private selectedId: string | null = null;
  private fuseChainFrom: FuseNodeRef | null = null;
  private ghostProp: THREE.Group | null = null;
  private ghostKind: FireworkKind | null = null;
  private nextIdCounter = 1;

  private rafId = 0;
  private lastFrameMs = performance.now();
  private elapsedSec = 0;
  private lastSizzleAt = 0;
  private statusAccum = 0;
  private paused = false;
  private watchBurstPos: Vec3 | null = null;
  private crowdExcitement = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const width = Math.max(320, window.innerWidth);
    const height = Math.max(240, window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.camera = new THREE.PerspectiveCamera(54, width / height, 0.15, 360);

    // Post-processing with half-resolution selective bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(128, Math.floor(width / 2)), Math.max(128, Math.floor(height / 2))),
      0.56,
      0.34,
      0.86,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Environment, spectators, water reflections, and dynamic light pool
    this.env = new LakesideEnvironment(this.scene);
    this.scene.add(this.env.group);

    this.spectators = new LakesideSpectators();
    this.scene.add(this.spectators.group);

    this.water = new LakeWater(width, height);
    this.scene.add(this.water.mesh);

    this.lights = new DynamicLightPool(this.scene, 10);

    this.scene.add(this.propsGroup, this.fusesGroup, this.pulsesGroup);

    // Pre-allocated GPU particles + pyrotechnic runtime
    this.particles = new PyroParticleSystem(40000, 600);
    this.particles.setPixelRatio(dpr);
    this.scene.add(this.particles.smokePoints);
    this.scene.add(this.particles.sparkPoints);

    this.pyro = new PyroRuntime(this.particles, {
      onSound: (evt) => this.playSpatialSound(evt),
      onFlashLight: (pos, color, intensity, dist, decay) => {
        this.lights.flash(pos, color, intensity, dist, decay);
        if (intensity >= 6) {
          if (pos.y > 4 || !this.watchBurstPos || this.crowdExcitement < 0.35) {
            this.watchBurstPos = { x: pos.x, y: Math.max(pos.y, 4.5), z: pos.z };
          }
          this.crowdExcitement = Math.min(1, Math.max(this.crowdExcitement, pos.y > 5 ? 1.0 : 0.55));
        }
      },
      onSustainedLight: (key, pos, color, intensity, dist) =>
        this.lights.setSustained(key, pos, color, intensity, dist),
      onClearLight: (key) => this.lights.clearSustained(key),
      onFireworkSpent: (id) => {
        this.fuseSim.markSpent(id);
        this.propVisuals.get(id)?.setState('spent');
        this.refreshCounts();
      },
      onPropSpinUpdate: (id, angleRad, offsetXZ) => {
        const fw = this.fireworks.find((f) => f.id === id);
        const visual = this.propVisuals.get(id);
        if (!fw || !visual?.spinTarget) return;
        if (fw.kind === 'spinner') {
          visual.spinTarget.rotation.y = angleRad;
          if (offsetXZ) {
            visual.spinTarget.position.set(offsetXZ.x, 0.055, offsetXZ.z);
          }
        } else if (fw.kind === 'wheel') {
          visual.spinTarget.rotation.z = angleRad;
        }
      },
      onFirecrackerProgress: (id, progress01) => {
        this.propVisuals.get(id)?.setFirecrackerProgress?.(progress01);
      },
    });

    // Camera controls
    this.controls = new HybridCameraController(this.camera, canvas, {
      onTapCanvas: (x, y) => this.handleCanvasTap(x, y),
      onHoverCanvas: (x, y) => this.handleCanvasHover(x, y),
      onHoverLeave: () => this.hideGhost(),
    });

    // Unlock Web Audio on first user gesture (required by iPadOS Safari)
    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { once: false, passive: true });
    window.addEventListener('touchstart', unlockAudio, { once: false, passive: true });

    // HUD wiring
    this.hud = new SandboxHud({
      onSelectTool: (tool) => this.selectTool(tool),
      onSelectPresetShape: (shape) => {
        this.presetShape = shape;
      },
      onSelectPresetPalette: (palette) => {
        this.presetPalette = palette;
      },
      onSelectPresetTilt: (tiltDeg) => {
        this.presetTilt = tiltDeg;
        this.hud.setPresetTilt(tiltDeg);
      },
      onSelectFuseSpeed: (speed) => {
        this.fuseSpeed = speed;
        this.hud.setFuseSpeed(speed);
      },
      onCancelFuseChain: () => {
        this.fuseChainFrom = null;
        this.hud.setFuseChainActive(false);
        this.hud.showToast('Fuse line ended');
      },
      onCycleCameraMode: () => this.cycleCameraMode(),
      onLoadPreset: (id) => this.loadPreset(getBuiltInPreset(id)),
      onSaveLocal: () => this.saveToLocal(),
      onLoadLocal: () => this.loadFromLocal(),
      onFireAll: () => this.fireAll(),
      onFireWave: () => this.fireWave(),
      onReArmAll: () => this.reArmAll(),
      onClearSpent: () => this.clearSpent(),
      onClearAll: () => this.clearAll(),
      onToggleMute: () => {
        const next = !this.audio.isMuted();
        this.audio.setMuted(next);
        this.hud.setMuted(next);
      },
      onVolumeChange: (vol) => this.audio.setVolume(vol),
      onSelectSkyMood: (mood: SkyMood) => {
        this.env.setSkyMood(mood, this.scene);
        this.hud.setSkyMood(mood);
      },
      onSelectGraphics: (quality: GraphicsQuality) => this.setGraphicsQuality(quality),
      onInspectChange: (id, patch) => this.updateFireworkProps(id, patch),
      onInspectLight: (id) => {
        this.igniteById(id, false);
      },
      onInspectDelete: (id) => this.deleteFirework(id),
      onJoystickMove: (x, y) => this.controls.setJoystickInput(x, y),
      onFirstPersonAction: () => this.handleFirstPersonAction(),
    });

    // Load welcome ready-to-light 3-piece cluster
    this.loadPreset(getBuiltInPreset('welcome-trio'));

    window.addEventListener('resize', this.onResize);
    this.registerDebugHandle();
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private playSpatialSound(evt: { kind: Parameters<PyroAudioEngine['play']>[0]['kind']; pos: Vec3; gain?: number; pitch?: number; durationSec?: number }): void {
    this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion).normalize();
    this.audio.play(evt, this.camera.position, this.tmpRight);
  }

  private selectTool(tool: ToolMode): void {
    this.hud.setTool(tool);
    if (tool.type !== 'fuse') {
      this.fuseChainFrom = null;
      this.hud.setFuseChainActive(false);
    }
    if (tool.type !== 'edit') {
      this.setSelected(null);
    }
    if (tool.type === 'place') {
      this.ensureGhost(tool.kind);
    } else {
      this.hideGhost();
    }
  }

  private setGraphicsQuality(quality: GraphicsQuality): void {
    this.graphicsQuality = quality;
    this.hud.setGraphicsQuality(quality);
    this.water.setQuality(quality);
    this.spectators.setQuality(quality);
    this.bloomPass.strength = quality === 'high' ? 0.56 : 0.3;
    const dpr = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.35);
    this.renderer.setPixelRatio(dpr);
    this.composer.setPixelRatio(dpr);
    this.particles.setPixelRatio(dpr);
  }

  private cycleCameraMode(): void {
    const cur = this.controls.getMode();
    const next: CameraMode = cur === 'orbit' ? 'spectator' : cur === 'spectator' ? 'firstPerson' : 'orbit';
    this.controls.setMode(next);
    this.hud.setCameraMode(next);
    if (next !== 'firstPerson') {
      this.hideGhost();
    }
  }

  private ensureGhost(kind: FireworkKind): void {
    if (this.ghostKind === kind && this.ghostProp) return;
    if (this.ghostProp) {
      this.scene.remove(this.ghostProp);
    }
    this.ghostProp = createGhostProp(kind);
    this.ghostProp.visible = false;
    this.ghostKind = kind;
    this.scene.add(this.ghostProp);
  }

  private hideGhost(): void {
    if (this.ghostProp) this.ghostProp.visible = false;
  }

  private raycastGround(ndcX: number, ndcY: number): Vec3 | null {
    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.env.placementTargets, false);
    if (hits.length === 0) return null;
    const p = hits[0].point;
    if (!isPlaceableAt(p.x, p.z)) return null;
    return { x: p.x, y: getSurfaceHeight(p.x, p.z), z: p.z };
  }

  private raycastFirework(ndcX: number, ndcY: number): PlacedFirework | null {
    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.propsGroup.children, true);
    for (const hit of hits) {
      const id = hit.object.userData.fireworkId as string | undefined;
      if (id) {
        return this.fireworks.find((f) => f.id === id) ?? null;
      }
    }
    return null;
  }

  private clientToNdc(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      y: -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    };
  }

  private handleCanvasHover(clientX: number, clientY: number): void {
    const tool = this.hud.getActiveTool();
    if (tool.type !== 'place') {
      this.hideGhost();
      return;
    }
    const ndc = this.clientToNdc(clientX, clientY);
    const ground = this.raycastGround(ndc.x, ndc.y);
    if (!ground) {
      this.hideGhost();
      return;
    }
    this.ensureGhost(tool.kind);
    if (this.ghostProp) {
      this.ghostProp.position.set(ground.x, ground.y, ground.z);
      this.ghostProp.visible = true;
    }
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    this.audio.unlock();
    const ndc = this.clientToNdc(clientX, clientY);
    this.performToolAtNdc(ndc.x, ndc.y);
  }

  private handleFirstPersonAction(): void {
    this.audio.unlock();
    this.performToolAtNdc(0, 0);
  }

  private performToolAtNdc(ndcX: number, ndcY: number): void {
    const tool = this.hud.getActiveTool();

    if (tool.type === 'place') {
      const ground = this.raycastGround(ndcX, ndcY);
      if (!ground) {
        this.hud.showToast('Place on grass, gravel pad, or wooden pier');
        return;
      }
      this.placeAtWorld(tool.kind, ground.x, ground.z);
      return;
    }

    if (tool.type === 'light') {
      const fw = this.raycastFirework(ndcX, ndcY);
      if (fw) {
        this.igniteById(fw.id, false);
        return;
      }
      // Allow forgiving radius tap near a firework or fuse waypoint endpoint
      const ground = this.raycastGround(ndcX, ndcY);
      if (ground) {
        const nearest = this.findNearestFirework(ground, 1.35);
        if (nearest) {
          this.igniteById(nearest.id, false);
          return;
        }
        const hitEnd = this.findNearestFuseEndpoint(ground, 1.1);
        if (hitEnd && this.fuseSim.igniteSegmentEnd(hitEnd.segmentId, hitEnd.end)) {
          this.hud.hideStarterHint();
          this.playSpatialSound({ kind: 'ignite', pos: hitEnd.pos, gain: 0.72 });
          this.lights.flash(hitEnd.pos, 0xffaa44, 6.0, 9, 8);
          for (let i = 0; i < 6; i++) this.pyro.emitFuseSpark(hitEnd.pos);
          this.hud.showToast('Fuse lit');
          this.refreshCounts();
          return;
        }
      }
      this.hud.showToast('Tap a firework or fuse end to light');
      return;
    }

    if (tool.type === 'fuse') {
      const fw = this.raycastFirework(ndcX, ndcY);
      const ground = this.raycastGround(ndcX, ndcY);
      const targetRef: FuseNodeRef | null = fw
        ? { type: 'firework', id: fw.id }
        : ground
          ? { type: 'waypoint', id: `wp-${this.nextIdCounter++}`, pos: ground }
          : null;
      if (!targetRef) return;

      if (!this.fuseChainFrom) {
        this.fuseChainFrom = targetRef;
        this.hud.setFuseChainActive(true);
        this.setSelected(fw?.id ?? null);
        this.hud.showToast('Now tap next firework or ground to connect');
        return;
      }

      if (
        this.fuseChainFrom.type === targetRef.type &&
        this.fuseChainFrom.id === targetRef.id
      ) {
        return;
      }

      const newSeg: FuseSegment = {
        id: `seg-${this.nextIdCounter++}`,
        a: this.fuseChainFrom,
        b: targetRef,
      };
      this.segments.push(newSeg);
      this.rebuildFuseVisual(newSeg);
      this.fuseSim.addSegment(newSeg);
      this.fuseChainFrom = targetRef;
      this.setSelected(fw?.id ?? null);
      this.playSpatialSound({
        kind: 'place',
        pos: fw ? { x: fw.x, y: fw.y, z: fw.z } : targetRef.type === 'waypoint' ? targetRef.pos : { x: 0, y: 0, z: 0 },
        gain: 0.45,
      });
      this.refreshCounts();
      return;
    }

    if (tool.type === 'edit') {
      const fw = this.raycastFirework(ndcX, ndcY);
      if (!fw) {
        const ground = this.raycastGround(ndcX, ndcY);
        const near = ground ? this.findNearestFirework(ground, 1.1) : null;
        if (near) {
          this.setSelected(near.id);
          this.hud.openInspector(near);
        } else {
          this.setSelected(null);
        }
        return;
      }
      this.setSelected(fw.id);
      this.hud.openInspector(fw);
    }
  }

  private findNearestFirework(pos: Vec3, maxDist: number): PlacedFirework | null {
    let best: PlacedFirework | null = null;
    let bestDist = maxDist;
    for (const fw of this.fireworks) {
      const d = Math.hypot(fw.x - pos.x, fw.z - pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = fw;
      }
    }
    return best;
  }

  private findNearestFuseEndpoint(
    pos: Vec3,
    maxDist: number,
  ): { segmentId: string; end: 'a' | 'b'; pos: Vec3 } | null {
    let best: { segmentId: string; end: 'a' | 'b'; pos: Vec3 } | null = null;
    let bestDist = maxDist;
    for (const seg of this.segments) {
      for (const end of ['a', 'b'] as const) {
        const ref = end === 'a' ? seg.a : seg.b;
        const p = this.getNodeWorldPos(ref);
        if (!p) continue;
        const d = Math.hypot(p.x - pos.x, p.z - pos.z);
        if (d < bestDist) {
          bestDist = d;
          best = { segmentId: seg.id, end, pos: p };
        }
      }
    }
    return best;
  }

  placeAtWorld(kind: FireworkKind, x: number, z: number): boolean {
    if (!isPlaceableAt(x, z)) return false;
    const item = getCatalogItem(kind);
    const y = getSurfaceHeight(x, z);
    const fw: PlacedFirework = {
      id: `fw-${this.nextIdCounter++}`,
      kind,
      x,
      y,
      z,
      yawDeg: 0,
      tiltDeg: item.supportsTilt ? this.presetTilt : 0,
      palette: item.supportsPalette ? this.presetPalette : item.defaultPalette,
      ...(item.supportsShape ? { burstShape: this.presetShape } : {}),
    };
    this.fireworks.push(fw);
    const visual = createFireworkProp(fw);
    this.propVisuals.set(fw.id, visual);
    this.propsGroup.add(visual.group);
    this.fuseSim.addFirework(fw);

    const pulse = createPlacementPulse({ x, y, z });
    this.pulses.push(pulse);
    this.pulsesGroup.add(pulse.mesh);
    this.playSpatialSound({ kind: 'place', pos: { x, y, z }, gain: 0.65 });
    this.refreshCounts();
    return true;
  }

  private setSelected(id: string | null): void {
    if (this.selectedId) {
      this.propVisuals.get(this.selectedId)?.setSelected(false);
    }
    this.selectedId = id;
    if (id) {
      this.propVisuals.get(id)?.setSelected(true);
    }
  }

  private updateFireworkProps(
    id: string,
    patch: Partial<Pick<PlacedFirework, 'burstShape' | 'palette' | 'tiltDeg' | 'yawDeg'>>,
  ): void {
    const idx = this.fireworks.findIndex((f) => f.id === id);
    if (idx === -1) return;
    const updated: PlacedFirework = { ...this.fireworks[idx], ...patch };
    this.fireworks[idx] = updated;

    const old = this.propVisuals.get(id);
    if (old) {
      this.propsGroup.remove(old.group);
      old.dispose();
    }
    const visual = createFireworkProp(updated);
    visual.setState(this.fuseSim.getFireworkState(id));
    visual.setSelected(this.selectedId === id);
    this.propVisuals.set(id, visual);
    this.propsGroup.add(visual.group);
    this.rebuildAllFuseVisuals();
  }

  private deleteFirework(id: string): void {
    this.fireworks = this.fireworks.filter((f) => f.id !== id);
    this.segments = this.segments.filter(
      (s) =>
        !(s.a.type === 'firework' && s.a.id === id) &&
        !(s.b.type === 'firework' && s.b.id === id),
    );
    const old = this.propVisuals.get(id);
    if (old) {
      this.propsGroup.remove(old.group);
      old.dispose();
      this.propVisuals.delete(id);
    }
    if (this.selectedId === id) this.selectedId = null;
    if (this.fuseChainFrom?.type === 'firework' && this.fuseChainFrom.id === id) {
      this.fuseChainFrom = null;
    }
    this.fuseSim.removeFirework(id);
    this.rebuildAllFuseVisuals();
    this.refreshCounts();
  }

  private getNodeWorldPos(ref: FuseNodeRef): Vec3 | null {
    if (ref.type === 'waypoint') return ref.pos;
    const fw = this.fireworks.find((f) => f.id === ref.id);
    const vis = this.propVisuals.get(ref.id);
    if (!fw || !vis) return null;
    vis.group.updateMatrixWorld();
    this.tmpVec.copy(vis.fuseNozzleLocal).applyMatrix4(vis.group.matrixWorld);
    return { x: this.tmpVec.x, y: this.tmpVec.y, z: this.tmpVec.z };
  }

  private getLaunchWorldPos(fw: PlacedFirework): Vec3 {
    const vis = this.propVisuals.get(fw.id);
    if (!vis) return { x: fw.x, y: fw.y + 0.5, z: fw.z };
    vis.group.updateMatrixWorld();
    this.tmpVec.copy(vis.launchOriginLocal).applyMatrix4(vis.group.matrixWorld);
    return { x: this.tmpVec.x, y: this.tmpVec.y, z: this.tmpVec.z };
  }

  private rebuildFuseVisual(seg: FuseSegment): void {
    const a = this.getNodeWorldPos(seg.a);
    const b = this.getNodeWorldPos(seg.b);
    if (!a || !b) return;
    const vis = createFuseSegmentVisual(a, b);
    const prog = this.fuseSim.getSegmentProgress(seg.id);
    if (prog.fromA > 0 || prog.fromB > 0) {
      vis.updateBurn(prog.fromA, prog.fromB);
    }
    this.fuseVisuals.set(seg.id, vis);
    this.fusesGroup.add(vis.group);
  }

  private rebuildAllFuseVisuals(): void {
    for (const v of this.fuseVisuals.values()) {
      this.fusesGroup.remove(v.group);
      v.dispose();
    }
    this.fuseVisuals.clear();
    for (const seg of this.segments) {
      this.rebuildFuseVisual(seg);
    }
  }

  igniteById(id: string, immediate = false): boolean {
    const fw = this.fireworks.find((f) => f.id === id);
    if (!fw) return false;
    const ok = this.fuseSim.igniteFirework(id, immediate);
    if (!ok) return false;

    this.hud.hideStarterHint();
    const nozzle = this.getNodeWorldPos({ type: 'firework', id }) ?? { x: fw.x, y: fw.y + 0.2, z: fw.z };
    this.playSpatialSound({ kind: 'ignite', pos: nozzle, gain: 0.75 });
    this.lights.flash(nozzle, 0xffaa44, 6.5, 9, 8);
    for (let i = 0; i < 6; i++) this.pyro.emitFuseSpark(nozzle);

    if (immediate) {
      this.propVisuals.get(id)?.setState('firing');
      this.pyro.triggerFirework(fw, this.getLaunchWorldPos(fw));
    } else {
      this.propVisuals.get(id)?.setState('burning');
    }
    this.refreshCounts();
    return true;
  }

  fireAll(): number {
    this.hud.hideStarterHint();
    const triggeredIds = this.fuseSim.fireAll();
    for (const id of triggeredIds) {
      const fw = this.fireworks.find((f) => f.id === id);
      if (!fw) continue;
      this.propVisuals.get(id)?.setState('firing');
      this.pyro.triggerFirework(fw, this.getLaunchWorldPos(fw));
    }
    this.refreshCounts();
    return triggeredIds.length;
  }

  fireWave(): void {
    this.hud.hideStarterHint();
    this.fuseSim.fireWave(0.35);
    this.hud.showToast('Wave firing L → R');
    this.refreshCounts();
  }

  reArmAll(): void {
    this.audio.stopAll();
    this.pyro.reset();
    this.particles.clear();
    this.lights.resetAll();
    this.watchBurstPos = null;
    this.crowdExcitement = 0;
    this.fuseSim.reArmAll();
    for (const vis of this.propVisuals.values()) {
      vis.setState('armed');
    }
    for (const fv of this.fuseVisuals.values()) {
      fv.updateBurn(0, 0);
    }
    this.hud.showToast('All fireworks re-armed');
    this.refreshCounts();
  }

  private clearSpent(): void {
    const spentIds = new Set(
      this.fireworks.filter((f) => this.fuseSim.getFireworkState(f.id) === 'spent').map((f) => f.id),
    );
    if (spentIds.size === 0) return;
    for (const id of spentIds) {
      this.deleteFirework(id);
    }
    this.hud.showToast(`Cleared ${spentIds.size} spent`);
  }

  private clearAll(): void {
    this.audio.stopAll();
    this.pyro.reset();
    this.particles.clear();
    this.lights.resetAll();
    this.watchBurstPos = null;
    this.crowdExcitement = 0;
    for (const v of this.propVisuals.values()) {
      this.propsGroup.remove(v.group);
      v.dispose();
    }
    this.propVisuals.clear();
    for (const fv of this.fuseVisuals.values()) {
      this.fusesGroup.remove(fv.group);
      fv.dispose();
    }
    this.fuseVisuals.clear();
    this.fireworks = [];
    this.segments = [];
    this.fuseChainFrom = null;
    this.hud.setFuseChainActive(false);
    this.selectedId = null;
    this.fuseSim.setLayout([], []);
    this.refreshCounts();
  }

  loadPreset(preset: ShowPreset): void {
    this.clearAll();
    this.fireworks = preset.fireworks.map((f) => ({ ...f }));
    this.segments = preset.segments.map((s) => ({
      id: s.id,
      a: s.a.type === 'firework' ? { ...s.a } : { ...s.a, pos: { ...s.a.pos } },
      b: s.b.type === 'firework' ? { ...s.b } : { ...s.b, pos: { ...s.b.pos } },
    }));
    this.nextIdCounter = Math.max(
      this.nextIdCounter,
      computeNextIdCounter(this.fireworks, this.segments),
    );
    if (preset.fuseSpeed) {
      this.fuseSpeed = preset.fuseSpeed;
      this.hud.setFuseSpeed(this.fuseSpeed);
    }
    for (const fw of this.fireworks) {
      const vis = createFireworkProp(fw);
      this.propVisuals.set(fw.id, vis);
      this.propsGroup.add(vis.group);
    }
    this.fuseSim.setLayout(this.fireworks, this.segments);
    this.rebuildAllFuseVisuals();
    this.hud.showToast(`Loaded ${preset.name}`);
    this.refreshCounts();
  }

  private saveToLocal(): void {
    const preset: ShowPreset = {
      id: 'local-save',
      name: 'My Saved Show',
      description: 'Saved in this browser',
      fuseSpeed: this.fuseSpeed,
      fireworks: this.fireworks,
      segments: this.segments,
    };
    try {
      localStorage.setItem(LOCAL_SAVE_KEY, serializePreset(preset));
      this.hud.showToast(`Saved ${this.fireworks.length} fireworks`);
    } catch {
      this.hud.showToast('Unable to save locally');
    }
  }

  private loadFromLocal(): void {
    try {
      const raw = localStorage.getItem(LOCAL_SAVE_KEY);
      const parsed = deserializePreset(raw);
      if (!parsed || parsed.fireworks.length === 0) {
        this.hud.showToast('No saved setup found');
        return;
      }
      this.loadPreset(parsed);
    } catch {
      this.hud.showToast('Saved data could not be read');
    }
  }

  private refreshCounts(): void {
    let armed = 0;
    let burning = 0;
    let firing = 0;
    let spent = 0;
    for (const fw of this.fireworks) {
      const st = this.fuseSim.getFireworkState(fw.id);
      if (st === 'armed') armed++;
      else if (st === 'burning') burning++;
      else if (st === 'firing') firing++;
      else spent++;
    }
    this.hud.updateStatusCounts(armed, burning, firing, spent);
  }

  private readonly onResize = (): void => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(Math.max(128, Math.floor(w / 2)), Math.max(128, Math.floor(h / 2)));
    this.water.resize(w, h);
  };

  private readonly loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;
    if (this.paused) return;
    const dt = clampSimDt(rawDt);
    this.tickSimulation(dt);
    this.renderFrame();
  };

  private tickSimulation(dt: number): void {
    this.elapsedSec += dt;
    this.controls.update(dt);
    this.env.update(this.elapsedSec);

    // Show live ghost preview at center reticle in First-Person mode
    if (this.controls.getMode() === 'firstPerson' && this.hud.getActiveTool().type === 'place') {
      const tool = this.hud.getActiveTool();
      if (tool.type === 'place') {
        const hit = this.raycastGround(0, 0);
        if (hit) {
          this.ensureGhost(tool.kind);
          if (this.ghostProp) {
            this.ghostProp.position.set(hit.x, hit.y, hit.z);
            this.ghostProp.visible = true;
          }
        } else {
          this.hideGhost();
        }
      }
    }

    // Fuse chain propagation
    const fuseEvents = this.fuseSim.step(dt, this.fuseSpeed);
    for (const id of fuseEvents.startedBurningIds) {
      this.propVisuals.get(id)?.setState('burning');
    }
    for (const id of fuseEvents.triggeredFireworkIds) {
      const fw = this.fireworks.find((f) => f.id === id);
      if (fw) {
        this.propVisuals.get(id)?.setState('firing');
        this.pyro.triggerFirework(fw, this.getLaunchWorldPos(fw));
      }
    }
    for (const [segId, prog] of fuseEvents.segmentProgress.entries()) {
      this.fuseVisuals.get(segId)?.updateBurn(prog.fromA, prog.fromB);
    }
    if (fuseEvents.activeSparks.length > 0) {
      for (const sp of fuseEvents.activeSparks) {
        this.pyro.emitFuseSpark(sp);
      }
      if (this.elapsedSec - this.lastSizzleAt > 0.14) {
        this.lastSizzleAt = this.elapsedSec;
        this.playSpatialSound({ kind: 'fuseSizzle', pos: fuseEvents.activeSparks[0], gain: 0.45 });
      }
    }

    // Pyrotechnics + GPU particles + dynamic lights
    this.pyro.update(dt);
    const flash = this.pyro.getAmbientFlash();
    this.particles.update(dt, flash.color, flash.strength);
    this.lights.update(dt);

    // Spectators watching the fireworks
    this.crowdExcitement = Math.max(0, this.crowdExcitement - dt * 0.32);
    const effectiveExcitement =
      this.particles.getActiveSparkCount() > 50
        ? Math.max(this.crowdExcitement, 0.35)
        : this.crowdExcitement;
    this.spectators.update(dt, this.elapsedSec, {
      burstPos: this.watchBurstPos,
      excitement: effectiveExcitement,
    });

    // Placement ring pulses
    const nextPulses: typeof this.pulses = [];
    for (const pulse of this.pulses) {
      if (pulse.update(dt)) {
        nextPulses.push(pulse);
      } else {
        this.pulsesGroup.remove(pulse.mesh);
        pulse.dispose();
      }
    }
    this.pulses = nextPulses;

    this.statusAccum += dt;
    if (this.statusAccum >= 0.25) {
      this.statusAccum = 0;
      this.refreshCounts();
    }
  }

  private renderFrame(): void {
    // Planar water reflection pass -> main composer + selective bloom
    this.water.renderReflection(this.renderer, this.scene, this.camera, this.elapsedSec);
    if (this.graphicsQuality === 'high' || this.bloomPass.strength > 0.1) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private registerDebugHandle(): void {
    window.__pyrobay = {
      getSummary: () => {
        let armed = 0;
        let burning = 0;
        let firing = 0;
        let spent = 0;
        for (const fw of this.fireworks) {
          const st = this.fuseSim.getFireworkState(fw.id);
          if (st === 'armed') armed++;
          else if (st === 'burning') burning++;
          else if (st === 'firing') firing++;
          else spent++;
        }
        return {
          fireworks: this.fireworks.length,
          segments: this.segments.length,
          armed,
          burning,
          firing,
          spent,
          activeSparks: this.particles.getActiveSparkCount(),
          cameraMode: this.controls.getMode(),
          spectators: this.spectators.getStats(),
        };
      },
      getFireworks: () =>
        this.fireworks.map((f) => ({
          id: f.id,
          kind: f.kind,
          state: this.fuseSim.getFireworkState(f.id),
          x: f.x,
          z: f.z,
        })),
      getCameraMode: () => this.controls.getMode(),
      igniteById: (id, immediate) => this.igniteById(id, immediate),
      loadPreset: (id) => this.loadPreset(getBuiltInPreset(id)),
      placeAtWorld: (kind, x, z) => this.placeAtWorld(kind, x, z),
      fireAll: () => this.fireAll(),
      reArmAll: () => this.reArmAll(),
      setCameraMode: (mode) => {
        this.controls.setMode(mode);
        this.hud.setCameraMode(mode);
      },
      setPaused: (paused) => {
        this.paused = paused;
        this.lastFrameMs = performance.now();
      },
      stepSim: (seconds) => {
        let remaining = Math.max(0, seconds);
        while (remaining > 1e-6) {
          const step = Math.min(0.04, remaining);
          this.tickSimulation(step);
          remaining -= step;
        }
        this.refreshCounts();
        this.renderFrame();
      },
      renderFrame: () => this.renderFrame(),
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.audio.dispose();
    this.particles.dispose();
    this.water.dispose();
    this.spectators.dispose();
    this.env.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
