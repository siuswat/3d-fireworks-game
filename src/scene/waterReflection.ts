import * as THREE from 'three';
import type { GraphicsQuality } from '../types/fireworks';
import { SHORELINE_Z, WATER_Y } from '../sim/terrain';

const WATER_VERT = /* glsl */ `
  uniform mat4 uTextureMatrix;
  varying vec4 vReflUv;
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vReflUv = uTextureMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform sampler2D uReflectTex;
  uniform float uTime;
  uniform vec3 uDeepColor;
  varying vec4 vReflUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vWorldPos.xz;
    float w1 = sin(p.x * 0.65 + uTime * 1.15) * cos(p.y * 0.85 - uTime * 0.82);
    float w2 = sin(p.x * 1.45 - p.y * 1.1 + uTime * 1.55);
    float w3 = cos(p.x * 2.6 + p.y * 2.1 - uTime * 2.05);
    vec2 ripple = vec2(w1 * 0.55 + w2 * 0.3 + w3 * 0.15, w2 * 0.5 - w1 * 0.35 + w3 * 0.15);

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float dist = length(cameraPosition - vWorldPos);
    float distScale = clamp(18.0 / (dist + 6.0), 0.25, 1.2);

    vec4 proj = vReflUv;
    proj.xy += ripple * 0.018 * proj.w * distScale;
    vec2 uv = clamp(proj.xy / max(proj.w, 0.0001), 0.002, 0.998);
    vec3 refl = texture2D(uReflectTex, uv).rgb;

    // Gentle Fresnel reflection boost at grazing lakeside angles
    vec3 normal = normalize(vec3(ripple.x * 0.032, 1.0, ripple.y * 0.032));
    float fresnel = pow(1.0 - max(0.0, dot(viewDir, normal)), 3.2);
    float reflStrength = mix(0.42, 0.92, fresnel);

    // Subtle shimmer darkening near shoreline bank
    float shoreFade = smoothstep(0.0, 2.5, abs(vWorldPos.z - ${SHORELINE_Z.toFixed(1)}));
    vec3 baseCol = mix(uDeepColor * 0.72, uDeepColor, shoreFade);
    vec3 color = mix(baseCol, refl * 1.08, reflStrength);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export class LakeWater {
  readonly mesh: THREE.Mesh;
  private renderTarget: THREE.WebGLRenderTarget;
  private readonly material: THREE.ShaderMaterial;
  private readonly virtualCam = new THREE.PerspectiveCamera();
  private readonly textureMatrix = new THREE.Matrix4();
  private readonly biasMatrix = new THREE.Matrix4().set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0,
  );
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpTarget = new THREE.Vector3();
  private quality: GraphicsQuality = 'high';
  private baseWidth = 640;
  private baseHeight = 360;

  constructor(width = 640, height = 360) {
    this.baseWidth = Math.max(128, width);
    this.baseHeight = Math.max(128, height);
    const scale = 0.5;
    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.floor(this.baseWidth * scale),
      Math.floor(this.baseHeight * scale),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      },
    );

    const geo = new THREE.PlaneGeometry(240, 180, 1, 1);
    geo.rotateX(-Math.PI / 2);

    this.material = new THREE.ShaderMaterial({
      vertexShader: WATER_VERT,
      fragmentShader: WATER_FRAG,
      uniforms: {
        uReflectTex: { value: this.renderTarget.texture },
        uTextureMatrix: { value: this.textureMatrix },
        uTime: { value: 0 },
        uDeepColor: { value: new THREE.Color(0x050b16) },
      },
    });

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.position.set(0, WATER_Y, SHORELINE_Z - 90);
    this.mesh.name = 'lake-water';
  }

  setQuality(quality: GraphicsQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    this.rebuildTarget();
  }

  resize(width: number, height: number): void {
    this.baseWidth = Math.max(128, width);
    this.baseHeight = Math.max(128, height);
    this.rebuildTarget();
  }

  private rebuildTarget(): void {
    const scale = this.quality === 'high' ? 0.5 : 0.25;
    const rw = Math.max(128, Math.floor(this.baseWidth * scale));
    const rh = Math.max(128, Math.floor(this.baseHeight * scale));
    this.renderTarget.setSize(rw, rh);
  }

  renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    mainCamera: THREE.PerspectiveCamera,
    elapsedSec: number,
  ): void {
    this.material.uniforms.uTime.value = elapsedSec;

    // Mirror main camera across horizontal water plane y = WATER_Y
    this.virtualCam.fov = mainCamera.fov;
    this.virtualCam.aspect = mainCamera.aspect;
    this.virtualCam.near = mainCamera.near;
    this.virtualCam.far = mainCamera.far;
    this.virtualCam.updateProjectionMatrix();

    mainCamera.getWorldDirection(this.tmpDir);
    const camPos = mainCamera.position;
    this.virtualCam.position.set(camPos.x, 2 * WATER_Y - camPos.y, camPos.z);
    this.tmpTarget.set(
      this.virtualCam.position.x + this.tmpDir.x,
      this.virtualCam.position.y - this.tmpDir.y,
      this.virtualCam.position.z + this.tmpDir.z,
    );
    this.virtualCam.up.set(0, 1, 0);
    this.virtualCam.lookAt(this.tmpTarget);
    this.virtualCam.updateMatrixWorld(true);

    // Update texture projection matrix mapping mesh local positions -> reflection target UV
    this.mesh.updateMatrixWorld();
    this.textureMatrix.copy(this.biasMatrix);
    this.textureMatrix.multiply(this.virtualCam.projectionMatrix);
    this.textureMatrix.multiply(this.virtualCam.matrixWorldInverse);
    this.textureMatrix.multiply(this.mesh.matrixWorld);

    const prevTarget = renderer.getRenderTarget();
    this.mesh.visible = false;
    renderer.setRenderTarget(this.renderTarget);
    renderer.clear();
    renderer.render(scene, this.virtualCam);
    renderer.setRenderTarget(prevTarget);
    this.mesh.visible = true;
  }

  dispose(): void {
    this.renderTarget.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
