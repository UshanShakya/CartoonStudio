// 2D bean-head cast for "Stupid Wish From a Genie":
// - Stickman Hero (casual red hoodie, blue jeans)
// - Genie (sky-blue skin, purple vest, gold turban + wispy genie tail!)
// - Airplane Passenger (deadpan, behind cabin window)
// - Astronaut (white spacesuit + gold-tinted space helmet visor)
// - Crisp 2D hero prop cards: Golden Teapot/Lamp, Money Stack, Crown, Lightbulb, Superhero Cape, Magic Burst/Stars
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxBurst, fxStars, Outfit, Expr, SKIN, SKINS, INK } from "./toon";
import { LIGHTS, LightPreset } from "./lights";
import { NOINK } from "./ink";
import { cardShade, CARD_K } from "./cardshade";
import { idleMotion, drawMoneyStack, drawCrown, drawLightbulb } from "../../components/HeroProps";
import { FPS, ShotDef, smooth, lerp, V3 } from "./story";

export const HERO: Outfit = {
  jacket: "#e05a47", pants: "#3a5374", boots: "#242226", hat: "hair", hair: "#2b211d",
  skin: SKIN, head: 2,
};

export const GENIE: Outfit = {
  jacket: "#6a35a6", pants: "#4fb8eb", boots: "#4fb8eb", hat: "cap", cap: "#f5c23b",
  buttons: "#ffd84d", moustache: "#221a30", skin: "#5cc8f7", head: 4,
};

export const PASSENGER: Outfit = {
  jacket: "#486888", pants: "#334254", boots: "#201e20", hat: "hair", hair: "#4a3525",
  skin: SKINS[1], head: 3,
};

export const ASTRONAUT: Outfit = {
  jacket: "#f2f4f8", pants: "#e4e8f0", boots: "#9aa4b4", hat: "none",
  buttons: "#e05a47", skin: SKIN, head: 5,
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
  const period = 44 + (seed % 25);
  const phase = (f + seed * 17) % period;
  return phase < 2 ? 1 : phase < 4 ? 0.5 : 0;
};

/** Golden magic teapot / lamp card (256x256) */
const drawTeapot = (p: Pen) => {
  // Base foot
  p.poly([[88, 204], [168, 204], [156, 182], [100, 182]], "#d99726", 9);
  // Bulbous body
  p.ell(128, 152, 62, 42, "#f5c23b", 10);
  // Lid + knob
  p.ell(128, 112, 34, 14, "#ffd95e", 9);
  p.ell(128, 92, 11, 11, "#f5c23b", 8);
  // Spout (left)
  p.poly([[70, 148], [32, 114], [44, 102], [82, 134]], "#f5c23b", 9);
  // Curved handle (right)
  p.arc(192, 148, 24, 28, -90, 90, 11, "#d99726");
};

/** Wispy genie tail painted over lower legs */
const drawGenieTail = (p: Pen) => {
  p.g.clearRect(0, 680, 600, 320);
  p.poly([[235, 670], [365, 670], [335, 815], [295, 925], [260, 815]], "#4fb8eb", 11);
  p.poly([[242, 650], [358, 650], [358, 690], [242, 690]], "#f5c23b", 9);
};

/** Crisp 2D billowing superhero cape behind Stickman */
const drawCape = (p: Pen) => {
  p.poly([[245, 485], [340, 485], [475, 745], [335, 770]], "#d93434", 10);
};

/** Crisp 2D space helmet bubble around Astronaut's head */
const drawSpaceHelmet = (p: Pen) => {
  p.ell(300, 290, 138, 132, null, 12);
  p.ell(300, 290, 116, 108, "rgba(110, 210, 255, 0.22)", 6);
};

export function stageGenieCast(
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
    opts: {
      side?: boolean; face?: 1 | -1; look?: number; phase?: number; wave?: number;
      overlay?: "tail" | "cape" | "helmet" | "bust"; seed?: number; groundY?: number; shadow?: boolean;
    } = {}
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

    const key = `${id}|${side ? "S" : "F"}|${expr}|${blink}|${Math.round(look * 4)}|${Math.round(phase * 12)}|${wave}|${htKey}|${opts.overlay || ""}|${sunRight >= 0 ? "R" : "L"}`;
    const sz = 420;
    a.r = pool.req(key, sz, Math.round(sz * (1000 / 600)), sz / 600, (p) => {
      if (opts.overlay === "cape") drawCape(p);
      if (side) bodySide(p, outfit, { mode: "march", expr, blink, phase, light: lightAng, seed });
      else bodyFront(p, outfit, { mode: "stand", expr, blink, look, wave, headTilt: idle.headTilt, light: lightAng, phase, seed });
      if (opts.overlay === "tail") drawGenieTail(p);
      else if (opts.overlay === "helmet") drawSpaceHelmet(p);
      else if (opts.overlay === "bust") p.g.clearRect(0, 680, 600, 320);
    });
    a.mesh.visible = true;
    a.mesh.position.set(pos[0], pos[1] + idle.bobY, pos[2]);
    a.mesh.scale.set(scale * (side ? face : 1), scale * idle.scaleY, scale);
    a.mesh.rotation.set(0, Math.atan2(cam.position.x - pos[0], cam.position.z - pos[2]), 0);
    a.mesh.castShadow = lp.actorShadow;

    if (opts.shadow !== false) {
      const b = getF();
      b.use(true);
      b.r = pool.req(golden ? "gcG" : "gcD", 128, 128, 1, (p) => {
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
    }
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

  if (shot.scene === "park") {
    // Golden Teapot/Lamp on the stone park path
    placeCard("teapot", [0.15, 0.48, 1.55], 0.85, drawTeapot);

    if (shot.id === 1) {
      // Stickman looking down at the teapot
      placeChar("hero", HERO, [-0.85, 0.08, 1.4], 1.0, "dazed", { look: 0.5, seed: 11, groundY: 0.08 });
    } else if (shot.id === 2) {
      // Genie pops out at f70!
      placeChar("hero", HERO, [-0.9, 0.08, 1.4], 1.0, f < 130 ? "shock" : "grin", { look: 0.5, seed: 11, groundY: 0.08 });
      const hoverY = 0.52 + Math.sin(t * 3.0) * 0.12;
      placeChar("genie", GENIE, [0.95, hoverY, 1.4], 1.06, f >= 190 && f < 215 ? "stern" : "grin", {
        overlay: "tail", look: -0.5, wave: f < 165 ? 1 : 0, seed: 22, groundY: 0.08,
      });
      if (f >= 70 && f < 98) {
        placeCard(`gpop_${f}`, [0.75, 1.6, 1.6], 2.2, (p) => fxStars(p, (f - 70) / 28));
      }
    } else if (shot.id === 3) {
      // Golden-hour wish negotiation!
      const heroExpr: Expr = f >= 318 ? "laugh" : "grin";
      placeChar("hero", HERO, [-0.9, 0.08, 1.4], 1.0, heroExpr, { look: 0.5, seed: 11, groundY: 0.08 });
      const hoverY = 0.55 + Math.sin(t * 3.0) * 0.12;
      placeChar("genie", GENIE, [0.95, hoverY, 1.4], 1.06, f >= 340 && f < 365 ? "dazed" : "smile", {
        overlay: "tail", look: -0.5, seed: 22, groundY: 0.08,
      });
      // Floating wish options!
      if (f >= 230 && f < 262) {
        placeCard("money", [0.85, 2.75, 1.5], 0.95, (p) => drawMoneyStack(p.g));
      } else if (f >= 262 && f < 288) {
        placeCard("crown", [0.85, 2.75, 1.5], 0.95, (p) => drawCrown(p.g));
      } else if (f >= 288 && f < 318) {
        placeCard("bulb", [0.85, 2.75, 1.5], 0.95, (p) => drawLightbulb(p.g));
      }
    }
  } else if (shot.scene === "sky") {
    if (shot.id === 4) {
      // Takeoff! Stickman rises from y=0.5 to y=10.5 while Genie watches/waves below!
      const rise = smooth(452, 668, f) * 9.5;
      const heroExpr: Expr = f >= 574 ? "laugh" : f >= 520 ? "grin" : "shock";
      const useCape = f >= 574;
      placeChar("hero_fly", HERO, [49.7, 0.4 + rise, 1.0], 1.02, heroExpr, {
        overlay: useCape ? "cape" : undefined, wave: useCape ? 1 : 0, look: 0, seed: 11, shadow: false,
      });
      // Genie stays near bottom until he's out of frame
      if (f < 560) {
        placeChar("genie_stay", GENIE, [51.0, 0.5 + Math.sin(t * 3) * 0.1, 1.0], 1.04, "grin", {
          overlay: "tail", look: -0.5, wave: 1, seed: 22, groundY: 0.08,
        });
      }
      if (f >= 452 && f < 480) {
        placeCard(`snap_${f}`, [50.4, 1.8, 1.2], 2.0, (p) => fxStars(p, (f - 452) / 28));
      }
    } else if (shot.id === 5) {
      // High golden sky: Stickman looks down nervously, Genie appears beside him -> "second wish" -> vanishes!
      const rise = smooth(672, 902, f) * 5.0;
      const heroExpr: Expr = f >= 790 ? "shock" : "nervous";
      placeChar("hero_hi", HERO, [49.3, 16.9 + rise, 1.0], 1.02, heroExpr, {
        overlay: "cape", look: 0.4, seed: 11, shadow: false,
      });
      if (f < 852) {
        placeChar("genie_hi", GENIE, [50.85, 17.0 + rise + Math.sin(t * 3.2) * 0.12, 1.0], 1.04, "grin", {
          overlay: "tail", look: -0.5, seed: 22, shadow: false,
        });
      }
      if (f >= 852 && f < 884) {
        placeCard(`poof_${f}`, [50.85, 17.9 + rise, 1.2], 2.3, (p) => fxBurst(p, (f - 852) / 32));
      }
    }
  } else if (shot.scene === "airplane") {
    // Shot 6: Passenger inside window + Stickman knocking outside!
    placeChar("passenger", PASSENGER, [100.4, 1.52, 1.24], 0.64, "dazed", { overlay: "bust", look: -0.4, seed: 33, shadow: false });
    const knockBounce = f >= 950 && f <= 985 ? Math.sin((f - 950) * 1.4) * 0.08 : 0;
    placeChar("hero_plane", HERO, [99.45 + knockBounce, 1.15 + Math.sin(t * 3.5) * 0.08, 1.65], 0.96, "shock", {
      overlay: "cape", look: 0.6, wave: 1, seed: 11, shadow: false,
    });
  } else if (shot.scene === "space") {
    // Shot 7: Outer space! Astronaut floating right, Stickman drifting left -> past into deep space!
    const driftAway = smooth(1275, 1372, f);
    const hx = lerp(149.1, 147.8, driftAway);
    const hy = lerp(1.15, 2.4, driftAway) + Math.sin(t * 2.2) * 0.12;
    const hScale = lerp(0.98, 0.44, driftAway);
    const heroExpr: Expr = f >= 1320 ? "shock" : f >= 1188 ? "dazed" : "nervous";

    placeChar("hero_space", HERO, [hx, hy, 1.0 - driftAway * 5.2], hScale, heroExpr, {
      overlay: "cape", look: 0.4, seed: 11, shadow: false,
    });

    const astroY = 1.2 + Math.cos(t * 1.8) * 0.12;
    const astroExpr: Expr = f >= 1245 ? "smile" : "dazed";
    placeChar("astronaut", ASTRONAUT, [150.95, astroY, 1.0], 1.02, astroExpr, {
      overlay: "helmet", look: -0.5, seed: 44, shadow: false,
    });
  }

  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;

  pool.flush();
  for (let i = 0; i < ai; i++) actors[i].bind();
  for (let i = 0; i < fi; i++) fxs[i].bind();
}
