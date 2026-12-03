// render.js — everything the eye sees.
// The track, ground, creek and bridge are painted once onto an offscreen
// canvas; each frame only adds the moving parts (cars, skid marks, dust,
// speed lines) under a follow camera. Palette, on purpose: warm dark asphalt,
// dusk sand, cream lines, and one burnt-orange accent reserved for the
// player's car. No blue-purple gradient anywhere.

import { track, WORLD_W, WORLD_H, TRACK_HALF, START_DISTANCE, pointAt, headingAt, CREEK_X, BRAKING_ZONES } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

export const SAND = '#c08d54';
export const SAND_DARK = '#a87a48';
export const ASPHALT = '#3a2f26';
export const CREAM = '#f3e9d2';
export const CENTER_LINE = '#d9c9a3';
export const ORANGE = '#ff6a1f';
export const WATER = '#6b7f7a';
export const WOOD = '#7a5230';

function trackPath() {
  const path = new Path2D();
  const pts = track.pts;
  path.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
  path.closePath();
  return path;
}

// One deterministic speckle field, so the ground reads as dirt, not flat fill.
function speckle(ctx, seed) {
  let s = seed;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < 2600; i++) {
    const x = rand() * WORLD_W;
    const y = rand() * WORLD_H;
    const r = 1 + rand() * 3;
    ctx.fillStyle = rand() > 0.5 ? SAND_DARK : '#cfa06a';
    ctx.globalAlpha = 0.16 + rand() * 0.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFinishLine(ctx) {
  const p = pointAt(START_DISTANCE);
  const h = headingAt(START_DISTANCE);
  const cols = 12;
  const rows = 2;
  const cellW = (TRACK_HALF * 2) / cols;
  const cellH = 11;
  ctx.save();
  ctx.translate(p[0], p[1]);
  ctx.rotate(h);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f3e9d2' : '#241c15';
      ctx.fillRect(-TRACK_HALF + c * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function drawCreek(ctx) {
  // The creek runs north-south across the top straight only, so the bridge
  // is the one place the road crosses water: a landmark drivers remember.
  const top = 400;
  const bottom = 700;
  ctx.save();
  ctx.fillStyle = WATER;
  ctx.beginPath();
  ctx.moveTo(CREEK_X - 34, top);
  ctx.bezierCurveTo(CREEK_X - 52, 480, CREEK_X - 20, 560, CREEK_X - 38, bottom);
  ctx.lineTo(CREEK_X + 38, bottom);
  ctx.bezierCurveTo(CREEK_X + 20, 560, CREEK_X + 52, 480, CREEK_X + 34, top);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBridgeDeck(ctx) {
  // Plank deck over the track where it crosses the creek, painted after the
  // asphalt so it sits on top of the road, not under it. The v3 top
  // straight crosses x=1480 at y=589, so the deck sits there.
  ctx.save();
  ctx.translate(CREEK_X, 589);
  ctx.fillStyle = WOOD;
  ctx.fillRect(-46, -TRACK_HALF - 6, 92, TRACK_HALF * 2 + 12);
  ctx.strokeStyle = '#5d3d22';
  ctx.lineWidth = 2;
  for (let x = -46; x <= 46; x += 11.5) {
    ctx.beginPath();
    ctx.moveTo(x, -TRACK_HALF - 6);
    ctx.lineTo(x, TRACK_HALF + 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBushes(ctx) {
  // Fixed decoration, all clear of the asphalt: bushes and tyre stacks.
  // Positions verified against the v3 centreline (lateral > 140, so no
  // bush ever sits on the road): the infield is filled, not left as bare
  // dirt. The fold moved the road, so the v2 positions that landed on the
  // detour or the new right hairpin were moved out of the way.
  const bushes = [
    [300, 300, 46], [2150, 300, 58], [380, 1520, 52], [2200, 1560, 44],
    [1200, 1000, 60], [1250, 850, 38], [900, 1050, 34], [2250, 1450, 40],
    [1100, 850, 40], [1350, 1180, 45], [1500, 850, 36], [800, 850, 30],
    [1000, 1200, 42], [1300, 800, 34], [650, 420, 30], [700, 1000, 36],
    [1950, 980, 38], [2100, 1500, 44], [2200, 400, 46],
    [1000, 300, 40], [300, 1100, 44],
  ];
  for (const [x, y, r] of bushes) {
    ctx.fillStyle = '#6d6b45';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7d7a52';
    ctx.beginPath();
    ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tyre stacks guarding the outside of the hairpins: three on the
  // outside of the new right hairpin, one on the outside of the detour
  // hairpin tip, one on the outside of the sweeper.
  for (const [x, y] of [[2280, 980], [2300, 1060], [2290, 1160], [1900, 900], [2150, 700]]) {
    ctx.fillStyle = '#241c15';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2f26';
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Dirt mounds in the infield: darker sand, so the middle of the loop
  // reads as ground with shape, not one flat fill.
  for (const [x, y, r] of [[1250, 950, 46], [1550, 850, 34], [950, 1150, 40], [1350, 800, 30], [1150, 760, 28]]) {
    ctx.fillStyle = SAND_DARK;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// Braking-zone entry markers: a red band across the asphalt plus cream
// chevrons, 250 units before each hard corner. They tell every driver
// where braking pays — the zone is where a clean entry is earned.
function drawBrakingZones(ctx) {
  ctx.save();
  for (const [from] of BRAKING_ZONES) {
    const p = pointAt(from);
    const h = headingAt(from);
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    // Red band ACROSS the asphalt (10 units along the road, full width
    // across it): the line where braking pays.
    ctx.fillStyle = '#b3372a';
    ctx.fillRect(-5, -TRACK_HALF, 10, TRACK_HALF * 2);
    // Cream chevrons just before the band, pointing in the driving
    // direction: brake here.
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const y of [-50, 0, 50]) {
      ctx.beginPath();
      ctx.moveTo(-34, y - 9);
      ctx.lineTo(-22, y);
      ctx.lineTo(-34, y + 9);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function buildStaticTrack() {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = SAND;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  speckle(ctx, 1234567);
  drawCreek(ctx);
  const path = trackPath();
  // Cream edge first, slightly wider, then asphalt on top: a clean border.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = TRACK_HALF * 2 + 8;
  ctx.stroke(path);
  ctx.strokeStyle = ASPHALT;
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.stroke(path);
  // Dashed centre line, the rally habit that says "road" at a glance.
  ctx.strokeStyle = CENTER_LINE;
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke(path);
  ctx.setLineDash([]);
  drawBrakingZones(ctx);
  drawBridgeDeck(ctx);
  drawFinishLine(ctx);
  drawBushes(ctx);
  return canvas;
}

export function drawCar(ctx, car, isPlayer) {
  const L = car.length || CAR_LENGTH;
  const Wd = car.width || CAR_WIDTH;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Soft shadow under the car, the only shadow in the game.
  ctx.fillStyle = 'rgba(20, 12, 6, 0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L / 2 + 2, Wd / 2 + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: each rival's silhouette is different, so the field reads at a
  // glance — hatch (short, round), sedan (long, low), boxy ute (wide,
  // flat bed), coupe (sleek, low nose), estate wagon (long roof), and the
  // player's rally car with its orange stripe.
  ctx.fillStyle = car.color;
  if (car.body === 'hatch') {
    roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 10);
  } else if (car.body === 'sedan') {
    roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 5);
  } else if (car.body === 'coupe') {
    // Sleek coupe: rounded nose, tapered tail.
    ctx.beginPath();
    ctx.moveTo(-L / 2 + 4, -Wd / 2);
    ctx.lineTo(L / 2 - 8, -Wd / 2);
    ctx.quadraticCurveTo(L / 2 + 2, -Wd / 2, L / 2 + 2, 0);
    ctx.quadraticCurveTo(L / 2 + 2, Wd / 2, L / 2 - 8, Wd / 2);
    ctx.lineTo(-L / 2 + 4, Wd / 2);
    ctx.quadraticCurveTo(-L / 2 - 3, 0, -L / 2 + 4, -Wd / 2);
    ctx.closePath();
  } else if (car.body === 'estate') {
    // Long wagon: square tail, full-length roof line.
    roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 3);
  } else {
    roundRect(ctx, -L / 2, -Wd / 2, L, Wd, 7);
  }
  ctx.fill();
  ctx.strokeStyle = 'rgba(20, 12, 6, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Roof and cabin, shaped per body.
  ctx.fillStyle = car.roofColor;
  if (car.body === 'hatch') {
    roundRect(ctx, -L / 2 + 6, -Wd / 2 + 4, L - 14, Wd - 8, 5);
  } else if (car.body === 'sedan') {
    roundRect(ctx, -L / 2 + 8, -Wd / 2 + 3, L - 16, Wd - 6, 3);
  } else if (car.body === 'coupe') {
    // Low cabin set back from the long nose.
    roundRect(ctx, -L / 2 + 4, -Wd / 2 + 3, L - 20, Wd - 6, 6);
  } else if (car.body === 'estate') {
    // Wagon roof runs nearly the whole car.
    roundRect(ctx, -L / 2 + 4, -Wd / 2 + 3, L - 10, Wd - 6, 2);
  } else if (car.body === 'boxy') {
    // Ute: cab up front, open bed behind it.
    roundRect(ctx, L / 2 - 16, -Wd / 2 + 3, 12, Wd - 6, 2);
    ctx.strokeStyle = 'rgba(20, 12, 6, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-L / 2 + 3, -Wd / 2 + 3, L - 22, Wd - 6);
  } else {
    roundRect(ctx, -8, -Wd / 2 + 4, 20, Wd - 8, 4);
  }
  ctx.fill();
  // Windshield.
  ctx.fillStyle = '#2b2620';
  ctx.fillRect(L / 2 - 14, -Wd / 2 + 5, 5, Wd - 10);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(L / 2 - 2, -Wd / 2 + 2, 3, 5);
  ctx.fillRect(L / 2 - 2, Wd / 2 - 7, 3, 5);
  // Brake glow: red light at the rear while the pedal is down, brighter
  // when the wheels are locked — the frame shows who is braking.
  if (car.braking || car.lockup) {
    ctx.fillStyle = car.lockup ? '#ff2e1f' : '#e23b2e';
    ctx.shadowColor = '#ff2e1f';
    ctx.shadowBlur = car.lockup ? 14 : 12;
    ctx.fillRect(-L / 2 - 1, -Wd / 2 + 2, 4, 5);
    ctx.fillRect(-L / 2 - 1, Wd / 2 - 7, 4, 5);
    ctx.shadowBlur = 0;
  }
  // The player's car carries one orange stripe, so it is findable instantly.
  if (isPlayer) {
    ctx.fillStyle = ORANGE;
    ctx.fillRect(-L / 2 + 4, -3, 8, 6);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawSkids(ctx, skids) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const s of skids) {
    ctx.strokeStyle = `rgba(24, 16, 10, ${s.alpha})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawDust(ctx, particles) {
  ctx.save();
  for (const p of particles) {
    ctx.fillStyle = `rgba(214, 178, 128, ${p.life * 0.6})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.8 - p.life * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Short streaks at the screen edges when the player is flat out: speed you
// can see in the frame, with no sound needed.
export function drawSpeedLines(ctx, speed, angle, w, h, frame) {
  if (speed < 400) return;
  const strength = Math.min(1, (speed - 400) / 160);
  ctx.save();
  ctx.strokeStyle = `rgba(243, 233, 210, ${0.35 * strength})`;
  ctx.lineWidth = 2;
  let seed = frame * 7919;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  for (let i = 0; i < 14; i++) {
    const edge = rand();
    let x;
    let y;
    if (edge < 0.25) { x = rand() * w; y = 0; }
    else if (edge < 0.5) { x = rand() * w; y = h; }
    else if (edge < 0.75) { x = 0; y = rand() * h; }
    else { x = w; y = rand() * h; }
    const len = 26 + rand() * 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - dx * len, y - dy * len);
    ctx.stroke();
  }
  ctx.restore();
}
