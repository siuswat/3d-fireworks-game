import * as THREE from 'three';
import type { SkyMood } from '../types/fireworks';
import {
  GRAVEL_HALF_WIDTH,
  GRAVEL_MAX_Z,
  GRAVEL_MIN_Z,
  GROUND_Y,
  PARK_BACK_Z,
  PARK_HALF_WIDTH,
  PIER_END_Z,
  PIER_HALF_WIDTH,
  PIER_START_Z,
  PIER_SURFACE_Y,
  SHORELINE_Z,
  WATER_Y,
} from '../sim/terrain';

function createProceduralTexture(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = 1,
  size = 256,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGlowColor;
  uniform vec3 uMoonDir;
  uniform float uTime;
  uniform float uStarBrightness;
  varying vec3 vWorldDir;

  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 d = normalize(vWorldDir);
    float h = clamp(d.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenith, smoothstep(0.18, 0.85, h));

    // Horizon atmospheric warmth over water
    float horizGlow = exp(-pow(d.y * 5.2, 2.0)) * (0.45 + 0.55 * max(0.0, -d.z));
    col += uGlowColor * horizGlow * 0.28;

    // Subtle procedural stars
    if (d.y > 0.02) {
      vec3 cell = floor(d * 210.0);
      float rnd = hash31(cell);
      if (rnd > 0.9945) {
        vec3 center = normalize(cell + 0.5);
        float dist = length(d - center) * 210.0;
        float twinkle = 0.65 + 0.35 * sin(uTime * (1.2 + rnd * 3.0) + rnd * 62.0);
        float star = smoothstep(0.45, 0.05, dist) * twinkle * uStarBrightness * smoothstep(0.02, 0.2, d.y);
        vec3 starCol = mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.92, 0.78), fract(rnd * 91.7));
        col += starCol * star * 1.45;
      }
    }

    // Subtle delicate crescent moon (kept below bloom wash-out threshold)
    float moonDot = dot(d, normalize(uMoonDir));
    float disc = smoothstep(0.9987, 0.99925, moonDot);
    vec3 cutoutDir = normalize(uMoonDir + vec3(0.017, 0.011, 0.0));
    float cutout = smoothstep(0.9986, 0.99915, dot(d, cutoutDir));
    float crescent = clamp(disc - cutout * 0.97, 0.0, 1.0);
    float halo = pow(max(0.0, moonDot), 180.0) * 0.09;
    col += vec3(0.96, 0.91, 0.80) * (crescent * 0.62 + halo);

    gl_FragColor = vec4(col, 1.0);
  }
`;

interface MoodPreset {
  zenith: number;
  mid: number;
  horizon: number;
  glow: number;
  fog: number;
  fogDensity: number;
  ambient: number;
  ambientIntensity: number;
  moonIntensity: number;
  starBrightness: number;
}

const MOOD_PRESETS: Record<SkyMood, MoodPreset> = {
  midnight: {
    zenith: 0x040711,
    mid: 0x091228,
    horizon: 0x1a2842,
    glow: 0x2c3e59,
    fog: 0x0d1626,
    fogDensity: 0.0075,
    ambient: 0x5c739c,
    ambientIntensity: 0.92,
    moonIntensity: 0.78,
    starBrightness: 0.95,
  },
  twilight: {
    zenith: 0x090f24,
    mid: 0x1e2847,
    horizon: 0x5c3c3a,
    glow: 0xc26e44,
    fog: 0x272434,
    fogDensity: 0.009,
    ambient: 0x6b607a,
    ambientIntensity: 0.8,
    moonIntensity: 0.72,
    starBrightness: 0.55,
  },
  mist: {
    zenith: 0x0b121c,
    mid: 0x182534,
    horizon: 0x314150,
    glow: 0x4b5f6e,
    fog: 0x202d3a,
    fogDensity: 0.0175,
    ambient: 0x5f7488,
    ambientIntensity: 0.85,
    moonIntensity: 0.45,
    starBrightness: 0.42,
  },
};

export class LakesideEnvironment {
  readonly group = new THREE.Group();
  readonly placementTargets: THREE.Object3D[] = [];

  private readonly skyUniforms: Record<string, THREE.IUniform>;
  private readonly ambientLight: THREE.HemisphereLight;
  private readonly moonLight: THREE.DirectionalLight;
  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly lanternOrbs: THREE.MeshStandardMaterial[] = [];
  private readonly shoreLights: THREE.Points;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    // 1. Sky Dome
    this.skyUniforms = {
      uZenith: { value: new THREE.Color(MOOD_PRESETS.midnight.zenith) },
      uMid: { value: new THREE.Color(MOOD_PRESETS.midnight.mid) },
      uHorizon: { value: new THREE.Color(MOOD_PRESETS.midnight.horizon) },
      uGlowColor: { value: new THREE.Color(MOOD_PRESETS.midnight.glow) },
      uMoonDir: { value: new THREE.Vector3(-0.32, 0.34, -0.88).normalize() },
      uTime: { value: 0 },
      uStarBrightness: { value: 1.0 },
    };
    const skyGeo = new THREE.SphereGeometry(220, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.name = 'sky-dome';
    this.group.add(sky);
    this.disposables.push(skyGeo, skyMat);

    // 2. Ambient & Moon directional lighting
    this.ambientLight = new THREE.HemisphereLight(0x4b6288, 0x161b18, 0.55);
    this.group.add(this.ambientLight);

    this.moonLight = new THREE.DirectionalLight(0xc8d8f0, 0.55);
    this.moonLight.position.set(-28, 34, -55);
    this.group.add(this.moonLight);

    // 3. Park Grass Ground
    const grassTex = createProceduralTexture((ctx, s) => {
      ctx.fillStyle = '#1b281c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 4200; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        const shade = Math.floor(22 + Math.random() * 24);
        ctx.fillStyle = `rgb(${shade}, ${shade + 18}, ${shade + 2})`;
        ctx.fillRect(x, y, 2, 2 + Math.random() * 3);
      }
    }, 10, 6);
    const grassGeo = new THREE.PlaneGeometry(PARK_HALF_WIDTH * 2, PARK_BACK_Z - SHORELINE_Z);
    grassGeo.rotateX(-Math.PI / 2);
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(grassTex ? { map: grassTex } : {}),
      roughness: 0.96,
      metalness: 0.0,
    });
    if (!grassTex) grassMat.color.setHex(0x1e2e20);
    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.position.set(0, GROUND_Y, (PARK_BACK_Z + SHORELINE_Z) / 2);
    grassMesh.userData.surface = 'grass';
    this.group.add(grassMesh);
    this.placementTargets.push(grassMesh);
    this.disposables.push(grassGeo, grassMat);
    if (grassTex) this.disposables.push(grassTex);

    // 4. Shoreline slope/stone edge down into water
    const bankGeo = new THREE.BoxGeometry(PARK_HALF_WIDTH * 2, 0.9, 1.4);
    const bankMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.95 });
    const bank = new THREE.Mesh(bankGeo, bankMat);
    bank.position.set(0, -0.46, SHORELINE_Z - 0.55);
    this.group.add(bank);
    this.disposables.push(bankGeo, bankMat);

    // Subtle shoreline rip-rap stones
    const stoneGeo = new THREE.DodecahedronGeometry(0.45, 0);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.92 });
    const stoneCount = 46;
    const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < stoneCount; i++) {
      let sx = -PARK_HALF_WIDTH + 1 + (i / (stoneCount - 1)) * (PARK_HALF_WIDTH * 2 - 2);
      if (Math.abs(sx) < PIER_HALF_WIDTH + 0.5) sx += sx >= 0 ? 4.2 : -4.2;
      dummy.position.set(sx, WATER_Y + 0.14 + Math.sin(i * 3.1) * 0.08, SHORELINE_Z - 0.35 + Math.cos(i * 2.3) * 0.25);
      dummy.rotation.set(i * 0.4, i * 1.1, i * 0.7);
      const sc = 0.65 + (i % 5) * 0.18;
      dummy.scale.set(sc * 1.35, sc * 0.65, sc);
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(stones);
    this.disposables.push(stoneGeo, stoneMat);

    // 5. Gravel Firing Pad + Timber Frame
    const gravelTex = createProceduralTexture((ctx, s) => {
      ctx.fillStyle = '#3a3c40';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 6000; i++) {
        const x = Math.random() * s;
        const y = Math.random() * s;
        const v = Math.floor(42 + Math.random() * 48);
        ctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }, 5, 3);
    const gravelGeo = new THREE.PlaneGeometry(GRAVEL_HALF_WIDTH * 2, GRAVEL_MAX_Z - GRAVEL_MIN_Z);
    gravelGeo.rotateX(-Math.PI / 2);
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(gravelTex ? { map: gravelTex } : {}),
      roughness: 0.92,
      metalness: 0.05,
    });
    if (!gravelTex) gravelMat.color.setHex(0x3a3c40);
    const gravelMesh = new THREE.Mesh(gravelGeo, gravelMat);
    gravelMesh.position.set(0, GROUND_Y + 0.008, (GRAVEL_MIN_Z + GRAVEL_MAX_Z) / 2);
    gravelMesh.userData.surface = 'gravel';
    this.group.add(gravelMesh);
    this.placementTargets.push(gravelMesh);
    this.disposables.push(gravelGeo, gravelMat);
    if (gravelTex) this.disposables.push(gravelTex);

    // Timber border framing the gravel pad
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.88 });
    const horizBeamGeo = new THREE.BoxGeometry(GRAVEL_HALF_WIDTH * 2 + 0.4, 0.12, 0.22);
    const vertBeamGeo = new THREE.BoxGeometry(0.22, 0.12, GRAVEL_MAX_Z - GRAVEL_MIN_Z);
    const frontBeam = new THREE.Mesh(horizBeamGeo, timberMat);
    frontBeam.position.set(0, 0.05, GRAVEL_MIN_Z);
    const backBeam = new THREE.Mesh(horizBeamGeo, timberMat);
    backBeam.position.set(0, 0.05, GRAVEL_MAX_Z);
    const leftBeam = new THREE.Mesh(vertBeamGeo, timberMat);
    leftBeam.position.set(-GRAVEL_HALF_WIDTH, 0.05, (GRAVEL_MIN_Z + GRAVEL_MAX_Z) / 2);
    const rightBeam = new THREE.Mesh(vertBeamGeo, timberMat);
    rightBeam.position.set(GRAVEL_HALF_WIDTH, 0.05, (GRAVEL_MIN_Z + GRAVEL_MAX_Z) / 2);
    this.group.add(frontBeam, backBeam, leftBeam, rightBeam);
    this.disposables.push(timberMat, horizBeamGeo, vertBeamGeo);

    // 6. Walkable Wooden Pier + Pilings + Lanterns
    const woodTex = createProceduralTexture((ctx, s) => {
      ctx.fillStyle = '#473628';
      ctx.fillRect(0, 0, s, s);
      const planks = 12;
      const ph = s / planks;
      for (let p = 0; p < planks; p++) {
        const shade = 56 + (p % 3) * 10;
        ctx.fillStyle = `rgb(${shade + 14}, ${shade}, ${shade - 12})`;
        ctx.fillRect(0, p * ph + 1, s, ph - 2);
        ctx.fillStyle = 'rgba(18, 12, 8, 0.72)';
        ctx.fillRect(0, p * ph, s, 1.5);
      }
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = `rgba(25, 16, 10, ${Math.random() * 0.25})`;
        ctx.fillRect(Math.random() * s, Math.random() * s, 18 + Math.random() * 24, 1);
      }
    }, 1, 5);
    const pierLen = PIER_START_Z - PIER_END_Z;
    const pierCenterZ = (PIER_START_Z + PIER_END_Z) / 2;
    const pierGeo = new THREE.BoxGeometry(PIER_HALF_WIDTH * 2, 0.22, pierLen);
    const pierMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      ...(woodTex ? { map: woodTex } : {}),
      roughness: 0.85,
      metalness: 0.04,
    });
    if (!woodTex) pierMat.color.setHex(0x473628);
    const pierDeck = new THREE.Mesh(pierGeo, pierMat);
    pierDeck.position.set(0, PIER_SURFACE_Y - 0.11, pierCenterZ);
    pierDeck.userData.surface = 'pier';
    this.group.add(pierDeck);
    this.placementTargets.push(pierDeck);
    this.disposables.push(pierGeo, pierMat);
    if (woodTex) this.disposables.push(woodTex);

    // Subtle wooden ramp connecting gravel pad up to pier
    const rampGeo = new THREE.BoxGeometry(PIER_HALF_WIDTH * 1.4, 0.14, 1.8);
    const ramp = new THREE.Mesh(rampGeo, pierMat);
    ramp.position.set(0, PIER_SURFACE_Y * 0.45, PIER_START_Z + 0.75);
    ramp.rotation.x = 0.28;
    this.group.add(ramp);
    this.disposables.push(rampGeo);

    // Pilings & low brass lanterns along pier edges
    const pilingGeo = new THREE.CylinderGeometry(0.16, 0.18, 2.2, 10);
    const pilingMat = new THREE.MeshStandardMaterial({ color: 0x2b211a, roughness: 0.94 });
    const capGeo = new THREE.BoxGeometry(0.26, 0.06, 0.26);
    const orbGeo = new THREE.BoxGeometry(0.16, 0.2, 0.16);
    const brassMat = new THREE.MeshStandardMaterial({ color: 0x7c6036, metalness: 0.7, roughness: 0.35 });
    const zStops = [-7.0, -13.0, -19.0, -23.4];
    for (const z of zStops) {
      for (const side of [-1, 1]) {
        const px = side * (PIER_HALF_WIDTH + 0.02);
        const post = new THREE.Mesh(pilingGeo, pilingMat);
        post.position.set(px, 0.18, z);
        this.group.add(post);

        if (z === -13.0 || z === -23.4) {
          const orbMat = new THREE.MeshStandardMaterial({
            color: 0xffd28a,
            emissive: 0xffa83e,
            emissiveIntensity: 1.5,
            roughness: 0.25,
          });
          const orb = new THREE.Mesh(orbGeo, orbMat);
          orb.position.set(px, 1.38, z);
          const cap = new THREE.Mesh(capGeo, brassMat);
          cap.position.set(px, 1.51, z);
          const light = new THREE.PointLight(0xffb45c, 4.0, 11, 1.6);
          light.position.set(px, 1.5, z);
          this.group.add(orb, cap, light);
          this.lanternLights.push(light);
          this.lanternOrbs.push(orbMat);
          this.disposables.push(orbMat);
        }
      }
    }
    this.disposables.push(pilingGeo, pilingMat, capGeo, orbGeo, brassMat);

    // Subtle warm park fill lights so ground-placed fireworks & fuses read crisply before ignition
    const padFillLeft = new THREE.PointLight(0xffcb88, 6.2, 18, 1.4);
    padFillLeft.position.set(-5.8, 3.2, 3.4);
    const padFillRight = new THREE.PointLight(0x9fb8e0, 4.6, 18, 1.4);
    padFillRight.position.set(5.8, 3.4, 3.2);
    this.group.add(padFillLeft, padFillRight);

    // 7. Rolling 360-degree Distant Hills & Natural Low Evergreens
    const hillGeo = new THREE.CylinderGeometry(96, 118, 18, 72, 1, true);
    const hPos = hillGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hPos.count; i++) {
      const y = hPos.getY(i);
      if (y > 0) {
        const x = hPos.getX(i);
        const z = hPos.getZ(i);
        const ang = Math.atan2(z, x);
        const ridge =
          4.2 +
          Math.sin(ang * 3.0 + 0.6) * 2.4 +
          Math.cos(ang * 6.0 - 0.8) * 1.4 +
          Math.sin(ang * 13.0) * 0.6;
        hPos.setY(i, ridge);
      } else {
        hPos.setY(i, -2.5);
      }
    }
    hillGeo.computeVertexNormals();
    const hillMat = new THREE.MeshBasicMaterial({ color: 0x050912, side: THREE.DoubleSide });
    const hills = new THREE.Mesh(hillGeo, hillMat);
    hills.position.set(0, 0, -18);
    this.group.add(hills);
    this.disposables.push(hillGeo, hillMat);

    // Smaller natural lakeside evergreen silhouettes clustered softly along shore & lawn flanks
    const treeConeGeo = new THREE.ConeGeometry(1.15, 3.6, 7);
    const treeTopGeo = new THREE.ConeGeometry(0.8, 2.7, 7);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x0a1411, roughness: 1.0 });
    const treeCount = 86;
    const treesBase = new THREE.InstancedMesh(treeConeGeo, treeMat, treeCount);
    const treesTop = new THREE.InstancedMesh(treeTopGeo, treeMat, treeCount);
    for (let i = 0; i < treeCount; i++) {
      let tx: number;
      let tz: number;
      let sc = 0.72 + ((i * 19) % 10) * 0.065;
      if (i < 24) {
        const side = i % 2 === 0 ? -1 : 1;
        tx = side * (17.5 + ((i * 7) % 12));
        tz = 1.5 + ((i * 5) % 16);
        sc = 0.85 + ((i * 13) % 8) * 0.08;
      } else {
        const t = (i - 24) / (treeCount - 24 - 1);
        const angle = -Math.PI * 0.48 + t * Math.PI * 0.96;
        const rad = 92 + ((i * 11) % 7);
        tx = Math.sin(angle) * rad;
        tz = -18 - Math.cos(angle) * rad * 0.94;
        sc = 1.05 + ((i * 7) % 6) * 0.14;
      }
      dummy.position.set(tx, 1.5 * sc - 0.15, tz);
      dummy.rotation.set(0, i * 1.7, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      treesBase.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, 3.05 * sc - 0.15, tz);
      dummy.scale.set(sc * 0.92, sc * 0.95, sc * 0.92);
      dummy.updateMatrix();
      treesTop.setMatrixAt(i, dummy.matrix);
    }
    this.group.add(treesBase, treesTop);
    this.disposables.push(treeConeGeo, treeTopGeo, treeMat);

    // 8. Soft Circular Bokeh Distant Warm Shore Lights (no square sprites)
    const bokehTex = createProceduralTexture((ctx, s) => {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0.0, 'rgba(255, 248, 224, 1.0)');
      grad.addColorStop(0.3, 'rgba(255, 210, 140, 0.85)');
      grad.addColorStop(0.7, 'rgba(255, 175, 92, 0.22)');
      grad.addColorStop(1.0, 'rgba(255, 160, 60, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    }, 1, 1, 64);
    if (bokehTex) {
      bokehTex.wrapS = THREE.ClampToEdgeWrapping;
      bokehTex.wrapT = THREE.ClampToEdgeWrapping;
    }

    const shoreCount = 30;
    const shorePos = new Float32Array(shoreCount * 3);
    const shoreColors = new Float32Array(shoreCount * 3);
    const c = new THREE.Color();
    for (let i = 0; i < shoreCount; i++) {
      const t = i / (shoreCount - 1);
      const angle = -Math.PI * 0.4 + t * Math.PI * 0.8;
      const rad = 89 + ((i * 13) % 5);
      shorePos[i * 3] = Math.sin(angle) * rad;
      shorePos[i * 3 + 1] = 0.65 + (i % 3) * 0.5;
      shorePos[i * 3 + 2] = -18 - Math.cos(angle) * rad * 0.92;
      c.setHex(i % 5 === 0 ? 0xffd09a : i % 3 === 0 ? 0xffe4b5 : 0xffad66);
      shoreColors[i * 3] = c.r;
      shoreColors[i * 3 + 1] = c.g;
      shoreColors[i * 3 + 2] = c.b;
    }
    const shoreGeo = new THREE.BufferGeometry();
    shoreGeo.setAttribute('position', new THREE.BufferAttribute(shorePos, 3));
    shoreGeo.setAttribute('color', new THREE.BufferAttribute(shoreColors, 3));
    const shoreMat = new THREE.PointsMaterial({
      size: 2.2,
      sizeAttenuation: true,
      ...(bokehTex ? { map: bokehTex } : {}),
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.shoreLights = new THREE.Points(shoreGeo, shoreMat);
    this.group.add(this.shoreLights);
    this.disposables.push(shoreGeo, shoreMat);
    if (bokehTex) this.disposables.push(bokehTex);

    this.setSkyMood('midnight', scene);
  }

  setSkyMood(mood: SkyMood, scene: THREE.Scene): void {
    const preset = MOOD_PRESETS[mood];
    this.skyUniforms.uZenith.value.setHex(preset.zenith);
    this.skyUniforms.uMid.value.setHex(preset.mid);
    this.skyUniforms.uHorizon.value.setHex(preset.horizon);
    this.skyUniforms.uGlowColor.value.setHex(preset.glow);
    this.skyUniforms.uStarBrightness.value = preset.starBrightness;
    this.ambientLight.color.setHex(preset.ambient);
    this.ambientLight.intensity = preset.ambientIntensity;
    this.moonLight.intensity = preset.moonIntensity;
    scene.fog = new THREE.FogExp2(preset.fog, preset.fogDensity);
    scene.background = new THREE.Color(preset.zenith);
  }

  update(elapsedSec: number): void {
    this.skyUniforms.uTime.value = elapsedSec;
    for (let i = 0; i < this.lanternLights.length; i++) {
      const flicker = 0.92 + 0.08 * Math.sin(elapsedSec * 5.2 + i * 2.1) + 0.04 * Math.sin(elapsedSec * 11.7 + i);
      this.lanternLights[i].intensity = 3.8 * flicker;
      this.lanternOrbs[i].emissiveIntensity = 1.45 * flicker;
    }
    const shoreMat = this.shoreLights.material as THREE.PointsMaterial;
    shoreMat.opacity = 0.72 + 0.08 * Math.sin(elapsedSec * 1.4);
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables.length = 0;
  }
}
