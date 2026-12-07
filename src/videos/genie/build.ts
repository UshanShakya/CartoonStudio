// Painted 3D sets for "Stupid Wish From a Genie":
// 1) City Park (x = 0): green lawn, stone path, park bench, trees, pastel background townhouses
// 2) Sky Corridor (x = 50): distant miniature park base + floating sky backdrop for vertical ascent
// 3) Commercial Airliner (x = 100): stylized 3D fuselage, wing, cabin windows + animated sliding window shade!
// 4) Outer Space (x = 150): curved 3D Earth globe below + starry deep space
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { facadeHD, roofHD, stoneHD, grassHD, rep, ctex } from "./paint";
import { twoTone } from "./shade";
import { NOINK } from "./ink";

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

const TOWN_PALS = [
  { wall: "#d49a6a", roof: "#5b4854", trim: "#eae0ce" },
  { wall: "#8da9a2", roof: "#6e463b", trim: "#e6dec8" },
  { wall: "#c97966", roof: "#485466", trim: "#e2d8c4" },
];

function addHouse(batch: Batch, x: number, z: number, w: number, h: number, d: number, palIdx: number, seed: number) {
  const pal = TOWN_PALS[palIdx % TOWN_PALS.length];
  const wallMat = lam(`gfac_${palIdx}_${seed % 3}`, () => ({
    map: facadeHD(`gfac_${palIdx}_${seed}`, w, h, { wall: pal.wall, shutter: pal.roof, door: true, brick: palIdx === 2 }),
  }));
  const roofMat = lam(`groof_${palIdx}`, () => ({ map: rep(roofHD(pal.roof), 2, 2) }));
  const stoneMat = lam("gstone", () => ({ map: rep(stoneHD(), 2, 2) }));
  const trimMat = lam(`gtrim_${palIdx}`, () => ({ color: pal.trim }));

  batch.add(boxGeo(V(x - w / 2 - 0.1, 0, z - d / 2 - 0.1), V(x + w / 2 + 0.1, 0.55, z + d / 2 + 0.1), 2), stoneMat);
  batch.add(boxGeo(V(x - w / 2, 0.55, z - d / 2), V(x + w / 2, h, z + d / 2), 0), wallMat);
  batch.add(boxGeo(V(x - w / 2 - 0.16, h - 0.22, z - d / 2 - 0.16), V(x + w / 2 + 0.16, h + 0.12, z + d / 2 + 0.16)), trimMat);
  const rh = Math.min(2.4, w * 0.4);
  const ov = 0.35;
  const halfW = w / 2 + ov;
  const slopeLen = Math.hypot(halfW, rh);
  const ang = Math.atan2(rh, halfW);
  const slab = new THREE.BoxGeometry(slopeLen, 0.24, d + ov * 2);
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x - halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang)), V(1, 1, 1)));
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x + halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -ang)), V(1, 1, 1)));
}

function addTree(batch: Batch, x: number, y: number, z: number, scale: number, trunkMat: THREE.Material, leafMat: THREE.Material) {
  batch.add(new THREE.CylinderGeometry(0.18 * scale, 0.28 * scale, 2.2 * scale, 8), trunkMat, new THREE.Matrix4().makeTranslation(x, y + 1.1 * scale, z));
  batch.add(new THREE.IcosahedronGeometry(1.35 * scale, 1), leafMat, new THREE.Matrix4().makeTranslation(x, y + 2.7 * scale, z));
  batch.add(new THREE.IcosahedronGeometry(0.95 * scale, 1), leafMat, new THREE.Matrix4().makeTranslation(x + 0.65 * scale, y + 2.3 * scale, z + 0.3 * scale));
}

function earthTex() {
  return ctex("genieEarth", 512, 256, (g) => {
    g.fillStyle = "#1c67b8";
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = "#4fa866";
    // Stylized continents
    g.beginPath(); g.ellipse(140, 110, 72, 46, 0.3, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(310, 95, 90, 52, -0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(380, 165, 55, 36, 0.4, 0, Math.PI * 2); g.fill();
    // Soft cloud swirls
    g.fillStyle = "rgba(255,255,255,0.65)";
    g.beginPath(); g.ellipse(210, 80, 58, 12, 0.1, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(100, 155, 45, 10, -0.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(340, 130, 62, 13, 0.2, 0, Math.PI * 2); g.fill();
  });
}

export type GenieProps = {
  airplaneGroup: THREE.Group;
  windowShade: THREE.Mesh;
  earthGlobe: THREE.Mesh;
  starField: THREE.Group;
};

export function buildGenieSets(): { staticGroup: THREE.Group; props: GenieProps } {
  const batch = new Batch();
  const grassMat = lam("ggrass", () => ({ map: rep(grassHD(), 24, 24) }));
  const stoneMat = lam("gstonePath", () => ({ map: rep(stoneHD(), 16, 4) }));
  const woodMat = lam("gwood", () => ({ color: "#8c5c3a" }));
  const trunkMat = lam("gtrunk", () => ({ color: "#6b4730" }));
  const leafMat = lam("gleaf", () => ({ color: "#4d9458" }));
  const planeMat = lam("gplane", () => ({ color: "#eceef2" }));
  const planeAccent = lam("gplaneAcc", () => ({ color: "#2d68b8" }));
  const darkMat = lam("gdark", () => ({ color: "#1e2430" }));
  const shadeMat = lam("gshade", () => ({ color: "#d7d2c8" }));

  // ==========================================================
  // SET 1: SUNNY CITY PARK (x = 0)
  // ==========================================================
  batch.add(boxGeo(V(-28, -0.4, -26), V(28, 0, 26), 6), grassMat);
  batch.add(boxGeo(V(-24, 0, -0.4), V(24, 0.08, 3.6), 3), stoneMat);
  // Park bench behind actors
  batch.add(boxGeo(V(-2.2, 0.55, -1.6), V(0.4, 0.72, -0.9)), woodMat);
  batch.add(boxGeo(V(-2.2, 0.72, -1.65), V(0.4, 1.35, -1.48)), woodMat);
  batch.add(boxGeo(V(-2.0, 0.08, -1.5), V(-1.85, 0.55, -1.0)), darkMat);
  batch.add(boxGeo(V(0.05, 0.08, -1.5), V(0.2, 0.55, -1.0)), darkMat);

  addTree(batch, -5.2, 0, -3.5, 1.15, trunkMat, leafMat);
  addTree(batch, 5.4, 0, -3.8, 1.25, trunkMat, leafMat);
  addTree(batch, -8.5, 0, -8.0, 1.3, trunkMat, leafMat);
  addTree(batch, 8.8, 0, -7.5, 1.2, trunkMat, leafMat);

  addHouse(batch, -10.5, -14.5, 6.0, 7.6, 5.2, 0, 401);
  addHouse(batch, -3.2, -15.0, 5.8, 8.2, 5.2, 1, 402);
  addHouse(batch, 4.0, -14.8, 6.2, 7.8, 5.2, 2, 403);
  addHouse(batch, 11.0, -14.5, 5.8, 8.0, 5.2, 0, 404);

  // ==========================================================
  // SET 2: SKY CORRIDOR BASE (x = 50) — miniature park floor far below
  // ==========================================================
  batch.add(boxGeo(V(32, -0.4, -18), V(68, 0, 18), 6), grassMat);
  batch.add(boxGeo(V(34, 0, -0.6), V(66, 0.08, 3.0), 3), stoneMat);
  addTree(batch, 45.5, 0, -3.5, 1.1, trunkMat, leafMat);
  addTree(batch, 54.5, 0, -3.8, 1.15, trunkMat, leafMat);

  const staticGroup = batch.build(true, true);

  // ==========================================================
  // SET 3: COMMERCIAL AIRLINER (x = 100)
  // ==========================================================
  const airplaneGroup = new THREE.Group();
  airplaneGroup.position.set(100, 2.0, -0.6);

  // Cylindrical fuselage lying along X axis
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 15.0, 20), planeMat);
  fuse.rotation.z = Math.PI / 2;
  // Blue airline cheatline stripe along fuselage
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.28, 3.74), planeAccent);
  stripe.position.set(0, -0.35, 0);
  // Swept wing below fuselage
  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 6.5), planeMat);
  wing.position.set(-1.5, -1.2, 2.4);
  wing.rotation.y = 0.28;
  // Tailfin
  const tail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.22), planeAccent);
  tail.position.set(-6.2, 2.0, 0);
  tail.rotation.z = 0.25;

  // Row of dark oval/rounded cabin windows on front (+Z) side
  for (let wx = -4.2; wx <= 4.2; wx += 1.4) {
    if (Math.abs(wx - 0.4) < 0.5) continue; // center hero window is separate!
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.85, 0.14), darkMat);
    win.position.set(wx, 0.35, 1.82);
    airplaneGroup.add(win);
  }
  // Center Hero Window recess (at local x = 0.4, y = 0.35, z = 1.78)
  const heroWinBg = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.24, 0.08), new THREE.MeshBasicMaterial({ color: "#2b3a4f" }));
  heroWinBg.position.set(0.4, 0.35, 1.78);
  const heroWinFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.40, 0.06), planeAccent);
  heroWinFrame.position.set(0.4, 0.35, 1.76);

  // Animated Window Shade (slides down over hero window in Shot 6!)
  const windowShade = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.22, 0.06), shadeMat);
  windowShade.position.set(0.4, 1.56, 1.92);

  airplaneGroup.add(fuse, stripe, wing, tail, heroWinBg, heroWinFrame, windowShade);

  // ==========================================================
  // SET 4: OUTER SPACE EARTH GLOBE + STARFIELD (x = 150)
  // ==========================================================
  const earthGlobe = new THREE.Mesh(
    new THREE.SphereGeometry(22, 32, 24),
    lam("gearth", () => ({ map: earthTex() }))
  );
  earthGlobe.position.set(150, -23.5, -18);

  const starField = new THREE.Group();
  starField.layers.set(NOINK);
  const starGeo = new THREE.SphereGeometry(0.14, 6, 6);
  const starMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  for (let i = 0; i < 90; i++) {
    const sx = 122 + ((i * 37) % 56);
    const sy = -8 + ((i * 23) % 28);
    const sz = -28 - ((i * 19) % 30);
    const st = new THREE.Mesh(starGeo, starMat);
    st.position.set(sx, sy, sz);
    const sc = 0.6 + (i % 4) * 0.35;
    st.scale.setScalar(sc);
    st.layers.set(NOINK);
    starField.add(st);
  }

  return {
    staticGroup,
    props: { airplaneGroup, windowShade, earthGlobe, starField },
  };
}
