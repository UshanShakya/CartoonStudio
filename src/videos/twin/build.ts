// Clean 3D painted sets for "The Man Who Returned Younger Than His Twin":
// 1) Futuristic Launchpad Promenade (x = 0): painted stone pad, distant futuristic town skyline, sleek rocket + gantry
// 2) Deep Space Relativistic Corridor (x = 60): sleek flying rocket, glowing light-speed star streaks, luminous Earth globe
// 3) Einstein's Time Dilation Stage (x = 120): clean deep-space pedestal with miniature Earth & miniature rocket below 2 giant 2D clocks
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { facadeHD, roofHD, stoneHD, grassHD, rep } from "./paint";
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

function makeRocket(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const hull = lam("trocketWhite", () => ({ color: "#f2efe8" }));
  const accent = lam("trocketRed", () => ({ color: "#d6493c" }));
  const glass = emissiveMat("#5ce6ff", 1.35);
  const flame = emissiveMat("#ffae38", 2.0);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 4.6, 20), hull);
  body.position.y = 3.1;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.0, 20), accent);
  nose.position.y = 6.4;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.1, 0.45, 20), accent);
  band.position.y = 1.6;
  const port = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 16), glass);
  port.rotation.x = Math.PI / 2;
  port.position.set(0, 3.8, 0.92);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 0.8, 16), lam("tnozzle", () => ({ color: "#3d4452" })));
  nozzle.position.y = 0.5;
  const thruster = new THREE.Mesh(new THREE.ConeGeometry(0.68, 2.4, 14), flame);
  thruster.rotation.x = Math.PI;
  thruster.position.y = -1.0;
  thruster.name = "thruster";

  g.add(body, nose, band, port, nozzle, thruster);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.95), accent);
    fin.position.set(Math.sin(a) * 1.25, 1.2, Math.cos(a) * 1.25);
    fin.rotation.y = a;
    g.add(fin);
  }
  g.scale.setScalar(scale);
  return g;
}

export type TwinProps = {
  padRocket: THREE.Group;
  spaceRocket: THREE.Group;
  starStreaks: THREE.Mesh[];
  spaceEarth: THREE.Group;
  miniEarth: THREE.Group;
  miniRocket: THREE.Group;
};

export function buildTwinSets(): { staticGroup: THREE.Group; props: TwinProps } {
  const batch = new Batch();
  const grassMat = lam("tgrass", () => ({ map: rep(grassHD(), 30, 30) }));
  const stoneMat = lam("tstone", () => ({ map: rep(stoneHD(), 16, 16) }));
  const padDark = lam("tpadDark", () => ({ color: "#4a5363" }));
  const padStripe = lam("tpadStripe", () => ({ color: "#f0b93c" }));

  // ==========================================================
  // SET 1: FUTURISTIC LAUNCHPAD PROMENADE (x = 0)
  // ==========================================================
  batch.add(boxGeo(V(-32, -0.4, -32), V(32, 0, 26), 6), grassMat);
  batch.add(boxGeo(V(-14, 0, -14), V(14, 0.22, 10), 4), stoneMat);
  // Circular concrete launch pad behind the twins (at z = -6.5)
  batch.add(new THREE.CylinderGeometry(4.4, 4.8, 0.4, 28), padDark, new THREE.Matrix4().makeTranslation(0, 0.22, -6.5));
  batch.add(new THREE.CylinderGeometry(3.2, 3.2, 0.44, 28), padStripe, new THREE.Matrix4().makeTranslation(0, 0.22, -6.5));
  batch.add(new THREE.CylinderGeometry(2.7, 2.7, 0.46, 28), padDark, new THREE.Matrix4().makeTranslation(0, 0.22, -6.5));

  // Distant clean painted skyline buildings well behind the launchpad (z = -20 -> zero blocking!)
  const skyWalls = ["#c7896b", "#d8c9a8", "#8da399", "#b87a6b"];
  [-15, -8, 8, 15].forEach((bx, i) => {
    const h = 8.5 + (i % 2) * 3.0;
    const wm = lam(`tsky_${i}`, () => ({ map: facadeHD(`tsky_${i}`, 5.5, h, { wall: skyWalls[i], shutter: "#4d5666", door: false }) }));
    const rm = lam(`tskyR_${i}`, () => ({ map: rep(roofHD("#4d5666"), 2, 2) }));
    batch.add(boxGeo(V(bx - 2.8, 0, -23), V(bx + 2.8, h, -18)), wm);
    batch.add(boxGeo(V(bx - 3.0, h, -23.2), V(bx + 3.0, h + 0.35, -17.8)), rm);
  });

  // ==========================================================
  // SET 2: DEEP SPACE CORRIDOR (x = 60) — clean dark-navy backdrop
  // ==========================================================
  batch.add(boxGeo(V(40, -10, -24), V(80, -9.5, 24)), lam("tspaceFloor", () => ({ color: "#151c2e" })));

  // ==========================================================
  // SET 3: TIME DILATION STAGE (x = 120) — clean glowing grid deck
  // ==========================================================
  batch.add(boxGeo(V(106, -0.4, -14), V(134, 0, 14)), lam("tclocksDeck", () => ({ color: "#28344a" })));
  batch.add(boxGeo(V(108, 0, -8), V(132, 0.08, -7.85)), emissiveMat("#48e5ff", 1.5));
  batch.add(boxGeo(V(108, 0, 6), V(132, 0.08, 6.15)), emissiveMat("#48e5ff", 1.5));

  const staticGroup = batch.build(true, true);

  // ==========================================================
  // DYNAMIC PROPS
  // ==========================================================
  const padRocket = makeRocket(1.0);
  padRocket.position.set(0, 0.45, -6.5);

  const spaceRocket = makeRocket(0.75);
  spaceRocket.position.set(60, 3.6, 0);
  spaceRocket.rotation.z = -Math.PI / 2.2;

  // Glowing light-speed star streaks in Shot 4
  const starStreaks: THREE.Mesh[] = [];
  const streakMat = emissiveMat("#80f0ff", 1.8);
  const streakGold = emissiveMat("#ffe07d", 1.6);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(3.2 + (i % 3) * 1.4, 0.09, 0.09), i % 3 === 0 ? streakGold : streakMat);
    m.position.set(50 + (i * 2.1) % 22, 0.5 + (i * 1.3) % 7.5, -5.5 + (i % 5) * 2.2);
    starStreaks.push(m);
  }

  // Luminous stylized Earth globe in space (Shot 4)
  const makeEarth = (r: number) => {
    const g = new THREE.Group();
    const ocean = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 24), lam("tearthBlue", () => ({ color: "#2e82d6" })));
    const land1 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.62, 1), lam("tearthGreen", () => ({ color: "#5cb85c" })));
    land1.position.set(r * 0.48, r * 0.2, r * 0.32);
    const land2 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.52, 1), lam("tearthGreen", () => ({ color: "#5cb85c" })));
    land2.position.set(-r * 0.45, -r * 0.25, r * 0.42);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(r * 1.18, 0.045, 8, 36), emissiveMat("#6ce8ff", 1.4));
    g.add(ocean, land1, land2, halo);
    return g;
  };
  const spaceEarth = makeEarth(2.1);
  spaceEarth.position.set(65.5, 4.6, -5.5);

  // Miniature Earth (right) & miniature Rocket (left) on Time Dilation stage (Shot 9, x = 120)
  const miniEarth = makeEarth(0.95);
  miniEarth.position.set(121.4, 1.5, 0.0);
  const miniRocket = makeRocket(0.32);
  miniRocket.position.set(118.6, 1.1, 0.0);
  miniRocket.rotation.z = -0.32;

  return {
    staticGroup,
    props: { padRocket, spaceRocket, starStreaks, spaceEarth, miniEarth, miniRocket },
  };
}
