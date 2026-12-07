// 2D bean-head cast for "The Man Who Returned Younger Than His Twin":
// - Young Astronaut Twin (white/cyan space suit)
// - Young Earth Twin (warm casual blue-teal jacket, identical face)
// - 75-Year-Old Twin (silver hair, silver moustache/glasses, warm cardigan + crisp 2D walking cane!)
// - Crisp 2D Canvas Hero Prop Cards: Birthday Cake (Shot 2), Slow/Fast Relativity Clocks (Shot 9)!
import * as THREE from "three";
import { Pen, bodyFront, bodySide, fxBurst, fxStars, Outfit, Expr, SKIN, INK } from "./toon";
import { LIGHTS, LightPreset } from "./lights";
import { NOINK } from "./ink";
import { cardShade, CARD_K } from "./cardshade";
import { idleMotion } from "../../components/HeroProps";
import { FPS, ShotDef, smooth, clamp01, V3 } from "./story";

export const TWIN_ASTRO: Outfit = {
  jacket: "#f2f4f8", pants: "#dce3ed", boots: "#343b48", hat: "hair", hair: "#4a3324",
  sash: "#3ba8d9", buttons: "#f0b93c", skin: SKIN, head: 1,
};
export const TWIN_YOUNG: Outfit = {
  jacket: "#3c6eb5", pants: "#384152", boots: "#3d2c24", hat: "hair", hair: "#4a3324",
  skin: SKIN, head: 1,
};
export const TWIN_OLD: Outfit = {
  jacket: "#8c6b54", pants: "#4a4846", boots: "#2d2420", hat: "hair", hair: "#d8dce3",
  moustache: "#d8dce3", skin: "#f0cfa8", head: 1,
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
  const period = 46 + (seed % 25);
  const phase = (f + seed * 17) % period;
  return phase < 2 ? 1 : phase < 4 ? 0.5 : 0;
};

/** Draw a crisp wooden walking cane in the elderly twin's hand */
const drawCane = (p: Pen) => {
  p.stroke([[442, 610], [452, 968]], 16, "#6e472b");
  p.arc(426, 610, 18, 18, 180, 360, 15, "#6e472b");
};

/** Crisp 2D cartoon birthday cake card (256x256) */
const drawCakeCard = (p: Pen) => {
  p.poly([[44, 150], [212, 150], [204, 224], [52, 224]], "#f7c8a8", 10);
  p.poly([[44, 146], [212, 146], [212, 174], [44, 174]], "#ff7aa2", 9);
  // Candles "2" and "5" style glowing candles
  for (const cx of [92, 128, 164]) {
    p.poly([[cx - 8, 92], [cx + 8, 92], [cx + 8, 146], [cx - 8, 146]], "#5cd6ff", 7);
    p.ell(cx, 74, 10, 16, "#ffe04d", 6);
  }
};

/** Crisp 2D cartoon relativity clock card (256x256) with animated hands! */
const drawClockCard = (p: Pen, angleRad: number, rimCol: string) => {
  p.ell(128, 128, 106, 106, rimCol, 12);
  p.ell(128, 128, 86, 86, "#fbf8f0", 8);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.stroke(
      [[128 + Math.cos(a) * 66, 128 + Math.sin(a) * 66], [128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78]],
      6,
      INK
    );
  }
  // Minute hand (fast) & Hour hand
  p.stroke([[128, 128], [128 + Math.sin(angleRad) * 62, 128 - Math.cos(angleRad) * 62]], 9, "#d6493c");
  p.stroke([[128, 128], [128 + Math.sin(angleRad * 0.12) * 42, 128 - Math.cos(angleRad * 0.12) * 42]], 11, INK);
  p.dot(128, 128, 10, INK);
};

export function stageTwinCast(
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
    opts: { side?: boolean; face?: 1 | -1; look?: number; phase?: number; wave?: number; cane?: boolean; seed?: number; groundY?: number } = {}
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

    const key = `${id}|${side ? "S" : "F"}|${expr}|${blink}|${Math.round(look * 4)}|${Math.round(phase * 12)}|${wave}|${htKey}|${opts.cane ? "C" : ""}|${sunRight >= 0 ? "R" : "L"}`;
    const sz = 420;
    a.r = pool.req(key, sz, Math.round(sz * (1000 / 600)), sz / 600, (p) => {
      if (side) bodySide(p, outfit, { mode: "march", expr, blink, phase, light: lightAng, seed });
      else {
        bodyFront(p, outfit, { mode: "stand", expr, blink, look, wave, headTilt: idle.headTilt, light: lightAng, phase, seed });
        if (opts.cane) drawCane(p);
      }
    });
    a.mesh.visible = true;
    a.mesh.position.set(pos[0], pos[1] + idle.bobY, pos[2]);
    a.mesh.scale.set(scale * (side ? face : 1), scale * idle.scaleY, scale);
    a.mesh.rotation.set(0, Math.atan2(cam.position.x - pos[0], cam.position.z - pos[2]), 0);
    a.mesh.castShadow = lp.actorShadow;

    // Clean soft contact shadow
    const b = getF();
    b.use(true);
    b.r = pool.req(golden ? "tcG" : "tcD", 128, 128, 1, (p) => {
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

  if (shot.scene === "pad") {
    if (shot.id === 1) {
      // Hook: young astronaut twin (left) vs 75yo silver-haired twin (right)
      placeChar("astro", TWIN_ASTRO, [-0.88, 0.22, 1.5], 1.0, "neutral", { look: 0.4, seed: 11, groundY: 0.22 });
      placeChar("old", TWIN_OLD, [0.88, 0.22, 1.5], 0.96, "smile", { look: -0.4, cane: true, seed: 22, groundY: 0.22 });
    } else if (shot.id === 2) {
      // 2050 25th birthday: both identical young twins + crisp 2D birthday cake card!
      placeChar("young1", TWIN_ASTRO, [-0.92, 0.22, 1.5], 1.0, "grin", { look: 0.3, wave: 0.7, seed: 11, groundY: 0.22 });
      placeChar("young2", TWIN_YOUNG, [0.92, 0.22, 1.5], 1.0, "laugh", { look: -0.3, wave: 0.7, seed: 15, groundY: 0.22 });
      placeCard("cake_2050", [0.0, 0.95, 2.3], 0.95, drawCakeCard);
    } else if (shot.id === 3) {
      // Launchpad goodbye -> astronaut boards before blastoff at f450
      if (f < 435) {
        placeChar("astro", TWIN_ASTRO, [-1.1, 0.22, 1.5], 1.0, "smile", { look: 0.5, wave: 1, seed: 11, groundY: 0.22 });
      }
      placeChar("young2", TWIN_YOUNG, [1.1, 0.22, 1.5], 1.0, f >= 445 ? "shock" : "smile", { look: -0.4, wave: 1, seed: 15, groundY: 0.22 });
      if (f >= 450 && f < 475) {
        placeCard(`blast_${f}`, [0, 1.5, -5.8], 3.4, (p) => fxBurst(p, (f - 450) / 25));
      }
    } else if (shot.id === 5) {
      // Astronaut returns, brother nowhere to be seen
      placeChar("astro", TWIN_ASTRO, [0.0, 0.22, 1.5], 1.02, f < 638 ? "smile" : "nervous", { look: Math.sin(t * 3.0) * 0.8, seed: 11, groundY: 0.22 });
    } else if (shot.id === 6) {
      // Elderly twin walks slowly toward astronaut
      const walkU = smooth(680, 790, f);
      const ox = 2.6 - walkU * 1.72;
      const walking = walkU < 0.98;
      placeChar("astro", TWIN_ASTRO, [-0.88, 0.22, 1.5], 1.0, f > 760 ? "nervous" : "neutral", { look: 0.6, seed: 11, groundY: 0.22 });
      placeChar("old", TWIN_OLD, [ox, 0.22, 1.5], 0.96, "smile_closed", {
        side: walking, face: -1, phase: (t * 1.4) % 1, cane: !walking, look: -0.5, seed: 22, groundY: 0.22,
      });
    } else if (shot.id === 7) {
      // "I've been waiting 50 years for you, idiot." -> Astronaut freezes!
      placeChar("astro", TWIN_ASTRO, [-0.88, 0.22, 1.5], 1.0, f >= 948 ? "shock" : "nervous", { look: 0.5, seed: 11, groundY: 0.22 });
      placeChar("old", TWIN_OLD, [0.88, 0.22, 1.5], 0.96, f >= 880 ? "laugh" : "grin", { look: -0.5, cane: true, seed: 22, groundY: 0.22 });
    } else if (shot.id === 8) {
      // Age 30 vs Age 75
      placeChar("astro", TWIN_ASTRO, [-0.88, 0.22, 1.5], 1.0, "dazed", { look: 0.5, seed: 11, groundY: 0.22 });
      placeChar("old", TWIN_OLD, [0.88, 0.22, 1.5], 0.96, "relief", { look: -0.5, cane: true, seed: 22, groundY: 0.22 });
    } else if (shot.id === 10) {
      // Emotional finale: both brothers smiling side-by-side under golden sky
      placeChar("astro", TWIN_ASTRO, [-0.85, 0.22, 1.5], 1.0, "smile", { look: 0.2, seed: 11, groundY: 0.22 });
      placeChar("old", TWIN_OLD, [0.85, 0.22, 1.5], 0.96, "smile_closed", { look: -0.2, cane: true, seed: 22, groundY: 0.22 });
    }
  } else if (shot.scene === "clocks") {
    // Shot 9: Two crisp 2D clocks — Left (Rocket) ticks 10x SLOWER, Right (Earth) spins 10x FASTER!
    const slowAng = t * 0.45;
    const fastAng = t * 4.5;
    const sKey = Math.round(slowAng * 12);
    const fKey = Math.round(fastAng * 8);
    placeCard(`clk_slow_${sKey}`, [118.6, 4.3, 0.0], 2.05, (p) => drawClockCard(p, slowAng, "#48d8ff"));
    placeCard(`clk_fast_${fKey}`, [121.4, 4.3, 0.0], 2.05, (p) => drawClockCard(p, fastAng, "#f5b938"));
    if (f > 1130 && f < 1165) {
      placeCard(`st_${f}`, [120.0, 5.4, 0.2], 1.8, (p) => fxStars(p, clamp01((f - 1130) / 35)));
    }
  }

  for (let i = ai; i < actors.length; i++) actors[i].mesh.visible = false;
  for (let i = fi; i < fxs.length; i++) fxs[i].mesh.visible = false;

  pool.flush();
  for (let i = 0; i < ai; i++) actors[i].bind();
  for (let i = 0; i < fi; i++) fxs[i].bind();
}
