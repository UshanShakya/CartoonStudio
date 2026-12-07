// Timeline, 10-shot plan, cameras, and DOF for "The Man Who Returned Younger Than His Twin"
// 59.37 s @ 30 fps = 1781 frames, locked to words.json & lines.json.
export const FPS = 30;
export const TOTAL = 1781;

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
  scene: "pad" | "space" | "clocks";
};

export const FLASH_AT = 141;

export const SHOTS: ShotDef[] = [
  { id: 1,  a: 0,    b: 141,  light: "day",    sunAz: 75,  sunEl: 46, scene: "pad" },    // Hook: young astronaut twin vs 75yo twin
  { id: 2,  a: 141,  b: 245,  light: "day",    sunAz: 82,  sunEl: 48, scene: "pad" },    // 2050: identical 25th birthday celebration
  { id: 3,  a: 245,  b: 494,  light: "day",    sunAz: 70,  sunEl: 46, scene: "pad" },    // Rocket on launchpad -> promise 5 yrs -> BLAST OFF!
  { id: 4,  a: 494,  b: 599,  light: "golden", sunAz: -20, sunEl: 16, scene: "space" },  // Relativistic space flight near speed of light
  { id: 5,  a: 599,  b: 679,  light: "day",    sunAz: 78,  sunEl: 48, scene: "pad" },    // Astronaut lands back home, brother nowhere to be seen
  { id: 6,  a: 679,  b: 836,  light: "golden", sunAz: 14,  sunEl: 9,  scene: "pad" },    // Elderly man walks up with tears in his eyes
  { id: 7,  a: 836,  b: 990,  light: "golden", sunAz: 10,  sunEl: 8,  scene: "pad" },    // "Waiting 50 years, idiot" -> Astronaut freezes!
  { id: 8,  a: 990,  b: 1098, light: "golden", sunAz: 16,  sunEl: 10, scene: "pad" },    // Age 30 vs Age 75 two-shot
  { id: 9,  a: 1098, b: 1529, light: "day",    sunAz: 65,  sunEl: 50, scene: "clocks" }, // Einstein's time dilation: slow rocket clock vs fast Earth clock
  { id: 10, a: 1529, b: 1781, light: "golden", sunAz: -12, sunEl: 12, scene: "pad" },    // Emotional finale: travelled into the future
];

export const XFADE: Array<{ f: number; dur: number; from: number; to: number }> = [
  { f: 490,  dur: 8, from: 3, to: 4 },
  { f: 595,  dur: 8, from: 4, to: 5 },
  { f: 675,  dur: 8, from: 5, to: 6 },
  { f: 1094, dur: 8, from: 8, to: 9 },
  { f: 1525, dur: 8, from: 9, to: 10 },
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
  { f: 452,  amp: 0.30, roll: 4.0 }, // rocket blasts off!
  { f: 952,  amp: 0.22, roll: 3.2 }, // astronaut freezes!
  { f: 1125, amp: 0.14, roll: 2.0 }, // time dilation reveal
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
      // Clean centered two-shot of young astronaut (x=-0.88) & 75yo twin (x=0.88) on launchpad
      c = {
        pos: lerp3([0.0, 2.2, 9.8], [0.0, 2.1, 8.6], u),
        look: [0.0, 1.5, 1.5],
        fov: lerp(40, 36, u),
        roll: lerp(-1.0, 1.0, u),
      };
      break;
    }
    case 2: {
      // 2050 25th Birthday: both young twins with birthday cake between them
      c = {
        pos: lerp3([0.0, 2.15, 9.4], [0.0, 2.0, 8.2], u),
        look: [0.0, 1.45, 1.5],
        fov: lerp(39, 36, u),
        roll: lerp(0.8, -0.8, u),
      };
      break;
    }
    case 3: {
      // Rocket launchpad: twins wave, rocket blasts off upward at f450!
      const blast = smoother(0.82, 1.0, u);
      c = {
        pos: lerp3([1.2, 2.4, 11.8], [0.6, lerp(2.8, 5.2, blast), 13.6], u),
        look: [0.0, lerp(2.8, 7.8, blast), -3.2],
        fov: lerp(42, 46, blast),
        roll: lerp(-1.2, 1.8, u),
      };
      break;
    }
    case 4: {
      // Relativistic space flight (x = 60): rocket streaking near light speed past glowing stars
      c = {
        pos: lerp3([57.5, 4.0, 15.2], [62.5, 3.6, 13.4], u),
        look: [60.2, 3.5, -0.5],
        fov: lerp(45, 41, u),
        roll: lerp(-2.5, 2.2, u),
      };
      break;
    }
    case 5: {
      // Astronaut steps out back on Earth — brother nowhere to be seen
      c = {
        pos: lerp3([0.0, 2.1, 7.6], [0.0, 1.95, 6.4], u),
        look: [0.0, 1.5, 1.5],
        fov: lerp(36, 32, u),
        roll: lerp(0.5, -1.2, u),
      };
      break;
    }
    case 6: {
      // Golden hour: elderly twin walks toward the astronaut from right to center
      c = {
        pos: lerp3([0.6, 2.2, 9.6], [0.0, 2.05, 8.4], u),
        look: [lerp(0.6, 0.0, u), 1.45, 1.5],
        fov: lerp(40, 36, u),
        roll: lerp(-0.8, 0.8, u),
      };
      break;
    }
    case 7: {
      // Close-up on old twin grinning, then tight cut to astronaut freezing at f950!
      if (f < 948) {
        const sub = clamp01((f - 836) / 112);
        c = {
          pos: [0.88, 1.82, lerp(5.0, 4.2, sub)],
          look: [0.88, 1.62, 1.5],
          fov: lerp(31, 27, sub),
          roll: lerp(-0.5, 0.8, sub),
        };
      } else {
        const sub = clamp01((f - 948) / 42);
        c = {
          pos: [-0.88, 1.82, lerp(4.6, 3.9, sub)],
          look: [-0.88, 1.62, 1.5],
          fov: lerp(29, 25, sub),
          roll: lerp(1.5, -1.2, sub),
        };
      }
      break;
    }
    case 8: {
      // Age 30 vs Age 75 clean two-shot under sunset sky
      c = {
        pos: lerp3([0.0, 2.15, 9.6], [0.0, 2.05, 8.6], u),
        look: [0.0, 1.5, 1.5],
        fov: lerp(40, 36, u),
        roll: lerp(-0.6, 0.6, u),
      };
      break;
    }
    case 9: {
      // Einstein's Time Dilation: two giant crisp 2D clocks (Rocket slow vs Earth fast) at x = 120
      c = {
        pos: lerp3([120.0, 3.6, 14.2], [120.0, 3.4, 12.6], u),
        look: [120.0, 3.1, 0.0],
        fov: lerp(43, 39, u),
        roll: lerp(-1.2, 1.2, u),
      };
      break;
    }
    default: {
      // Shot 10: Emotional golden-hour finale — both brothers looking toward the horizon & future
      c = {
        pos: lerp3([0.0, 2.2, 8.4], [0.0, 3.8, 12.2], u),
        look: [0.0, lerp(1.6, 3.2, u), -1.0],
        fov: lerp(38, 42, u),
        roll: lerp(0.5, -1.0, u),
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
    case 5: return { cInf: 9, focus: () => [-1.4, 1.5, 1.5] };
    case 7: return { cInf: 14, focus: () => (f < 948 ? [1.4, 1.62, 1.5] : [-1.5, 1.62, 1.5]) };
    case 8: return { cInf: 8, focus: () => [0.0, 1.5, 1.5] };
    default: return { cInf: 0 };
  }
}
