// Steampunk 3D painted sets for "What If Electricity Was Never Invented?":
// 1) Steampunk Painted Town (x = 0): gabled houses, brass pipes, pneumatic mail tube, clock tower, boilers, coal pile
// 2) Optical Semaphore Hills (x = 55): green hills with two tall wooden telegraph towers + waving mechanical arms
// 3) Giant Mechanical Wristwatch Gearboard (x = 110): huge interlocking brass gears turning a miniature painted town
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

export const emissiveMat = (color: string, intensity = 1.5, opacity = 1) =>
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
  { wall: "#c77d63", roof: "#5a4956", trim: "#dfd5c3" },
  { wall: "#d8c9a8", roof: "#7d4b42", trim: "#c7bba6" },
  { wall: "#c79a58", roof: "#4d5666", trim: "#e0d5be" },
  { wall: "#b56a5b", roof: "#574d59", trim: "#ded4c1" },
  { wall: "#8da399", roof: "#664943", trim: "#dcd4c3" },
];

function addHouse(batch: Batch, x: number, z: number, w: number, h: number, d: number, palIdx: number, seed: number) {
  const pal = HOUSE_PALETTES[palIdx % HOUSE_PALETTES.length];
  const wallMat = lam(`efac_${palIdx}_${seed % 3}`, () => ({
    map: facadeHD(`efac_${palIdx}_${seed}`, w, h, { wall: pal.wall, shutter: pal.roof, door: true, brick: palIdx === 3 }),
  }));
  const roofMat = lam(`eroof_${palIdx}`, () => ({ map: rep(roofHD(pal.roof), 2, 2) }));
  const stoneMat = lam("estone", () => ({ map: rep(stoneHD(), 2, 2) }));
  const trimMat = lam(`etrim_${palIdx}`, () => ({ color: pal.trim }));

  batch.add(boxGeo(V(x - w / 2 - 0.1, 0, z - d / 2 - 0.1), V(x + w / 2 + 0.1, 0.55, z + d / 2 + 0.1), 2), stoneMat);
  batch.add(boxGeo(V(x - w / 2, 0.55, z - d / 2), V(x + w / 2, h, z + d / 2), 0), wallMat);
  batch.add(boxGeo(V(x - w / 2 - 0.18, h - 0.25, z - d / 2 - 0.18), V(x + w / 2 + 0.18, h + 0.12, z + d / 2 + 0.18)), trimMat);
  const rh = Math.min(2.6, w * 0.4);
  const ov = 0.35;
  const halfW = w / 2 + ov;
  const slopeLen = Math.hypot(halfW, rh);
  const ang = Math.atan2(rh, halfW);
  const slab = new THREE.BoxGeometry(slopeLen, 0.24, d + ov * 2);
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x - halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang)), V(1, 1, 1)));
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x + halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -ang)), V(1, 1, 1)));
  batch.add(boxGeo(V(x - w * 0.35, h, z - d / 2 + 0.05), V(x + w * 0.35, h + rh * 0.7, z + d / 2 - 0.05)), wallMat);
}

function makeGear(radius: number, thickness: number, teeth: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 20), mat);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tMesh = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.26, radius * 0.28, thickness * 1.05), mat);
    tMesh.position.set(Math.cos(a) * (radius + radius * 0.08), Math.sin(a) * (radius + radius * 0.08), 0);
    tMesh.rotation.z = a;
    g.add(tMesh);
  }
  return g;
}

export type ElecProps = {
  knockerStick: THREE.Mesh;
  mailCanister: THREE.Mesh;
  iceBlock: THREE.Group;
  townGears: THREE.Group[];
  clockHandBig: THREE.Mesh;
  clockHandSmall: THREE.Mesh;
  semaphoreArms1: THREE.Group;
  semaphoreArms2: THREE.Group;
  steamPuffs: THREE.Mesh[];
  clockworkGears: THREE.Group[];
  coalPile: THREE.Group;
};

export function buildElecSets(): { staticGroup: THREE.Group; props: ElecProps } {
  const batch = new Batch();
  const cobbleMat = lam("ecobble", () => ({ map: rep(cobbleHD(), 24, 6) }));
  const grassMat = lam("egrass", () => ({ map: rep(grassHD(), 30, 30) }));
  const stoneMat = lam("estoneWalk", () => ({ map: rep(stoneHD(), 16, 4) }));
  const woodMat = lam("ewood", () => ({ map: rep(planksHD(), 6, 4) }));
  const brassMat = lam("ebrass", () => ({ color: "#d69e38" }));
  const copperMat = lam("ecopper", () => ({ color: "#b86b43" }));
  const ironMat = lam("eiron", () => ({ color: "#3b424d" }));
  const creamMat = lam("eclockFace", () => ({ color: "#f5efe0" }));

  // ==========================================================
  // SET 1: STEAMPUNK PAINTED TOWN (x = 0)
  // ==========================================================
  batch.add(boxGeo(V(-32, -0.4, -28), V(28, 0, 28), 6), grassMat);
  batch.add(boxGeo(V(-28, 0, -2.5), V(26, 0.06, 4.5), 4), cobbleMat);
  batch.add(boxGeo(V(-28, 0, -5.2), V(26, 0.22, -2.5), 3), stoneMat);
  batch.add(boxGeo(V(-28, 0, 4.5), V(26, 0.22, 6.8), 3), stoneMat);

  addHouse(batch, -10.0, -8.5, 5.8, 8.2, 5.2, 1, 101);
  addHouse(batch, -3.4, -8.5, 5.8, 8.6, 5.2, 3, 102); // Sam's apartment
  addHouse(batch, 3.2, -8.5, 5.8, 9.6, 5.2, 2, 103);  // Town clock building
  addHouse(batch, 10.2, -8.5, 6.2, 8.8, 5.4, 0, 104); // Boiler factory house
  addHouse(batch, 17.0, -8.5, 5.8, 7.8, 5.0, 4, 105);

  // Brass Pneumatic Air-Tube Terminal near Sam (x = 0.2, z = -1.6)
  batch.add(new THREE.CylinderGeometry(0.42, 0.48, 2.8, 16), brassMat, new THREE.Matrix4().makeTranslation(0.2, 1.4, -1.6));
  batch.add(new THREE.CylinderGeometry(0.55, 0.55, 0.28, 16), copperMat, new THREE.Matrix4().makeTranslation(0.2, 2.75, -1.6));
  // Overhead brass steam pipes running across street front
  batch.add(new THREE.CylinderGeometry(0.28, 0.28, 24, 12), copperMat, new THREE.Matrix4().compose(V(3, 5.2, -5.4), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)), V(1, 1, 1)));
  // Giant Steampunk Boiler Tank & Smokestacks (x = 8.5, z = -4.2)
  batch.add(new THREE.CylinderGeometry(1.7, 1.7, 4.8, 18), ironMat, new THREE.Matrix4().makeTranslation(8.5, 2.5, -4.4));
  batch.add(new THREE.CylinderGeometry(0.45, 0.58, 7.5, 14), ironMat, new THREE.Matrix4().makeTranslation(7.2, 6.2, -5.0));
  batch.add(new THREE.CylinderGeometry(0.45, 0.58, 8.6, 14), ironMat, new THREE.Matrix4().makeTranslation(9.8, 6.8, -5.0));
  // Town Clock Face on building at x = 3.2, y = 7.2, z = -5.8
  batch.add(new THREE.CylinderGeometry(1.35, 1.35, 0.22, 24), creamMat, new THREE.Matrix4().compose(V(3.2, 7.2, -5.82), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)));

  // ==========================================================
  // SET 2: OPTICAL SEMAPHORE TELEGRAPH HILLS (x = 55)
  // ==========================================================
  batch.add(boxGeo(V(36, -0.4, -24), V(76, 0, 24), 6), grassMat);
  // Two rolling hills
  batch.add(new THREE.CylinderGeometry(5.5, 8.5, 3.2, 16), grassMat, new THREE.Matrix4().makeTranslation(50, 1.6, -2.5));
  batch.add(new THREE.CylinderGeometry(4.8, 7.8, 3.6, 16), grassMat, new THREE.Matrix4().makeTranslation(62, 1.8, -6.5));
  // Two wooden semaphore towers
  batch.add(boxGeo(V(48.8, 3.0, -3.7), V(51.2, 7.2, -1.3)), woodMat);
  batch.add(boxGeo(V(60.8, 3.4, -7.7), V(63.2, 7.6, -5.3)), woodMat);
  batch.add(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 10), ironMat, new THREE.Matrix4().makeTranslation(50, 8.8, -2.5));
  batch.add(new THREE.CylinderGeometry(0.18, 0.22, 3.8, 10), ironMat, new THREE.Matrix4().makeTranslation(62, 9.2, -6.5));

  // ==========================================================
  // SET 3: GIANT MECHANICAL WRISTWATCH GEARBOARD (x = 110)
  // ==========================================================
  batch.add(boxGeo(V(94, -1.6, -18), V(126, -1.2, 18), 6), lam("cwFloor", () => ({ color: "#3d4659" })));
  batch.add(new THREE.CylinderGeometry(8.5, 8.8, 0.8, 32), brassMat, new THREE.Matrix4().makeTranslation(110, 0.2, 0));
  batch.add(new THREE.CylinderGeometry(7.9, 7.9, 0.9, 32), lam("cwDial", () => ({ color: "#2b384a" })), new THREE.Matrix4().makeTranslation(110, 0.25, 0));
  // Miniature painted houses sitting right on the wristwatch dial!
  addHouse(batch, 107.2, -2.0, 1.5, 2.2, 1.3, 0, 201);
  addHouse(batch, 110.0, -2.4, 1.6, 2.6, 1.4, 2, 202);
  addHouse(batch, 112.8, -1.8, 1.5, 2.1, 1.3, 3, 203);
  addHouse(batch, 108.4, 2.2, 1.4, 2.0, 1.2, 1, 204);
  addHouse(batch, 112.0, 2.1, 1.5, 2.1, 1.2, 4, 205);

  const staticGroup = batch.build(true, true);

  // ==========================================================
  // DYNAMIC PROPS
  // ==========================================================

  // 1) Knocker-Upper's long wooden tapping stick (Shot 1)
  const knockerStick = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 4.6, 8), woodMat);
  knockerStick.position.set(-2.2, 3.1, -3.5);

  // 2) Pneumatic Mail Canister (Shot 2: shoots out of brass tube at f390!)
  const mailCanister = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.72, 12), copperMat);
  mailCanister.position.set(0.2, 2.6, -1.6);

  // 3) 300-lb Translucent Frozen Lake Ice Block on wooden cart (Shot 3)
  const iceBlock = new THREE.Group();
  const iceMesh = new THREE.Mesh(
    boxGeo(V(-1.1, 0.6, -0.85), V(1.1, 2.1, 0.85)),
    emissiveMat("#9be8ff", 1.05, 0.78)
  );
  const cartDeck = new THREE.Mesh(boxGeo(V(-1.45, 0.42, -1.0), V(1.45, 0.62, 1.0)), woodMat);
  iceBlock.add(iceMesh, cartDeck);
  for (const wx of [-0.95, 0.95]) for (const wz of [-1.05, 1.05]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 12), ironMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.42, wz);
    iceBlock.add(wh);
  }
  iceBlock.position.set(4.5, 0.06, 0.5);

  // 4) Giant Rotating Town Brass Gears (Shot 4 & 9)
  const townGears = [
    makeGear(1.8, 0.35, 10, brassMat),
    makeGear(1.25, 0.35, 8, copperMat),
  ];
  townGears[0].position.set(8.5, 4.4, -2.5);
  townGears[1].position.set(11.0, 6.2, -2.5);

  // 5) Town Clock Hands (Shot 6: spin, then FREEZE when pipe bursts at f1005!)
  const clockHandBig = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.12), ironMat);
  clockHandBig.position.set(3.2, 7.2, -5.65);
  const clockHandSmall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.72, 0.12), ironMat);
  clockHandSmall.position.set(3.2, 7.2, -5.62);

  // 6) Optical Semaphore Telegraph Waving Wooden Arms (Shot 5)
  const makeSemaphoreArms = () => {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 0.22), copperMat);
    const armL = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.26, 0.22), brassMat);
    armL.position.set(-2.0, 0.6, 0.1);
    const armR = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.26, 0.22), brassMat);
    armR.position.set(2.0, -0.6, 0.1);
    g.add(beam, armL, armR);
    return g;
  };
  const semaphoreArms1 = makeSemaphoreArms();
  semaphoreArms1.position.set(50, 10.2, -2.5);
  const semaphoreArms2 = makeSemaphoreArms();
  semaphoreArms2.position.set(62, 10.6, -6.5);

  // 7) 3D Cartoon Steam Puffs rising from smokestacks & burst pipe
  const steamPuffs: THREE.Mesh[] = [];
  const puffMat = lam("esteam", () => ({ color: "#ebe9e4" }));
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), puffMat);
    steamPuffs.push(sp);
  }

  // 8) Giant Interlocking Wristwatch Gears (Shot 8, x = 110)
  const clockworkGears = [
    makeGear(2.4, 0.4, 12, brassMat),
    makeGear(1.8, 0.4, 10, copperMat),
    makeGear(1.5, 0.4, 8, brassMat),
  ];
  clockworkGears[0].rotation.x = Math.PI / 2;
  clockworkGears[0].position.set(107.6, 0.9, 0.0);
  clockworkGears[1].rotation.x = Math.PI / 2;
  clockworkGears[1].position.set(111.7, 0.9, 0.3);
  clockworkGears[2].rotation.x = Math.PI / 2;
  clockworkGears[2].position.set(110.0, 0.9, 3.6);

  // 9) Glowing Coal Pile & Brass Weather Gauge (Shot 10 twist!)
  const coalPile = new THREE.Group();
  coalPile.position.set(-0.2, 0.22, 1.6);
  const coalDark = lam("ecoal", () => ({ color: "#2b2a30" }));
  const ember = emissiveMat("#ff6b2b", 1.5);
  for (let i = 0; i < 7; i++) {
    const c = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 + (i % 2) * 0.1, 0), i % 3 === 0 ? ember : coalDark);
    c.position.set(Math.cos(i * 1.1) * 0.45, 0.22 + (i > 4 ? 0.28 : 0), Math.sin(i * 1.3) * 0.4);
    coalPile.add(c);
  }
  // Brass weather gauge post beside the coal
  const gaugePost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 2.3, 10), brassMat);
  gaugePost.position.set(1.2, 1.15, -0.4);
  const gaugeDial = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.18, 18), creamMat);
  gaugeDial.rotation.x = Math.PI / 2;
  gaugeDial.position.set(1.2, 2.35, -0.4);
  coalPile.add(gaugePost, gaugeDial);

  return {
    staticGroup,
    props: {
      knockerStick, mailCanister, iceBlock, townGears, clockHandBig, clockHandSmall,
      semaphoreArms1, semaphoreArms2, steamPuffs, clockworkGears, coalPile,
    },
  };
}
