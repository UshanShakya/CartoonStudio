// Timeline, 9-shot plan, cameras, and DOF for "The Soldier Who Fought WWII With an Umbrella"
// 62.64 s @ 30 fps = 1879 frames, locked to words.json & lines.json.
export const FPS = 30;
export const TOTAL = 1879;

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
  scene: "arnhem" | "hospital" | "river";
};

export const FLASH_AT = 188;

export const SHOTS: ShotDef[] = [
  { id: 1, a: 0,    b: 188,  light: "day",    sunAz: 75,  sunEl: 46, scene: "arnhem" },   // Hook: Digby with umbrella + halted armored car
  { id: 2, a: 188,  b: 332,  light: "day",    sunAz: 85,  sunEl: 48, scene: "arnhem" },   // Sept 1944: parachutes dropping over Arnhem
  { id: 3, a: 332,  b: 653,  light: "day",    sunAz: 70,  sunEl: 46, scene: "arnhem" },   // Password problem -> pops open umbrella!
  { id: 4, a: 653,  b: 944,  light: "golden", sunAz: 14,  sunEl: 10, scene: "arnhem" },   // Armored car rumbles in -> Digby pokes slit!
  { id: 5, a: 944,  b: 1187, light: "golden", sunAz: 10,  sunEl: 8,  scene: "arnhem" },   // Pinned-down chaplain + calm umbrella stroll
  { id: 6, a: 1187, b: 1408, light: "golden", sunAz: 16,  sunEl: 9,  scene: "hospital" }, // Captured -> ground-floor hospital unlocked window!
  { id: 7, a: 1408, b: 1602, light: "day",    sunAz: 78,  sunEl: 48, scene: "arnhem" },   // Analogy: walking past security with clipboard & smile
  { id: 8, a: 1602, b: 1802, light: "day",    sunAz: 65,  sunEl: 46, scene: "river" },    // Dutch Resistance bike + 130+ soldiers to safety
  { id: 9, a: 1802, b: 1879, light: "golden", sunAz: -10, sunEl: 11, scene: "arnhem" },   // Finale: won the story!
];

export const XFADE: Array<{ f: number; dur: number; from: number; to: number }> = [
  { f: 649,  dur: 8, from: 3, to: 4 },
  { f: 1183, dur: 8, from: 5, to: 6 },
  { f: 1404, dur: 8, from: 6, to: 7 },
  { f: 1598, dur: 8, from: 7, to: 8 },
  { f: 1798, dur: 8, from: 8, to: 9 },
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
  { f: 500,  amp: 0.16, roll: 2.2 }, // umbrella pops open!
  { f: 855,  amp: 0.32, roll: 4.4 }, // umbrella pokes armored car slit!
  { f: 1020, amp: 0.20, roll: 2.8 }, // mortar blast nearby
  { f: 1350, amp: 0.18, roll: 2.5 }, // hospital window pops open!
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
      // Hook: Major Digby dead-center-left holding umbrella, armored car behind right
      c = {
        pos: lerp3([0.2, 2.3, 10.6], [0.0, 2.1, 9.2], u),
        look: [0.0, 1.55, 0.5],
        fov: lerp(40, 36, u),
        roll: lerp(-1.2, 1.0, u),
      };
      break;
    }
    case 2: {
      // Wide establishing shot of 1944 Arnhem town with parachutes descending!
      c = {
        pos: lerp3([-4.0, 6.4, 16.5], [1.5, 4.4, 13.0], u),
        look: [0.0, 4.8, -5.0],
        fov: lerp(44, 40, u),
        roll: lerp(1.5, -1.0, u),
      };
      break;
    }
    case 3: {
      // Digby & fellow paratrooper discussing password -> pops open umbrella
      c = {
        pos: lerp3([0.0, 2.15, 9.2], [-0.2, 2.05, 8.0], u),
        look: [0.0, 1.5, 1.5],
        fov: lerp(39, 35, u),
        roll: lerp(-0.8, 1.0, u),
      };
      break;
    }
    case 4: {
      // Golden hour: armored car rumbles in from right, Digby charges and pokes slit at f855!
      const t = smoother(0, 0.8, u);
      c = {
        pos: lerp3([0.6, 2.3, 11.4], [0.2, 2.15, 9.6], t),
        look: [0.4, 1.55, 0.6],
        fov: lerp(42, 37, u),
        roll: lerp(1.2, -2.0, u),
      };
      break;
    }
    case 5: {
      // Chaplain crouched on right, Digby calmly strolling over with open umbrella!
      c = {
        pos: lerp3([0.0, 2.2, 10.2], [0.2, 2.05, 8.8], u),
        look: [0.2, 1.45, 1.4],
        fov: lerp(40, 36, u),
        roll: lerp(-1.0, 1.2, u),
      };
      break;
    }
    case 6: {
      // Hospital courtyard (x = 50): Digby in ground-floor window -> swings open!
      const punch = smoother(0.68, 0.78, u);
      c = {
        pos: lerp3([50.0, 2.3, 8.8], [50.0, 2.1, 6.8 - punch * 0.5], u),
        look: [50.0, 2.0, -1.5],
        fov: lerp(38, 33, u),
        roll: lerp(-0.6, 1.5, punch),
      };
      break;
    }
    case 7: {
      // Clipboard & smile analogy: Digby strolling past two puzzled guards
      c = {
        pos: lerp3([0.0, 2.2, 9.8], [0.4, 2.05, 8.6], u),
        look: [0.0, 1.5, 1.5],
        fov: lerp(40, 36, u),
        roll: lerp(0.8, -0.8, u),
      };
      break;
    }
    case 8: {
      // Dutch Resistance bicycle & rescued paratroopers along riverside road (x = 100)
      c = {
        pos: lerp3([98.5, 2.5, 11.2], [101.8, 2.25, 9.8], u),
        look: [100.0, 1.55, 1.0],
        fov: lerp(42, 38, u),
        roll: lerp(-1.2, 1.2, u),
      };
      break;
    }
    default: {
      // Shot 9: Golden-hour hero close-up on Major Digby grinning proudly
      c = {
        pos: lerp3([0.0, 1.95, 5.4], [0.0, 1.88, 4.5], u),
        look: [0.0, 1.6, 1.5],
        fov: lerp(32, 28, u),
        roll: lerp(-0.6, 0.8, u),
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
    case 3: return { cInf: 8, focus: () => [0.0, 1.5, 1.5] };
    case 6: return { cInf: 9, focus: () => [50.0, 2.0, -1.5] };
    case 9: return { cInf: 13, focus: () => [0.0, 1.6, 1.5] };
    default: return { cInf: 0 };
  }
}
