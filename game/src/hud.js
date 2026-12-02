// hud.js — every number and button the player sees, drawn on the canvas so
// it is in the screenshots too. One rule governs the layout: the lap counter,
// the speed readout, the race position and the finish line must all be
// readable in a single frame, so they never hide behind a menu or a panel.

import { track, pointAt, WORLD_W, WORLD_H } from './track.js';
import { CREAM, ORANGE } from './render.js';

const W = 1280;
const H = 720;

function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(32, 22, 14, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
}

// The live race HUD. state: { lap, laps, speedKmh, position, racers,
// time, bestLap, message, messageSub }.
export function drawHud(ctx, s) {
  // Lap counter, top left: the biggest number on screen.
  panel(ctx, 20, 16, 220, 92);
  ctx.fillStyle = CREAM;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('LAP', 38, 42);
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(`${s.lap}/${s.laps}`, 38, 86);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillStyle = ORANGE;
  ctx.fillText(`${ordinal(s.position)} of ${s.racers}`, 150, 84);

  // Speed readout, top right.
  panel(ctx, W - 240, 16, 220, 92);
  ctx.fillStyle = CREAM;
  ctx.textAlign = 'right';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('SPEED', W - 38, 42);
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText(`${s.speedKmh}`, W - 96, 86);
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.fillText('km/h', W - 38, 84);

  // Race timer and best lap, top centre.
  panel(ctx, W / 2 - 110, 16, 220, 92);
  ctx.textAlign = 'center';
  ctx.fillStyle = CREAM;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('TIME', W / 2, 42);
  ctx.font = '700 30px system-ui, sans-serif';
  ctx.fillText(fmtTime(s.time), W / 2, 78);
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = '#d9c9a3';
  ctx.fillText(`Best lap ${fmtTime(s.bestLap)}`, W / 2, 100);

  // Centre message: countdown, final lap, finish.
  if (s.message) {
    ctx.textAlign = 'center';
    ctx.font = '700 64px system-ui, sans-serif';
    ctx.fillStyle = s.messageColor || CREAM;
    ctx.shadowColor = 'rgba(20, 12, 6, 0.8)';
    ctx.shadowBlur = 12;
    ctx.fillText(s.message, W / 2, 300);
    ctx.shadowBlur = 0;
    if (s.messageSub) {
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillStyle = CREAM;
      ctx.fillText(s.messageSub, W / 2, 340);
    }
  }

  drawMinimap(ctx, s.cars);
  // Controls reminder, bottom left, small and out of the road.
  ctx.textAlign = 'left';
  ctx.font = '400 14px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(243, 233, 210, 0.75)';
  ctx.fillText('Arrows or WASD to drive, R to restart, M to mute', 20, H - 18);
}

function drawMinimap(ctx, cars) {
  const mw = 210;
  const mh = 150;
  const x0 = W - mw - 20;
  const y0 = H - mh - 20;
  panel(ctx, x0, y0, mw, mh);
  const scale = Math.min((mw - 24) / WORLD_W, (mh - 24) / WORLD_H);
  const ox = x0 + (mw - WORLD_W * scale) / 2;
  const oy = y0 + (mh - WORLD_H * scale) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, y0, mw, mh);
  ctx.clip();
  ctx.strokeStyle = '#d9c9a3';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const pts = track.pts;
  ctx.moveTo(ox + pts[0][0] * scale, oy + pts[0][1] * scale);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(ox + pts[i][0] * scale, oy + pts[i][1] * scale);
  ctx.closePath();
  ctx.stroke();
  // Finish line tick on the minimap.
  const fp = pointAt(0);
  ctx.fillStyle = CREAM;
  ctx.fillRect(ox + fp[0] * scale - 4, oy + fp[1] * scale - 4, 8, 8);
  for (const c of cars) {
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(ox + c.x * scale, oy + c.y * scale, c.isPlayer ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (c.isPlayer) {
      ctx.strokeStyle = CREAM;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Start lights: three lamps that turn red, then green on GO.
export function drawLights(ctx, lit) {
  const cx = W / 2;
  const cy = 210;
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 64;
    ctx.fillStyle = '#241c15';
    ctx.beginPath();
    ctx.arc(x, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < lit ? '#e23b2e' : '#4a3a2c';
    ctx.beginPath();
    ctx.arc(x, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  }
}

function button(ctx, rect, label, hover) {
  ctx.fillStyle = hover ? ORANGE : '#e85d14';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  ctx.fillStyle = '#241c15';
  ctx.textAlign = 'center';
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 8);
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// Menu screen. Returns the start button rect for hit-testing.
export function drawMenu(ctx, mouse) {
  ctx.fillStyle = 'rgba(32, 22, 14, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = ORANGE;
  ctx.font = '700 84px system-ui, sans-serif';
  ctx.fillText('MUDLIGHT RALLY', W / 2, 210);
  ctx.fillStyle = CREAM;
  ctx.font = '400 24px system-ui, sans-serif';
  ctx.fillText('A dusk rally on dirt and asphalt. Three laps, three rivals.', W / 2, 262);
  ctx.font = '400 19px system-ui, sans-serif';
  ctx.fillStyle = '#d9c9a3';
  ctx.fillText('Arrows or WASD to drive. Brake early for the hairpin,', W / 2, 330);
  ctx.fillText('cut the S-curve on the left, and mind the plank bridge.', W / 2, 358);
  ctx.fillText('A lap counts only after every checkpoint. First across the line wins.', W / 2, 386);
  const startBtn = { x: W / 2 - 130, y: 440, w: 260, h: 64 };
  button(ctx, startBtn, 'START RACE', inside(startBtn, mouse.x, mouse.y));
  ctx.fillStyle = 'rgba(243, 233, 210, 0.75)';
  ctx.font = '400 16px system-ui, sans-serif';
  ctx.fillText('Press Enter or click Start. R restarts, M mutes.', W / 2, 556);
  return { startBtn };
}

// Results screen. Returns restart and menu button rects.
export function drawResults(ctx, result, mouse) {
  ctx.fillStyle = 'rgba(32, 22, 14, 0.78)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = result.position === 1 ? ORANGE : CREAM;
  ctx.font = '700 72px system-ui, sans-serif';
  ctx.fillText(result.position === 1 ? 'YOU WIN' : `FINISHED ${ordinal(result.position)}`, W / 2, 210);
  ctx.fillStyle = CREAM;
  ctx.font = '400 26px system-ui, sans-serif';
  ctx.fillText(`Total time ${fmtTime(result.totalTime)}`, W / 2, 276);
  ctx.fillText(`Best lap ${fmtTime(result.bestLap)}`, W / 2, 314);
  ctx.fillStyle = '#d9c9a3';
  ctx.font = '400 20px system-ui, sans-serif';
  const rows = result.standings.map((r, i) => `${ordinal(i + 1)}  ${r.name}  ${fmtTime(r.time)}`);
  rows.forEach((row, i) => ctx.fillText(row, W / 2, 366 + i * 30));
  const restartBtn = { x: W / 2 - 270, y: 540, w: 250, h: 60 };
  const menuBtn = { x: W / 2 + 20, y: 540, w: 250, h: 60 };
  button(ctx, restartBtn, 'RACE AGAIN', inside(restartBtn, mouse.x, mouse.y));
  button(ctx, menuBtn, 'MENU', inside(menuBtn, mouse.x, mouse.y));
  return { restartBtn, menuBtn };
}

export { fmtTime, ordinal };
