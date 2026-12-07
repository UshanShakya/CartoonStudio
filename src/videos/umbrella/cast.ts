// 2D bean-head cast for "The Soldier Who Fought WWII With an Umbrella":
// - Major Digby Tatham-Warter (khaki paratrooper tunic, maroon beret-cap, moustache, crisp 2D black umbrella!)
// - British Paratroopers, Chaplain (black coat + white collar), Puzzled Guards
// - Crisp 2D hero cards: Parachutes, Clipboard, Vintage Bicycle, Mortar Puffs, Burst/Stars!
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxBurst, fxStars, Outfit, Expr, SKIN, SKINS, INK } from "./toon";
import { LIGHTS, LightPreset } from "./lights";
import { NOINK } from "./ink";
import { cardShade, CARD_K } from "./cardshade";
import { idleMotion } from "../../components/HeroProps";
import { FPS, ShotDef, smooth, clamp01, V3 } from "./story";

export const DIGBY: Outfit = {
  jacket: "#7d724c", pants: "#635b3d", boots: "#2d2420", hat: "cap", cap: "#8c2633", // iconic maroon beret!
  buttons: "#d9c27a", moustache: "#4a3322", skin: SKIN, head: 2,
};
export const PARA = (v = 0): Outfit => ({
  jacket: "#746b48", pants: "#595238", boots: "#2d2420", hat: "cap", cap: "#8c2633",
  skin: SKINS[v % 4], head: 3 + v,
});
export const CHAPLAIN: Outfit = {
  jacket: "#2c2f38", pants: "#252830", boots: "#201b1a", hat: "hair", hair: "#6b5a4b",
  buttons: "#ffffff", skin: "#f5c9a0", head: 4,
};
export const GUARD = (v = 0): Outfit => ({
  jacket: "#5b656e", pants: "#464f57", boots: "#201d1c", hat: "cap", cap: "#464f57",
  skin: SKINS[(v + 1) % 4], head: 5 + v,
});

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
  const period = 44 + (seed % 25);
  const phase = (f + seed * 17) % period;
  return phase < 2 ? 1 : phase < 4 ? 0.5 : 0;
};

/** Crisp 2D black gentleman's umbrella held open overhead in Digby's hand! */
const drawOpenUmbrella = (p: Pen) => {
  p.stroke([[442, 600], [442, 130]], 12, "#3a2820");
  p.arc(426, 600, 16, 16, 0, 180, 12, "#6e472b");
  // Black canopy dome
  p.ell(442, 175, 145, 78, "#201e26", 11, 180, 360);
  p.stroke([[297, 175], [587, 175]], 10, INK);
};

/** Crisp 2D closed umbrella held forward like a lance (Armored car poke!) */
const drawLanceUmbrella = (p: Pen) => {
  p.stroke([[390, 560], [590, 490]], 14, "#201e26");
  p.poly([[450, 536], [582, 488], [462, 558]], "#25232e", 9);
  p.arc(378, 565, 16, 16, 90, 270, 11, "#6e472b");
};

/** Crisp 2D clipboard held in Digby's hand (Shot 7 analogy!) */
const drawClipboard = (p: Pen) => {
  p.poly([[410, 520], [500, 520], [500, 638], [410, 638]], "#a87246", 9);
  p.poly([[422, 538], [488, 538], [488, 624], [422, 624]], "#f7f3ea", 6);
  p.poly([[438, 512], [472, 512], [472, 536], [438, 536]], "#7a8490", 6);
};

/** Crisp 2D vintage bicycle drawn around Digby's legs (Shot 8!) */
const drawBike = (p: Pen) => {
  p.ell(190, 885, 82, 82, null, 13);
  p.ell(430, 885, 82, 82, null, 13);
  p.stroke([[190, 885], [300, 770], [430, 885], [310, 885], [190, 885]], 11, "#3b5e8a");
  p.stroke([[430, 885], [395, 720], [440, 710]], 11, INK);
};

/** Crisp 2D parachute card (256x256) */
const drawParachute = (p: Pen) => {
  p.ell(128, 92, 92, 64, "#ede5d2", 10, 180, 360);
  p.stroke([[42, 92], [128, 200]], 6, INK);
  p.stroke([[214, 92], [128, 200]], 6, INK);
  p.stroke([[128, 92], [128, 200]], 6, INK);
  p.ell(128, 214, 18, 22, "#7d724c", 8);
};

export function stageUmbrellaCast(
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
  const t = f / FPS;

  const placeChar = (
    id: string, outfit: Outfit, pos: V3, scale: number, expr: Expr,
    opts: { side?: boolean; face?: 1 | -1; look?: number; phase?: number; wave?: number; prop?: "open" | "lance" | "clip" | "bike"; seed?: number; groundY?: number } = {}
  ) => {
    const a = getA();
    const seed = opts.seed ?? 1;
    const blink = blinkAt(f, seed);
    const side = opts.side ?? false;
    const face = opts.face ?? 1;
    const look = opts.look ?? 0;
    const phase = opts.phase ?? 0;
    const wave = opts.wave ?? 0;
    const idle = side ? { bobY: 0, headTilt: 0, scaleY: 1 } : idleMotion(t, seed);
    const htKey = Math.round(idle.headTilt);

    const key = `${id}|${side ? "S" : "F"}|${expr}|${blink}|${Math.round(look * 4)}|${Math.round(phase * 12)}|${wave}|${htKey}|${opts.prop || ""}|${sunRight >= 0 ? "R" : "L"}`;
    const sz = 420;
    a.r = pool.req(key, sz, Math.round(sz * (1000 / 600)), sz / 600, (p) => {
      if (side) bodySide(p, outfit, { mode: "march", expr, blink, phase, light: lightAng, seed });
      else bodyFront(p, outfit, { mode: "stand", expr, blink, look, wave, headTilt: idle.headTilt, light: lightAng, phase, seed });
      if (opts.prop === "open") drawOpenUmbrella(p);
      else if (opts.prop === "lance") drawLanceUmbrella(p);
      else if (opts.prop === "clip") drawClipboard(p);
      else if (opts.prop === "bike") drawBike(p);
    });
    a.mesh.visible = true;
    a.mesh.position.set(pos[0], pos[1] + idle.bobY, pos[2]);
    a.mesh.scale.set(scale * (side ? face : 1), scale * idle.scaleY, scale);
    a.mesh.rotation.set(0, Math.atan2(cam.position.x - pos[0], cam.position.z - pos[2]), 0);
    a.mesh.castShadow = lp.actorShadow;

    const b = getF();
    b.use(true);
    b.r = pool.req(golden ? "ucG" : "ucD", 128, 128, 1, (p) => {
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

  const placeCard = (key: string, pos: V3, scale: number, draw: (p: Pen) => void) => {
    const fx = getF();
    fx.use(false);
    fx.r = pool.req(key, 256, 256, 1, draw);
    fx.mesh.visible = true;
    fx.mesh.position.set(pos[0], pos[1], pos[2]);
    fx.mesh.scale.setScalar(scale);
    fx.mesh.lookAt(cam.position);
  };

  if (shot.scene === "arnhem") {
    if (shot.id === 1) {
      placeChar("digby", DIGBY, [-0.95, 0.22, 1.8], 1.04, "grin", { prop: "open", look: 0.3, seed: 11, groundY: 0.22 });
    } else if (shot.id === 2) {
      // Parachutes descending gently over Arnhem!
      const drop = smooth(188, 332, f);
      const pts: Array<[number, number, number]> = [[-3.5, 9.5, -2.5], [0.2, 10.6, -3.5], [3.6, 8.8, -2.0]];
      pts.forEach(([px, py, pz], i) => {
        placeCard("chute", [px + Math.sin(t * 2 + i) * 0.4, py - drop * 4.2, pz], 2.0, drawParachute);
      });
    } else if (shot.id === 3) {
      const hasUmb = f >= 498;
      placeChar("digby", DIGBY, [-0.85, 0.22, 1.5], 1.02, hasUmb ? "grin" : "dazed", {
        prop: hasUmb ? "open" : undefined, look: 0.4, seed: 11, groundY: 0.22,
      });
      placeChar("para1", PARA(0), [0.9, 0.22, 1.5], 1.0, hasUmb ? "shock" : "stern", { look: -0.5, seed: 22, groundY: 0.22 });
      if (f >= 498 && f < 520) placeCard(`pop_${f}`, [-0.4, 2.5, 1.8], 1.7, (p) => fxStars(p, (f - 498) / 22));
    } else if (shot.id === 4) {
      // Digby charges toward armored car and pokes its viewing slit at f855!
      const charge = smooth(765, 855, f);
      const dx = -1.6 + charge * 1.15;
      placeChar("digby", DIGBY, [dx, 0.22, 1.0], 1.02, f >= 855 ? "grin" : "stern", {
        prop: "lance", look: 0.6, seed: 11, groundY: 0.22,
      });
      if (f >= 853 && f < 885) {
        placeCard(`poke_${f}`, [0.45, 1.45, 0.6], 2.2, (p) => fxBurst(p, (f - 853) / 32));
      }
      if (f >= 875) {
        placeCard(`car_stars_${Math.floor(f / 4)}`, [1.5, 2.75, 0.2], 1.5, (p) => fxStars(p, ((f - 875) % 24) / 24));
      }
    } else if (shot.id === 5) {
      // Digby strolling calmly with open umbrella to pinned-down chaplain
      const walkU = smooth(955, 1080, f);
      const dx = -2.2 + walkU * 1.4;
      placeChar("digby", DIGBY, [dx, 0.22, 1.4], 1.02, "smile", { prop: "open", look: 0.5, seed: 11, groundY: 0.22 });
      placeChar("chaplain", CHAPLAIN, [1.1, 0.22, 1.2], 0.96, f > 1090 ? "relief" : "nervous", { look: -0.5, seed: 33, groundY: 0.22 });
      if (f >= 1018 && f < 1045) {
        placeCard(`mort_${f}`, [-1.2, 2.8, -2.5], 2.8, (p) => fxBurst(p, (f - 1018) / 27));
      }
    } else if (shot.id === 7) {
      // Clipboard & smile analogy
      const stroll = smooth(1415, 1595, f);
      placeChar("digby", DIGBY, [-1.4 + stroll * 2.2, 0.22, 1.8], 1.02, "grin", { prop: "clip", look: 0.2, seed: 11, groundY: 0.22 });
      placeChar("g1", GUARD(0), [-1.0, 0.22, 0.6], 0.98, "dazed", { look: 0.5, seed: 41, groundY: 0.22 });
      placeChar("g2", GUARD(1), [1.1, 0.22, 0.6], 0.98, "nervous", { look: -0.4, seed: 42, groundY: 0.22 });
    } else if (shot.id === 9) {
      // Hero finale close-up!
      placeChar("digby", DIGBY, [0.0, 0.22, 1.5], 1.06, "laugh", { prop: "open", look: 0, seed: 11, groundY: 0.22 });
    }
  } else if (shot.scene === "hospital") {
    // Shot 6: Digby visible inside unlocked ground-floor hospital window!
    const open = f >= 1347;
    placeChar("digby_win", DIGBY, [50.0, 0.95, -2.1], 0.96, open ? "grin" : "nervous", { wave: open ? 1 : 0, seed: 11, groundY: 0.95 });
    if (f >= 1347 && f < 1375) {
      placeCard(`win_${f}`, [50.0, 2.6, -1.6], 2.0, (p) => fxStars(p, (f - 1347) / 28));
    }
  } else if (shot.scene === "river") {
    // Shot 8: Digby on vintage bicycle leading rescued paratroopers to safety!
    const ride = smooth(1602, 1800, f);
    const bx = 97.5 + ride * 4.5;
    placeChar("digby_bike", DIGBY, [bx, 0.14, 1.4], 1.04, "grin", { prop: "bike", look: 0.3, seed: 11, groundY: 0.14 });
    placeChar("resc1", PARA(0), [bx - 1.5, 0.14, 0.8], 0.98, "relief", { side: true, face: 1, phase: (t * 2.1) % 1, seed: 22, groundY: 0.14 });
    placeChar("resc2", PARA(1), [bx - 2.6, 0.14, 1.1], 0.96, "smile", { side: true, face: 1, phase: (t * 2.1 + 0.4) % 1, seed: 25, groundY: 0.14 });
  }

  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;

  pool.flush();
  for (let i = 0; i < ai; i++) actors[i].bind();
  for (let i = 0; i < fi; i++) fxs[i].bind();
}
