// Procedural painted 3D sets for "The Billionaire's Server":
// 1) Main Town Street (x = 0): painted gabled houses, cobble road, sidewalks, bus stop, stylized trees, lamps
// 2) Silicon Valley Tech Plaza (x = 40): sleek painted lab pavilion, glowing holographic earth-town pedestal
// 3) Tabletop City-Builder Diorama (x = 80): giant wooden table, cyan grid board, miniature town + coin piles
// 4) Planet-Sized Supercomputer (x = 120): floating miniature worlds + towering server monoliths around a glowing core
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { facadeHD, roofHD, stoneHD, cobbleHD, grassHD, planksHD, rep } from "./paint";
import { twoTone } from "./shade";

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const mats = new Map<string, THREE.Material>();
export const lam = (key: string, make: () => THREE.MeshLambertMaterialParameters) => {
  let m = mats.get(key);
  if (!m) {
    m = twoTone(new THREE.MeshLambertMaterial(make()));
    mats.set(key, m);
  }
  return m;
};

export const emissiveMat = (color: string, intensity = 1.6, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(intensity),
    transparent: opacity < 1,
    opacity,
    toneMapped: false,
  });

const f32 = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => {
  const out = new Float32Array(a.count * a.itemSize);
  for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
  return new THREE.Float32BufferAttribute(out, a.itemSize);
};

export const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u1 = 1, v1 = 1) => {
  const g = new THREE.BufferGeometry();
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u1, 0, u1, v1, 0, 0, u1, v1, 0, v1], 2));
  return g;
};

export const boxGeo = (min: THREE.Vector3, max: THREE.Vector3, tile = 0) => {
  const [x0, y0, z0] = [min.x, min.y, min.z], [x1, y1, z1] = [max.x, max.y, max.z];
  const t = (a: number) => (tile ? a / tile : 1);
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  return mergeGeometries([
    quad(V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1), t(w), t(h)),
    quad(V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0), t(w), t(h)),
    quad(V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0), t(d), t(h)),
    quad(V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1), t(d), t(h)),
    quad(V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0), t(w), t(d)),
  ], false);
};

export class Batch {
  private g = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, m?: THREE.Matrix4) {
    const src = geo.index ? geo.toNonIndexed() : geo;
    const x = new THREE.BufferGeometry();
    x.setAttribute("position", f32(src.attributes.position));
    if (src.attributes.normal) x.setAttribute("normal", f32(src.attributes.normal)); else x.computeVertexNormals();
    x.setAttribute("uv", src.attributes.uv ? f32(src.attributes.uv) : new THREE.Float32BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
    if (m) x.applyMatrix4(m);
    const l = this.g.get(mat);
    if (l) l.push(x); else this.g.set(mat, [x]);
  }
  build(castShadow = true, receiveShadow = true) {
    const grp = new THREE.Group();
    for (const [mat, list] of this.g) {
      const merged = mergeGeometries(list, false);
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      grp.add(mesh);
    }
    return grp;
  }
}

const HOUSE_PALETTES = [
  { wall: "#c77d63", roof: "#5a4956", trim: "#dfd5c3" }, // muted terracotta
  { wall: "#d8c9a8", roof: "#7d4b42", trim: "#c7bba6" }, // warm cream
  { wall: "#c79a58", roof: "#4d5666", trim: "#e0d5be" }, // ochre
  { wall: "#b56a5b", roof: "#574d59", trim: "#ded4c1" }, // muted brick
  { wall: "#8da399", roof: "#664943", trim: "#dcd4c3" }, // sage plaster
];

function addHouse(batch: Batch, x: number, z: number, w: number, h: number, d: number, palIdx: number, seed: number) {
  const pal = HOUSE_PALETTES[palIdx % HOUSE_PALETTES.length];
  const wallMat = lam(`facade_${palIdx}_${seed % 3}`, () => ({
    map: facadeHD(`fac_${palIdx}_${seed}`, w, h, { wall: pal.wall, shutter: pal.roof, door: true, brick: palIdx === 3 }),
  }));
  const roofMat = lam(`roof_${palIdx}`, () => ({ map: rep(roofHD(pal.roof), 2, 2) }));
  const stoneMat = lam("stone", () => ({ map: rep(stoneHD(), 2, 2) }));
  const trimMat = lam(`trim_${palIdx}`, () => ({ color: pal.trim }));

  // Plinth
  batch.add(boxGeo(V(x - w / 2 - 0.1, 0, z - d / 2 - 0.1), V(x + w / 2 + 0.1, 0.55, z + d / 2 + 0.1), 2), stoneMat);
  // Main body
  batch.add(boxGeo(V(x - w / 2, 0.55, z - d / 2), V(x + w / 2, h, z + d / 2), 0), wallMat);
  // Cornice
  batch.add(boxGeo(V(x - w / 2 - 0.18, h - 0.25, z - d / 2 - 0.18), V(x + w / 2 + 0.18, h + 0.12, z + d / 2 + 0.18)), trimMat);
  // Pitched roof (simple stepped gable prism using tilted box slabs)
  const rh = Math.min(2.8, w * 0.42);
  const ov = 0.35;
  const halfW = w / 2 + ov;
  const slopeLen = Math.hypot(halfW, rh);
  const ang = Math.atan2(rh, halfW);
  const slabL = new THREE.BoxGeometry(slopeLen, 0.24, d + ov * 2);
  const mL = new THREE.Matrix4().compose(
    V(x - halfW / 2, h + rh / 2, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang)),
    V(1, 1, 1)
  );
  const mR = new THREE.Matrix4().compose(
    V(x + halfW / 2, h + rh / 2, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -ang)),
    V(1, 1, 1)
  );
  batch.add(slabL, roofMat, mL);
  batch.add(slabL, roofMat, mR);
  // Gable fill box inside roof
  batch.add(boxGeo(V(x - w * 0.36, h, z - d / 2 + 0.05), V(x + w * 0.36, h + rh * 0.72, z + d / 2 - 0.05)), wallMat);
  // Chimney
  batch.add(boxGeo(V(x + w * 0.22, h + rh * 0.5, z - 0.4), V(x + w * 0.22 + 0.75, h + rh + 1.1, z + 0.35), 1.5), stoneMat);
}

function addTree(batch: Batch, x: number, z: number, scale = 1, variant = 0) {
  const bark = lam("bark", () => ({ color: "#7a5238" }));
  const leafCols = ["#5fa84b", "#529b45", "#6eb452"];
  const leaf = lam(`leaf_${variant % 3}`, () => ({ color: leafCols[variant % 3] }));
  const trunk = new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 2.2 * scale, 8);
  batch.add(trunk, bark, new THREE.Matrix4().makeTranslation(x, 1.1 * scale, z));
  const crown1 = new THREE.IcosahedronGeometry(1.15 * scale, 1);
  batch.add(crown1, leaf, new THREE.Matrix4().makeTranslation(x, 2.75 * scale, z));
  const crown2 = new THREE.IcosahedronGeometry(0.82 * scale, 1);
  batch.add(crown2, leaf, new THREE.Matrix4().makeTranslation(x + 0.55 * scale, 2.4 * scale, z + 0.25 * scale));
}

function addLamp(batch: Batch, x: number, z: number) {
  const iron = lam("ironDark", () => ({ color: "#3d444d" }));
  const glow = emissiveMat("#ffe6a8", 1.35);
  batch.add(new THREE.CylinderGeometry(0.06, 0.1, 3.6, 8), iron, new THREE.Matrix4().makeTranslation(x, 1.8, z));
  batch.add(boxGeo(V(x - 0.24, 3.55, z - 0.24), V(x + 0.24, 4.05, z + 0.24)), glow);
  batch.add(boxGeo(V(x - 0.3, 4.05, z - 0.3), V(x + 0.3, 4.2, z + 0.3)), iron);
}

export type DynamicProps = {
  bus: THREE.Group;
  skyController: THREE.Group;
  goldCoins: THREE.Group;
  goldCrownRow: THREE.Group;
  lightBeam: THREE.Mesh;
  speedBarrier: THREE.Mesh;
  quantumGroup: THREE.Group;
  quantumGhosts: THREE.Mesh[];
  quantumSolid: THREE.Mesh;
  rentHouse: THREE.Group;
  plazaHolo: THREE.Group;
  tableCoins: THREE.Group;
  tableTown: THREE.Group;
  serverCore: THREE.Group;
  miniWorlds: THREE.Group[];
  deluxeYacht: THREE.Group;
  glitchCubes: THREE.Mesh[];
};

export function buildAllSets(): { staticGroup: THREE.Group; props: DynamicProps } {
  const batch = new Batch();
  const cobbleMat = lam("cobble", () => ({ map: rep(cobbleHD(), 24, 6) }));
  const grassMat = lam("grass", () => ({ map: rep(grassHD(), 30, 30) }));
  const stoneMat = lam("stoneWalk", () => ({ map: rep(stoneHD(), 16, 4) }));
  const woodMat = lam("woodTable", () => ({ map: rep(planksHD(), 6, 4) }));
  const ironMat = lam("ironDark", () => ({ color: "#3d444d" }));
  const goldMat = lam("goldSolid", () => ({ color: "#f2be38" }));
  const darkMetal = lam("darkMetal", () => ({ color: "#2d3442" }));

  // ==========================================================
  // SET 1: MAIN PAINTED TOWN STREET (centered around x = 0, z = 0)
  // ==========================================================
  batch.add(boxGeo(V(-35, -0.4, -30), V(28, 0, 30), 6), grassMat);
  batch.add(boxGeo(V(-30, 0, -2.5), V(25, 0.06, 4.5), 4), cobbleMat); // main street
  batch.add(boxGeo(V(-30, 0, -5.2), V(25, 0.22, -2.5), 3), stoneMat); // back sidewalk
  batch.add(boxGeo(V(-30, 0, 4.5), V(25, 0.22, 6.8), 3), stoneMat);   // front sidewalk

  // Row of painted gabled houses along north side (z = -8.5)
  const houseSpecs: Array<[number, number, number, number, number]> = [
    [-16, 6.0, 7.6, 5.2, 0],
    [-9.5, 5.6, 8.8, 5.0, 1],
    // slot at x = -3.4 is Gary's rent house (dynamic so it can double in height!)
    [3.2, 5.8, 8.2, 5.2, 2],
    [9.8, 6.2, 9.4, 5.4, 3],
    [16.6, 5.8, 7.8, 5.0, 4],
  ];
  houseSpecs.forEach(([hx, w, h, d, pal], idx) => addHouse(batch, hx, -8.5, w, h, d, pal, idx + 11));

  // Background skyline houses behind
  addHouse(batch, -13, -17, 6.5, 9.8, 5.5, 2, 21);
  addHouse(batch, -1, -18, 7.0, 10.2, 5.5, 4, 22);
  addHouse(batch, 12, -17, 6.2, 9.6, 5.2, 1, 23);

  // Bus stop shelter near Gary (x = -4.2, z = -2.0)
  batch.add(boxGeo(V(-5.4, 0.2, -3.2), V(-5.25, 2.8, -3.05)), ironMat);
  batch.add(boxGeo(V(-3.0, 0.2, -3.2), V(-2.85, 2.8, -3.05)), ironMat);
  batch.add(boxGeo(V(-5.6, 2.75, -3.4), V(-2.65, 2.95, -1.8)), lam("busRoof", () => ({ color: "#43688f" })));
  batch.add(boxGeo(V(-5.1, 0.7, -3.1), V(-3.1, 0.85, -2.5)), woodMat); // bench

  // Trees & streetlamps
  addTree(batch, -12.5, -3.6, 1.05, 0);
  addTree(batch, 6.2, -3.8, 1.15, 1);
  addTree(batch, 14.2, -3.5, 0.95, 2);
  addTree(batch, -8.5, 6.0, 1.0, 1);
  addLamp(batch, -0.3, -2.7);
  addLamp(batch, 7.6, -2.7);
  addLamp(batch, -7.2, -2.7);

  // ==========================================================
  // SET 2: SILICON VALLEY TECH PLAZA (centered at x = 40, z = 0)
  // ==========================================================
  batch.add(boxGeo(V(26, -0.3, -20), V(56, 0, 20), 6), grassMat);
  batch.add(boxGeo(V(31, 0, -9), V(49, 0.25, 9), 3), stoneMat);
  // Sleek painted lab building behind
  addHouse(batch, 34, -10.5, 6.4, 8.6, 5.4, 4, 31);
  addHouse(batch, 46, -10.5, 6.8, 9.2, 5.4, 1, 32);
  // Central pedestal for hologram globe
  batch.add(new THREE.CylinderGeometry(1.4, 1.7, 1.1, 16), darkMetal, new THREE.Matrix4().makeTranslation(40, 0.55, -1.5));
  addTree(batch, 32, 3.5, 1.0, 0);
  addTree(batch, 48, 3.2, 1.1, 2);

  // ==========================================================
  // SET 3: TABLETOP CITY-BUILDER DIORAMA (centered at x = 80, z = 0)
  // ==========================================================
  batch.add(boxGeo(V(64, -2.0, -20), V(96, -1.5, 20), 6), lam("roomFloor", () => ({ color: "#4e5970" })));
  // Giant wooden tabletop
  batch.add(boxGeo(V(72, 0.6, -6.5), V(88, 1.35, 6.5), 4), woodMat);
  // Table legs
  for (const lx of [73, 87]) for (const lz of [-5.5, 5.5]) {
    batch.add(boxGeo(V(lx - 0.45, -1.5, lz - 0.45), V(lx + 0.45, 0.6, lz + 0.45)), darkMetal);
  }
  // Glowing cyan grid border on tabletop
  batch.add(boxGeo(V(72.6, 1.35, -5.9), V(87.4, 1.48, 5.9)), lam("boardBase", () => ({ color: "#2d4c5e" })));
  batch.add(boxGeo(V(72.5, 1.47, -6.0), V(87.5, 1.54, -5.85)), emissiveMat("#48e5ff", 1.5));
  batch.add(boxGeo(V(72.5, 1.47, 5.85), V(87.5, 1.54, 6.0)), emissiveMat("#48e5ff", 1.5));
  batch.add(boxGeo(V(72.5, 1.47, -6.0), V(72.65, 1.54, 6.0)), emissiveMat("#48e5ff", 1.5));
  batch.add(boxGeo(V(87.35, 1.47, -6.0), V(87.5, 1.54, 6.0)), emissiveMat("#48e5ff", 1.5));

  // ==========================================================
  // SET 4: PLANET-SIZED SUPERCOMPUTER (centered at x = 120, z = 0)
  // ==========================================================
  batch.add(boxGeo(V(102, -0.4, -22), V(138, 0, 22), 5), lam("serverDeck", () => ({ color: "#343b4d" })));
  // Ring of colossal server monolith towers
  const ledCyan = emissiveMat("#40e8ff", 1.6);
  const ledAmber = emissiveMat("#ffb84d", 1.7);
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
    const tx = 120 + Math.cos(ang) * 10.5;
    const tz = -3.0 + Math.sin(ang) * 8.5;
    const th = 9.5 + (i % 2) * 2.5;
    batch.add(boxGeo(V(tx - 1.5, 0, tz - 1.2), V(tx + 1.5, th, tz + 1.2)), darkMetal);
    for (let y = 1.4; y < th - 0.8; y += 1.4) {
      batch.add(boxGeo(V(tx - 1.2, y, tz + 1.18), V(tx + 1.2, y + 0.16, tz + 1.28)), i % 2 === 0 ? ledCyan : ledAmber);
    }
  }

  const staticGroup = batch.build(true, true);

  // ==========================================================
  // DYNAMIC PROPS
  // ==========================================================

  // 1) Gary's Rent House (at x = -3.4, z = -8.5) — scales vertically when rent doubles!
  const rentHouse = new THREE.Group();
  const rb = new Batch();
  addHouse(rb, 0, 0, 5.8, 7.4, 5.0, 3, 99);
  rentHouse.add(rb.build(true, true));
  rentHouse.position.set(-3.4, 0, -8.5);

  // 2) Painted Town Bus (yellow & red)
  const bus = new THREE.Group();
  const busBody = new THREE.Mesh(boxGeo(V(-2.8, 0.65, -1.1), V(2.8, 2.75, 1.1)), lam("busYellow", () => ({ color: "#e8b43c" })));
  const busStripe = new THREE.Mesh(boxGeo(V(-2.85, 1.35, -1.13), V(2.85, 1.75, 1.13)), lam("busRed", () => ({ color: "#c94a3f" })));
  const busWin = new THREE.Mesh(boxGeo(V(-2.4, 1.85, -1.14), V(2.4, 2.45, 1.14)), lam("busGlass", () => ({ color: "#7cc2e8" })));
  bus.add(busBody, busStripe, busWin);
  for (const wx of [-1.7, 1.7]) for (const wz of [-1.05, 1.05]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.3, 14), darkMetal);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.5, wz);
    bus.add(wh);
  }
  bus.position.set(4, 0, 0.8);

  // 3) Giant Floating Golden Game Controller in the sky (Hook Shot 1)
  const skyController = new THREE.Group();
  const ctrlGold = lam("ctrlGold", () => ({ color: "#f5c747" }));
  const ctrlGlow = emissiveMat("#ffe066", 1.35);
  const cCenter = new THREE.Mesh(boxGeo(V(-2.2, -0.7, -0.4), V(2.2, 0.7, 0.4)), ctrlGold);
  const cGripL = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.55, 2.2, 12), ctrlGold);
  cGripL.position.set(-2.2, -0.6, 0); cGripL.rotation.z = 0.35;
  const cGripR = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.55, 2.2, 12), ctrlGold);
  cGripR.position.set(2.2, -0.6, 0); cGripR.rotation.z = -0.35;
  const btn1 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 12), ctrlGlow);
  btn1.rotation.x = Math.PI / 2; btn1.position.set(1.2, 0.15, 0.35);
  const btn2 = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 12), emissiveMat("#48e5ff", 1.5));
  btn2.rotation.x = Math.PI / 2; btn2.position.set(1.85, -0.15, 0.35);
  const dpadH = new THREE.Mesh(boxGeo(V(-1.7, -0.15, 0.3), V(-0.7, 0.15, 0.55)), darkMetal);
  const dpadV = new THREE.Mesh(boxGeo(V(-1.35, -0.5, 0.3), V(-1.05, 0.5, 0.55)), darkMetal);
  skyController.add(cCenter, cGripL, cGripR, btn1, btn2, dpadH, dpadV);
  skyController.position.set(0, 7.2, -3.0);

  // 4) Gold Coin Stacks (Shot 3 — billionaire buys the street)
  const goldCoins = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.18, 16), goldMat);
    coin.position.set(7.6 + col * 1.05, 0.2 + row * 0.22 + (col % 2) * 0.15, -0.8 + (col % 3) * 0.65);
    goldCoins.add(coin);
  }

  // 5) Golden Crown floating over bought houses (Shot 3)
  const goldCrownRow = new THREE.Group();
  const crBase = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.9, 0.7, 12), goldMat);
  goldCrownRow.add(crBase);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 6), goldMat);
    sp.position.set(Math.cos(a) * 0.95, 0.65, Math.sin(a) * 0.95);
    goldCrownRow.add(sp);
  }
  goldCrownRow.position.set(9.8, 11.4, -8.5);

  // 6) Light Beam & Speed-Limit Barrier (Shot 5)
  const lightBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.0, 12), emissiveMat("#70f3ff", 2.0));
  lightBeam.rotation.z = Math.PI / 2;
  lightBeam.position.set(-4, 2.2, -1.0);

  const speedBarrier = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.6, 0.14, 6),
    emissiveMat("#ff6b4a", 1.4, 0.55)
  );
  speedBarrier.rotation.z = Math.PI / 2;
  speedBarrier.position.set(2.2, 2.4, -1.0);

  // 7) Quantum Orbs (Shot 6 — 4 ghost orbs collapse into 1 solid glowing orb)
  const quantumGroup = new THREE.Group();
  quantumGroup.position.set(0.3, 2.0, 1.2);
  const quantumGhosts: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const gOrb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), emissiveMat("#5ae8ff", 1.4, 0.5));
    quantumGroup.add(gOrb);
    quantumGhosts.push(gOrb);
  }
  const quantumSolid = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 20), emissiveMat("#ffe570", 1.8));
  quantumGroup.add(quantumSolid);

  // 8) Glitch Cubes floating near lamp (Shot 4)
  const glitchCubes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const gc = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), emissiveMat(i % 2 ? "#48e5ff" : "#ff5ea8", 1.5));
    gc.position.set(-0.3 + Math.sin(i * 1.4) * 0.9, 1.4 + i * 0.42, -2.2 + Math.cos(i * 1.7) * 0.6);
    glitchCubes.push(gc);
  }

  // 9) Silicon Valley Hologram Globe (Shot 7, at x = 40, z = -1.5)
  const plazaHolo = new THREE.Group();
  plazaHolo.position.set(40, 2.5, -1.5);
  const holoWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 2),
    new THREE.MeshBasicMaterial({ color: "#5ef2ff", wireframe: true, toneMapped: false })
  );
  const holoCore = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 16), emissiveMat("#2bb8d6", 1.2, 0.65));
  plazaHolo.add(holoWire, holoCore);

  // 10) Tabletop Miniature Town & Coins (Shot 10, at x = 80, z = 0)
  const tableTown = new THREE.Group();
  tableTown.position.set(80, 1.5, 0);
  const tb = new Batch();
  addHouse(tb, -4.2, -2.0, 1.5, 2.1, 1.3, 0, 41);
  addHouse(tb, -1.8, -2.2, 1.4, 2.5, 1.3, 1, 42);
  addHouse(tb, 0.8, -2.0, 1.6, 2.2, 1.3, 2, 43);
  addHouse(tb, 3.4, -2.1, 1.5, 2.6, 1.4, 3, 44);
  addHouse(tb, -2.6, 2.2, 1.4, 1.9, 1.2, 4, 45);
  addHouse(tb, 2.2, 2.2, 1.5, 2.0, 1.2, 0, 46);
  tableTown.add(tb.build(true, true));

  const tableCoins = new THREE.Group();
  tableCoins.position.set(80, 1.5, 0);
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 14), goldMat);
    c.position.set(4.5 + (i % 3) * 0.75, 0.12 + Math.floor(i / 3) * 0.16, 1.6 + (i % 2) * 0.7);
    tableCoins.add(c);
  }

  // 11) Planet-Sized Supercomputer Core & Floating Mini-Worlds (Shot 11, at x = 120)
  const serverCore = new THREE.Group();
  serverCore.position.set(120, 4.6, -3.5);
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(2.3, 24, 24), emissiveMat("#48d8ff", 1.5));
  const coreRing1 = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.14, 10, 40), emissiveMat("#ffb84d", 1.7));
  const coreRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.1, 10, 40), emissiveMat("#70f3ff", 1.5));
  coreRing2.rotation.x = Math.PI / 3;
  serverCore.add(coreSphere, coreRing1, coreRing2);

  const miniWorlds: THREE.Group[] = [];
  const mwPositions: Array<[number, number, number]> = [
    [113.5, 3.6, 2.0], [116.2, 5.8, -0.5], [124.2, 5.5, -0.2], [126.8, 3.4, 2.2],
  ];
  mwPositions.forEach(([mx, my, mz], i) => {
    const g = new THREE.Group();
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.7, 0.35, 16), lam(`mw_${i}`, () => ({ color: "#5fa84b" })));
    const miniB = new THREE.Mesh(boxGeo(V(-0.35, 0.18, -0.35), V(0.35, 0.95, 0.35)), lam(`mwb_${i}`, () => ({ color: HOUSE_PALETTES[i % 5].wall })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 28), emissiveMat("#5ef2ff", 1.4));
    ring.rotation.x = Math.PI / 2;
    g.add(dish, miniB, ring);
    g.position.set(mx, my, mz);
    miniWorlds.push(g);
  });

  // 12) Deluxe Edition Golden Yacht + Crown (Shot 12 twist!)
  const deluxeYacht = new THREE.Group();
  const hull = new THREE.Mesh(boxGeo(V(-3.4, 0.2, -1.3), V(3.4, 1.5, 1.3)), goldMat);
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.2, 4), goldMat);
  bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(4.3, 0.9, 0);
  const cabin = new THREE.Mesh(boxGeo(V(-2.0, 1.5, -1.0), V(1.8, 2.7, 1.0)), lam("yachtWhite", () => ({ color: "#f7f3e6" })));
  const glass = new THREE.Mesh(boxGeo(V(-1.6, 1.8, -1.05), V(1.6, 2.4, 1.05)), lam("yachtGlass", () => ({ color: "#3d6b99" })));
  const topCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.7, 0.7, 10), emissiveMat("#ffe066", 1.4));
  topCrown.position.set(0, 3.2, 0);
  deluxeYacht.add(hull, bow, cabin, glass, topCrown);
  deluxeYacht.position.set(2.8, 0, -1.2);

  return {
    staticGroup,
    props: {
      bus, skyController, goldCoins, goldCrownRow, lightBeam, speedBarrier,
      quantumGroup, quantumGhosts, quantumSolid, rentHouse, plazaHolo,
      tableCoins, tableTown, serverCore, miniWorlds, deluxeYacht, glitchCubes,
    },
  };
}
