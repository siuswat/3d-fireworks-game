import * as THREE from 'three';
import type { Vec3 } from '../types/fireworks';
import { clampSimDt, GRAVITY } from '../sim/ballistics';

export interface SparkEmitOptions {
  pos: Vec3;
  vel: Vec3;
  colorHex: number;
  life: number;
  size: number;
  drag?: number;
  gravityScale?: number;
  strobeHz?: number;
}

const SPARK_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.0, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (270.0 / dist), 1.5, 34.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SPARK_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.004) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    float edgeMask = 1.0 - smoothstep(0.62, 0.98, r);
    if (edgeMask <= 0.002) discard;
    float core = exp(-r * r * 14.0) * edgeMask;
    float halo = exp(-r * r * 4.2) * 0.58 * edgeMask;
    vec3 vivid = vColor * 1.45;
    vec3 col = vivid * halo + mix(vivid, vec3(1.0, 0.96, 0.88), 0.36) * core * 1.15;
    float outAlpha = vAlpha * edgeMask * clamp(core + halo, 0.0, 1.0);
    gl_FragColor = vec4(col * vAlpha, outAlpha);
  }
`;

const SMOKE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vAlpha = aAlpha;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    float dist = max(1.5, -mvPos.z);
    gl_PointSize = clamp(aSize * uPixelRatio * (230.0 / dist), 2.0, 120.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SMOKE_FRAG = /* glsl */ `
  uniform vec3 uFlashColor;
  uniform float uFlashStrength;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.003) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv) * 2.0;
    float edgeMask = 1.0 - smoothstep(0.45, 0.96, r);
    if (edgeMask <= 0.002) discard;
    float puff = pow(max(0.0, 1.0 - r), 2.2) * edgeMask;
    vec3 baseSmoke = vec3(0.09, 0.11, 0.16);
    vec3 col = mix(baseSmoke, uFlashColor * 0.65, clamp(uFlashStrength * 0.6, 0.0, 0.7));
    gl_FragColor = vec4(col, puff * vAlpha * 0.78);
  }
`;

export class PyroParticleSystem {
  readonly sparkPoints: THREE.Points;
  readonly smokePoints: THREE.Points;

  private readonly maxSparks: number;
  private readonly maxSmoke: number;

  // Spark SoA typed buffers (zero per-frame heap allocation)
  private readonly sPos: Float32Array;
  private readonly sVel: Float32Array;
  private readonly sCol: Float32Array;
  private readonly sBaseCol: Float32Array;
  private readonly sAge: Float32Array;
  private readonly sLife: Float32Array;
  private readonly sSize: Float32Array;
  private readonly sBaseSize: Float32Array;
  private readonly sAlpha: Float32Array;
  private readonly sDrag: Float32Array;
  private readonly sGrav: Float32Array;
  private readonly sStrobe: Float32Array;
  private readonly sAlive: Uint8Array;
  private sparkCursor = 0;
  private activeSparks = 0;

  // Smoke SoA typed buffers
  private readonly mPos: Float32Array;
  private readonly mVel: Float32Array;
  private readonly mAge: Float32Array;
  private readonly mLife: Float32Array;
  private readonly mSize: Float32Array;
  private readonly mBaseSize: Float32Array;
  private readonly mAlpha: Float32Array;
  private readonly mBaseOpacity: Float32Array;
  private readonly mAlive: Uint8Array;
  private smokeCursor = 0;

  private readonly sparkGeo: THREE.BufferGeometry;
  private readonly sparkMat: THREE.ShaderMaterial;
  private readonly smokeGeo: THREE.BufferGeometry;
  private readonly smokeMat: THREE.ShaderMaterial;

  constructor(maxSparks = 40000, maxSmoke = 600) {
    this.maxSparks = maxSparks;
    this.maxSmoke = maxSmoke;

    this.sPos = new Float32Array(maxSparks * 3);
    this.sVel = new Float32Array(maxSparks * 3);
    this.sCol = new Float32Array(maxSparks * 3);
    this.sBaseCol = new Float32Array(maxSparks * 3);
    this.sAge = new Float32Array(maxSparks);
    this.sLife = new Float32Array(maxSparks);
    this.sSize = new Float32Array(maxSparks);
    this.sBaseSize = new Float32Array(maxSparks);
    this.sAlpha = new Float32Array(maxSparks);
    this.sDrag = new Float32Array(maxSparks);
    this.sGrav = new Float32Array(maxSparks);
    this.sStrobe = new Float32Array(maxSparks);
    this.sAlive = new Uint8Array(maxSparks);

    this.sparkGeo = new THREE.BufferGeometry();
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    this.sparkGeo.setAttribute('aColor', new THREE.BufferAttribute(this.sCol, 3));
    this.sparkGeo.setAttribute('aSize', new THREE.BufferAttribute(this.sSize, 1));
    this.sparkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.sAlpha, 1));
    this.sparkGeo.setDrawRange(0, 0);

    this.sparkMat = new THREE.ShaderMaterial({
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      uniforms: {
        uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.sparkPoints = new THREE.Points(this.sparkGeo, this.sparkMat);
    this.sparkPoints.frustumCulled = false;

    this.mPos = new Float32Array(maxSmoke * 3);
    this.mVel = new Float32Array(maxSmoke * 3);
    this.mAge = new Float32Array(maxSmoke);
    this.mLife = new Float32Array(maxSmoke);
    this.mSize = new Float32Array(maxSmoke);
    this.mBaseSize = new Float32Array(maxSmoke);
    this.mAlpha = new Float32Array(maxSmoke);
    this.mBaseOpacity = new Float32Array(maxSmoke);
    this.mAlive = new Uint8Array(maxSmoke);

    this.smokeGeo = new THREE.BufferGeometry();
    this.smokeGeo.setAttribute('position', new THREE.BufferAttribute(this.mPos, 3));
    this.smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(this.mSize, 1));
    this.smokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.mAlpha, 1));
    this.smokeGeo.setDrawRange(0, 0);

    this.smokeMat = new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      uniforms: {
        uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1 },
        uFlashColor: { value: new THREE.Color(0xffcfa0) },
        uFlashStrength: { value: 0.0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.smokePoints = new THREE.Points(this.smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
  }

  setPixelRatio(dpr: number): void {
    const clamped = Math.min(2, Math.max(1, dpr));
    this.sparkMat.uniforms.uPixelRatio.value = clamped;
    this.smokeMat.uniforms.uPixelRatio.value = clamped;
  }

  emitSpark(opts: SparkEmitOptions): void {
    const idx = this.sparkCursor;
    this.sparkCursor = (this.sparkCursor + 1) % this.maxSparks;
    if (this.sAlive[idx] === 0) {
      this.activeSparks++;
    }
    const i3 = idx * 3;
    this.sPos[i3] = opts.pos.x;
    this.sPos[i3 + 1] = opts.pos.y;
    this.sPos[i3 + 2] = opts.pos.z;
    this.sVel[i3] = opts.vel.x;
    this.sVel[i3 + 1] = opts.vel.y;
    this.sVel[i3 + 2] = opts.vel.z;

    const r = ((opts.colorHex >> 16) & 255) / 255;
    const g = ((opts.colorHex >> 8) & 255) / 255;
    const b = (opts.colorHex & 255) / 255;
    this.sBaseCol[i3] = r;
    this.sBaseCol[i3 + 1] = g;
    this.sBaseCol[i3 + 2] = b;
    this.sCol[i3] = r;
    this.sCol[i3 + 1] = g;
    this.sCol[i3 + 2] = b;

    this.sAge[idx] = 0;
    this.sLife[idx] = Math.max(0.05, opts.life);
    this.sBaseSize[idx] = opts.size;
    this.sSize[idx] = opts.size;
    this.sAlpha[idx] = 1.0;
    this.sDrag[idx] = opts.drag ?? 1.4;
    this.sGrav[idx] = opts.gravityScale ?? 0.65;
    this.sStrobe[idx] = opts.strobeHz ?? 0;
    this.sAlive[idx] = 1;
  }

  emitSmoke(pos: Vec3, vel: Vec3, size: number, life: number, opacity: number): void {
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % this.maxSmoke;
    const i3 = idx * 3;
    this.mPos[i3] = pos.x;
    this.mPos[i3 + 1] = pos.y;
    this.mPos[i3 + 2] = pos.z;
    this.mVel[i3] = vel.x;
    this.mVel[i3 + 1] = vel.y;
    this.mVel[i3 + 2] = vel.z;
    this.mAge[idx] = 0;
    this.mLife[idx] = Math.max(0.4, life);
    this.mBaseSize[idx] = size;
    this.mSize[idx] = size;
    this.mBaseOpacity[idx] = opacity;
    this.mAlpha[idx] = 0;
    this.mAlive[idx] = 1;
  }

  update(dt: number, ambientFlashColor: THREE.Color, ambientFlashStrength: number): void {
    const stepDt = clampSimDt(dt);
    if (stepDt <= 0) return;

    this.smokeMat.uniforms.uFlashColor.value.copy(ambientFlashColor);
    this.smokeMat.uniforms.uFlashStrength.value = ambientFlashStrength;

    let aliveSparks = 0;
    let maxAliveSpark = -1;
    let dirtySparks = false;
    for (let i = 0; i < this.maxSparks; i++) {
      if (this.sAlive[i] === 0) continue;
      dirtySparks = true;
      const age = this.sAge[i] + stepDt;
      const life = this.sLife[i];
      if (age >= life) {
        this.sAlive[i] = 0;
        this.sAlpha[i] = 0;
        continue;
      }
      aliveSparks++;
      maxAliveSpark = i;
      this.sAge[i] = age;
      const t = age / life;
      const i3 = i * 3;

      const damp = Math.exp(-this.sDrag[i] * stepDt);
      this.sVel[i3] *= damp;
      this.sVel[i3 + 1] = this.sVel[i3 + 1] * damp - GRAVITY * this.sGrav[i] * stepDt;
      this.sVel[i3 + 2] *= damp;

      this.sPos[i3] += this.sVel[i3] * stepDt;
      this.sPos[i3 + 1] += this.sVel[i3 + 1] * stepDt;
      this.sPos[i3 + 2] += this.sVel[i3 + 2] * stepDt;

      // Ground bounce clamp for falling sparks
      if (this.sPos[i3 + 1] < 0.02) {
        this.sPos[i3 + 1] = 0.02;
        this.sVel[i3 + 1] = Math.abs(this.sVel[i3 + 1]) * 0.28;
        this.sVel[i3] *= 0.65;
        this.sVel[i3 + 2] *= 0.65;
      }

      // Fade and ember cooling
      let alpha = Math.pow(1 - t, 1.35);
      const strobe = this.sStrobe[i];
      if (strobe > 0) {
        alpha *= Math.sin(age * strobe * Math.PI * 2) > 0 ? 1.0 : 0.14;
      }
      this.sAlpha[i] = alpha;
      this.sSize[i] = this.sBaseSize[i] * (1.0 - t * 0.55);

      const cool = t > 0.62 ? (t - 0.62) / 0.38 : 0;
      this.sCol[i3] = this.sBaseCol[i3] * (1 - cool * 0.25) + cool * 0.12;
      this.sCol[i3 + 1] = this.sBaseCol[i3 + 1] * (1 - cool * 0.52);
      this.sCol[i3 + 2] = this.sBaseCol[i3 + 2] * (1 - cool * 0.72);
    }
    this.activeSparks = aliveSparks;
    this.sparkGeo.setDrawRange(0, maxAliveSpark + 1);

    if (dirtySparks) {
      (this.sparkGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.sparkGeo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
      (this.sparkGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.sparkGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }

    let maxAliveSmoke = -1;
    let dirtySmoke = false;
    for (let i = 0; i < this.maxSmoke; i++) {
      if (this.mAlive[i] === 0) continue;
      dirtySmoke = true;
      const age = this.mAge[i] + stepDt;
      const life = this.mLife[i];
      if (age >= life) {
        this.mAlive[i] = 0;
        this.mAlpha[i] = 0;
        continue;
      }
      maxAliveSmoke = i;
      this.mAge[i] = age;
      const t = age / life;
      const i3 = i * 3;
      this.mPos[i3] += this.mVel[i3] * stepDt;
      this.mPos[i3 + 1] += this.mVel[i3 + 1] * stepDt;
      this.mPos[i3 + 2] += this.mVel[i3 + 2] * stepDt;
      this.mVel[i3] *= Math.exp(-0.35 * stepDt);
      this.mVel[i3 + 2] *= Math.exp(-0.35 * stepDt);
      this.mSize[i] = this.mBaseSize[i] * (0.75 + t * 2.1);
      const fadeIn = Math.min(1, t / 0.12);
      this.mAlpha[i] = this.mBaseOpacity[i] * fadeIn * Math.pow(1 - t, 1.45);
    }
    this.smokeGeo.setDrawRange(0, maxAliveSmoke + 1);

    if (dirtySmoke) {
      (this.smokeGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.smokeGeo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (this.smokeGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  getActiveSparkCount(): number {
    return this.activeSparks;
  }

  clear(): void {
    this.sAlive.fill(0);
    this.sAlpha.fill(0);
    this.mAlive.fill(0);
    this.mAlpha.fill(0);
    this.activeSparks = 0;
    this.sparkCursor = 0;
    this.smokeCursor = 0;
    this.sparkGeo.setDrawRange(0, 0);
    this.smokeGeo.setDrawRange(0, 0);
    (this.sparkGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    (this.smokeGeo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
  }
}
