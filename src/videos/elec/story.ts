// Timeline, shot plan, cameras, and DOF for "What If Electricity Was Never Invented?"
// 64.12 s @ 30 fps = 1924 frames, locked to words.json & lines.json.
export const FPS = 30;
export const TOTAL = 1924;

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
  scene: "town" | "hills" | "clockwork";
};

export const FLASH_AT = 131;

export const SHOTS: ShotDef[] = [
  { id: 1,  a: 0,    b: 131,  light: "day",    sunAz: 80,  sunEl: 46, scene: "town" },      // Hook: knocker-upper tapping window with stick
  { id: 2,  a: 131,  b: 465,  light: "day",    sunAz: 72,  sunEl: 48, scene: "town" },      // Meet Sam (2026) + pneumatic underground air tube
  { id: 3,  a: 465,  b: 608,  light: "day",    sunAz: 95,  sunEl: 44, scene: "town" },      // 300-lb frozen lake ice block hauled in
  { id: 4,  a: 608,  b: 794,  light: "golden", sunAz: 24,  sunEl: 12, scene: "town" },      // Coal smoke & giant steam boilers + gears
  { id: 5,  a: 794,  b: 965,  light: "day",    sunAz: 65,  sunEl: 50, scene: "hills" },     // Hilltop waving wooden semaphore telegraph towers
  { id: 6,  a: 965,  b: 1084, light: "golden", sunAz: 10,  sunEl: 8,  scene: "town" },      // Steam pipe bursts downtown, town clock stops
  { id: 7,  a: 1084, b: 1268, light: "golden", sunAz: 8,   sunEl: 7,  scene: "town" },      // Luckily / Unluckily deadpan CU on Sam
  { id: 8,  a: 1268, b: 1592, light: "day",    sunAz: 55,  sunEl: 52, scene: "clockwork" }, // Giant mechanical wristwatch gearboard under town
  { id: 9,  a: 1592, b: 1762, light: "golden", sunAz: -20, sunEl: 15, scene: "town" },      // Steampunk metropolis wide sweep
  { id: 10, a: 1762, b: 1924, light: "day",    sunAz: 75,  sunEl: 48, scene: "town" },      // Callback twist: shoveling coal to check weather
];

export const XFADE: Array<{ f: number; dur: number; from: number; to: number }> = [
  { f: 790,  dur: 8, from: 4, to: 5 },
  { f: 961,  dur: 8, from: 5, to: 6 },
  { f: 1264, dur: 8, from: 7, to: 8 },
  { f: 1588, dur: 8, from: 8, to: 9 },
  { f: 1758, dur: 8, from: 9, to: 10 },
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
  { f: 78,   amp: 0.14, roll: 2.0 }, // stick taps window
  { f: 390,  amp: 0.22, roll: 3.0 }, // pneumatic mail tube POP!
  { f: 530,  amp: 0.20, roll: 2.6 }, // 300-lb ice block thud
  { f: 1005, amp: 0.34, roll: 4.5 }, // steam pipe bursts!
  { f: 1220, amp: 0.16, roll: 2.4 }, // "foot pedal" shock
  { f: 1855, amp: 0.18, roll: 2.2 }, // shoveling coal punchline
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
      // Hook: knocker-upper on sidewalk tapping upper window with a long stick
      const t = smoother(0, 1, u);
      c = {
        pos: lerp3([4.6, 3.2, 11.4], [2.4, 4.2, 8.6], t),
        look: lerp3([-2.6, 2.8, -4.5], [-2.8, 4.1, -6.5], t),
        fov: lerp(42, 36, t),
        roll: lerp(-1.8, 1.4, t),
      };
      break;
    }
    case 2: {
      // Meet Sam next to brass pneumatic air-tube station (canister pops out at f390)
      const t = smoother(0, 0.75, u);
      c = {
        pos: lerp3([-1.2, 2.3, 9.6], [0.4, 2.1, 7.6 - u * 0.6], t),
        look: lerp3([-1.4, 1.7, 1.0], [-0.4, 1.8, 0.6], t),
        fov: lerp(40, 35, u),
        roll: lerp(0.8, -1.4, u),
      };
      break;
    }
    case 3: {
      // 300-lb frozen lake ice block hauled along the street
      const t = smoother(0, 0.6, u);
      c = {
        pos: lerp3([6.2, 2.5, 9.5], [3.2, 2.3, 8.2 - u * 0.7], t),
        look: lerp3([4.5, 1.4, 0.4], [1.4, 1.4, 0.4], u),
        fov: lerp(40, 36, u),
        roll: lerp(-1.5, 1.5, u),
      };
      break;
    }
    case 4: {
      // Golden/smoky steampunk boilers & giant turning brass cogwheels
      const t = smoother(0, 0.85, u);
      c = {
        pos: lerp3([11.5, 3.2, 12.8], [6.5, 4.4, 10.6], t),
        look: lerp3([8.5, 4.6, -4.0], [7.2, 5.2, -5.0], u),
        fov: lerp(44, 39, u),
        roll: lerp(1.5, -2.2, u),
      };
      break;
    }
    case 5: {
      // Hilltop optical semaphore telegraph towers waving wooden arms (x = 55)
      const t = smoother(0, 0.9, u);
      c = {
        pos: lerp3([48.0, 5.2, 16.5], [56.5, 6.4, 13.0], t),
        look: lerp3([55.0, 5.2, -2.5], [56.0, 5.8, -3.0], u),
        fov: lerp(44, 38, u),
        roll: lerp(-2.0, 1.8, u),
      };
      break;
    }
    case 6: {
      // Golden hour: steam pipe bursts at f1005 + town clock tower stops!
      const t = smoother(0.25, 0.75, u);
      c = {
        pos: lerp3([3.8, 2.6, 11.2], [4.5, 4.6, 12.8], t),
        look: lerp3([3.2, 3.2, -4.5], [3.2, 6.2, -6.5], t),
        fov: lerp(40, 44, t),
        roll: lerp(0.5, -3.5, t),
      };
      break;
    }
    case 7: {
      // Luckily / Unluckily tight deadpan close-up on Sam
      const punch = smoother(0.52, 0.58, u);
      c = {
        pos: lerp3([-1.5, 1.82, 4.5 - u * 0.55 - punch * 0.28], [-1.7, 1.8, 3.7], u * 0.4),
        look: [-2.15, 1.66, 1.95],
        fov: lerp(31, 27, u),
        roll: lerp(-0.6, 1.8, punch),
      };
      break;
    }
    case 8: {
      // Giant mechanical wristwatch gearboard under the miniature town (x = 110)
      const t = smoother(0, 0.92, u);
      const ang = lerp(-0.45, 0.42, t);
      const rad = lerp(15.5, 12.2, t);
      c = {
        pos: [110 + Math.sin(ang) * rad, lerp(9.4, 6.8, t), Math.cos(ang) * rad],
        look: [110, lerp(2.0, 2.4, t), -0.5],
        fov: lerp(44, 39, t),
        roll: lerp(-2.2, 2.0, t),
      };
      break;
    }
    case 9: {
      // Steampunk metropolis golden wide sweep
      const t = smoother(0, 1, u);
      c = {
        pos: lerp3([-9.5, 7.2, 16.5], [7.5, 5.4, 14.2], t),
        look: lerp3([0.5, 3.6, -4.5], [4.5, 3.8, -4.5], t),
        fov: lerp(44, 40, t),
        roll: lerp(2.0, -1.8, t),
      };
      break;
    }
    default: {
      // Shot 10: Callback twist — Sam shoveling coal next to brass weather gauge
      const t = smoother(0, 0.85, u);
      c = {
        pos: lerp3([0.4, 2.4, 8.8], [-0.4, 2.2, 7.2], t),
        look: lerp3([-1.2, 1.6, 1.4], [-1.5, 1.6, 1.4], t),
        fov: lerp(38, 34, t),
        roll: lerp(-0.8, 1.2, t),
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
    case 2: return { cInf: 8, focus: () => [-2.2, 1.6, 2.0] };
    case 7: return { cInf: 14, focus: () => [-2.15, 1.66, 1.95] };
    case 10: return { cInf: 9, focus: () => [-2.2, 1.6, 2.0] };
    default: return { cInf: 0 };
  }
}
