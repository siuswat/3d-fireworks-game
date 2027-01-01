# PyroBay 3D — Ground-Placed Fireworks Sandbox Design

**Date:** 2026-12-31
**Repository:** `siuswat/3d-fireworks-game`
**Target Platform:** GitHub Pages static web app tuned for iPad Air M4 (iPadOS Safari & Add to Home Screen standalone mode) and modern desktop browsers.

---

## 1. Intent & Why

Create a tactile, realistic 3D free-play fireworks sandbox hosted on GitHub Pages that feels like setting up and firing real fireworks in person. Instead of merely tapping empty sky to spawn 2D bursts, players place physical 3D fireworks onto the ground (lakeside lawn, gravel launch pad, or wooden pier), optionally angle them or connect them with visco fuse cords, strike a lighter or trigger a remote firing box, and watch sizzling fuses burn down into launches, aerial bursts, dynamic ground lighting, rising smoke, and water reflections backed by synthesized spatial audio.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Tactile Ground Placement & Customization:**
  - Place 3D firework props anywhere on walkable terrain (grass lawn, gravel launch pad, wooden pier).
  - Pre-set shell style, color palette, and launch tilt angle (`-30°`, `-15°`, `0°`, `+15°`, `+30°`) before tapping to rapidly build symmetrical V/W fan rows, or select any placed prop with the Edit tool to adjust tilt, heading (yaw), shell type/palette, or remove it.
  - **Input rule (our call):** In Orbit Mode on iPad finger-touch, a short tap (`< 8px` pointer travel and `< 350ms`) places immediately with a brief golden landing ring and placement sound, while dragging `>= 8px` orbits the camera smoothly. A continuous live 3D ghost preview renders whenever a hover/aim cursor exists (First-Person crosshair, Apple Pencil hover, or desktop mouse).
- **11 Ground-Placed Fireworks + Connecting Fuse Line:**
  1. **Mortar Tube** — wooden-base launch tube firing one high-altitude aerial shell with a rising comet tail. Selectable burst types (10): `Peony`, `Chrysanthemum`, `Willow`, `Palm`, `Ring`, `Crossette`, `Crackling Spider`, `Double Ring`, `Heart`, `Star`; selectable palettes (7): `Gold Brocade`, `Crimson`, `Sapphire`, `Emerald`, `Silver Strobe`, `Amber Crackler`, `Rainbow`.
  2. **16-Shot Cake (Battery)** — taped 4×4 cardboard box firing a choreographed 16-shot volley (straight or fanned) over ~10 seconds, ending with a 3-shot mini-finale salvo.
  3. **Stick Rocket** — wooden guide-stick rocket in a bottle/launch stake; ascends with bright gold tail sparks, screaming whistle, natural slight arc, and crisp star/crackle break.
  4. **Ground Fountain (Cone)** — striped conical fountain erupting in multi-stage dense vertical showers of golden/colored sparks and crackle (~8 seconds) with bright warm ground illumination.
  5. **Roman Candle** — staked vertical tube firing 8 sequential glowing comet balls (~0.7s interval) with crackling tails.
  6. **Ground Spinner (Pinwheel)** — flat cardboard/wood disc that spins rapidly across a small ground area emitting tangential spiral sparks and a whistling hum before a final spark pop.
  7. **Red Firecracker String** — coiled red-paper string laid across the ground; ripples rapidly along its length with sharp *bang-crack-pop* snaps, bright white/orange flashes, red paper confetti flecks, and ground smoke.
  8. **Saturn Missile Battery** — compact 25-shot micro-tube block launching a rapid swarm of shrieking whistling micro-rockets with slight erratic wobble and crisp silver crackle pops.
  9. **Ground Mine (Star Mine)** — wide stubby mortar pot erupting directly from ground level in an explosive V-cone plume of colored comet stars, crackle, and strong warm ground flash.
  10. **Catherine Wheel (Post Spinner)** — wooden stake mounted with a vertical spinning wheel throwing a glowing 360° circular ring of golden/colored spark arcs on its axle.
  11. **Strobe Flare (Strobe Pot)** — foil-topped ground flare pot pulsing intense rhythmic bright white/colored strobe flashes (~10s) that dramatically light up nearby props, smoke, ground, and lake reflections.
  - **Connecting Fuse Line (tool)** — tap between any of the 11 placed fireworks (or ground waypoints) to lay visible green visco fuse cords snapped cleanly to firework fuse nozzles. Selectable fuse burn speed (`Slow 1.0 m/s`, `Standard 2.0 m/s`, `Fast 4.0 m/s`).
- **Three Ignition Methods & Endless Replay:**
  - **Lighter / Torch:** Tap any unlit firework or fuse endpoint to hold flame to the fuse; a ~1.8s sparking lead-in fuse visibly hisses and burns down before launching.
  - **Fuse Chain Propagation:** Igniting any firework or fuse node sends a visible sparking flame traveling along all connected cords at accurate distance-based timing (safe against branches and cycles; already-lit nodes never double-fire).
  - **Remote Firing Box & Re-Arm:** `Detonator` menu provides `Fire All` (simultaneous finale), `Fire Wave` (staggered 0.35s left-to-right sweep), `Re-Arm` (restores all spent tubes and burnt fuses back to armed state so you can replay your choreography endlessly), `Clear Spent`, and `Clear All`. When fireworks are spent, a compact 1-tap `Re-Arm` pill appears for instant replay.
- **Hybrid Camera & iPad Touch Controls:**
  - **Orbit Mode (Default):** 1-finger drag orbits; 2-finger drag pans; 2-finger pinch zooms the 3D camera (canvas-local, never Safari page zoom). Quick views: `Overview` (default angled lakeside view) and `Spectator` (low eye-level view pitched up toward sky and lake reflection).
  - **First-Person Mode (1-tap toggle):** Floating bottom-left translucent virtual thumbstick to walk across the park and pier (plus WASD/Arrow keys on hardware keyboards); right-side 1-finger drag to look freely including straight up (+85°); subtle center reticle with a thumb-reachable right-side action button (`Place` / `Light` / `Connect` / `Edit`) plus direct tap support. Walkable bounds keep the player safely on the park lawn, gravel pad, and pier (cannot fall into the water).
- **Scenic Lakeside Environment & Reflections:**
  - Flat grass lawn, gravel firing pad, walkable wooden pier over dark calm lake water, conifer silhouettes on distant hills, tiny distant shore lights, warm dim pier lanterns, starry night sky dome, and subtle crescent moon.
  - Real-time animated rippled water reflections rendered via a half-resolution mirrored reflection target reflecting the sky, active bursts, spark trails, and pier lights.
  - 3 selectable sky moods: `Midnight` (default), `Twilight`, `Lakeside Mist`.
- **Welcome Setup, Presets & Local Saves:**
  - Loads with a ready-to-light 3-piece fuse-linked welcome cluster on the gravel pad (Fountain → Cake → Mortar) plus a single-line dismissible starter hint so players can light a real chain reaction within 2 seconds, or place freely right away.
  - 3 built-in show presets (`Welcome Trio`, `Pier Fan Finale`, `Grand Lake Symphony` featuring firecrackers, ground mines, strobe flares, Catherine wheels, Saturn missiles, cakes, and heart/star mortars) plus saving/loading a custom layout in `localStorage`.
- **Procedural Spatial Web Audio:**
  - 100% Web Audio API synthesis (zero external audio files), unlocked automatically on the first touch/pointerdown gesture for iPadOS Safari.
  - Synthesized fuse sizzle, mortar launch *thump*, rocket whistle, fountain roar, spinner buzz, firecracker snap ripples, Saturn missile whistle swarms, Ground Mine low-end ground blast, Catherine Wheel spinning hiss, Strobe Flare pulsing crackle, crackling sub-pops, wooden placement *clack*, and sky detonation *BOOM* with distance-based speed-of-sound delay (`clamp(distance / 343, 0.08, 0.45)`) and stereo panning, plus voice limiting and a soft compressor so large finales never clip.
- **iPad Air M4 Web App Polish & GitHub Pages Hosting:**
  - Complete iPadOS Safari no-zoom protection (viewport meta, CSS `touch-action`, 16px form-field floor, non-passive JS listeners blocking `gesture*`, multi-touch outside canvas, rapid non-interactive double-tap, Magic Keyboard trackpad `ctrlKey` wheel pinch, and `Cmd/Ctrl + +/-/_/0`).
  - **PWA scope (our call):** Ship a Web App Manifest + Apple touch icons and standalone fullscreen meta tags (`apple-mobile-web-app-capable`, `black-translucent`) without a Service Worker in v1, avoiding iPadOS standalone cache-staleness issues on GitHub Pages updates.
  - Automated GitHub Actions deployment to GitHub Pages (`siuswat/3d-fireworks-game`).

### Non-Goals
- No user accounts, login, backend API, or multiplayer networking.
- No rigid-body collision, stacking, or knockover/misfire physics (excluded by selecting Approach 1).
- No scoring, timers, levels, or win/lose states.
- No runtime external CDN asset dependencies for 3D models, textures, or audio.

### Anti-Goals
- Any accidental Safari page zoom, rubber-band overscroll, or text selection on iPad touch.
- Cluttered HUD panels or purple-on-dark neon clichés covering the night sky.
- Flat, static dot-circle explosions lacking trails, gravity, drag, dynamic ground illumination, smoke, and reflections.
- Frame drops, audio clipping, or GPU memory leaks during large multi-cake finales.
- Broken GitHub Pages deployment (404 on `/src/main.ts` or SHA-256 checkout failure).

---

## 3. Constraints

- **Git SHA-256 Repository:** `siuswat/3d-fireworks-game` uses Git's native `sha256` object format. `.github/workflows/deploy-pages.yml` MUST use `actions/checkout@v7` (or newer with SHA-256 support) and MUST NEVER rewrite Git history to SHA-1.
- **GitHub Pages Configuration:** Vite `base: './'`, workflow-mode GitHub Pages (`build_type: workflow`) deploying `./dist`.
- **Target Hardware & Browsers:** iPad Air M4 (iPadOS Safari + Add to Home Screen standalone, landscape & portrait, touch + Apple Pencil + Magic Keyboard) and modern desktop browsers.
- **Performance & Memory:** Target locked 60+ fps (`dt` clamped to `<= 0.05s`), pre-allocated GPU typed-array particle pools (e.g., 40,000 sparks/stars, 600 lit smoke puffs, pooled dynamic `PointLight`s), `devicePixelRatio` capped at `2`, half-resolution selective bloom and half-resolution water reflection target, and a `Graphics: High / Balanced` setting.
- **HUD Layout & Modern Web Standards (our call):**
  - Edge-anchored floating HUD bars each kept `< 12%` of viewport height (compact top-left & top-right corner pills ~52px tall leaving the top-center sky clear; single-row floating bottom dock ~68px tall) plus a 1-tap `Hide HUD` cinema toggle.
  - Bottom dock splits into a **horizontally scrollable 11-firework tray** on the left/center plus **pinned right-side action tools** (`Fuse`, `🔥 Light`, `⚙ Edit`) so ignition, fuse wiring, and editing are always 1 tap away without scrolling.
  - All interactive controls `>= 44×44 CSS px` touch targets, dynamic viewport units (`100dvw`/`100dvh`), `env(safe-area-inset-*)` padding, `font-size >= 16px` on inputs/selects.
  - Native `popover` (with conditional `@oddbird/popover-polyfill` feature detection) for menus/inspectors and native `<dialog closedby="any">` (with Safari pointerdown/pointerup outside light-dismiss fallback) for confirmations/help.
  - Warm charcoal/gunmetal translucent glass aesthetic with subtle surface texture and warm brass/amber accents (`#e8a849`, `#f4d18b`).

---

## 4. Approaches Considered

1. **Vite + TypeScript + Three.js (WebGL2) with Custom GPU Pyrotechnics *(Selected)*** — Custom GLSL particle/trail/smoke shaders, selective bloom, planar water reflections, procedural 3D firework props, Web Audio synthesis, lightweight ballistics with adjustable launch tilt angles. Chosen for smallest bundle, instant GitHub Pages load, rock-solid iPad Air M4 Safari performance, clean tactile placement, and peak pyrotechnic realism.
2. **Three.js + Full Rigid-Body Physics (Rapier3D WASM)** — Adds collision/knockover physics and blast-tipped misfires, at the cost of a ~1–2 MB WASM payload, accidental knockovers during touch placement, and added physics complexity. Rejected.
3. **Babylon.js All-in-One Engine** — Provides WebGPU/GUI/particle tooling out of the box, but brings a much heavier bundle for GitHub Pages, iPadOS WebGPU edge cases, and less fine-grained control over realistic pyrotechnic ember trails and sub-bursts. Rejected.

---

## 5. User Decisions vs. Design Calls

- **Decided by user:**
  - 3D free-play fireworks sandbox hosted on GitHub Pages for iPad Air M4 web app.
  - Ground-placed fireworks fired like real ones.
  - Hybrid controls (Orbit/Pan/Zoom default + 1-tap First-Person walking/eye-level mode).
  - Approach 1 (Vite + TypeScript + Three.js WebGL2 + custom GPU pyrotechnics).
  - Expanded 11-firework ground lineup (Mortar Tube, 16-Shot Cake, Stick Rocket, Ground Fountain, Roman Candle, Ground Spinner, Red Firecracker String, Saturn Missile Battery, Ground Mine, Catherine Wheel, Strobe Flare) plus Heart & Star mortar burst shapes (10 shapes total) and Connecting Fuse Line.
- **Proposed & settled design calls (open for user override):**
  - Lakeside park & walkable wooden pier with real-time rippled water reflections and 3 sky moods (`Midnight`, `Twilight`, `Lakeside Mist`).
  - 7 mortar color palettes + fuse chain propagation + remote firing box (`Fire All`, `Fire Wave`, `Re-Arm`).
  - Welcome 3-piece fuse-linked starter cluster + 3 built-in show presets + `localStorage` save/load.
  - 1-tap immediate placement in Orbit Mode on finger-touch (hover ghost in First-Person / Apple Pencil / mouse; pre-placement variant/tilt bar + Edit tool).
  - Floating corner-pill top HUD + single-row bottom dock with scrollable 11-firework tray and pinned `Fuse` / `🔥 Light` / `⚙ Edit` tools (each bar `< 12%` viewport height, `>= 44px` targets, 1-tap `Hide HUD`).
  - Manifest + Apple fullscreen meta tags only (no Service Worker) for v1 PWA.
  - Procedural spatial Web Audio synthesizer and warm charcoal/brass HUD palette.

---

## 6. What's Left to the Builder

- Exact TypeScript module layout under `src/` (scene/environment, GPU particle/smoke/reflection shaders, firework prop factory, fuse graph & ballistics simulation, Web Audio synth, hybrid touch/keyboard camera controller, HUD & popovers, iPad no-zoom guards).
- Exact GLSL shader equations, procedural geometry details, and procedural canvas textures for firework labels/ground materials.
- Vitest unit test suite covering fuse graph propagation (chains, branches, cycles, re-arm), ballistics/launch angles, walkable/placement bounds, and preset serialization.
- Automated headless Chromium verification script verifying WebGL rendering, iPad no-zoom event/CSS/meta guards, placement/fuse/ignition/re-arm end-to-end flows, zero console errors, and live GitHub Pages asset checks.
