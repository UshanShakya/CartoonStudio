// 2D bean-head cartoon cast for "What If Electricity Was Never Invented?":
// Sam (everyman), Knocker-Upper (alarm guy), Ice Worker, Steampunk Townsfolk, + 2D FX cards & soft contact shadows.
import * as THREE from "three";
import { Pen, bodyFront, bodySide, townsfolk, fxBurst, fxStars, fxRing, Outfit, Expr, SKIN, SKINS } from "./toon";
import { LIGHTS, LightPreset } from "./lights";
import { NOINK } from "./ink";
import { cardShade, CARD_K } from "./cardshade";
import { FPS, ShotDef, smooth, clamp01, V3 } from "./story";

export const SAM: Outfit = {
  jacket: "#3c7a6b", pants: "#3a404f", boots: "#3d2c24", hat: "hair", hair: "#4a3222", skin: SKIN, head: 2,
};
export const KNOCKER: Outfit = {
  jacket: "#8c4a3c", pants: "#383a44", boots: "#241726", hat: "tophat", moustache: "#3b281c", skin: "#f5c9a0", build: "stout", head: 4,
};
export const ICE_WORKER: Outfit = {
  jacket: "#4c6fa8", pants: "#3b4152", boots: "#2d2420", hat: "cap", cap: "#3a4d6b", skin: SKINS[2], build: "stout", head: 5,
};

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216;
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(BODY, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}

export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.soft.map = t; } }
}

const blinkAt = (f: number, seed: number): number => {
  const period = 44 + (seed % 27);
  const phase = (f + seed * 19) % period;
  return phase < 2 ? 1 : phase < 4 ? 0.5 : 0;
};

export function stageElecCast(
  shot: ShotDef,
  f: number,
  cam: THREE.PerspectiveCamera,
  sunDir: THREE.Vector3,
  pool: Pool,
  actors: Actor[],
  fxs: Fx[],
  parent: THREE.Object3D
) {
  const lp: LightPreset = LIGHTS[shot.light];
  const golden = shot.light === "golden";
  let ai = 0, fi = 0;

  const getA = () => (ai < actors.length ? actors[ai++] : (actors.push(new Actor(parent)), actors[ai++]));
  const getF = () => (fi < fxs.length ? fxs[fi++] : (fxs.push(new Fx(parent)), fxs[fi++]));

  const camFwd = new THREE.Vector3();
  cam.getWorldDirection(camFwd);
  const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();
  const sunRight = sunDir.dot(camRight);
  const lightAng = sunRight >= 0 ? -Math.PI * 0.25 : -Math.PI * 0.75;

  const placeChar = (
    id: string, outfit: Outfit, pos: V3, scale: number, expr: Expr,
    opts: { side?: boolean; face?: 1 | -1; look?: number; phase?: number; wave?: number; seed?: number; groundY?: number } = {}
  ) => {
    const a = getA();
    const seed = opts.seed ?? (outfit.head ?? 1);
    const blink = blinkAt(f, seed);
    const side = opts.side ?? false;
    const face = opts.face ?? 1;
    const look = opts.look ?? 0;
    const phase = opts.phase ?? 0;
    const wave = opts.wave ?? 0;
    const key = `${id}|${side ? "S" : "F"}|${expr}|${blink}|${Math.round(look * 4)}|${Math.round(phase * 12)}|${wave}|${sunRight >= 0 ? "R" : "L"}`;
    const sz = scale > 1.8 ? 512 : 384;
    a.r = pool.req(key, sz, Math.round(sz * (1000 / 600)), sz / 600, (p) => {
      if (side) bodySide(p, outfit, { mode: "march", expr, blink, phase, light: lightAng, seed });
      else bodyFront(p, outfit, { mode: "stand", expr, blink, look, wave, light: lightAng, phase, seed });
    });
    a.mesh.visible = true;
    a.mesh.position.set(pos[0], pos[1], pos[2]);
    a.mesh.scale.set(scale * (side ? face : 1), scale, scale);
    a.mesh.rotation.set(0, Math.atan2(cam.position.x - pos[0], cam.position.z - pos[2]), 0);
    a.mesh.castShadow = lp.actorShadow;

    // Clean soft contact shadow (zero square artifacts)
    const b = getF();
    b.use(true);
    b.r = pool.req(golden ? "ecG" : "ecD", 128, 128, 1, (p) => {
      const g = p.g;
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 58);
      gr.addColorStop(0, golden ? "rgba(38, 30, 62, 0.52)" : "rgba(36, 32, 42, 0.44)");
      gr.addColorStop(0.65, golden ? "rgba(38, 30, 62, 0.22)" : "rgba(36, 32, 42, 0.18)");
      gr.addColorStop(1, "rgba(36, 32, 42, 0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    b.mesh.visible = true;
    b.mesh.position.set(pos[0], (opts.groundY ?? pos[1]) + 0.025, pos[2]);
    b.mesh.rotation.set(-Math.PI / 2, 0, 0);
    b.mesh.scale.set(1.15 * scale, 0.65 * scale, 1);
  };

  const placeFx = (kind: "burst" | "stars" | "ring", pos: V3, scale: number, seed = 1, prog = 0.5) => {
    const fx = getF();
    fx.use(false);
    const pk = Math.round(clamp01(prog) * 10);
    fx.r = pool.req(`efx_${kind}_${seed}_${pk}`, 256, 256, 1, (p) => {
      if (kind === "burst") fxBurst(p, pk / 10);
      else if (kind === "stars") fxStars(p, pk / 10);
      else fxRing(p, pk / 10);
    });
    fx.mesh.visible = true;
    fx.mesh.position.set(pos[0], pos[1], pos[2]);
    fx.mesh.scale.setScalar(scale);
    fx.mesh.lookAt(cam.position);
  };

  const t = f / FPS;

  if (shot.scene === "town") {
    // Sam's pose & expression
    let sExpr: Expr = "neutral";
    let sWave = 0;
    let sLook = 0;
    if (shot.id === 1) { sExpr = "dazed"; sLook = 0.4; }
    else if (shot.id === 2) { sExpr = f >= 390 ? "shock" : "neutral"; sWave = f >= 390 ? 1 : 0; sLook = 0.6; }
    else if (shot.id === 3) { sExpr = "nervous"; sLook = 0.7; }
    else if (shot.id === 6) { sExpr = f >= 1005 ? "shock" : "nervous"; sWave = f >= 1005 ? 1 : 0; }
    else if (shot.id === 7) { sExpr = f < 1188 ? "relief" : "shock"; sLook = 0; }
    else if (shot.id === 10) { sExpr = "stern"; sWave = 0.5; sLook = 0.3; }

    if (shot.id === 1) {
      // Knocker-upper standing on sidewalk tapping window with his stick!
      placeChar("knocker", KNOCKER, [-1.4, 0.22, -2.6], 1.06, "grin", { wave: 1, look: -0.4, seed: 21, groundY: 0.22 });
    } else {
      placeChar("sam", SAM, [-2.2, 0.22, 2.0], 1.0, sExpr, { look: sLook, wave: sWave, seed: 12, groundY: 0.22 });
    }

    if (shot.id === 3) {
      const ix = 6.5 - smooth(470, 560, f) * 5.2;
      placeChar("ice_worker", ICE_WORKER, [ix + 1.8, 0.22, 1.0], 1.04, "pained", { side: true, face: -1, phase: (t * 2.2) % 1, seed: 33, groundY: 0.22 });
    }

    // Background townsfolk
    for (let i = 0; i < 3; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const x = -10 + ((t * 1.05 * dir + i * 7.2 + 36) % 24);
      const z = i % 2 === 0 ? -3.4 : 5.2;
      if (Math.abs(x - (-2.2)) > 2.2) {
        placeChar(`enpc_${i}`, townsfolk(i + 1), [x, 0.22, z], 0.94, "neutral", {
          side: true, face: dir as 1 | -1, phase: (t * 2.0 + i * 0.4) % 1, seed: 50 + i, groundY: 0.22,
        });
      }
    }

    // Impact FX cards
    if (shot.id === 1 && f >= 74 && f < 94) {
      placeFx("stars", [-2.9, 5.2, -5.6], 1.6, 1, (f - 74) / 20);
    }
    if (shot.id === 2 && f >= 388 && f < 410) {
      placeFx("burst", [0.2, 3.2, -1.6], 2.2, 2, (f - 388) / 22);
    }
    if (shot.id === 6 && f >= 1003 && f < 1035) {
      placeFx("burst", [3.2, 5.2, -5.2], 3.2, 3, (f - 1003) / 32);
      placeFx("ring", [3.2, 5.2, -5.2], 3.6 * smooth(1003, 1030, f), 4, (f - 1003) / 32);
    }
  } else if (shot.scene === "hills") {
    placeChar("sig1", KNOCKER, [50.0, 3.1, -0.5], 0.9, "stern", { wave: 1, seed: 25, groundY: 3.1 });
  } else if (shot.scene === "clockwork") {
    // Tiny townsfolk on the giant mechanical wristwatch dial
    placeChar("cw_sam", SAM, [109.2, 0.72, 0.5], 0.55, "dazed", { seed: 12, groundY: 0.72 });
    placeChar("cw_npc1", townsfolk(2), [111.4, 0.72, 0.8], 0.52, "neutral", { seed: 44, groundY: 0.72 });
  }

  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;

  pool.flush();
  for (let i = 0; i < ai; i++) actors[i].bind();
  for (let i = 0; i < fi; i++) fxs[i].bind();
}
