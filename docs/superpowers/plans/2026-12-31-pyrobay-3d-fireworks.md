# PyroBay 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy PyroBay 3D — a realistic ground-placed 3D fireworks sandbox web app with 11 firework types, 10 mortar burst shapes, connecting visco fuses, hybrid Orbit + First-Person iPad touch controls, real-time lake reflections, and procedural spatial Web Audio — hosted on GitHub Pages (`siuswat/3d-fireworks-game`).

**Architecture:** Vite + TypeScript + Three.js (WebGL2) split into deterministic pure simulation modules (`src/sim/*`, fully unit-tested with Vitest), procedural 3D environment/water/props (`src/scene/*`), pre-allocated GPU shader particle/smoke pools and 11-type pyrotechnics runtime (`src/pyrotechnics/*`), procedural Web Audio synthesis (`src/audio/*`), hybrid touch/keyboard camera + iPad no-zoom guards (`src/controls/*`), and a compact charcoal/brass native-popover HUD (`src/ui/*`) orchestrated by `src/app/sandboxApp.ts`.

**Tech Stack:** Vite, TypeScript, Three.js (`three`, `@types/three`), `@oddbird/popover-polyfill` (conditional fallback), Vanilla CSS, Web Audio API, Vitest, Playwright (headless Chromium verification), GitHub Actions (`actions/checkout@v7`).

**Spec:** [docs/superpowers/specs/2026-12-31-pyrobay-3d-fireworks-design.md](../specs/2026-12-31-pyrobay-3d-fireworks-design.md)

## Global Constraints

- Repository `siuswat/3d-fireworks-game` uses Git native **SHA-256** object format: `.github/workflows/deploy-pages.yml` MUST use `actions/checkout@v7` and MUST NEVER rewrite history to SHA-1.
- GitHub Pages deploys `./dist` via `build_type=workflow` with Vite `base: './'`.
- Target iPad Air M4 (iPadOS Safari + standalone Home Screen web app, landscape & portrait, touch + Apple Pencil + Magic Keyboard) and desktop browsers; manifest + Apple meta tags only (no Service Worker in v1).
- Full iPadOS Safari no-zoom stack: viewport `maximum-scale=1.0, user-scalable=no, viewport-fit=cover`, `touch-action: manipulation` on chrome/controls/dialogs and `touch-action: none` strictly on `<canvas>`, `font-size >= 16px` on inputs/selects, non-passive JS guards for `gesture*`, 2-touch outside canvas, rapid non-interactive double-tap, `wheel` with `ctrlKey`, and `Cmd/Ctrl` zoom shortcuts.
- Modern Web Guidance: `100dvw`/`100dvh`, `env(safe-area-inset-*)` padding, `>= 44×44 CSS px` touch targets, floating edge bars each `< 12%` viewport height, native `popover` (conditional `@oddbird/popover-polyfill`) and native `<dialog closedby="any">` (Safari pointerdown/pointerup fallback).
- Warm charcoal/gunmetal translucent glass HUD with brass/amber accents (`#e8a849`, `#f4d18b`); no purple-on-dark clichés, no glowing colored borders, no gradient headline text, no runtime external CDN asset dependencies.
- Performance: `dt` clamped `<= 0.05s`, DPR capped at `2`, pre-allocated GPU particle pools (40k sparks + 600 smoke puffs + 10 pooled `PointLight`s), half-res bloom and half-res water reflections, `Graphics: High / Balanced` toggle.

## Review Focus

1. **Cyclic or branching fuse chains** (e.g., A→B→C→A or A→B and A→C→B): flame must propagate along every connected cord without infinite loops or double-firing an already-lit firework (tested in Task 2 `fuseGraph.test.ts`).
2. **Placing or walking past the pier/shore edge into the lake**: placement on water must be rejected gracefully, and First-Person walking against the pier/shore boundary must clamp/slide cleanly without falling into water or getting stuck (tested in Task 2 `terrain.test.ts` and Task 6 `cameraControls.test.ts`).
3. **iPad tab background/resume `dt` spike** (e.g. `dt = 4.0s`): simulation must clamp each update step to `<= 0.05s` so fuses do not instantly vanish and projectiles do not teleport past detonation altitude (tested in Task 2 `ballistics.test.ts` and `fuseGraph.test.ts`).
4. **Pressing `Re-Arm` mid-show** (while fuses are burning and cakes/rockets are mid-flight): must cancel active fuse burns, clear live projectiles/emitters, restore all props & fuses to `armed`, and allow immediate clean re-ignition with zero leftover shots (tested in Task 2 `fuseGraph.test.ts` and Task 4 `pyroRuntime.test.ts`).
5. **Corrupt or schema-mismatched `localStorage` show payload**: malformed JSON, unknown firework kinds, or out-of-bounds positions must be rejected/sanitized safely without crashing app startup (tested in Task 2 `presets.test.ts`).

---

### Task 1: Project Scaffold, Domain Types, Catalog & GitHub Pages Workflow

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `public/manifest.webmanifest`
- Create: `public/icon.svg`
- Create: `public/apple-touch-icon.png`
- Create: `.github/workflows/deploy-pages.yml`
- Create: `src/types/fireworks.ts`
- Create: `src/sim/catalog.ts`
- Test: `tests/catalog.test.ts`

**Interfaces:**
- Produces in `src/types/fireworks.ts`:
  - `FireworkKind = 'mortar' | 'cake' | 'rocket' | 'fountain' | 'candle' | 'spinner' | 'firecracker' | 'saturn' | 'mine' | 'wheel' | 'strobe'`
  - `MortarBurstShape = 'peony' | 'chrysanthemum' | 'willow' | 'palm' | 'ring' | 'crossette' | 'spider' | 'doubleRing' | 'heart' | 'star'`
  - `ColorPaletteId = 'goldBrocade' | 'crimson' | 'sapphire' | 'emerald' | 'silverStrobe' | 'amberCrackler' | 'rainbow'`
  - `FuseSpeedId = 'slow' | 'standard' | 'fast'`
  - `FireworkState = 'armed' | 'burning' | 'firing' | 'spent'`
  - `SkyMood = 'midnight' | 'twilight' | 'mist'`
  - `CameraMode = 'orbit' | 'spectator' | 'firstPerson'`
  - `GraphicsQuality = 'high' | 'balanced'`
  - `ToolMode = { type: 'place'; kind: FireworkKind } | { type: 'fuse' } | { type: 'light' } | { type: 'edit' }`
  - `Vec3 = { x: number; y: number; z: number }`
  - `PlacedFirework`, `FuseWaypoint`, `FuseSegment`, `ShowPreset`, `FireworkCatalogItem`, `PaletteDefinition`
- Produces in `src/sim/catalog.ts`:
  - `FIREWORK_CATALOG: readonly FireworkCatalogItem[]` (all 11 items in dock order)
  - `MORTAR_SHAPES: readonly { id: MortarBurstShape; label: string }[]` (all 10 shapes)
  - `COLOR_PALETTES: readonly PaletteDefinition[]` (all 7 palettes with hex + RGB tuples)
  - `FUSE_SPEEDS_MPS: Record<FuseSpeedId, number>` (`{ slow: 1.0, standard: 2.0, fast: 4.0 }`)
  - `LEAD_IN_FUSE_SECONDS = 1.8`
  - `getCatalogItem(kind: FireworkKind): FireworkCatalogItem`
  - `getPalette(id: ColorPaletteId): PaletteDefinition`

- [ ] **Step 1: Initialize `package.json`, `tsconfig.json`, `vite.config.ts`, PWA assets, and `.github/workflows/deploy-pages.yml`**
  - `package.json`: scripts `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`); dependencies `three`, `@oddbird/popover-polyfill`; devDependencies `vite`, `typescript`, `@types/three`, `vitest`.
  - `vite.config.ts`: `base: './'`, `build: { target: 'es2022', sourcemap: false }`, Vitest config with `environment: 'node'`.
  - `public/manifest.webmanifest`: `"name": "PyroBay 3D"`, `"short_name": "PyroBay"`, `"display": "standalone"`, `"background_color": "#070b14"`, `"theme_color": "#070b14"`, icons referencing `./icon.svg` and `./apple-touch-icon.png`.
  - `public/icon.svg` + `public/apple-touch-icon.png` (180×180 genuine PNG generated via a small Node script writing a dark nightsky + warm brass starburst icon).
  - `.github/workflows/deploy-pages.yml`: `permissions: { contents: read, pages: write, id-token: write }`, `actions/checkout@v7`, `actions/setup-node@v4` (`node-version: 22`, `cache: npm`), `npm ci && npm run build`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` (`path: ./dist`), `actions/deploy-pages@v4`.
  - Install dependencies with `npm install`.

- [ ] **Step 2: Write the failing test in `tests/catalog.test.ts`**
  ```ts
  import { describe, it, expect } from 'vitest';
  import { FIREWORK_CATALOG, MORTAR_SHAPES, COLOR_PALETTES, FUSE_SPEEDS_MPS, getCatalogItem, getPalette } from '../src/sim/catalog';

  describe('pyrotechnic catalog', () => {
    it('defines all 11 ground-placed fireworks with positive fuse and duration parameters', () => {
      expect(FIREWORK_CATALOG).toHaveLength(11);
      const kinds = FIREWORK_CATALOG.map((c) => c.kind);
      expect(kinds).toEqual([
        'mortar', 'cake', 'rocket', 'fountain', 'candle', 'spinner',
        'firecracker', 'saturn', 'mine', 'wheel', 'strobe',
      ]);
      for (const item of FIREWORK_CATALOG) {
        expect(getCatalogItem(item.kind).label.length).toBeGreaterThan(0);
        expect(item.durationSec).toBeGreaterThan(0);
      }
    });

    it('defines all 10 mortar burst shapes including heart and star, 7 palettes, and 3 fuse speeds', () => {
      expect(MORTAR_SHAPES.map((s) => s.id)).toEqual([
        'peony', 'chrysanthemum', 'willow', 'palm', 'ring',
        'crossette', 'spider', 'doubleRing', 'heart', 'star',
      ]);
      expect(COLOR_PALETTES).toHaveLength(7);
      expect(getPalette('goldBrocade').colors.length).toBeGreaterThanOrEqual(2);
      expect(FUSE_SPEEDS_MPS).toEqual({ slow: 1.0, standard: 2.0, fast: 4.0 });
    });
  });
  ```

- [ ] **Step 3: Run test to verify it fails**
  - Run: `npm test -- tests/catalog.test.ts`
  - Expected: FAIL (`Cannot find module '../src/sim/catalog'`).

- [ ] **Step 4: Implement `src/types/fireworks.ts` and `src/sim/catalog.ts`**
  - Define all shared interfaces and catalog constants matching the spec values.

- [ ] **Step 5: Run tests & typecheck**
  - Run: `npm test -- tests/catalog.test.ts && npm run typecheck`
  - Expected: PASS (0 TS errors).

- [ ] **Step 6: Commit**
  - `git add package.json package-lock.json tsconfig.json vite.config.ts public .github src/types/fireworks.ts src/sim/catalog.ts tests/catalog.test.ts`
  - `git commit -m "chore: scaffold Vite TypeScript project, domain catalog, and SHA-256 Pages workflow"`

---

### Task 2: Pure Simulation Core — Terrain Bounds, Ballistics, Fuse Graph & Presets

**Files:**
- Create: `src/sim/terrain.ts`
- Create: `src/sim/ballistics.ts`
- Create: `src/sim/fuseGraph.ts`
- Create: `src/sim/presets.ts`
- Test: `tests/terrain.test.ts`
- Test: `tests/ballistics.test.ts`
- Test: `tests/fuseGraph.test.ts`
- Test: `tests/presets.test.ts`

**Interfaces:**
- Consumes: `src/types/fireworks.ts`, `src/sim/catalog.ts`
- Produces in `src/sim/terrain.ts`:
  - `TerrainSurface = 'grass' | 'gravel' | 'pier' | 'water'`
  - `SHORELINE_Z = -6.0`, `PIER_HALF_WIDTH = 3.2`, `PIER_END_Z = -24.0`, `PIER_SURFACE_Y = 0.52`, `GROUND_Y = 0.0`
  - `getSurfaceAt(x: number, z: number): TerrainSurface`
  - `getSurfaceHeight(x: number, z: number): number`
  - `isPlaceableAt(x: number, z: number): boolean`
  - `clampWalkablePosition(x: number, z: number, prevX: number, prevZ: number): { x: number; z: number; y: number }`
- Produces in `src/sim/ballistics.ts`:
  - `MAX_SIM_DT = 0.05`, `GRAVITY = 9.81`, `SPEED_OF_SOUND = 343`
  - `clampSimDt(dt: number): number`
  - `computeLaunchVelocity(speed: number, tiltDeg: number, yawDeg: number): Vec3`
  - `stepProjectile(pos: Vec3, vel: Vec3, drag: number, dt: number): { pos: Vec3; vel: Vec3 }`
  - `computeAudioDelaySec(source: Vec3, listener: Vec3): number` (`clamp(dist / 343, 0.08, 0.45)`)
- Produces in `src/sim/fuseGraph.ts`:
  - `class FuseSimulation`
    - `setLayout(fireworks: PlacedFirework[], segments: FuseSegment[]): void`
    - `igniteFirework(id: string, immediate?: boolean): boolean`
    - `igniteSegmentEnd(segmentId: string, fromEnd: 'a' | 'b'): boolean`
    - `fireAll(): string[]`
    - `fireWave(staggerSec?: number): void`
    - `reArmAll(): void`
    - `markSpent(fireworkId: string): void`
    - `step(dt: number, fuseSpeed: FuseSpeedId): FuseStepEvents` (returns `{ startedBurningIds, triggeredFireworkIds, activeSparks: Vec3[], segmentProgress: Map<string, { fromA: number; fromB: number }> }`)
    - `getFireworkState(id: string): FireworkState`
- Produces in `src/sim/presets.ts`:
  - `BUILT_IN_PRESETS: readonly ShowPreset[]` (`welcome-trio`, `pier-fan-finale`, `grand-lake-symphony`)
  - `getBuiltInPreset(id: string): ShowPreset`
  - `serializePreset(preset: ShowPreset): string`
  - `deserializePreset(raw: string | null): ShowPreset | null` (validates schema, firework kinds, shapes, palettes, and terrain placeability; returns `null` safely on corrupt input)

- [ ] **Step 1: Write failing unit tests for terrain, ballistics, fuseGraph, and presets**
  - `tests/terrain.test.ts`: verifies gravel launch pad, grass meadow, wooden pier (`y = 0.52`), lake water rejection (`isPlaceableAt(10, -15) === false`), and First-Person clamping/sliding along shore & pier edges without entering water.
  - `tests/ballistics.test.ts`: verifies `clampSimDt(4.0) === 0.05`, tilt `-30°/0°/+30°` + yaw launch vectors, exponential drag & gravity integration, and speed-of-sound delay clamping `[0.08, 0.45]`.
  - `tests/fuseGraph.test.ts`: verifies 1.8s lead-in burn before triggering, linear chain `A -> B -> C` timing at `slow`/`standard`/`fast` speeds, cyclic loop `A -> B -> C -> A` (each triggers **exactly once**), branching `A -> B & A -> C`, `fireWave(0.35)` left-to-right ordering, `dt = 5.0` clamping (does not skip lead-in in 1 frame), and `reArmAll()` mid-burn clearing all burns/waves and permitting clean re-ignition.
  - `tests/presets.test.ts`: verifies all 3 built-in presets place 100% of fireworks on valid terrain (`isPlaceableAt === true`) with valid segment endpoints, `Grand Lake Symphony` uses expanded types (firecrackers, mines, strobe, wheel, saturn, cake, heart/star mortars), round-trip serialization, and corrupt JSON / unknown kind / water-coordinate sanitization returning `null`.

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npm test -- tests/terrain.test.ts tests/ballistics.test.ts tests/fuseGraph.test.ts tests/presets.test.ts`
  - Expected: FAIL (modules missing).

- [ ] **Step 3: Implement `terrain.ts`, `ballistics.ts`, `fuseGraph.ts`, and `presets.ts`**
  - Keep all four modules 100% pure TypeScript with zero Three.js/DOM dependencies so tests run in milliseconds.
  - Layout coordinate system: launch park spans `x ∈ [-28, 28], z ∈ [-6, 20]`, gravel launch pad `x ∈ [-11, 11], z ∈ [-4.5, 6.5]`, wooden pier extends out over the lake `x ∈ [-3.2, 3.2], z ∈ [-24, -5.5]` at `y = 0.52`, lake spans `z < -6` outside the pier.

- [ ] **Step 4: Run tests & typecheck**
  - Run: `npm test && npm run typecheck`
  - Expected: All 5 test files PASS.

- [ ] **Step 5: Commit**
  - `git add src/sim/terrain.ts src/sim/ballistics.ts src/sim/fuseGraph.ts src/sim/presets.ts tests/terrain.test.ts tests/ballistics.test.ts tests/fuseGraph.test.ts tests/presets.test.ts`
  - `git commit -m "feat: add pure simulation core for terrain, ballistics, fuse graph, and presets"`

---

### Task 3: Lakeside 3D Environment, Real-Time Water Reflections & Dynamic Light Pool

**Files:**
- Create: `src/scene/environment.ts`
- Create: `src/scene/waterReflection.ts`
- Create: `src/scene/lightPool.ts`
- Test: `tests/lightPool.test.ts`

**Interfaces:**
- Consumes: `three`, `src/types/fireworks.ts`, `src/sim/terrain.ts`
- Produces in `src/scene/environment.ts`:
  - `class LakesideEnvironment`
    - `readonly group: THREE.Group`
    - `readonly placementTargets: THREE.Object3D[]` (grass, gravel pad, wooden pier deck meshes for raycasting)
    - `setSkyMood(mood: SkyMood, scene: THREE.Scene): void`
    - `update(elapsedSec: number): void` (subtle lantern flicker, star twinkle)
    - `dispose(): void`
- Produces in `src/scene/waterReflection.ts`:
  - `class LakeWater`
    - `readonly mesh: THREE.Mesh`
    - `setQuality(quality: GraphicsQuality): void` (half-res vs quarter-res reflection target)
    - `renderReflection(renderer: THREE.WebGLRenderer, scene: THREE.Scene, mainCamera: THREE.PerspectiveCamera, elapsedSec: number): void` (hides water mesh, mirrors virtual camera across `y = -0.12`, renders into `WebGLRenderTarget`, restores water visibility)
    - `resize(width: number, height: number): void`
    - `dispose(): void`
- Produces in `src/scene/lightPool.ts`:
  - `class DynamicLightPool`
    - `constructor(parent: THREE.Object3D, poolSize?: number)` (default 10 `THREE.PointLight`s)
    - `flash(pos: Vec3, colorHex: number, intensity: number, distance: number, decayRate: number): void`
    - `setSustained(key: string, pos: Vec3, colorHex: number, intensity: number, distance: number): void` (for fountains, strobe flares, burning fuses)
    - `clearSustained(key: string): void`
    - `resetAll(): void`
    - `update(dt: number): void`

- [ ] **Step 1: Write failing test `tests/lightPool.test.ts`**
  - Verify pool pre-allocates fixed count (10), recycles lowest-intensity light when saturated, decays flashes to 0, maintains/clears sustained keys (e.g., strobe flare), and `resetAll()` zeros all intensities cleanly.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npm test -- tests/lightPool.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `lightPool.ts`, `environment.ts`, and `waterReflection.ts`**
  - `environment.ts`: procedural canvas grass/gravel/wood-plank textures (subtle noise grain so ground catches dynamic burst lights realistically), wooden pier on pilings with low side posts & warm dim glass lanterns, shoreline stone trim, dark conifer silhouettes & distant hills across the lake, tiny warm twinkling far-shore lights, custom GLSL starry sky dome with horizon gradient + subtle crescent moon, and `setSkyMood('midnight' | 'twilight' | 'mist')` adjusting sky uniforms, fog, and moon/ambient lighting.
  - `waterReflection.ts`: mirrored camera reflection into a half-res `WebGLRenderTarget`, sampled in a custom GLSL fragment shader with dual-octave animated ripple normal distortion, Fresnel blend between deep lake color and reflected sky/fireworks, and gentle shoreline falloff.

- [ ] **Step 4: Run tests & typecheck**
  - Run: `npm test && npm run typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/scene/environment.ts src/scene/waterReflection.ts src/scene/lightPool.ts tests/lightPool.test.ts`
  - `git commit -m "feat: add lakeside environment, real-time rippled water reflections, and dynamic light pool"`

---

### Task 4: GPU Particle Engine, 10 Burst Patterns & 11-Firework Pyrotechnics Runtime

**Files:**
- Create: `src/pyrotechnics/burstPatterns.ts`
- Create: `src/pyrotechnics/particleSystem.ts`
- Create: `src/pyrotechnics/pyroRuntime.ts`
- Test: `tests/burstPatterns.test.ts`
- Test: `tests/pyroRuntime.test.ts`

**Interfaces:**
- Consumes: `three`, `src/types/fireworks.ts`, `src/sim/catalog.ts`, `src/sim/ballistics.ts`
- Produces in `src/pyrotechnics/burstPatterns.ts`:
  - `StarEmission = { vel: Vec3; colorHex: number; life: number; drag: number; size: number; trailRate: number; strobeHz?: number; crackle?: boolean; splitAfterSec?: number }`
  - `generateMortarBurst(shape: MortarBurstShape, paletteId: ColorPaletteId, scale?: number): StarEmission[]`
    - All 10 shapes mathematically distinct: `peony` (clean sphere), `chrysanthemum` (dense sphere with long trailing sparks), `willow` (high-drag drooping gold brocade trails), `palm` (thick rising/arching gold fronds + bright core), `ring` (tilted 3D equatorial ring), `crossette` (large comets that split 4-way at `splitAfterSec`), `spider` (fast straight radial legs + crackle tips), `doubleRing` (two nested contrasting rings), `heart` (parametric 3D heart curve facing camera/viewer plane with inner glow), `star` (5-pointed 3D star contour + center core).
- Produces in `src/pyrotechnics/particleSystem.ts`:
  - `class PyroParticleSystem`
    - `readonly sparkPoints: THREE.Points` (40,000 pre-allocated sparks/stars with custom GLSL additive radial core + halo + strobe flicker + heat cooling)
    - `readonly smokePoints: THREE.Points` (600 pre-allocated soft radial smoke puffs illuminated by current burst flash tint)
    - `emitSpark(opts: SparkEmitOptions): void`
    - `emitSmoke(pos: Vec3, vel: Vec3, size: number, life: number, opacity: number): void`
    - `update(dt: number, ambientFlashColor: THREE.Color, ambientFlashStrength: number): void`
    - `getActiveSparkCount(): number`
    - `clear(): void`
    - `dispose(): void`
- Produces in `src/pyrotechnics/pyroRuntime.ts`:
  - `PyroEventCallbacks = { onSound: (evt: PyroSoundEvent) => void; onFlashLight: (pos: Vec3, color: number, intensity: number, dist: number, decay: number) => void; onSustainedLight: (key: string, pos: Vec3, color: number, intensity: number, dist: number) => void; onClearLight: (key: string) => void; onFireworkSpent: (id: string) => void; onPropSpinUpdate: (id: string, angleRad: number, offsetXZ?: { x: number; z: number }) => void; onFirecrackerProgress: (id: string, progress01: number) => void }`
  - `class PyroRuntime`
    - `constructor(particles: PyroParticleSystem, callbacks: PyroEventCallbacks)`
    - `triggerFirework(fw: PlacedFirework, nozzleWorldPos: Vec3): void` (supports all 11 `FireworkKind`s!)
    - `emitFuseSpark(worldPos: Vec3): void`
    - `update(dt: number): void`
    - `reset(): void` (clears all active shells, fountains, cakes, spinners, firecrackers, Saturn swarms, wheels, strobes, and particles)

- [ ] **Step 1: Write failing tests `tests/burstPatterns.test.ts` and `tests/pyroRuntime.test.ts`**
  - `tests/burstPatterns.test.ts`: loops over all 10 `MortarBurstShape`s × sample palettes, asserts non-empty finite velocities, `crossette` sets `splitAfterSec > 0`, `heart` produces vertical asymmetry matching a heart silhouette (y-span & symmetry), `star` produces 5-fold radial peak structure, `willow` has long lifetime & trail emission.
  - `tests/pyroRuntime.test.ts`: triggers each of the **11 `FireworkKind`s** through `PyroRuntime`, steps simulation forward in `0.04s` increments up to 15s, verifies every kind emits sparks, fires audio/light callbacks, and invokes `onFireworkSpent(id)` cleanly; also verifies calling `reset()` mid-cake stops all remaining shots immediately (Review Focus #4).

- [ ] **Step 2: Run tests to verify they fail**
  - Run: `npm test -- tests/burstPatterns.test.ts tests/pyroRuntime.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `burstPatterns.ts`, `particleSystem.ts`, and `pyroRuntime.ts`**
  - Zero per-frame array allocations in `particleSystem.ts` (flat `Float32Array` ring/free-slot pools, uploading only dirty ranges or full small typed buffers).
  - Ensure all 11 firework kinds feel genuinely unique:
    - `mortar`: single high-velocity rising comet + big aerial break (with secondary Crossette 4-way splits and Spider crackle micro-pops!).
    - `cake`: 16-shot timed battery (shots 1–13 steady 0.55s alternating slight fan angles, shots 14–16 simultaneous mini-finale volley).
    - `rocket`: accelerating whistling thrust phase (0.9s) with heavy gold tail + slight organic curve + crisp burst.
    - `fountain`: 3-stage 8s dense cone plume (gold → colored crackle → intense high silver-gold finale) + warm sustained ground light.
    - `candle`: 8 sequential bright comet balls every 0.7s along tilted tube axis.
    - `spinner`: accelerates rotation + small wandering circle on ground throwing tangential rainbow/gold spark spirals + final pop.
    - `firecracker`: ripples along 1.6m coiled ground string over ~3.8s firing rapid sharp white-orange flashes, red confetti spark flecks, dense low smoke, and snap bursts.
    - `saturn`: 25 rapid micro-missiles over ~4.2s with sinusoidal wobble, bright whistling tails, and sharp silver crackle reports.
    - `mine`: explosive ground-level V-cone plume of 45 bright rising stars + crackle cloud + intense ground light flash.
    - `wheel`: spins upright Catherine wheel (`onPropSpinUpdate`) for ~9s spraying two opposing tangential spark jets in a luminous 360° circle.
    - `strobe`: ~10s high-intensity pulsing strobe (5–9 Hz rhythmic white/colored bursts + sustained flashing ground light + crackling sparks).

- [ ] **Step 4: Run tests & typecheck**
  - Run: `npm test && npm run typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/pyrotechnics/burstPatterns.ts src/pyrotechnics/particleSystem.ts src/pyrotechnics/pyroRuntime.ts tests/burstPatterns.test.ts tests/pyroRuntime.test.ts`
  - `git commit -m "feat: add GPU particle shaders, 10 burst patterns, and 11-type pyrotechnics runtime"`

---

### Task 5: Procedural 3D Firework Props (All 11 Types) & Burning Fuse Visuals

**Files:**
- Create: `src/scene/propFactory.ts`
- Test: `tests/propFactory.test.ts`

**Interfaces:**
- Consumes: `three`, `src/types/fireworks.ts`, `src/sim/catalog.ts`
- Produces in `src/scene/propFactory.ts`:
  - `FireworkPropVisual = { group: THREE.Group; fuseNozzleLocal: THREE.Vector3; launchOriginLocal: THREE.Vector3; spinTarget?: THREE.Object3D; setState: (state: FireworkState) => void; setSelected: (selected: boolean) => void; setFirecrackerProgress?: (p: number) => void; dispose: () => void }`
  - `createFireworkProp(fw: PlacedFirework): FireworkPropVisual` (all 11 distinct silhouettes with procedural wrapped paper/wood/foil canvas textures and visible green visco fuse tip)
  - `createGhostProp(kind: FireworkKind): THREE.Group` (translucent warm-brass wireframe/ghost preview)
  - `createFuseSegmentVisual(a: Vec3, b: Vec3): { group: THREE.Group; updateBurn: (fromA: number, fromB: number) => void; dispose: () => void }` (drooping ground catenary/polyline tube turning charred dark as fire passes along it)
  - `createPlacementPulse(pos: Vec3): { mesh: THREE.Mesh; update: (dt: number) => boolean; dispose: () => void }` (brief expanding golden landing ring on 1-tap placement)

- [ ] **Step 1: Write failing test `tests/propFactory.test.ts`**
  - Verify `createFireworkProp` succeeds for all 11 `FireworkKind`s, returns finite `fuseNozzleLocal` and `launchOriginLocal`, attaches `userData.fireworkId`, supports `setState('armed' | 'burning' | 'firing' | 'spent')` and `setSelected(true/false)`, provides `spinTarget` for `spinner` and `wheel`, and `dispose()` completes without throwing.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npm test -- tests/propFactory.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `src/scene/propFactory.ts`**
  - Use shared cached geometries & procedural label textures (gracefully degrading when running under Node without DOM canvas during unit tests!) so placing 40 fireworks stays ultra-light on GPU memory.
  - Apply `tiltDeg` and `yawDeg` cleanly on each prop's launch barrel/body while keeping the ground base flat where appropriate (e.g., mortar wooden base flat with tilted tube, or tilted rack/candle).

- [ ] **Step 4: Run tests & typecheck**
  - Run: `npm test && npm run typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/scene/propFactory.ts tests/propFactory.test.ts`
  - `git commit -m "feat: add procedural 3D props for all 11 fireworks and burning fuse visuals"`

---

### Task 6: Procedural Spatial Web Audio Synthesizer & Hybrid iPad Camera / No-Zoom Controls

**Files:**
- Create: `src/audio/pyroAudio.ts`
- Create: `src/controls/ipadNoZoom.ts`
- Create: `src/controls/cameraControls.ts`
- Test: `tests/cameraControls.test.ts`

**Interfaces:**
- Consumes: `three`, `src/types/fireworks.ts`, `src/sim/terrain.ts`, `src/sim/ballistics.ts`
- Produces in `src/audio/pyroAudio.ts`:
  - `PyroSoundEvent` union (`place`, `ignite`, `fuseSizzle`, `mortarThump`, `rocketWhistle`, `burstBoom`, `crackle`, `fountainLoop`, `firecrackerSnap`, `saturnWhistle`, `mineBlast`, `wheelSpin`, `strobePulse`)
  - `class PyroAudioEngine`
    - `unlock(): void` (call on first `pointerdown`/`touchstart`)
    - `setMuted(muted: boolean): void`
    - `setVolume(vol01: number): void`
    - `play(evt: PyroSoundEvent, listenerPos: Vec3, listenerRight: Vec3): void`
    - `dispose(): void`
- Produces in `src/controls/ipadNoZoom.ts`:
  - `installIPadNoZoomGuards(): () => void` (registers all 5 non-passive JS guards from `ipad-safari-no-zoom` skill and returns a cleanup function)
- Produces in `src/controls/cameraControls.ts`:
  - `TAP_MAX_TRAVEL_PX = 8`, `TAP_MAX_DURATION_MS = 350`, `FP_MIN_PITCH_RAD`, `FP_MAX_PITCH_RAD` (`+85°`)
  - `isTapGesture(travelPx: number, durationMs: number): boolean`
  - `clampFirstPersonPitch(pitchRad: number): number`
  - `class HybridCameraController`
    - `constructor(camera: THREE.PerspectiveCamera, canvas: HTMLCanvasElement, callbacks: { onTapCanvas: (clientX: number, clientY: number) => void; onHoverCanvas: (clientX: number, clientY: number, pointerType: string) => void; onHoverLeave: () => void })`
    - `setMode(mode: CameraMode): void`
    - `getMode(): CameraMode`
    - `setJoystickInput(x: number, y: number): void` (`[-1, 1]` from FP virtual thumbstick)
    - `update(dt: number): void`
    - `dispose(): void`

- [ ] **Step 1: Write failing test `tests/cameraControls.test.ts`**
  - Verify `isTapGesture(5, 180) === true`, `isTapGesture(8, 180) === false`, `isTapGesture(4, 400) === false`; verify `clampFirstPersonPitch` clamps upper pitch at `+85°` (`85 * Math.PI / 180`) and lower pitch at `-65°`; verify walking forward/sideways toward pier/water boundary via terrain clamping never places camera over water.

- [ ] **Step 2: Run test to verify it fails**
  - Run: `npm test -- tests/cameraControls.test.ts`
  - Expected: FAIL.

- [ ] **Step 3: Implement `src/audio/pyroAudio.ts`, `src/controls/ipadNoZoom.ts`, and `src/controls/cameraControls.ts`**
  - `pyroAudio.ts`: master `GainNode` -> `DynamicsCompressorNode` -> destination; pre-generated white/pink noise buffers (zero runtime buffer regen); voice cap (max 24 simultaneous voices) so grand finales stay crisp and punchy; distance-delayed `setTimeout` or Web Audio `ctx.currentTime + delaySec` scheduling (`computeAudioDelaySec`) + stereo panning from dot product with camera right vector!
  - `ipadNoZoom.ts`: exact 5 non-passive guards (`gesturestart/change/end`, 2-touch `touchstart/touchmove`, non-interactive rapid `touchend <= 320ms`, `wheel` with `ctrlKey`, `keydown` `Cmd/Ctrl + +/-/_/0`), keeping 1-touch interactions, enabled buttons, canvas pointer zoom, and scrollable dialogs unblocked.
  - `cameraControls.ts`:
    - Orbit/Spectator mode: smooth damped spherical orbit (1-finger drag), 2-finger pinch zoom + 2-finger pan on canvas, mouse wheel zoom (without `ctrlKey` so trackpad pinch isn't hijacked unexpectedly, or smooth mouse wheel camera zoom), right-click pan; short tap `< 8px` & `< 350ms` fires `onTapCanvas`.
    - First-Person mode: player eye height `terrainY + 1.62`, WASD/Arrow keys + virtual joystick movement oriented to yaw, right-side 1-finger drag look (supporting full `+85°` upward sky gazing), and short tap fires `onTapCanvas`.

- [ ] **Step 4: Run tests & typecheck**
  - Run: `npm test && npm run typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - `git add src/audio/pyroAudio.ts src/controls/ipadNoZoom.ts src/controls/cameraControls.ts tests/cameraControls.test.ts`
  - `git commit -m "feat: add procedural spatial Web Audio, iPad no-zoom guards, and hybrid camera controls"`

---

### Task 7: Minimal Translucent HUD, Native Popovers/Dialogs & Main Sandbox App Integration

**Files:**
- Create: `index.html`
- Create: `src/ui/styles.css`
- Create: `src/ui/icons.ts`
- Create: `src/ui/hud.ts`
- Create: `src/app/sandboxApp.ts`
- Create: `src/main.ts`

**Interfaces:**
- Consumes: all modules from Tasks 1–6
- Produces:
  - Complete running Vite application mounting `#pyrobay-canvas` + compact translucent HUD
  - `window.__pyrobay` read-only/testable debug handle (active firework count, states, particle count, camera mode, helper methods for automated Playwright verification)

- [ ] **Step 1: Create `index.html` and `src/ui/styles.css`**
  - `index.html`:
    - `<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">`
    - Apple PWA meta tags (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `apple-mobile-web-app-title="PyroBay 3D"`, `apple-touch-icon`, `manifest.webmanifest`, SEO `<title>` + `<meta name="description">`).
    - Semantic `<main>` containing `<canvas id="pyrobay-canvas" class="interactive-stage">`, visually subtle `<h1 class="sr-only">PyroBay 3D Fireworks Sandbox</h1>`, compact HUD containers, native `popover` menus (`shows-popover`, `settings-popover`, `detonator-popover`, `inspector-popover`), and native `<dialog id="help-dialog" closedby="any">`.
  - `src/ui/styles.css`:
    - Warm pyrotechnic obsidian/gunmetal translucent glass (`rgba(15, 19, 28, 0.72)` with subtle backdrop blur & fine grain, warm brass accents `#e8a849`, `#f4d18b`, crisp ivory text `#f3efe6`).
    - `100dvw` / `100dvh`, `env(safe-area-inset-*)` padding, `>= 44×44px` touch targets on all buttons, `font-size: 16px` unconditionally on `<select>`/`<input>`/`<textarea>`, `touch-action: manipulation` on html/body/chrome/buttons/popovers/dialogs, `touch-action: none` on `#pyrobay-canvas`, `overscroll-behavior: contain` on `dialog:modal` and `dialog::backdrop`, `:is(:popover-open, .\:popover-open)` rules for polyfill compatibility.
    - Floating top-left and top-right corner pills (`<= 52px` tall, `< 12%` viewport height leaving top-center sky clear) + single-row floating bottom dock (`<= 68px` tall, `< 12%` viewport height) with smooth horizontally scrollable **11-firework tray** on the left (`touch-action: pan-x manipulation`) and **pinned right-side action tools** (`Fuse`, `🔥 Light`, `⚙ Edit`).
    - Compact floating contextual strip just above the dock when placing `Mortar` (burst shape, palette, tilt `-30°/-15°/0°/+15°/+30°`), `Cake`/`Rocket`/`Candle`/`Mine` (palette & tilt), or `Fuse` (speed `Slow/Std/Fast` + cancel chain).
    - First-Person floating bottom-left virtual joystick pad (`touch-action: none`) and right-side primary action button + center crosshair reticle (shown only in First-Person mode).
    - `Hide HUD` cinema mode hides all bars and leaves only one subtle corner restore button.

- [ ] **Step 2: Create `src/ui/icons.ts` and `src/ui/hud.ts`**
  - Clean inline SVGs for all 11 fireworks + Fuse, Light, Edit, View, Detonator, Re-Arm, Shows, Settings, Audio, Eye/Hide HUD.
  - Wire native `popovertarget` menus (`Shows` with 3 built-in presets + Save/Load Local; `Settings` with Midnight/Twilight/Mist sky moods, High/Balanced graphics, Audio mute + volume slider, Help modal trigger; `Detonator` with Fire All, Fire Wave, Re-Arm, Clear Spent, Clear All; `Edit Inspector` for adjusting selected prop's tilt, yaw, shape, palette, or deleting it).
  - Add Safari `closedby="any"` light-dismiss pointerdown/pointerup fallback on `#help-dialog`, and conditional `if (!Object.hasOwn(HTMLElement.prototype, 'popover')) import('@oddbird/popover-polyfill')` in `src/main.ts`.
  - Dismissible 1-line starter hint pill (`Tap 🔥 Light, then tap the fountain — or pick fireworks below to place more`) auto-hides after the first ignition or tap on dismiss.

- [ ] **Step 3: Implement `src/app/sandboxApp.ts` and `src/main.ts`**
  - Initialize Three.js WebGL2 `WebGLRenderer` (`antialias: true`, `powerPreference: 'high-performance'`, `toneMapping: THREE.ACESFilmicToneMapping`, `pixelRatio: Math.min(devicePixelRatio, 2)`).
  - Set up `EffectComposer` + `RenderPass` + half-res `UnrealBloomPass` (tuned threshold ~0.78, strength ~0.85, radius ~0.45 in High mode; lower strength/disabled bloom in Balanced mode) + `OutputPass`.
  - Wire `LakesideEnvironment`, `LakeWater`, `DynamicLightPool`, `PyroParticleSystem`, `FuseSimulation`, `PyroRuntime`, `PyroAudioEngine`, `HybridCameraController`, `SandboxHud`, and raycasting:
    - Orbit finger-tap places immediately (`<8px`) with golden landing ring + placement clack; Apple Pencil/mouse hover and First-Person reticle show live 3D ghost.
    - Fuse mode snaps to firework nozzles (or ground waypoints) and draws glowing green visco fuse cords between taps.
    - Light mode ignites tapped firework or fuse endpoint (with a bright brief lighter flare spark at the fuse nozzle!).
    - Edit mode selects tapped firework and opens the compact Edit Inspector popover.
  - Load `welcome-trio` starter cluster on startup (Fountain → Cake → Mortar fused on the gravel pad).
  - Handle window/orientation `resize` cleanly (updating camera aspect, composer, bloom, and lake reflection target) and expose `window.__pyrobay`.

- [ ] **Step 4: Run unit tests, typecheck, and production build**
  - Run: `npm test && npm run build`
  - Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, `vite build` produces `./dist/index.html` referencing `./assets/*.js` and `./assets/*.css`.

- [ ] **Step 5: Commit**
  - `git add index.html src/ui src/app src/main.ts`
  - `git commit -m "feat: integrate 3D fireworks sandbox app, hybrid controls, bloom, and iPad HUD"`

---

### Task 8: End-to-End Headless Browser Verification (iPad Air) & GitHub Pages Deployment

**Files:**
- Create: `scripts/verify-browser.py`

**Interfaces:**
- Consumes: built `./dist` served locally via `vite preview` + live `https://siuswat.github.io/3d-fireworks-game/`

- [ ] **Step 1: Write `scripts/verify-browser.py` (Playwright + Chromium WebGL)**
  - Launches headless Chrome with SwiftShader/WebGL enabled against local preview server at iPad Air landscape (`1180×820`) and portrait (`820×1180`).
  - Asserts:
    1. Zero `console.error` and zero `pageerror`.
    2. Full `ipad-safari-no-zoom` verification checklist:
       - Viewport meta contains `maximum-scale=1.0`, `user-scalable=no`, `viewport-fit=cover`.
       - Every visible `<input>`, `<select>`, `<textarea>` has `computedFontSize >= 16`.
       - `touchAction` is `manipulation` on `html`, `body`, buttons, dialogs; `none` on `#pyrobay-canvas`.
       - Cancelable `gesturestart`/`gesturechange`/`gestureend`, 2-touch `touchstart`/`touchmove`, `wheel` with `ctrlKey: true`, `keydown` `Meta+'+'`/`Ctrl+'0'`, and rapid double `touchend` on non-interactive chrome ALL have `defaultPrevented === true`.
       - 1-touch `touchstart`, non-`ctrlKey` wheel in `<dialog>`, and rapid double `touchend` on enabled `<button>` have `defaultPrevented === false`.
       - Popovers and dialogs have `scrollWidth <= clientWidth` (no clipping/overflow).
    3. HUD geometry checks: top bars `< 12%` of viewport height, bottom dock `< 12%` of viewport height, primary buttons `>= 44×44px`, all 11 firework buttons present in dock plus pinned `Fuse`/`Light`/`Edit`.
    4. Interactive end-to-end flows:
       - Welcome Trio loaded (`3` armed fireworks + `2` fuse segments).
       - Switch to Light tool & ignite starter fountain → assert active particles `> 50` and fuse chain propagates to cake & mortar.
       - Click `Re-Arm` → assert all fireworks reset to `armed`.
       - Pick `Firecracker` and `Catherine Wheel` and tap ground → firework count increases by 2.
       - Load `Grand Lake Symphony` preset & trigger `Fire All` → capture live mid-burst screenshot (`artifacts/ipad-landscape-show.png` & `artifacts/ipad-portrait-hud.png`).
       - Toggle `First-Person` mode → verify virtual joystick & action button visible; toggle `Hide HUD` → verify bars hidden & restore button visible.

- [ ] **Step 2: Run local preview + `scripts/verify-browser.py` and visually inspect screenshots**
  - Start `npx vite preview --port 4173 --strictPort` temporarily, run `python3 scripts/verify-browser.py`, stop preview server.
  - Open captured screenshots via `view_file` to visually inspect lighting, fireworks bursts, lake reflections, and iPad HUD aesthetics; fix any visual or layout issues before deploying.

- [ ] **Step 3: Commit verification script & push to GitHub**
  - `git add scripts/verify-browser.py`
  - `git commit -m "test: add Playwright iPad Air verification suite"`
  - Push branch `main` to `origin` (`git push -u origin main`).

- [ ] **Step 4: Enable GitHub Pages in workflow mode and verify live deployment**
  - Enable Pages via `gh api -X POST repos/siuswat/3d-fireworks-game/pages -f build_type=workflow` (or `PUT` if already enabled).
  - Watch deployment workflow until `completed success`: `gh run list -R siuswat/3d-fireworks-game --limit 3`.
  - Verify live site:
    ```bash
    curl -fsSL https://siuswat.github.io/3d-fireworks-game/ | head -40
    ```
    Confirm HTML references `./assets/*.js` and `./assets/*.css` (never `/src/main.ts`) and every referenced asset + `manifest.webmanifest` returns HTTP `200`.
  - Run `scripts/verify-browser.py` once against the live URL `https://siuswat.github.io/3d-fireworks-game/` to verify production!
