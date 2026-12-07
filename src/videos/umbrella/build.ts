// Painted 1944 Dutch town sets for "The Soldier Who Fought WWII With an Umbrella":
// 1) Arnhem Street (x = 0): Dutch gabled brick houses, cobble road, low stone wall, stylized German armored car
// 2) St. Elisabeth's Hospital (x = 50): cream brick hospital facade with swinging ground-floor window shutter
// 3) Dutch Riverside Road (x = 100): bright river, green dike, Dutch windmill silhouette & cobble path
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { facadeHD, roofHD, stoneHD, cobbleHD, grassHD, rep } from "./paint";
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

const DUTCH_PALS = [
  { wall: "#b86b58", roof: "#5c4752", trim: "#dfd5c3" },
  { wall: "#d6c5a3", roof: "#7a493e", trim: "#c7bba6" },
  { wall: "#c79658", roof: "#4c5666", trim: "#e0d5be" },
  { wall: "#8da196", roof: "#5c4540", trim: "#dcd4c3" },
];

function addHouse(batch: Batch, x: number, z: number, w: number, h: number, d: number, palIdx: number, seed: number) {
  const pal = DUTCH_PALS[palIdx % DUTCH_PALS.length];
  const wallMat = lam(`ufac_${palIdx}_${seed % 3}`, () => ({
    map: facadeHD(`ufac_${palIdx}_${seed}`, w, h, { wall: pal.wall, shutter: pal.roof, door: true, brick: palIdx === 0 }),
  }));
  const roofMat = lam(`uroof_${palIdx}`, () => ({ map: rep(roofHD(pal.roof), 2, 2) }));
  const stoneMat = lam("ustone", () => ({ map: rep(stoneHD(), 2, 2) }));
  const trimMat = lam(`utrim_${palIdx}`, () => ({ color: pal.trim }));

  batch.add(boxGeo(V(x - w / 2 - 0.1, 0, z - d / 2 - 0.1), V(x + w / 2 + 0.1, 0.55, z + d / 2 + 0.1), 2), stoneMat);
  batch.add(boxGeo(V(x - w / 2, 0.55, z - d / 2), V(x + w / 2, h, z + d / 2), 0), wallMat);
  batch.add(boxGeo(V(x - w / 2 - 0.16, h - 0.22, z - d / 2 - 0.16), V(x + w / 2 + 0.16, h + 0.12, z + d / 2 + 0.16)), trimMat);
  const rh = Math.min(2.6, w * 0.42);
  const ov = 0.35;
  const halfW = w / 2 + ov;
  const slopeLen = Math.hypot(halfW, rh);
  const ang = Math.atan2(rh, halfW);
  const slab = new THREE.BoxGeometry(slopeLen, 0.24, d + ov * 2);
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x - halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, ang)), V(1, 1, 1)));
  batch.add(slab, roofMat, new THREE.Matrix4().compose(V(x + halfW / 2, h + rh / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -ang)), V(1, 1, 1)));
  batch.add(boxGeo(V(x - w * 0.35, h, z - d / 2 + 0.05), V(x + w * 0.35, h + rh * 0.7, z + d / 2 - 0.05)), wallMat);
}

export type UmbrellaProps = {
  armoredCar: THREE.Group;
  hospitalShutter: THREE.Mesh;
  windmillBlades: THREE.Group;
  stoneCoverWall: THREE.Mesh;
};

export function buildUmbrellaSets(): { staticGroup: THREE.Group; props: UmbrellaProps } {
  const batch = new Batch();
  const cobbleMat = lam("ucobble", () => ({ map: rep(cobbleHD(), 24, 6) }));
  const grassMat = lam("ugrass", () => ({ map: rep(grassHD(), 30, 30) }));
  const stoneMat = lam("ustoneWalk", () => ({ map: rep(stoneHD(), 16, 4) }));
  const waterMat = lam("uwater", () => ({ color: "#2d8eb8" }));
  const armorMat = lam("uarmor", () => ({ color: "#525b66" }));
  const darkMat = lam("udark", () => ({ color: "#2d323a" }));
  const woodMat = lam("uwood", () => ({ color: "#7a5338" }));

  // ==========================================================
  // SET 1: 1944 ARNHEM TOWN STREET (x = 0)
  // ==========================================================
  batch.add(boxGeo(V(-30, -0.4, -26), V(26, 0, 26), 6), grassMat);
  batch.add(boxGeo(V(-26, 0, -2.6), V(24, 0.06, 4.6), 4), cobbleMat);
  batch.add(boxGeo(V(-26, 0, -5.4), V(24, 0.22, -2.6), 3), stoneMat);
  batch.add(boxGeo(V(-26, 0, 4.6), V(24, 0.22, 6.8), 3), stoneMat);

  addHouse(batch, -10.2, -9.0, 5.8, 8.2, 5.2, 0, 301);
  addHouse(batch, -3.5, -9.0, 5.8, 8.8, 5.2, 1, 302);
  addHouse(batch, 3.3, -9.0, 5.8, 8.4, 5.2, 2, 303);
  addHouse(batch, 10.2, -9.0, 6.0, 9.0, 5.4, 3, 304);

  // ==========================================================
  // SET 2: ST. ELISABETH'S HOSPITAL COURTYARD (x = 50)
  // ==========================================================
  batch.add(boxGeo(V(34, -0.4, -18), V(66, 0, 18), 6), grassMat);
  batch.add(boxGeo(V(42, 0, -2), V(58, 0.22, 8), 3), stoneMat);
  // Hospital main facade with dark open ground-floor window recess at x = 50, y = 1.6..3.2, z = -2.2
  const hospWall = lam("uhospWall", () => ({ color: "#e3d8c3" }));
  const redCross = lam("uhospRed", () => ({ color: "#c93b3b" }));
  batch.add(boxGeo(V(44, 0.2, -6.5), V(56, 7.6, -2.4)), hospWall);
  batch.add(boxGeo(V(48.8, 1.3, -2.45), V(51.2, 3.3, -2.3)), darkMat); // window opening
  // Red Cross emblem above window
  batch.add(boxGeo(V(49.75, 4.4, -2.38), V(50.25, 5.8, -2.25)), redCross);
  batch.add(boxGeo(V(49.3, 4.85, -2.38), V(50.7, 5.35, -2.25)), redCross);

  // ==========================================================
  // SET 3: DUTCH RIVERSIDE ROAD & WINDMILL (x = 100)
  // ==========================================================
  batch.add(boxGeo(V(82, -0.4, -22), V(120, 0, 20), 6), grassMat);
  batch.add(boxGeo(V(84, -0.15, -18), V(118, 0.05, -5.5)), waterMat); // Rhine river
  batch.add(boxGeo(V(84, 0, -2.2), V(118, 0.14, 4.2), 4), cobbleMat); // riverside road
  // Classic painted Dutch windmill body in background (x = 103, z = -11)
  batch.add(new THREE.CylinderGeometry(1.1, 1.85, 6.2, 12), lam("umill", () => ({ color: "#b86b58" })), new THREE.Matrix4().makeTranslation(103, 3.1, -11));
  batch.add(new THREE.ConeGeometry(1.25, 1.5, 12), lam("umillCap", () => ({ color: "#4c5666" })), new THREE.Matrix4().makeTranslation(103, 6.9, -11));

  const staticGroup = batch.build(true, true);

  // ==========================================================
  // DYNAMIC PROPS
  // ==========================================================
  // 1) Stylized German Armored Car (compact, crisp ink lines, dark viewport slit!)
  const armoredCar = new THREE.Group();
  const hull = new THREE.Mesh(boxGeo(V(-1.7, 0.55, -0.95), V(1.7, 1.65, 0.95)), armorMat);
  const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.65, 8), armorMat);
  turret.position.set(0.1, 1.95, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8), darkMat);
  barrel.rotation.z = Math.PI / 2;
  barrel.position.set(-0.95, 2.0, 0);
  const slit = new THREE.Mesh(boxGeo(V(-1.75, 1.18, -0.45), V(-1.68, 1.38, 0.45)), darkMat);
  armoredCar.add(hull, turret, barrel, slit);
  for (const wx of [-1.05, 1.05]) for (const wz of [-0.98, 0.98]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.24, 14), darkMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.46, wz);
    armoredCar.add(wh);
  }
  armoredCar.position.set(2.2, 0.06, -0.8);

  // 2) Swinging Hospital Window Shutter (Shot 6: swings open at f1347!)
  const hospitalShutter = new THREE.Mesh(boxGeo(V(0, -1.0, -0.06), V(2.4, 1.0, 0.06)), woodMat);
  hospitalShutter.position.set(48.8, 2.3, -2.25);

  // 3) Rotating Dutch Windmill Blades (Shot 8)
  const windmillBlades = new THREE.Group();
  windmillBlades.position.set(103, 6.2, -9.6);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.8, 0.12), woodMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.32, 0.12), woodMat);
  windmillBlades.add(blade1, blade2);

  // 4) Low Stone Cover Wall for the Chaplain (Shot 5)
  const stoneCoverWall = new THREE.Mesh(boxGeo(V(0.3, 0.2, 0.2), V(2.1, 1.05, 0.8)), stoneMat);

  return {
    staticGroup,
    props: { armoredCar, hospitalShutter, windmillBlades, stoneCoverWall },
  };
}
