// Our 2D bean-head cartoon cast (Gary, Gold-Suit Billionaires, Scientists, Nick Bostrom, Townsfolk)
// + 2D effect cards (burst, stars, rings, contact shadows), rendered on NOINK yaw-only billboards via cardShade().
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, townsfolk, fxBurst, fxStars, fxRing, fxContact, fxShadow,
  Outfit, Expr, SKIN, SKINS,
} from "./toon";
import { LIGHTS, LightPreset } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";
import { FPS, ShotDef, smooth, clamp01, V3 } from "./story";

// ---------------- custom outfits ----------------
export const GARY: Outfit = {
  jacket: "#3c6eb5", pants: "#384152", boots: "#3c2f2a", hat: "hair", hair: "#4a3324", skin: SKIN, head: 1,
};
export const BILLIONAIRE: Outfit = {
  jacket: "#e6b432", pants: "#c99524", boots: "#241726", hat: "tophat", buttons: "#fff3b0",
  sash: "#b5333a", moustache: "#3b281c", skin: "#f5c9a0", build: "stout", head: 3,
};
export const BILLIONAIRE_2: Outfit = {
  jacket: "#2e3d59", pants: "#242e42", boots: "#241726", hat: "tophat", buttons: "#f2c64d",
  skin: "#ecd0b6", build: "stout", head: 5,
};
export const SCIENTIST = (v = 0): Outfit => ({
  jacket: "#f2efe9", pants: "#414b5c", boots: "#362b26", hat: "hair",
  hair: v % 2 ? "#6e6865" : "#3a2a20", skin: SKINS[v % 4], head: 2 + v,
});
export const BOSTROM: Outfit = {
  jacket: "#7d5e45", pants: "#3e3a38", boots: "#2b221e", hat: "hair", hair: "#6b5a4b", skin: SKIN, head: 4,
};

// ---------------- canvas pool ----------------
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
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(mode: "hard" | "soft" | "blob") {
    this.mesh.material = mode === "blob" ? this.blob : mode === "soft" ? this.soft : this.mat;
  }
  bind() {
    const t = this.r?.tex;
    if (t) { this.mat.map = t; this.soft.map = t; this.blob.map = t; }
  }
}

const blinkAt = (f: number, seed: number): number => {
  const period = 42 + (seed % 29);
  const phase = (f + seed * 17) % period;
  return phase < 2 ? 1 : phase < 4 ? 0.5 : 0;
};

/** Draw a little $9 coffee cup held in Gary's hand on top of bodyFront */
const drawCoffeeCup = (p: Pen, x = 445, y = 590) => {
  p.poly([[x - 24, y - 34], [x + 24, y - 34], [x + 18, y + 32], [x - 18, y + 32]], "#f4f1ea", 9);
  p.poly([[x - 28, y - 42], [x + 28, y - 42], [x + 26, y - 30], [x - 26, y - 30]], "#3d332d", 8);
  p.poly([[x - 21, y - 8], [x + 21, y - 8], [x + 19, y + 14], [x - 19, y + 14]], "#c77d48", 6);
};

export function stageCast(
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

  const getA = () => {
    if (ai >= actors.length) actors.push(new Actor(parent));
    return actors[ai++];
  };
  const getF = () => {
    if (fi >= fxs.length) fxs.push(new Fx(parent));
    return fxs[fi++];
  };

  // Determine canvas light side from sun relative to camera
  const camFwd = new THREE.Vector3();
  cam.getWorldDirection(camFwd);
  const camRight = new THREE.Vector3().crossVectors(camFwd, new THREE.Vector3(0, 1, 0)).normalize();
  const sunRight = sunDir.dot(camRight);
  const lightAng = sunRight >= 0 ? -Math.PI * 0.25 : -Math.PI * 0.75;

  const placeChar = (
    id: string,
    outfit: Outfit,
    pos: V3,
    scale: number,
    expr: Expr,
    opts: { side?: boolean; face?: 1 | -1; look?: number; phase?: number; coffee?: boolean; arms?: "down" | "up" | "out" | "hips" | "wave" | "reach" | "hold"; seed?: number; groundY?: number } = {}
  ) => {
    const a = getA();
    const seed = opts.seed ?? (outfit.head ?? 1);
    const blink = blinkAt(f, seed);
    const side = opts.side ?? false;
    const face = opts.face ?? 1;
    const look = opts.look ?? 0;
    const phase = opts.phase ?? 0;
    const arms = opts.arms ?? "down";
    const key = `${id}|${side ? "S" : "F"}|${expr}|${blink}|${face}|${Math.round(look * 4)}|${Math.round(phase * 12)}|${arms}|${opts.coffee ? "c" : ""}|${sunRight >= 0 ? "R" : "L"}`;
    const sz = scale > 1.8 ? 512 : 384;
    const wave = arms === "wave" || arms === "up" ? 1 : arms === "out" || arms === "reach" ? 0.5 : 0;
    a.r = pool.req(key, sz, Math.round(sz * (1000 / 600)), sz / 600, (p) => {
      if (side) {
        bodySide(p, outfit, { mode: "march", expr, blink, phase, light: lightAng, seed });
      } else {
        bodyFront(p, outfit, { mode: "stand", expr, blink, look, wave, light: lightAng, phase, seed });
        if (opts.coffee) drawCoffeeCup(p);
      }
    });
    a.mesh.visible = true;
    a.mesh.position.set(pos[0], pos[1], pos[2]);
    a.mesh.scale.set(scale * (side ? face : 1), scale, scale);
    const dx = cam.position.x - pos[0], dz = cam.position.z - pos[2];
    a.mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    a.mesh.castShadow = lp.actorShadow;

    // Soft elliptical contact shadow on ground (transparent radial gradient -> zero square artifacts)
    const b = getF();
    b.use("soft");
    b.r = pool.req(golden ? "contactG" : "contactD", 128, 128, 1, (p) => {
      const g = p.g;
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 58);
      gr.addColorStop(0, golden ? "rgba(38, 30, 62, 0.52)" : "rgba(36, 32, 42, 0.44)");
      gr.addColorStop(0.65, golden ? "rgba(38, 30, 62, 0.22)" : "rgba(36, 32, 42, 0.18)");
      gr.addColorStop(1, "rgba(36, 32, 42, 0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
    });
    b.mesh.visible = true;
    const gy = opts.groundY ?? pos[1];
    b.mesh.position.set(pos[0], gy + 0.025, pos[2]);
    b.mesh.rotation.set(-Math.PI / 2, 0, 0);
    b.mesh.scale.set(1.15 * scale, 0.65 * scale, 1);
  };

  const placeFx = (kind: "burst" | "stars" | "ring", pos: V3, scale: number, seed = 1, prog = 0.5) => {
    const fx = getF();
    fx.use("hard");
    const pk = Math.round(clamp01(prog) * 10);
    fx.r = pool.req(`fx_${kind}_${seed}_${pk}`, 256, 256, 256 / 256, (p) => {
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

  // ==========================================================
  // STAGE CAST PER SHOT / SCENE
  // ==========================================================
  if (shot.scene === "town") {
    // Gary's expression & pose per shot
    let gExpr: Expr = "neutral";
    let gArms: "down" | "up" | "out" | "hips" | "wave" | "reach" | "hold" = "down";
    let gLook = 0;
    let gCoffee = true;

    if (shot.id === 1) { gExpr = "neutral"; gLook = 0.2; }
    else if (shot.id === 2) { gExpr = f >= 208 ? "shock" : "neutral"; gArms = f >= 208 ? "up" : "down"; gLook = f >= 208 ? 0.8 : 0.4; }
    else if (shot.id === 4) { gExpr = f >= 415 ? "nervous" : "stern"; gLook = Math.sin(t * 2.5) * 0.7; }
    else if (shot.id === 5) { gExpr = f >= 515 ? "shock" : "nervous"; gLook = 0.9; }
    else if (shot.id === 6) { gExpr = f >= 630 ? "shock" : "stern"; gLook = f >= 626 ? 0.9 : -0.6; gArms = f >= 630 ? "out" : "down"; }
    else if (shot.id === 8) { gExpr = f >= 900 ? "shock" : "nervous"; gArms = f >= 900 ? "up" : "down"; gCoffee = false; }
    else if (shot.id === 9) { gExpr = f < 1074 ? "relief" : "stern"; gLook = 0; gCoffee = false; }
    else if (shot.id === 12) { gExpr = f >= 1915 ? "dazed" : "neutral"; gLook = f >= 1915 ? 0.4 : 0; }

    placeChar("gary", GARY, [-2.2, 0.22, 2.0], 1.0, gExpr, { look: gLook, coffee: gCoffee, arms: gArms, seed: 11, groundY: 0.22 });

    // Gold-Suit Billionaire on street (Shots 1, 3, 12)
    if (shot.id === 1 || shot.id === 3 || shot.id === 12) {
      const bx = shot.id === 12 ? 3.2 : 10.2;
      const bz = shot.id === 12 ? 0.6 : -1.8;
      const bExpr: Expr = shot.id === 3 ? (f > 295 ? "laugh" : "grin") : "grin";
      const bArms = shot.id === 3 ? "wave" : "hips";
      placeChar("billionaire", BILLIONAIRE, [bx, 0.22, bz], 1.08, bExpr, { arms: bArms, look: -0.3, seed: 23, groundY: 0.22 });
    }

    // Walking background NPC townsfolk (gives the town life!)
    for (let i = 0; i < 4; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      const x = -12 + ((t * 1.15 * dir + i * 6.8 + 40) % 28);
      const z = i % 2 === 0 ? -3.4 : 5.2;
      if (Math.abs(x - (-2.2)) > 2.2) {
        placeChar(`npc_${i}`, townsfolk(i), [x, 0.22, z], 0.94, "neutral", {
          side: true, face: dir as 1 | -1, phase: (t * 2.1 + i * 0.37) % 1, seed: 40 + i, groundY: 0.22,
        });
      }
    }

    // Impact FX cards!
    if (shot.id === 2 && f >= 209 && f < 224) {
      const k = 1 - (f - 209) / 15;
      placeFx("burst", [0.4, 1.7, 0.8], 2.4 * (0.6 + k * 0.7), 2);
      placeFx("stars", [0.4, 2.5, 0.8], 1.6, 3);
    }
    if (shot.id === 5 && f >= 514 && f < 532) {
      placeFx("burst", [2.1, 2.3, -1.0], 2.5, 5);
      placeFx("ring", [2.1, 2.3, -1.0], 2.8 * smooth(514, 532, f), 6);
    }
    if (shot.id === 6 && f >= 630 && f < 646) {
      placeFx("stars", [0.3, 2.1, 1.2], 1.5, 7);
    }
    if (shot.id === 12 && f >= 1914 && f < 1945) {
      placeFx("burst", [2.8, 2.1, -1.2], 3.4, 9);
      placeFx("stars", [2.8, 3.8, -1.2], 2.2, 10);
    }
  } else if (shot.scene === "plaza") {
    // 2016 Silicon Valley Tech Plaza (x = 40)
    placeChar("sv_bill1", BILLIONAIRE, [36.8, 0.25, 0.8], 1.08, "grin", { look: 0.6, arms: "reach", seed: 23, groundY: 0.25 });
    placeChar("sv_bill2", BILLIONAIRE_2, [38.2, 0.25, 1.5], 1.04, "smile", { look: 0.4, arms: "hips", seed: 29, groundY: 0.25 });
    placeChar("sci_1", SCIENTIST(0), [41.8, 0.25, 0.6], 1.0, f > 800 ? "shock" : "stern", { look: -0.6, arms: "out", seed: 31, groundY: 0.25 });
    placeChar("sci_2", SCIENTIST(1), [43.2, 0.25, 1.2], 0.98, "nervous", { look: -0.4, arms: "down", seed: 37, groundY: 0.25 });
  } else if (shot.scene === "table") {
    // Nick Bostrom & Giant Billionaire looming over the City-Builder Tabletop (x = 80)
    placeChar("bostrom", BOSTROM, [73.5, 0.0, 2.8], 1.35, "smile", { look: 0.5, arms: "out", seed: 51, groundY: 0 });
    placeChar("giant_rich", BILLIONAIRE, [80.4, 0.9, -6.4], 3.3, f > 1340 ? "laugh" : "grin", { look: 0, arms: "wave", seed: 23, groundY: 0.9 });
    // Tiny miniature NPCs popping onto the tabletop map!
    const pop = clamp01((f - 1295) / 25);
    if (pop > 0.05) {
      const miniCoords: V3[] = [[78.5, 1.5, 0.5], [79.8, 1.5, 1.1], [81.2, 1.5, 0.2], [77.6, 1.5, 1.8]];
      miniCoords.forEach((mc, i) => {
        const s = 0.42 * smooth(0, 1, clamp01((f - (1295 + i * 7)) / 10));
        if (s > 0.02) placeChar(`mini_${i}`, i === 0 ? GARY : townsfolk(i), mc, s, "nervous", { seed: 60 + i, groundY: 1.5 });
      });
    }
  } else if (shot.scene === "server") {
    // Planet-Sized Supercomputer (x = 120): giant trillionaires running the server
    placeChar("tril_1", BILLIONAIRE, [117.2, 0.0, 2.2], 1.55, "laugh", { look: 0.3, arms: "wave", seed: 23, groundY: 0 });
    placeChar("tril_2", BILLIONAIRE_2, [122.8, 0.0, 2.0], 1.5, "grin", { look: -0.3, arms: "hips", seed: 29, groundY: 0 });
  }

  // Hide unused pooled actors / fx
  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;

  pool.flush();
  for (let i = 0; i < ai; i++) actors[i].bind();
  for (let i = 0; i < fi; i++) fxs[i].bind();
}
