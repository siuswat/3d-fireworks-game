import * as THREE from 'three';
import type { FireworkKind, FireworkState, PlacedFirework, Vec3 } from '../types/fireworks';
import { getPalette } from '../sim/catalog';

export interface FireworkPropVisual {
  group: THREE.Group;
  fuseNozzleLocal: THREE.Vector3;
  launchOriginLocal: THREE.Vector3;
  spinTarget?: THREE.Object3D;
  setState: (state: FireworkState) => void;
  setSelected: (selected: boolean) => void;
  setFirecrackerProgress?: (p: number) => void;
  dispose: () => void;
}

const textureCache = new Map<string, THREE.CanvasTexture>();

function getWrappedTexture(key: string, primaryHex: string, secondaryHex: string, label: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 256, 128);

  // Diagonal hazard/festive paper stripes
  ctx.fillStyle = secondaryHex;
  for (let x = -128; x < 384; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 16, 0);
    ctx.lineTo(x - 16, 128);
    ctx.lineTo(x - 32, 128);
    ctx.closePath();
    ctx.fill();
  }

  // Dark label band + clean typography
  ctx.fillStyle = 'rgba(12, 14, 20, 0.78)';
  ctx.fillRect(0, 38, 256, 52);
  ctx.fillStyle = '#f6dfb2';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 65);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  textureCache.set(key, tex);
  return tex;
}

function addGreenFuse(
  parent: THREE.Object3D,
  pts: THREE.Vector3[],
  disposables: Array<{ dispose: () => void }>,
): THREE.MeshStandardMaterial {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 8, 0.016, 6, false);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3da84a, roughness: 0.78 });
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  disposables.push(geo, mat);
  return mat;
}

export function createFireworkProp(fw: PlacedFirework): FireworkPropVisual {
  const group = new THREE.Group();
  group.name = `firework-${fw.kind}-${fw.id}`;
  group.userData.fireworkId = fw.id;
  group.position.set(fw.x, fw.y, fw.z);
  group.rotation.y = (fw.yawDeg * Math.PI) / 180;

  const disposables: Array<{ dispose: () => void }> = [];
  const palette = getPalette(fw.palette);
  const accentCss = palette.swatchHex;
  const tiltRad = -(fw.tiltDeg * Math.PI) / 180; // matches computeLaunchVelocity (+tilt -> +X)

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x61472e, roughness: 0.88 });
  const darkCardMat = new THREE.MeshStandardMaterial({ color: 0x2a2726, roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc2984e, metalness: 0.65, roughness: 0.35 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc62d32, roughness: 0.72 });
  const foilMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, metalness: 0.82, roughness: 0.25 });
  disposables.push(woodMat, darkCardMat, brassMat, redMat, foilMat);

  const labelTex = (tag: string, bg: string, fg: string) => getWrappedTexture(`${tag}-${bg}-${fg}`, bg, fg, tag);

  let fuseNozzleLocal = new THREE.Vector3(0.24, 0.22, 0.16);
  let launchOriginLocal = new THREE.Vector3(0, 0.6, 0);
  let fuseMat: THREE.MeshStandardMaterial | null = null;
  let spinTarget: THREE.Object3D | undefined;
  let bodyMats: THREE.MeshStandardMaterial[] = [];
  let firecrackerMeshes: THREE.Mesh[] = [];

  const registerPickable = (obj: THREE.Object3D) => {
    obj.traverse((child) => {
      child.userData.fireworkId = fw.id;
    });
  };

  switch (fw.kind) {
    case 'mortar': {
      // Heavy wooden base plate stays flat on the ground
      const baseGeo = new THREE.BoxGeometry(0.56, 0.08, 0.56);
      const base = new THREE.Mesh(baseGeo, woodMat);
      base.position.y = 0.04;
      group.add(base);
      disposables.push(baseGeo);

      const tubePivot = new THREE.Group();
      tubePivot.position.y = 0.08;
      tubePivot.rotation.z = tiltRad;
      group.add(tubePivot);

      const tubeGeo = new THREE.CylinderGeometry(0.115, 0.125, 0.78, 16);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('MORTAR', '#232836', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.68,
      });
      if (!tubeMat.map) tubeMat.color.setHex(0x2f3a4f);
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.y = 0.39;
      tubePivot.add(tube);

      const rimGeo = new THREE.TorusGeometry(0.115, 0.018, 8, 16);
      rimGeo.rotateX(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, brassMat);
      rim.position.y = 0.78;
      tubePivot.add(rim);

      const capGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.02, 14);
      const cap = new THREE.Mesh(capGeo, darkCardMat);
      cap.position.y = 0.76;
      tubePivot.add(cap);

      fuseMat = addGreenFuse(
        tubePivot,
        [
          new THREE.Vector3(0.08, 0.75, 0.08),
          new THREE.Vector3(0.17, 0.55, 0.16),
          new THREE.Vector3(0.24, 0.14, 0.2),
        ],
        disposables,
      );
      bodyMats.push(tubeMat);
      disposables.push(tubeGeo, tubeMat, rimGeo, capGeo);

      const tip = new THREE.Vector3(0, 0.82, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tiltRad);
      launchOriginLocal = new THREE.Vector3(tip.x, tip.y + 0.08, tip.z);
      fuseNozzleLocal = new THREE.Vector3(0.24, 0.22, 0.2);
      break;
    }

    case 'cake': {
      const boxPivot = new THREE.Group();
      boxPivot.rotation.z = tiltRad * 0.4;
      group.add(boxPivot);

      const boxGeo = new THREE.BoxGeometry(0.72, 0.44, 0.72);
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('16-SHOT', '#2b1f1c', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.78,
      });
      if (!boxMat.map) boxMat.color.setHex(0x8a4228);
      const box = new THREE.Mesh(boxGeo, boxMat);
      box.position.y = 0.22;
      boxPivot.add(box);

      const tubeGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10);
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const cell = new THREE.Mesh(tubeGeo, darkCardMat);
          cell.position.set((c - 1.5) * 0.15, 0.445, (r - 1.5) * 0.15);
          boxPivot.add(cell);
        }
      }
      fuseMat = addGreenFuse(
        boxPivot,
        [
          new THREE.Vector3(0.32, 0.16, 0.3),
          new THREE.Vector3(0.45, 0.18, 0.34),
          new THREE.Vector3(0.48, 0.08, 0.36),
        ],
        disposables,
      );
      bodyMats.push(boxMat);
      disposables.push(boxGeo, boxMat, tubeGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.48, 0);
      fuseNozzleLocal = new THREE.Vector3(0.46, 0.14, 0.34);
      break;
    }

    case 'rocket': {
      // Wooden launch stake / bottle collar
      const baseGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.08, 12);
      const base = new THREE.Mesh(baseGeo, woodMat);
      base.position.y = 0.04;
      group.add(base);
      disposables.push(baseGeo);

      const pivot = new THREE.Group();
      pivot.position.y = 0.06;
      pivot.rotation.z = tiltRad;
      group.add(pivot);

      const bottleGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.36, 12);
      const bottleMat = new THREE.MeshStandardMaterial({ color: 0x3b6054, transparent: true, opacity: 0.72, roughness: 0.2 });
      const bottle = new THREE.Mesh(bottleGeo, bottleMat);
      bottle.position.y = 0.18;
      pivot.add(bottle);

      const stickGeo = new THREE.BoxGeometry(0.032, 0.96, 0.032);
      const stick = new THREE.Mesh(stickGeo, woodMat);
      stick.position.set(0.04, 0.56, 0);
      pivot.add(stick);

      const bodyGeo = new THREE.CylinderGeometry(0.078, 0.078, 0.44, 14);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('ROCKET', '#3a1a1d', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.62,
      });
      if (!bodyMat.map) bodyMat.color.setHex(0xbf323b);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 0.92;
      pivot.add(body);

      const coneGeo = new THREE.ConeGeometry(0.09, 0.28, 14);
      const cone = new THREE.Mesh(coneGeo, redMat);
      cone.position.y = 1.28;
      pivot.add(cone);

      fuseMat = addGreenFuse(
        pivot,
        [
          new THREE.Vector3(0.0, 0.7, 0.04),
          new THREE.Vector3(0.08, 0.58, 0.1),
          new THREE.Vector3(0.14, 0.38, 0.14),
        ],
        disposables,
      );
      bodyMats.push(bodyMat);
      disposables.push(bottleGeo, bottleMat, stickGeo, bodyGeo, bodyMat, coneGeo);

      const tip = new THREE.Vector3(0, 0.74, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tiltRad);
      launchOriginLocal = new THREE.Vector3(tip.x, tip.y + 0.06, tip.z);
      fuseNozzleLocal = new THREE.Vector3(0.14, 0.42, 0.14);
      break;
    }

    case 'fountain': {
      const baseGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.05, 16);
      const base = new THREE.Mesh(baseGeo, woodMat);
      base.position.y = 0.025;
      group.add(base);

      const coneGeo = new THREE.ConeGeometry(0.22, 0.56, 18);
      const coneMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('CONE', '#2e2414', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.65,
      });
      if (!coneMat.map) coneMat.color.setHex(0xd49c3a);
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.y = 0.33;
      group.add(cone);

      const tipGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.05, 10);
      const tip = new THREE.Mesh(tipGeo, darkCardMat);
      tip.position.y = 0.62;
      group.add(tip);

      fuseMat = addGreenFuse(
        group,
        [
          new THREE.Vector3(0.03, 0.62, 0.02),
          new THREE.Vector3(0.14, 0.42, 0.16),
          new THREE.Vector3(0.25, 0.09, 0.2),
        ],
        disposables,
      );
      bodyMats.push(coneMat);
      disposables.push(baseGeo, coneGeo, coneMat, tipGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.66, 0);
      fuseNozzleLocal = new THREE.Vector3(0.25, 0.12, 0.2);
      break;
    }

    case 'candle': {
      const stakeGeo = new THREE.CylinderGeometry(0.045, 0.025, 0.38, 8);
      const stake = new THREE.Mesh(stakeGeo, woodMat);
      stake.position.y = 0.19;
      group.add(stake);

      const pivot = new THREE.Group();
      pivot.position.y = 0.12;
      pivot.rotation.z = tiltRad;
      group.add(pivot);

      const tubeGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.92, 12);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('CANDLE', '#1a2740', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.62,
      });
      if (!tubeMat.map) tubeMat.color.setHex(0x2c68b8);
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.y = 0.46;
      pivot.add(tube);

      fuseMat = addGreenFuse(
        pivot,
        [
          new THREE.Vector3(0.05, 0.88, 0.03),
          new THREE.Vector3(0.12, 0.72, 0.08),
          new THREE.Vector3(0.18, 0.42, 0.1),
        ],
        disposables,
      );
      bodyMats.push(tubeMat);
      disposables.push(stakeGeo, tubeGeo, tubeMat);
      const tip = new THREE.Vector3(0, 0.94, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tiltRad);
      launchOriginLocal = new THREE.Vector3(tip.x, tip.y + 0.12, tip.z);
      fuseNozzleLocal = new THREE.Vector3(0.18, 0.5, 0.1);
      break;
    }

    case 'spinner': {
      const discGroup = new THREE.Group();
      discGroup.position.y = 0.055;
      group.add(discGroup);
      spinTarget = discGroup;

      const discGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.075, 20);
      const discMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('SPIN', '#163022', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.6,
      });
      if (!discMat.map) discMat.color.setHex(0x28b86d);
      const disc = new THREE.Mesh(discGeo, discMat);
      discGroup.add(disc);

      const jetGeo = new THREE.BoxGeometry(0.14, 0.04, 0.06);
      const j1 = new THREE.Mesh(jetGeo, brassMat);
      j1.position.set(0.23, 0, 0.06);
      const j2 = new THREE.Mesh(jetGeo, brassMat);
      j2.position.set(-0.23, 0, -0.06);
      discGroup.add(j1, j2);

      fuseMat = addGreenFuse(
        group,
        [
          new THREE.Vector3(0.22, 0.06, 0.1),
          new THREE.Vector3(0.32, 0.04, 0.18),
        ],
        disposables,
      );
      bodyMats.push(discMat);
      disposables.push(discGeo, discMat, jetGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.09, 0);
      fuseNozzleLocal = new THREE.Vector3(0.32, 0.06, 0.18);
      break;
    }

    case 'firecracker': {
      // Coiled red string of firecrackers spread along the ground
      const segGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.11, 8);
      segGeo.rotateZ(Math.PI / 2);
      const cordPts: THREE.Vector3[] = [];
      for (let i = 0; i < 24; i++) {
        const p = i / 23;
        const cx = Math.sin(p * 10) * 0.28 + (p - 0.5) * 1.25;
        const cz = Math.cos(p * 8) * 0.22;
        cordPts.push(new THREE.Vector3(cx, 0.035, cz));
        const mat = new THREE.MeshStandardMaterial({ color: 0xcc2c30, roughness: 0.72 });
        const cracker = new THREE.Mesh(segGeo, mat);
        cracker.position.set(cx + (i % 2 === 0 ? 0.06 : -0.06), 0.03, cz + (i % 2 === 0 ? 0.04 : -0.04));
        cracker.rotation.y = (i % 2 === 0 ? 0.7 : -0.7) + Math.sin(i) * 0.3;
        group.add(cracker);
        firecrackerMeshes.push(cracker);
        bodyMats.push(mat);
        disposables.push(mat);
      }
      fuseMat = addGreenFuse(group, cordPts, disposables);
      disposables.push(segGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.06, 0);
      fuseNozzleLocal = new THREE.Vector3(-0.66, 0.06, 0.18);
      break;
    }

    case 'saturn': {
      const pivot = new THREE.Group();
      pivot.rotation.z = tiltRad * 0.45;
      group.add(pivot);

      const boxGeo = new THREE.BoxGeometry(0.46, 0.26, 0.46);
      const boxMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('SATURN', '#1e2738', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.65,
      });
      if (!boxMat.map) boxMat.color.setHex(0x415678);
      const box = new THREE.Mesh(boxGeo, boxMat);
      box.position.y = 0.13;
      pivot.add(box);

      const tipGeo = new THREE.ConeGeometry(0.03, 0.09, 6);
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 5; c++) {
          const tip = new THREE.Mesh(tipGeo, (r + c) % 2 === 0 ? redMat : brassMat);
          tip.position.set((c - 2) * 0.075, 0.3, (r - 2) * 0.075);
          pivot.add(tip);
        }
      }
      fuseMat = addGreenFuse(
        pivot,
        [
          new THREE.Vector3(0.22, 0.12, 0.2),
          new THREE.Vector3(0.32, 0.09, 0.25),
        ],
        disposables,
      );
      bodyMats.push(boxMat);
      disposables.push(boxGeo, boxMat, tipGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.34, 0);
      fuseNozzleLocal = new THREE.Vector3(0.32, 0.1, 0.25);
      break;
    }

    case 'mine': {
      const baseGeo = new THREE.BoxGeometry(0.58, 0.07, 0.58);
      const base = new THREE.Mesh(baseGeo, woodMat);
      base.position.y = 0.035;
      group.add(base);

      const potPivot = new THREE.Group();
      potPivot.position.y = 0.07;
      potPivot.rotation.z = tiltRad;
      group.add(potPivot);

      const potGeo = new THREE.CylinderGeometry(0.23, 0.19, 0.36, 18);
      const potMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...(() => { const t = labelTex('MINE', '#362111', accentCss); return t ? { map: t } : {}; })(),
        roughness: 0.65,
      });
      if (!potMat.map) potMat.color.setHex(0x8e5222);
      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.y = 0.18;
      potPivot.add(pot);

      const rimGeo = new THREE.TorusGeometry(0.23, 0.022, 8, 18);
      rimGeo.rotateX(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, brassMat);
      rim.position.y = 0.36;
      potPivot.add(rim);

      fuseMat = addGreenFuse(
        potPivot,
        [
          new THREE.Vector3(0.18, 0.32, 0.1),
          new THREE.Vector3(0.28, 0.16, 0.16),
          new THREE.Vector3(0.34, 0.05, 0.18),
        ],
        disposables,
      );
      bodyMats.push(potMat);
      disposables.push(baseGeo, potGeo, potMat, rimGeo);
      const tip = new THREE.Vector3(0, 0.39, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tiltRad);
      launchOriginLocal = new THREE.Vector3(tip.x, tip.y + 0.07, tip.z);
      fuseNozzleLocal = new THREE.Vector3(0.34, 0.12, 0.18);
      break;
    }

    case 'wheel': {
      // Wooden post planted into the ground / pier base
      const footGeo = new THREE.BoxGeometry(0.42, 0.06, 0.42);
      const foot = new THREE.Mesh(footGeo, woodMat);
      foot.position.y = 0.03;
      group.add(foot);

      const postGeo = new THREE.BoxGeometry(0.1, 1.55, 0.1);
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.y = 0.8;
      group.add(post);

      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(0, 1.32, 0.12);
      group.add(wheelGroup);
      spinTarget = wheelGroup;

      const ringGeo = new THREE.TorusGeometry(0.38, 0.048, 10, 24);
      const ringMat = new THREE.MeshStandardMaterial({
        color: palette.colors[0],
        roughness: 0.52,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      wheelGroup.add(ring);

      const spokeGeo = new THREE.BoxGeometry(0.76, 0.05, 0.04);
      const s1 = new THREE.Mesh(spokeGeo, woodMat);
      const s2 = new THREE.Mesh(spokeGeo, woodMat);
      s2.rotation.z = Math.PI / 2;
      wheelGroup.add(s1, s2);

      const hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.12, 10);
      hubGeo.rotateX(Math.PI / 2);
      const hub = new THREE.Mesh(hubGeo, brassMat);
      wheelGroup.add(hub);

      fuseMat = addGreenFuse(
        group,
        [
          new THREE.Vector3(0.36, 1.25, 0.12),
          new THREE.Vector3(0.28, 0.65, 0.12),
          new THREE.Vector3(0.22, 0.1, 0.12),
        ],
        disposables,
      );
      bodyMats.push(ringMat);
      disposables.push(footGeo, postGeo, ringGeo, ringMat, spokeGeo, hubGeo);
      launchOriginLocal = new THREE.Vector3(0, 1.32, 0.14);
      fuseNozzleLocal = new THREE.Vector3(0.22, 0.14, 0.14);
      break;
    }

    case 'strobe': {
      const potGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.24, 16);
      const pot = new THREE.Mesh(potGeo, foilMat);
      pot.position.y = 0.12;
      group.add(pot);

      const bandGeo = new THREE.CylinderGeometry(0.172, 0.178, 0.09, 16);
      const bandMat = new THREE.MeshStandardMaterial({
        color: palette.colors[0],
        roughness: 0.45,
        emissive: palette.colors[0],
        emissiveIntensity: 0.12,
      });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = 0.13;
      group.add(band);

      const capGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.025, 14);
      const cap = new THREE.Mesh(capGeo, darkCardMat);
      cap.position.y = 0.245;
      group.add(cap);

      fuseMat = addGreenFuse(
        group,
        [
          new THREE.Vector3(0.05, 0.25, 0.04),
          new THREE.Vector3(0.16, 0.2, 0.14),
          new THREE.Vector3(0.24, 0.08, 0.16),
        ],
        disposables,
      );
      bodyMats.push(bandMat);
      disposables.push(potGeo, bandGeo, bandMat, capGeo);
      launchOriginLocal = new THREE.Vector3(0, 0.29, 0);
      fuseNozzleLocal = new THREE.Vector3(0.24, 0.1, 0.16);
      break;
    }
  }

  // Brass selection highlight ring beneath the prop
  const selectGeo = new THREE.RingGeometry(0.46, 0.56, 28);
  selectGeo.rotateX(-Math.PI / 2);
  const selectMat = new THREE.MeshBasicMaterial({
    color: 0xf4d18b,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const selectRing = new THREE.Mesh(selectGeo, selectMat);
  selectRing.position.y = 0.025;
  selectRing.visible = false;
  group.add(selectRing);
  disposables.push(selectGeo, selectMat);

  registerPickable(group);

  const origColors = bodyMats.map((m) => m.color.clone());

  const setState = (state: FireworkState) => {
    if (fuseMat) {
      if (state === 'armed') {
        fuseMat.color.setHex(0x3da84a);
        fuseMat.emissive.setHex(0x000000);
        fuseMat.emissiveIntensity = 0;
      } else if (state === 'burning') {
        fuseMat.color.setHex(0xffb347);
        fuseMat.emissive.setHex(0xff7700);
        fuseMat.emissiveIntensity = 0.8;
      } else {
        fuseMat.color.setHex(0x1e1e1e);
        fuseMat.emissive.setHex(0x000000);
        fuseMat.emissiveIntensity = 0;
      }
    }

    bodyMats.forEach((m, i) => {
      if (state === 'spent') {
        m.color.copy(origColors[i]).multiplyScalar(0.42);
      } else {
        m.color.copy(origColors[i]);
      }
    });

    if (state === 'armed' && firecrackerMeshes.length > 0) {
      firecrackerMeshes.forEach((m) => {
        m.visible = true;
      });
    }
    if (state === 'armed' && spinTarget) {
      spinTarget.rotation.set(0, 0, 0);
      if (fw.kind === 'spinner') {
        spinTarget.position.set(0, 0.055, 0);
      }
    }
  };

  const setSelected = (selected: boolean) => {
    selectRing.visible = selected;
  };

  const setFirecrackerProgress =
    fw.kind === 'firecracker'
      ? (p: number) => {
          const threshold = Math.floor(p * firecrackerMeshes.length);
          for (let i = 0; i < firecrackerMeshes.length; i++) {
            firecrackerMeshes[i].visible = i >= threshold;
          }
        }
      : undefined;

  return {
    group,
    fuseNozzleLocal,
    launchOriginLocal,
    spinTarget,
    setState,
    setSelected,
    setFirecrackerProgress,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createGhostProp(kind: FireworkKind): THREE.Group {
  const ghost = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xe8a849,
    transparent: true,
    opacity: 0.42,
    wireframe: true,
  });

  const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.42, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    color: 0xf4d18b,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  }));
  baseRing.position.y = 0.03;
  ghost.add(baseRing);

  let body: THREE.Mesh;
  if (kind === 'cake' || kind === 'saturn') {
    body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.4, 0.65), mat);
    body.position.y = 0.2;
  } else if (kind === 'fountain') {
    body = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 12), mat);
    body.position.y = 0.29;
  } else if (kind === 'wheel') {
    body = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.05, 8, 16), mat);
    body.position.y = 1.32;
  } else if (kind === 'firecracker') {
    body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.48), mat);
    body.position.y = 0.05;
  } else if (kind === 'spinner' || kind === 'strobe') {
    body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 14), mat);
    body.position.y = 0.08;
  } else {
    body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.78, 12), mat);
    body.position.y = 0.39;
  }
  ghost.add(body);
  return ghost;
}

export function createFuseSegmentVisual(
  a: Vec3,
  b: Vec3,
): { group: THREE.Group; updateBurn: (fromA: number, fromB: number) => void; dispose: () => void } {
  const group = new THREE.Group();
  const mid = new THREE.Vector3(
    (a.x + b.x) / 2,
    Math.min(a.y, b.y) + 0.025,
    (a.z + b.z) / 2,
  );
  const start = new THREE.Vector3(a.x, a.y + 0.03, a.z);
  const end = new THREE.Vector3(b.x, b.y + 0.03, b.z);
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);

  const count = 20;
  const pts = curve.getPoints(count);
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const colors = new Float32Array((count + 1) * 3);
  const green = new THREE.Color(0x4bc858);
  const burnt = new THREE.Color(0x22201e);
  const ember = new THREE.Color(0xff9830);

  for (let i = 0; i <= count; i++) {
    colors[i * 3] = green.r;
    colors[i * 3 + 1] = green.g;
    colors[i * 3 + 2] = green.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const lineMat = new THREE.LineBasicMaterial({ vertexColors: true, linewidth: 2 });
  const line = new THREE.Line(geo, lineMat);
  group.add(line);

  // Subtle physical tube for better visibility on iPad Retina
  const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.014, 6, false);
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0x3ea84b, roughness: 0.72 });
  const tube = new THREE.Mesh(tubeGeo, tubeMat);
  group.add(tube);

  const updateBurn = (fromA: number, fromB: number) => {
    const colAttr = geo.attributes.color as THREE.BufferAttribute;
    let anyLit = false;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const inBurntA = fromA > 0 && t < fromA - 0.04;
      const inBurntB = fromB > 0 && t > 1 - fromB + 0.04;
      const nearFrontA = fromA > 0 && fromA < 1 && Math.abs(t - fromA) <= 0.06;
      const nearFrontB = fromB > 0 && fromB < 1 && Math.abs(t - (1 - fromB)) <= 0.06;
      const c = nearFrontA || nearFrontB ? ember : inBurntA || inBurntB ? burnt : green;
      if (nearFrontA || nearFrontB) anyLit = true;
      colAttr.setXYZ(i, c.r, c.g, c.b);
    }
    colAttr.needsUpdate = true;

    const totalBurnt = Math.min(1, fromA + fromB);
    if (totalBurnt >= 0.99) {
      tubeMat.color.setHex(0x1e1d1c);
      tubeMat.emissive.setHex(0x000000);
    } else if (anyLit) {
      tubeMat.color.setHex(0x528f48);
      tubeMat.emissive.setHex(0x4a2204);
    } else {
      tubeMat.color.setHex(0x3ea84b);
      tubeMat.emissive.setHex(0x000000);
    }
  };

  return {
    group,
    updateBurn,
    dispose: () => {
      geo.dispose();
      lineMat.dispose();
      tubeGeo.dispose();
      tubeMat.dispose();
    },
  };
}

export function createPlacementPulse(
  pos: Vec3,
): { mesh: THREE.Mesh; update: (dt: number) => boolean; dispose: () => void } {
  const geo = new THREE.RingGeometry(0.18, 0.28, 32);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf4d18b,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos.x, pos.y + 0.03, pos.z);

  let age = 0;
  const duration = 0.48;
  const update = (dt: number): boolean => {
    age += dt;
    if (age >= duration) {
      mesh.visible = false;
      return false;
    }
    const t = age / duration;
    const s = 1 + t * 3.1;
    mesh.scale.set(s, s, s);
    mat.opacity = (1 - t) * 0.9;
    return true;
  };

  return {
    mesh,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
