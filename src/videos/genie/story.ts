// Timeline, 7-shot plan, cameras, and DOF for "Stupid Wish From a Genie"
// 45.733 s @ 30 fps = 1372 frames, locked to words.json & lines.json.
export const FPS = 30;
export const TOTAL = 1372;

export type V3 = [number, number, number];
export type LightKey = "day" | "golden" | "space";
export type CamState = { pos: V3; look: V3; fov: number; roll?: number };
export type ShotDef = {
  id: number;
  a: number;
  b: number;
  light: LightKey;
  sunAz?: number;
  sunEl?: number;
  scene: "park" | "sky" | "airplane" | "space";
};

export const FLASH_AT = 70; // White magic flash when genie appears!

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0,    b: 70,   light: "day",    sunAz: 72,  sunEl: 48, scene: "park" },     // Hook: Stickman spots golden teapot in park
  { id: 2, a: 70,   b: 230,  light: "day",    sunAz: 78,  sunEl: 46, scene: "park" },     // Genie appears! "One wish / Budget cuts"
  { id: 3, a: 230,  b: 444,  light: "golden", sunAz: 14,  sunEl: 10, scene: "park" },     // Money/Immortality/Knowledge -> "I wanna fly / Uber"
  { id: 4, a: 444,  b: 672,  light: "day",    sunAz: 70,  sunEl: 48, scene: "sky" },      // Genie snaps -> floating up! "I'm freaking Superman!"
  { id: 5, a: 672,  b: 902,  light: "golden", sunAz: 12,  sunEl: 9,  scene: "sky" },      // Looks down -> "Second wish" -> Genie vanishes!
  { id: 6, a: 902,  b: 1076, light: "day",    sunAz: 68,  sunEl: 44, scene: "airplane" }, // Knocks on airplane window -> passenger closes shade!
  { id: 7, a: 1076, b: 1372, light: "space",  sunAz: 55,  sunEl: 28, scene: "space" },    // Outer space -> Astronaut -> "Should've taken the bus!"
];

export const XFADE: Array<{ f: number; dur: number; from: number; to: number }> = [
  { f: 226,  dur: 8, from: 2, to: 3 },
  { f: 440,  dur: 8, from: 3, to: 4 },
  { f: 668,  dur: 8, from: 4, to: 5 },
  { f: 898,  dur: 8, from: 5, to: 6 },
  { f: 1072, dur: 8, from: 6, to: 7 },
];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * (3 - 2 * t);
};
export const smoother = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function shotAt(f: number): ShotDef {
  for (const s of SHOTS) if (f >= s.a && f < s.b) return s;
  return SHOTS[SHOTS.length - 1];
}

export function layersAt(f: number): Array<{ id: number; alpha: number }> {
  for (const x of XFADE) {
    if (f >= x.f && f < x.f + x.dur) {
      return [{ id: x.from, alpha: 1 }, { id: x.to, alpha: smooth(x.f, x.f + x.dur, f) }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
}

const KICKS: Array<{ f: number; amp: number; roll: number }> = [
  { f: 72,  amp: 0.20, roll: 2.8 }, // genie pops out of teapot!
  { f: 452, amp: 0.24, roll: 3.4 }, // genie snaps fingers!
  { f: 790, amp: 0.22, roll: 3.2 }, // "WHAT?!"
  { f: 852, amp: 0.18, roll: 2.4 }, // genie poofs away!
  { f: 956, amp: 0.14, roll: 1.8 }, // window knock 1
  { f: 963, amp: 0.14, roll: -1.8 }, // window knock 2
  { f: 970, amp: 0.16, roll: 2.0 }, // window knock 3
];

function kickOffset(f: number): { dx: number; dy: number; roll: number } {
  let dx = 0, dy = 0, roll = 0;
  for (const k of KICKS) {
    const dt = f - k.f;
    if (dt >= 0 && dt < 7) {
      const decay = Math.pow(0.65, dt);
      const sign = dt % 2 === 0 ? 1 : -1;
      dx += sign * k.amp * decay;
      dy += (dt % 3 === 0 ? 1 : -1) * k.amp * 0.6 * decay;
      roll += sign * k.roll * decay;
    }
  }
  return { dx, dy, roll };
}

export function camAt(id: number, f: number): CamState {
  const s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
  const u = clamp01((f - s.a) / Math.max(1, s.b - s.a));
  const k = kickOffset(f);
  let c: CamState;

  switch (id) {
    case 1: {
      // Park: Stickman looking down at golden teapot
      c = {
        pos: lerp3([0.2, 2.2, 9.4], [0.0, 1.95, 7.8], u),
        look: [0.0, 1.25, 1.4],
        fov: lerp(40, 36, u),
        roll: lerp(-1.0, 0.8, u),
      };
      break;
    }
    case 2: {
      // Park: Genie hovering next to Stickman
      c = {
        pos: lerp3([0.0, 2.15, 8.8], [0.1, 2.05, 7.6], u),
        look: [0.1, 1.65, 1.4],
        fov: lerp(40, 36, u),
        roll: lerp(0.8, -0.8, u),
      };
      break;
    }
    case 3: {
      // Golden hour Park: Wish negotiation & "Bro, imagine never paying for an Uber again"
      c = {
        pos: lerp3([0.0, 2.1, 8.6], [0.0, 2.0, 7.8], u),
        look: [0.0, 1.65, 1.4],
        fov: lerp(40, 38, u),
        roll: lerp(-1.0, 1.2, u),
      };
      break;
    }
    case 4: {
      // Sky takeoff (x = 50): Stickman rising from y=1.5 to y=11, camera rises with him!
      const rise = smooth(452, 668, f) * 9.5;
      c = {
        pos: [50.0 + lerp(0.4, -0.4, u), 2.1 + rise, lerp(8.8, 7.4, u)],
        look: [50.0, 1.7 + rise, 1.0],
        fov: lerp(41, 37, u),
        roll: lerp(-1.5, 2.2, u),
      };
      break;
    }
    case 5: {
      // High golden sky (x = 50, y = 18..24): Looks down nervously, Genie says "second wish" & vanishes
      const rise = smooth(672, 902, f) * 5.0;
      c = {
        pos: [50.0 + lerp(-0.3, 0.2, u), 18.5 + rise, lerp(8.4, 7.1, u)],
        look: [50.0, 18.2 + rise, 1.0],
        fov: lerp(39, 34, u),
        roll: lerp(1.2, -1.8, u),
      };
      break;
    }
    case 6: {
      // Airplane window (x = 100): Stickman knocking outside passenger window
      const push = smoother(0.55, 0.95, u);
      c = {
        pos: lerp3([99.8, 2.25, 8.6], [99.95, 2.15, 7.4 - push * 0.4], u),
        look: [99.95, 2.05, 1.0],
        fov: lerp(40, 37, u),
        roll: lerp(-1.2, 1.0, u),
      };
      break;
    }
    default: {
      // Shot 7: Outer space (x = 150) — Astronaut & Stickman drifting into deep space!
      const drift = smoother(0.52, 1.0, u);
      c = {
        pos: lerp3([149.6, 2.2, 9.2], [150.4, 2.4, 7.8 + drift * 1.4], u),
        look: [150.0, 2.0, 0.8],
        fov: lerp(42, 38, u),
        roll: lerp(1.6, -2.0, u),
      };
      break;
    }
  }

  return {
    pos: [c.pos[0] + k.dx, c.pos[1] + k.dy, c.pos[2]],
    look: c.look,
    fov: c.fov,
    roll: (c.roll ?? 0) + k.roll,
  };
}

export function dofAt(f: number): { cInf: number; focus?: (f: number) => V3 } {
  const s = shotAt(f);
  switch (s.id) {
    case 2: return { cInf: 7, focus: () => [0.1, 1.65, 1.4] };
    case 3: return { cInf: 9, focus: () => [0.1, 1.7, 1.4] };
    case 6: return { cInf: 8, focus: () => [100.2, 2.1, 0.8] };
    default: return { cInf: 0 };
  }
}
