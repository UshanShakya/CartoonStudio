// Crisp 2D Canvas vector hero props + natural idle breathing/bobbing helpers matching the cartoon-3d-short
// plum ink style (#241726). Use these for handheld items & complex hero props instead of blocky 3D primitives.

export const HERO_INK = "#241726";

/** Subtle natural idle motion for standing 2D bean-head characters (prevents stiff/frozen poses). */
export function idleMotion(tSec: number, seed = 1) {
  const phase = tSec * 2.4 + seed * 1.7;
  return {
    bobY: Math.sin(phase) * 0.022,
    headTilt: Math.sin(phase * 0.7 + 0.5) * 2.8,
    scaleY: 1 + Math.sin(phase) * 0.015,
  };
}

function poly(
  g: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  fill: string,
  lineWidth = 8,
  stroke = HERO_INK
) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (lineWidth > 0) {
    g.lineWidth = lineWidth;
    g.strokeStyle = stroke;
    g.lineJoin = "round";
    g.stroke();
  }
}

/** Crisp 2D handheld coffee cup (design coords around x, y). */
export function drawCoffeeCup(g: CanvasRenderingContext2D, x = 445, y = 590, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  poly(g, [[-24, -34], [24, -34], [18, 32], [-18, 32]], "#f4f1ea", 8);
  poly(g, [[-28, -44], [28, -44], [26, -32], [-26, -32]], "#3b312b", 7);
  poly(g, [[-21, -8], [21, -8], [19, 14], [-19, 14]], "#c77d48", 5);
  g.restore();
}

/** Crisp 2D smartphone with glowing screen. */
export function drawPhone(g: CanvasRenderingContext2D, x = 440, y = 575, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  poly(g, [[-22, -38], [22, -38], [22, 38], [-22, 38]], "#2b3240", 8);
  poly(g, [[-16, -28], [16, -28], [16, 26], [-16, 26]], "#70e4ff", 4);
  g.restore();
}

/** Crisp 2D folded newspaper. */
export function drawNewspaper(g: CanvasRenderingContext2D, x = 445, y = 585, s = 1) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  poly(g, [[-34, -26], [34, -22], [30, 28], [-32, 24]], "#ede6d6", 8);
  poly(g, [[-24, -14], [22, -12], [22, -4], [-24, -6]], "#454a57", 0);
  poly(g, [[-24, 2], [20, 4], [20, 10], [-24, 8]], "#7a808f", 0);
  g.restore();
}

/** Crisp 2D stack of cash / bills (256x256 prop card). */
export function drawMoneyStack(g: CanvasRenderingContext2D, cx = 128, cy = 128, s = 1) {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  poly(g, [[-82, -26], [82, -26], [82, 34], [-82, 34]], "#4f9e5d", 10);
  poly(g, [[-82, -42], [82, -42], [82, 18], [-82, 18]], "#68bd76", 10);
  poly(g, [[-22, -44], [22, -44], [22, 36], [-22, 36]], "#f5c747", 8);
  g.restore();
}

/** Crisp 2D glowing lightbulb prop card (256x256). */
export function drawLightbulb(g: CanvasRenderingContext2D, cx = 128, cy = 128, s = 1) {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.beginPath();
  g.arc(0, -18, 54, 0, Math.PI * 2);
  g.fillStyle = "#ffe566";
  g.fill();
  g.lineWidth = 10;
  g.strokeStyle = HERO_INK;
  g.stroke();
  poly(g, [[-26, 30], [26, 30], [22, 68], [-22, 68]], "#949ca8", 9);
  g.restore();
}

/** Crisp 2D golden crown prop card (256x256). */
export function drawCrown(g: CanvasRenderingContext2D, cx = 128, cy = 128, s = 1) {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  poly(
    g,
    [[-78, 44], [-88, -32], [-34, 6], [0, -54], [34, 6], [88, -32], [78, 44]],
    "#f5c23b",
    11
  );
  poly(g, [[-74, 24], [74, 24], [74, 44], [-74, 44]], "#d99726", 8);
  g.restore();
}

/** Crisp 2D warning sign triangle (256x256). */
export function drawWarningSign(g: CanvasRenderingContext2D, cx = 128, cy = 128, s = 1) {
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  poly(g, [[0, -82], [86, 68], [-86, 68]], "#ffd43b", 12);
  poly(g, [[-10, -34], [10, -34], [7, 22], [-7, 22]], HERO_INK, 0);
  g.beginPath();
  g.arc(0, 44, 10, 0, Math.PI * 2);
  g.fillStyle = HERO_INK;
  g.fill();
  g.restore();
}
