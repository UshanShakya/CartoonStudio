// Timeline, shot list, camera choreography, DOF table, and story-state helpers for "The Billionaire's Server".
// 66.2 s @ 30 fps = 1986 frames, locked to sim-short/voice/words.json & lines.json.
export const FPS = 30;
export const TOTAL = 1986;

export type V3 = [number, number, number];
export type LightKey = "day" | "golden";
export type CamState = { pos: V3; look: V3; fov: number; roll?: number };
export type ShotDef = {
  id: number;
  a: number;
  b: number;
  light: LightKey;
  sunAz?: number;
  sunEl?: number;
  scene: "town" | "plaza" | "table" | "server";
};

export const FLASH_AT = 108;
export const GLITCH_AT = 945; // "sky flickers for half a second"

export const SHOTS: ShotDef[] = [
  { id: 1,  a: 0,    b: 108,  light: "day",    sunAz: 85,  sunEl: 46, scene: "town" },   // Hook: unpaid background character
  { id: 2,  a: 108,  b: 240,  light: "day",    sunAz: 72,  sunEl: 48, scene: "town" },   // Meet Gary, $9 coffee, bus vanishes
  { id: 3,  a: 240,  b: 362,  light: "day",    sunAz: 95,  sunEl: 45, scene: "town" },   // Gold suit billionaire buys street
  { id: 4,  a: 362,  b: 466,  light: "day",    sunAz: 70,  sunEl: 48, scene: "town" },   // Gary spots the glitches
  { id: 5,  a: 466,  b: 569,  light: "day",    sunAz: 110, sunEl: 42, scene: "town" },   // Speed of light = server limit
  { id: 6,  a: 569,  b: 716,  light: "day",    sunAz: 65,  sunEl: 48, scene: "town" },   // Quantum particle lazy rendering
  { id: 7,  a: 716,  b: 882,  light: "day",    sunAz: 80,  sunEl: 44, scene: "plaza" },  // 2016 Silicon Valley billionaires & scientists
  { id: 8,  a: 882,  b: 986,  light: "golden", sunAz: 12,  sunEl: 8,  scene: "town" },   // Rent doubles overnight + sky flickers
  { id: 9,  a: 986,  b: 1162, light: "golden", sunAz: 8,   sunEl: 7,  scene: "town" },   // Luckily / Unluckily deadpan CU
  { id: 10, a: 1162, b: 1443, light: "day",    sunAz: 60,  sunEl: 52, scene: "table" },  // Nick Bostrom + city-builder tabletop
  { id: 11, a: 1443, b: 1762, light: "golden", sunAz: -25, sunEl: 14, scene: "server" }, // Millions of worlds + planet supercomputer
  { id: 12, a: 1762, b: 1986, light: "day",    sunAz: 75,  sunEl: 48, scene: "town" },   // Cheat codes + deluxe edition yacht twist
];

// Crossfade transitions (8 frames) at major place/concept shifts
export const XFADE: Array<{ f: number; dur: number; from: number; to: number }> = [
  { f: 712,  dur: 8, from: 6,  to: 7 },
  { f: 878,  dur: 8, from: 7,  to: 8 },
  { f: 1158, dur: 8, from: 9,  to: 10 },
  { f: 1439, dur: 8, from: 10, to: 11 },
  { f: 1758, dur: 8, from: 11, to: 12 },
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
      const a = smooth(x.f, x.f + x.dur, f);
      return [{ id: x.from, alpha: 1 }, { id: x.to, alpha: a }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
}

// Impact flip-shakes decaying over 7 frames
const KICKS: Array<{ f: number; amp: number; roll: number }> = [
  { f: 210,  amp: 0.24, roll: 3.5 }, // bus vanishes
  { f: 295,  amp: 0.16, roll: 2.2 }, // gold coins slam down
  { f: 515,  amp: 0.28, roll: 4.0 }, // light beam hits speed limit
  { f: 632,  amp: 0.14, roll: 2.0 }, // quantum orb snaps solid
  { f: 900,  amp: 0.30, roll: 4.4 }, // rent house doubles
  { f: 945,  amp: 0.25, roll: 4.2 }, // sky flickers
  { f: 1915, amp: 0.32, roll: 4.5 }, // deluxe yacht drops
];

function kickOffset(f: number): { dx: number; dy: number; roll: number } {
  let dx = 0, dy = 0, roll = 0;
  for (const k of KICKS) {
    const dt = f - k.f;
    if (dt >= 0 && dt < 7) {
      const decay = Math.pow(0.65, dt);
      const sign = dt % 2 === 0 ? 1 : -1;
      dx += sign * k.amp * decay;
      dy += (dt % 3 === 0 ? 1 : -1) * k.amp * 0.65 * decay;
      roll += sign * k.roll * decay;
    }
  }
  return { dx, dy, roll };
}

// Per-shot camera choreography: every hold creeps gently (no static freeze), glides use smootherstep.
export function camAt(id: number, f: number): CamState {
  const s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
  const u = clamp01((f - s.a) / Math.max(1, s.b - s.a));
  const k = kickOffset(f);
  let c: CamState;

  switch (id) {
    case 1: {
      // High-angle glide down into the colorful painted town toward Gary & sky controller
      const t = smoother(0, 1, u);
      c = {
        pos: lerp3([9.5, 11.5, 22.0], [3.4, 4.4, 10.8], t),
        look: lerp3([0, 3.8, 0], [0, 2.2, 0], t),
        fov: lerp(42, 38, t),
        roll: lerp(-3.0, 0.8, t),
      };
      break;
    }
    case 2: {
      // Meet Gary at bus stop (x=-2.2, z=2.0), bus rolls into background lane and vanishes at f210
      const t = smoother(0, 0.72, u);
      const creep = u * 0.65;
      c = {
        pos: lerp3([-1.2, 2.5, 11.4 - creep], [-1.0, 2.35, 10.2 - creep * 0.6], t),
        look: lerp3([-1.6, 1.55, 0.8], [-1.2, 1.6, 0.6], t),
        fov: lerp(42, 38, u),
        roll: lerp(0.5, -1.5, smoother(0.7, 1, u)),
      };
      break;
    }
    case 3: {
      // Pan/glide down street to Gold Suit Billionaire at x=10, z=-2
      const t = smoother(0, 0.45, u);
      c = {
        pos: lerp3([4.5, 2.5, 7.2], [9.2, 2.6, 6.2 - u * 1.1], t),
        look: lerp3([9.5, 1.8, -1.8], [10.4, 2.3, -2.2], u),
        fov: lerp(38, 35, u),
        roll: lerp(-1.2, 2.4, u),
      };
      break;
    }
    case 4: {
      // Medium close-up on Gary spotting glitches around streetlamp
      c = {
        pos: lerp3([0.6, 2.0, 6.2], [0.1, 1.95, 4.8], u),
        look: lerp3([-2.0, 1.55, 1.8], [-1.8, 1.6, 1.8], u),
        fov: lerp(34, 30, u),
        roll: lerp(1.0, -2.2, u),
      };
      break;
    }
    case 5: {
      // Low dramatic angle down the street as light beam hits glowing speed-limit barrier
      const t = smoother(0, 0.55, u);
      c = {
        pos: lerp3([-4.8, 1.7, 11.5], [-1.8, 2.1, 7.2 - u * 1.0], t),
        look: lerp3([2.2, 2.2, -3.5], [1.5, 2.4, -2.0], u),
        fov: lerp(42, 36, u),
        roll: lerp(-2.5, 3.2, smoother(0.4, 0.85, u)),
      };
      break;
    }
    case 6: {
      // Quantum orb floating near Gary; snaps solid when he looks at f630
      const t = smoother(0.35, 0.75, u);
      c = {
        pos: lerp3([-0.2, 2.1, 6.4], [-0.8, 1.95, 4.9 - u * 0.5], t),
        look: lerp3([-1.4, 1.7, 1.5], [-0.4, 1.9, 1.4], t),
        fov: lerp(36, 32, u),
        roll: lerp(0.8, -1.2, u),
      };
      break;
    }
    case 7: {
      // 2016 Silicon Valley Plaza: billionaires paying scientists by giant hologram globe
      const t = smoother(0, 0.8, u);
      c = {
        pos: lerp3([38.0, 3.4, 10.5], [43.5, 2.7, 7.4 - u * 0.8], t),
        look: lerp3([40.0, 2.0, 0.0], [40.2, 2.2, -0.5], u),
        fov: lerp(40, 35, u),
        roll: lerp(-1.5, 1.8, u),
      };
      break;
    }
    case 8: {
      // Golden hour! Gary in front of brick house; rent doubles at f900, sky flickers at f945
      const t = smoother(0.15, 0.55, u);
      c = {
        pos: lerp3([-1.0, 2.1, 9.2], [-0.6, 2.5, 11.4 - u * 0.8], t),
        look: lerp3([-3.2, 2.6, -2.5], [-3.5, 4.8, -2.5], t),
        fov: lerp(38, 44, t),
        roll: lerp(0.5, -3.8, smoother(0.5, 0.9, u)),
      };
      break;
    }
    case 9: {
      // Luckily / Unluckily tight deadpan close-up on Gary
      const punch = smoother(0.5, 0.56, u);
      c = {
        pos: lerp3([-1.6, 1.82, 4.35 - u * 0.55 - punch * 0.25], [-1.75, 1.8, 3.65], u * 0.4),
        look: [-2.15, 1.66, 1.95],
        fov: lerp(30, 26, u),
        roll: lerp(-0.5, 1.6, punch),
      };
      break;
    }
    case 10: {
      // Nick Bostrom & City-Builder Tabletop Reveal (centered at x=80, z=0)
      const t = smoother(0, 0.9, u);
      const ang = lerp(-0.38, 0.34, t);
      const rad = lerp(16.0, 13.5, t);
      c = {
        pos: [80 + Math.sin(ang) * rad, lerp(10.2, 8.4, t), Math.cos(ang) * rad],
        look: [80, lerp(3.4, 3.8, t), -1.8],
        fov: lerp(44, 40, t),
        roll: lerp(-2.0, 1.8, t),
      };
      break;
    }
    case 11: {
      // Millions of simulated worlds + planet-sized supercomputer (centered at x=120, z=0)
      const t = smoother(0, 0.92, u);
      c = {
        pos: lerp3([112.0, 5.2, 16.5], [124.5, 3.4, 10.5 - u * 1.4], t),
        look: lerp3([120.0, 4.2, -2.0], [120.0, 3.8, -2.5], t),
        fov: lerp(44, 38, t),
        roll: lerp(2.6, -2.0, t),
      };
      break;
    }
    default: {
      // Shot 12: Back to daytime street, Gary holding coffee, deluxe golden yacht drops at f1915!
      const t = smoother(0, 0.65, u);
      const twist = smoother(0.66, 0.82, u);
      c = {
        pos: lerp3([0.2, 2.5, 9.8], [0.4, 3.1, 13.2 - u * 0.6 + twist * 1.4], t),
        look: lerp3([-1.4, 1.6, 1.2], [0.4, 2.1, -0.8], twist),
        fov: lerp(38, 44, twist),
        roll: lerp(-0.8, 2.2, twist),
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

// Depth-of-field table (cInf in px at 1080 wide; wides stay sharp = 0, CU/MS = 10-14)
export function dofAt(f: number): { cInf: number; focus?: (f: number) => V3 } {
  const s = shotAt(f);
  switch (s.id) {
    case 2: return { cInf: 8, focus: () => [-2.2, 1.6, 2.0] };
    case 4: return { cInf: 12, focus: () => [-2.2, 1.6, 2.0] };
    case 6: return { cInf: 11, focus: () => [-1.2, 1.75, 1.6] };
    case 9: return { cInf: 14, focus: () => [-2.15, 1.66, 1.95] };
    case 12: return { cInf: f < 1900 ? 9 : 4, focus: () => [-2.2, 1.6, 2.0] };
    default: return { cInf: 0 };
  }
}
