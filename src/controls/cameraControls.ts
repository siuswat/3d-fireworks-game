import * as THREE from 'three';
import type { CameraMode } from '../types/fireworks';
import { clampWalkablePosition } from '../sim/terrain';

export const TAP_MAX_TRAVEL_PX = 8;
export const TAP_MAX_DURATION_MS = 350;
export const FP_MIN_PITCH_RAD = (-65 * Math.PI) / 180;
export const FP_MAX_PITCH_RAD = (85 * Math.PI) / 180;
export const FP_EYE_HEIGHT = 1.62;

export function isTapGesture(travelPx: number, durationMs: number): boolean {
  return travelPx < TAP_MAX_TRAVEL_PX && durationMs < TAP_MAX_DURATION_MS;
}

export function clampFirstPersonPitch(pitchRad: number): number {
  return Math.max(FP_MIN_PITCH_RAD, Math.min(FP_MAX_PITCH_RAD, pitchRad));
}

export function stepFirstPersonWalk(
  curX: number,
  curZ: number,
  yawRad: number,
  strafeInput: number,
  forwardInput: number,
  dt: number,
  speedMps = 5.5,
): { x: number; z: number; y: number } {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  if (Math.abs(strafeInput) < 0.001 && Math.abs(forwardInput) < 0.001) {
    return clampWalkablePosition(curX, curZ, curX, curZ);
  }
  const len = Math.max(1, Math.hypot(strafeInput, forwardInput));
  const sx = strafeInput / len;
  const fz = forwardInput / len;
  const sinY = Math.sin(yawRad);
  const cosY = Math.cos(yawRad);

  // yaw=0 faces -Z; right vector is (+cosY, 0, -sinY)
  const dx = (-sinY * fz + cosY * sx) * speedMps * safeDt;
  const dz = (-cosY * fz - sinY * sx) * speedMps * safeDt;
  return clampWalkablePosition(curX + dx, curZ + dz, curX, curZ);
}

interface PointerTrack {
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  button: number;
  pointerType: string;
}

export interface CameraControlCallbacks {
  onTapCanvas: (clientX: number, clientY: number) => void;
  onHoverCanvas: (clientX: number, clientY: number, pointerType: string) => void;
  onHoverLeave: () => void;
}

export class HybridCameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly canvas: HTMLCanvasElement;
  private readonly cb: CameraControlCallbacks;
  private mode: CameraMode = 'orbit';

  // Orbit spherical state
  private orbitTarget = new THREE.Vector3(0, 2.2, -3.5);
  private orbitYaw = 0.08;
  private orbitPitch = 0.34;
  private orbitDist = 20.5;
  private desiredTarget = new THREE.Vector3(0, 2.2, -3.5);
  private desiredYaw = 0.08;
  private desiredPitch = 0.34;
  private desiredDist = 20.5;

  // First-person state
  private fpPos = { x: 0, y: 0, z: 11.5 };
  private fpYaw = 0;
  private fpPitch = 0.22; // tilted slightly upward toward sky & fireworks
  private joystick = { x: 0, y: 0 };
  private keys = new Set<string>();

  // Multi-pointer tracking
  private pointers = new Map<number, PointerTrack>();
  private gestureHadMultiTouch = false;
  private lastPinchDist = 0;
  private lastMidX = 0;
  private lastMidY = 0;
  private cleanups: Array<() => void> = [];

  constructor(
    camera: THREE.PerspectiveCamera,
    canvas: HTMLCanvasElement,
    callbacks: CameraControlCallbacks,
  ) {
    this.camera = camera;
    this.canvas = canvas;
    this.cb = callbacks;
    this.setMode('orbit');
    this.bindEvents();
  }

  getMode(): CameraMode {
    return this.mode;
  }

  setMode(mode: CameraMode): void {
    this.mode = mode;
    this.pointers.clear();
    this.gestureHadMultiTouch = false;
    this.lastPinchDist = 0;

    if (mode === 'orbit') {
      this.desiredTarget.set(0, 2.4, -3.5);
      this.desiredYaw = 0.14;
      this.desiredPitch = 0.32;
      this.desiredDist = 21.5;
      this.orbitTarget.copy(this.desiredTarget);
      this.orbitYaw = this.desiredYaw;
      this.orbitPitch = this.desiredPitch;
      this.orbitDist = this.desiredDist;
    } else if (mode === 'spectator') {
      // Low eye-level shore view looking upward to catch sky bursts & lake reflection
      this.desiredTarget.set(0, 12.5, -18.0);
      this.desiredYaw = 0.0;
      this.desiredPitch = -0.22;
      this.desiredDist = 31.0;
      this.orbitTarget.copy(this.desiredTarget);
      this.orbitYaw = this.desiredYaw;
      this.orbitPitch = this.desiredPitch;
      this.orbitDist = this.desiredDist;
    } else {
      this.fpPos = clampWalkablePosition(0, 11.2, 0, 11.2);
      this.fpYaw = 0.0;
      this.fpPitch = 0.24;
    }
    this.applyCameraTransform();
  }

  setJoystickInput(x: number, y: number): void {
    this.joystick.x = Math.max(-1, Math.min(1, x));
    this.joystick.y = Math.max(-1, Math.min(1, y));
  }

  private bindEvents(): void {
    const onPointerDown = (e: PointerEvent) => {
      if (this.canvas.setPointerCapture) {
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events without capture
        }
      }
      this.pointers.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        startTime: performance.now(),
        button: e.button,
        pointerType: e.pointerType,
      });
      if (this.pointers.size >= 2) {
        this.gestureHadMultiTouch = true;
      }
      if (this.pointers.size === 2) {
        const [p1, p2] = [...this.pointers.values()];
        this.lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        this.lastMidX = (p1.x + p2.x) / 2;
        this.lastMidY = (p1.y + p2.y) / 2;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const tracked = this.pointers.get(e.pointerId);
      if (!tracked) {
        // Hover cursor for mouse / Apple Pencil live ghost preview
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
          this.cb.onHoverCanvas(e.clientX, e.clientY, e.pointerType);
        }
        return;
      }

      const dx = e.clientX - tracked.x;
      const dy = e.clientY - tracked.y;
      tracked.x = e.clientX;
      tracked.y = e.clientY;

      if (this.mode === 'firstPerson') {
        if (this.pointers.size === 1) {
          this.fpYaw -= dx * 0.0045;
          this.fpPitch = clampFirstPersonPitch(this.fpPitch - dy * 0.0042);
        }
        return;
      }

      if (this.pointers.size === 1) {
        if (tracked.button === 2) {
          this.panOrbit(dx, dy);
        } else {
          this.desiredYaw -= dx * 0.0055;
          this.desiredPitch = Math.max(-0.32, Math.min(1.22, this.desiredPitch + dy * 0.0048));
        }
      } else if (this.pointers.size === 2) {
        const [p1, p2] = [...this.pointers.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        if (this.lastPinchDist > 4) {
          const zoomDelta = (this.lastPinchDist - dist) * 0.065;
          this.desiredDist = Math.max(6.5, Math.min(58, this.desiredDist + zoomDelta));
        }
        this.panOrbit(midX - this.lastMidX, midY - this.lastMidY);
        this.lastPinchDist = dist;
        this.lastMidX = midX;
        this.lastMidY = midY;
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const tracked = this.pointers.get(e.pointerId);
      if (!tracked) return;
      const travel = Math.hypot(e.clientX - tracked.startX, e.clientY - tracked.startY);
      const dur = performance.now() - tracked.startTime;
      const wasSingle = this.pointers.size === 1 && tracked.button === 0 && !this.gestureHadMultiTouch;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.lastPinchDist = 0;
      }
      if (this.pointers.size === 0) {
        this.gestureHadMultiTouch = false;
      }
      if (wasSingle && isTapGesture(travel, dur)) {
        this.cb.onTapCanvas(e.clientX, e.clientY);
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) {
        this.lastPinchDist = 0;
      }
      if (this.pointers.size === 0) {
        this.gestureHadMultiTouch = false;
      }
    };

    const onPointerLeave = () => {
      this.cb.onHoverLeave();
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || this.mode === 'firstPerson') return;
      e.preventDefault();
      this.desiredDist = Math.max(6.5, Math.min(58, this.desiredDist + e.deltaY * 0.025));
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      this.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('pointercancel', onPointerCancel);
    this.canvas.addEventListener('pointerleave', onPointerLeave);
    this.canvas.addEventListener('wheel', onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    this.cleanups.push(() => {
      this.canvas.removeEventListener('pointerdown', onPointerDown);
      this.canvas.removeEventListener('pointermove', onPointerMove);
      this.canvas.removeEventListener('pointerup', onPointerUp);
      this.canvas.removeEventListener('pointercancel', onPointerCancel);
      this.canvas.removeEventListener('pointerleave', onPointerLeave);
      this.canvas.removeEventListener('wheel', onWheel);
      this.canvas.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });
  }

  private panOrbit(dx: number, dy: number): void {
    const scale = this.desiredDist * 0.0014;
    const rightX = Math.cos(this.desiredYaw);
    const rightZ = -Math.sin(this.desiredYaw);
    this.desiredTarget.x = Math.max(-24, Math.min(24, this.desiredTarget.x - dx * scale * rightX));
    this.desiredTarget.z = Math.max(-24, Math.min(18, this.desiredTarget.z - dx * scale * rightZ));
    this.desiredTarget.y = Math.max(0.5, Math.min(24, this.desiredTarget.y + dy * scale));
  }

  update(dt: number): void {
    const safeDt = Math.max(0, Math.min(0.05, dt));
    if (this.mode === 'firstPerson') {
      let fwd = this.joystick.y;
      let str = this.joystick.x;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) str += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) str -= 1;
      this.fpPos = stepFirstPersonWalk(this.fpPos.x, this.fpPos.z, this.fpYaw, str, fwd, safeDt, 5.8);
    } else {
      const k = 1 - Math.exp(-10 * safeDt);
      this.orbitTarget.lerp(this.desiredTarget, k);
      this.orbitYaw += (this.desiredYaw - this.orbitYaw) * k;
      this.orbitPitch += (this.desiredPitch - this.orbitPitch) * k;
      this.orbitDist += (this.desiredDist - this.orbitDist) * k;
    }
    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    if (this.mode === 'firstPerson') {
      this.camera.position.set(this.fpPos.x, this.fpPos.y + FP_EYE_HEIGHT, this.fpPos.z);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.fpYaw;
      this.camera.rotation.x = this.fpPitch;
      this.camera.rotation.z = 0;
      return;
    }

    const cosP = Math.cos(this.orbitPitch);
    const x = this.orbitTarget.x + Math.sin(this.orbitYaw) * cosP * this.orbitDist;
    const z = this.orbitTarget.z + Math.cos(this.orbitYaw) * cosP * this.orbitDist;
    const y = Math.max(0.85, this.orbitTarget.y + Math.sin(this.orbitPitch) * this.orbitDist);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.orbitTarget);
  }

  dispose(): void {
    for (const fn of this.cleanups) fn();
    this.cleanups.length = 0;
  }
}
