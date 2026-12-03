// main.js — Mudlight Rally: the game loop, the race rules and the camera.
// States: menu, countdown, racing, finished. A lap counts only after the car
// has crossed all three checkpoints in order, so the checkered line means
// something: cutting across the infield never earns a lap.

import { Car } from './car.js';
import { makeRivals } from './rivals.js';
import { track, pointAt, headingAt, turnAhead, startPose, CHECKPOINTS, WORLD_W, WORLD_H } from './track.js';
import { buildStaticTrack, drawCar, drawSkids, drawDust, drawSpeedLines } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { drawHud, drawMenu, drawResults, drawLights } from './hud.js';

const W = 1280;
const H = 720;
const LAPS = 3;
const RACERS = 6;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const audio = new AudioEngine();
const staticTrack = buildStaticTrack();

const player = new Car('#ff6a1f', '#f3e9d2');
const rivals = makeRivals();

let state = 'menu';
let countdownT = 0;
let countdownStep = -1;
let raceTime = 0;
let lapStartTime = 0;
let bestLap = 0;
let playerLap = 1;
let playerCheckpoint = 0;
let playerFinished = false;
let playerFinishTime = 0;
let message = '';
let messageSub = '';
let messageColor = '#f3e9d2';
let messageUntil = 0;
let skids = [];
let dust = [];
let frameCount = 0;
// Overview framing: the camera scale fills the frame width with the world,
// and the vertical centre sits on the track (445–1465), so the whole loop
// is visible with no letterbox bars on either side.
let camX = WORLD_W / 2;
let camY = 955;
let camScale = W / WORLD_W;
let camOverview = false;
let menuButtons = null;
let resultButtons = null;
let resultData = null;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

// --- race progress ---------------------------------------------------------

function makeProgress() {
  return { lap: 1, checkpoint: 0, finished: false, finishTime: 0, prevDist: 0 };
}

function advanceProgress(p, car, now) {
  const d = car.trackDistance;
  const old = p.prevDist;
  let delta = d - old;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  p.prevDist = d;
  // Checkpoints in order, measured inside the current lap.
  if (p.checkpoint < CHECKPOINTS.length && d >= CHECKPOINTS[p.checkpoint] && old < CHECKPOINTS[p.checkpoint]) {
    p.checkpoint++;
  }
  // Crossing the line only counts with every checkpoint done.
  if (delta > 0 && old > track.length - 200 && d < 200 && p.checkpoint === CHECKPOINTS.length) {
    p.lap++;
    p.checkpoint = 0;
  }
  return p;
}

function progressOf(p, car) {
  return (p.lap - 1) * track.length + car.trackDistance;
}

// Traffic for rival i: every other car on track (player included), as
// progress/speed/lateral triples, so rivals can fight each other for
// position instead of only chasing the player.
function trafficFor(i) {
  const all = [
    { progress: progressOf(playerProgress, player), speed: player.speed, lateral: player.lateral },
    ...rivals.map((r, j) => ({
      progress: progressOf(rivalProgress[j], r.car),
      speed: r.car.speed,
      lateral: r.car.lateral,
    })),
  ];
  return all.filter((_, j) => j !== i + 1);
}

const playerProgress = makeProgress();
const rivalProgress = rivals.map(() => makeProgress());

// --- staging ---------------------------------------------------------------

function placeOnGrid() {
  // Six cars on the grid: four across the front row, two behind them.
  const lanes = [-63, -21, 21, 63];
  const cars = [player, ...rivals.map((r) => r.car)];
  cars.forEach((car, i) => {
    const pose = startPose(lanes[i % 4]);
    car.place(pose.x - Math.cos(pose.angle) * (i < 4 ? 0 : 70), pose.y - Math.sin(pose.angle) * (i < 4 ? 0 : 70), pose.angle);
  });
  playerProgress.prevDist = player.trackDistance;
  rivals.forEach((r, i) => { rivalProgress[i].prevDist = r.car.trackDistance; });
}

function autoInput(car, time) {
  const ahead = 90 + Math.abs(car.speed) * 0.32;
  const target = pointAt(car.trackDistance + ahead);
  const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
  let steer = desired - car.angle;
  while (steer > Math.PI) steer -= Math.PI * 2;
  while (steer < -Math.PI) steer += Math.PI * 2;
  steer = Math.max(-1, Math.min(1, steer / 0.9));
  // Brake early for a hard turn ahead, like the rivals do. Corner speeds
  // follow the same grip rule as the rivals (player grip 8.0: hard
  // 240+8x16=368, medium 360+8x12=456): the staged player is a decent
  // driver who brakes for the entry and carries speed through the corner,
  // not a backmarker crawling at 300.
  const turn = Math.abs(turnAhead(car.trackDistance, 260));
  let targetSpeed = 560;
  if (turn > 0.55) targetSpeed = 368;
  else if (turn > 0.3) targetSpeed = 456;
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 30 ? 1 : 0,
    steer,
  };
}

function stepRace(dt, playerInput) {
  raceTime += dt;
  const pEvents = player.update(playerInput, dt);
  recordMarks(player, pEvents, dt);
  advanceProgress(playerProgress, player, raceTime);
  if (playerProgress.lap > playerLap) {
    const lapTime = raceTime - lapStartTime;
    if (!bestLap || lapTime < bestLap) bestLap = lapTime;
    lapStartTime = raceTime;
    playerLap = playerProgress.lap;
    if (playerLap === LAPS) showMessage('FINAL LAP', '', '#ff6a1f', 2.5);
  }
  if (playerLap > LAPS && !playerFinished) {
    playerFinished = true;
    playerFinishTime = raceTime;
    showMessage('FINISH', '', '#ff6a1f', 3);
  }
  rivals.forEach((r, i) => {
    const gap = progressOf(playerProgress, player) - progressOf(rivalProgress[i], r.car);
    const events = r.update(dt, gap, raceTime, rivalProgress[i].lap, trafficFor(i));
    recordMarks(r.car, events, dt);
    advanceProgress(rivalProgress[i], r.car, raceTime);
    if (rivalProgress[i].lap > LAPS && !rivalProgress[i].finished) {
      rivalProgress[i].finished = true;
      rivalProgress[i].finishTime = raceTime;
    }
  });
  // Live standings: most progress first.
  const all = [
    { name: 'You', progress: progressOf(playerProgress, player), finished: playerFinished, time: playerFinishTime },
    ...rivals.map((r, i) => ({ name: r.name, progress: progressOf(rivalProgress[i], r.car), finished: rivalProgress[i].finished, time: rivalProgress[i].finishTime })),
  ];
  all.sort((a, b) => b.progress - a.progress);
  return all;
}

function recordMarks(car, events, dt) {
  if (events.skid) {
    const wheels = car.rearWheels();
    const prev = car._prevWheels || wheels;
    wheels.forEach((w, i) => {
      skids.push({ x1: prev[i][0], y1: prev[i][1], x2: w[0], y2: w[1], alpha: 0.85 });
    });
    if (skids.length > 900) skids.splice(0, skids.length - 900);
    car._prevWheels = wheels;
  } else {
    car._prevWheels = null;
  }
  if (events.dust || events.skid) {
    const [rx, ry] = car.rearAxle();
    for (let i = 0; i < 3; i++) {
      dust.push({
        x: rx + (Math.random() - 0.5) * 24,
        y: ry + (Math.random() - 0.5) * 24,
        vx: (Math.random() - 0.5) * 50,
        vy: (Math.random() - 0.5) * 50,
        life: 1,
        size: 7 + Math.random() * 9,
      });
    }
    if (dust.length > 240) dust.splice(0, dust.length - 240);
  }
  for (const s of skids) s.alpha -= dt * 0.012;
  skids = skids.filter((s) => s.alpha > 0.03);
  for (const p of dust) {
    p.life -= dt * 0.9;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  dust = dust.filter((p) => p.life > 0);
}

function showMessage(text, sub, color, seconds) {
  message = text;
  messageSub = sub;
  messageColor = color;
  messageUntil = raceTime + seconds;
}

function playerPosition(standings) {
  return standings.findIndex((s) => s.name === 'You') + 1;
}

// --- race control ----------------------------------------------------------

function startCountdown() {
  placeOnGrid();
  skids = [];
  dust = [];
  raceTime = 0;
  lapStartTime = 0;
  bestLap = 0;
  playerLap = 1;
  playerCheckpoint = 0;
  playerFinished = false;
  playerFinishTime = 0;
  playerProgress.lap = 1;
  playerProgress.checkpoint = 0;
  playerProgress.finished = false;
  rivalProgress.forEach((p) => { p.lap = 1; p.checkpoint = 0; p.finished = false; });
  state = 'countdown';
  countdownT = 0;
  countdownStep = -1;
  message = '';
  resultData = null;
  camOverview = false;
}

function toMenu() {
  state = 'menu';
  camOverview = false;
}

function finishRace(standings) {
  state = 'finished';
  const rows = standings.map((s) => ({
    name: s.name,
    time: s.finished ? s.time : raceTime,
  }));
  resultData = {
    position: playerPosition(standings),
    totalTime: playerFinishTime || raceTime,
    bestLap,
    standings: rows,
  };
}

// --- screenshot staging ----------------------------------------------------
// ?shot=1..4 renders a real frame of the game after driving it forward with
// the same autopilot the rivals use, so every screenshot is the game itself
// playing, not a posed mockup.
//
// Honest timers: shots 2–4 first drive one real lap from the grid (the
// warm-up), so TIME and Best lap are numbers the game actually drove —
// never a staged 00:02.2 with a `--:--` best lap. The warm-up lap is kept
// across the teleport; only the staged finish crossing is excluded from the
// best lap, because that crossing is a partial lap.
function warmUp() {
  placeOnGrid();
  state = 'racing';
  raceTime = 0;
  lapStartTime = 0;
  bestLap = 0;
  playerLap = 1;
  // Drive until lap 2 (one real lap done, best lap set), at most 40 s.
  // The v3 lap is ~14 s, so the cap leaves room for a slow first lap.
  for (let s = 0; s < 40; s++) {
    simulate(1.0);
    if (playerProgress.lap >= 2) break;
  }
  return bestLap;
}

function stageShot(n) {
  camOverview = n === 1;
  if (n === 1) {
    placeOnGrid();
    state = 'racing';
    raceTime = 0;
    lapStartTime = 0;
    // Drive the whole field for 26 seconds of race time: the cover shows a
    // real mid-race spread, lap 2, on the road, not a grid lineup.
    simulate(26);
    playerLap = Math.min(playerProgress.lap, LAPS);
  } else if (n === 2) {
    // Detour hairpin (the fold): warm up one real lap, then a rolling
    // start just before the hairpin tip with the field tight. The player
    // brakes for the entry and holds the brake through the frame (brake
    // glow and skid marks), and Raka locks up and runs wide off the
    // racing line. The frame is frozen after staging, so the glow is
    // caught mid-brake. The detour hairpin entry is at 1100; the braking
    // zone starts at 850.
    warmUp();
    placeAtDistance(850, 2, 30, 8);
    giveSpeed(player, 420);
    // Raka enters faster (450) and locks up for 1.8 s — longer than the
    // staged sim — so in the frozen frame he is still locked, glowing,
    // and well wide of the racing line on the sand.
    giveSpeed(rivals[2].car, 450);
    rivals[2].forceLockup(raceTime, 1.8);
    state = 'racing';
    const t0 = raceTime;
    simulate(1.2, (t) => {
      const e = t - t0;
      if (e >= 0.3) return { throttle: 0, brake: 1, steer: -1 };
      return autoInput(player, t);
    });
    playerLap = Math.min(playerProgress.lap, LAPS);
  } else if (n === 3) {
    // Top straight over the plank bridge: warm up one real lap, then flat
    // out with the six-car field bunched and close, each rival visibly a
    // different car. The bridge crossing is at 3210; a short 0.6 s roll
    // from 3000 puts the field on the bridge in the frozen frame.
    warmUp();
    placeAtDistance(3000, 2);
    state = 'racing';
    simulate(0.6);
    playerLap = Math.min(playerProgress.lap, LAPS);
  } else {
    // Finish: warm up one real lap, then lap 3, just short of the line,
    // with the rivals dropped well back so the player crosses clearly
    // ahead. The staged crossing is a partial lap, so it must not set a
    // best lap: the warm-up best lap is restored instead.
    const warmBest = warmUp();
    placeAtDistance(track.length - 260, LAPS, 110, 45);
    playerProgress.checkpoint = CHECKPOINTS.length;
    rivalProgress.forEach((p) => { p.checkpoint = CHECKPOINTS.length; });
    state = 'racing';
    simulate(0.8);
    // Match the lap counter to the staged progress so the live loop does
    // not "complete" the same lap again and invent a best lap from it.
    playerLap = playerProgress.lap;
    lapStartTime = raceTime;
    bestLap = warmBest;
    showMessage('FINISH', '', '#ff6a1f', 3);
  }
  camX = player.x;
  camY = player.y;
  // Follow-cam zoom for the close shots; the cover keeps the overview,
  // centred on the track (not on the player) so the whole loop is in frame.
  if (n > 1) {
    camScale = 0.75;
  } else {
    camX = WORLD_W / 2;
    camY = 955;
    camScale = W / WORLD_W;
  }
  // The staged frame is frozen, so the live camera clamp never runs:
  // clamp here, or the view overflows the world into dark background.
  clampCameraToWorld();
}

function placeAtDistance(d, lap = 1, gap = 46, speedStep = 12) {
  const lanes = [-63, -21, 21, 63];
  const cars = [player, ...rivals.map((r) => r.car)];
  cars.forEach((car, i) => {
    const dist = d - i * gap;
    const p = pointAt(dist);
    const h = headingAt(dist);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    car.place(p[0] + nx * lanes[i % 4], p[1] + ny * lanes[i % 4], h);
    // Rolling start so the staged frame shows the field racing, not parked.
    giveSpeed(car, 400 - i * speedStep);
  });
  playerProgress.prevDist = player.trackDistance;
  playerProgress.lap = lap;
  playerProgress.checkpoint = 0;
  rivals.forEach((r, i) => {
    rivalProgress[i].prevDist = r.car.trackDistance;
    rivalProgress[i].lap = lap;
    rivalProgress[i].checkpoint = 0;
  });
  skids = [];
  dust = [];
}

// Rolling start for a staged shot: place the car already moving.
function giveSpeed(car, v) {
  car.speed = v;
  car.vx = Math.cos(car.angle) * v;
  car.vy = Math.sin(car.angle) * v;
}

function simulate(seconds, playerInputFn) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let s = 0; s < steps; s++) {
    raceTime += dt;
    const input = playerInputFn ? playerInputFn(raceTime) : autoInput(player, raceTime);
    const pEvents = player.update(input, dt);
    recordMarks(player, pEvents, dt);
    advanceProgress(playerProgress, player, raceTime);
    if (playerProgress.lap > playerLap) {
      const lapTime = raceTime - lapStartTime;
      if (!bestLap || lapTime < bestLap) bestLap = lapTime;
      lapStartTime = raceTime;
      playerLap = playerProgress.lap;
    }
    if (playerProgress.lap > LAPS && !playerFinished) {
      playerFinished = true;
      playerFinishTime = raceTime;
    }
    rivals.forEach((r, i) => {
      const gap = progressOf(playerProgress, player) - progressOf(rivalProgress[i], r.car);
      const events = r.update(dt, gap, raceTime, rivalProgress[i].lap, trafficFor(i));
      recordMarks(r.car, events, dt);
      advanceProgress(rivalProgress[i], r.car, raceTime);
    });
  }
}

// --- camera ----------------------------------------------------------------

// Keep the view inside the world: outside it there is only the page
// background, and the road must stay in frame.
function clampCameraToWorld() {
  const vw = W / camScale;
  const vh = H / camScale;
  camX = vw >= WORLD_W ? WORLD_W / 2 : Math.max(vw / 2, Math.min(WORLD_W - vw / 2, camX));
  camY = vh >= WORLD_H ? WORLD_H / 2 : Math.max(vh / 2, Math.min(WORLD_H - vh / 2, camY));
}

function updateCamera(dt) {
  if (camOverview) {
    camX = WORLD_W / 2;
    camY = 955;
    camScale = W / WORLD_W;
    return;
  }
  const look = 0.35;
  const tx = player.x + Math.cos(player.angle) * player.speed * look;
  const ty = player.y + Math.sin(player.angle) * player.speed * look;
  const k = Math.min(1, dt * 4.5);
  camX += (tx - camX) * k;
  camY += (ty - camY) * k;
  // Zoom out a touch on the straights, so speed reads and the road ahead
  // stays visible: 0.82 in the corners, 0.64 flat out.
  const speedFactor = Math.min(1, Math.abs(player.speed) / 560);
  camScale += ((0.82 - speedFactor * 0.18) - camScale) * Math.min(1, dt * 2);
  clampCameraToWorld();
}

// --- frame -----------------------------------------------------------------

let last = performance.now();

function frame(now) {
  const dt = Math.min(1 / 30, Math.max(0.001, (now - last) / 1000));
  last = now;
  frameCount++;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

function update(dt) {
  const click = input.takeClick();
  if (click) audio.ensure();
  if (input.pressed('m') && !update._mPrev) audio.toggleMute();
  update._mPrev = input.pressed('m');

  // Screenshot staging (?shot=N): the frame is the staged state, frozen —
  // the brake glow, the lock-up and the positions are exactly what was
  // staged, not whatever the autopilot does in the next second.
  if (shot) return;
  if (state === 'menu') {
    if (menuButtons && click) {
      const b = menuButtons.startBtn;
      if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
        audio.ensure();
        startCountdown();
      }
    }
    if (input.pressed('enter')) {
      audio.ensure();
      startCountdown();
    }
    return;
  }

  if (state === 'countdown') {
    countdownT += dt;
    const step = Math.floor(countdownT);
    if (step !== countdownStep) {
      countdownStep = step;
      audio.ensure();
      audio.beep(false);
    }
    if (countdownT >= 3) {
      state = 'racing';
      audio.beep(true);
      showMessage('GO!', '', '#ff6a1f', 1);
    }
    updateCamera(dt);
    return;
  }

  if (state === 'racing') {
    if (input.pressed('r')) {
      startCountdown();
      return;
    }
    if (input.pressed('escape')) {
      toMenu();
      return;
    }
    audio.ensure();
    const auto = shot || params.get('autoplay');
    const standings = stepRace(dt, auto ? autoInput(player, raceTime) : input.drive());
    audio.update(player.speed, player.skidding, true);
    if (raceTime > messageUntil) {
      message = '';
      messageSub = '';
    }
    updateCamera(dt);
    // Everyone home: show the results once the player is done. In shot mode
    // the frame must stay on the road, so the results screen never appears.
    if (playerFinished && raceTime > playerFinishTime + 2.5 && !shot) finishRace(standings);
    return;
  }

  if (state === 'finished') {
    if (resultButtons && click) {
      const rb = resultButtons.restartBtn;
      const mb = resultButtons.menuBtn;
      if (click.x >= rb.x && click.x <= rb.x + rb.w && click.y >= rb.y && click.y <= rb.y + rb.h) startCountdown();
      else if (click.x >= mb.x && click.x <= mb.x + mb.w && click.y >= mb.y && click.y <= mb.y + mb.h) toMenu();
    }
    if (input.pressed('r') || input.pressed('enter')) startCountdown();
    updateCamera(dt);
  }
}

function render() {
  ctx.fillStyle = '#241c15';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camScale, camScale);
  ctx.translate(-camX, -camY);
  ctx.drawImage(staticTrack, 0, 0);
  drawSkids(ctx, skids);
  drawDust(ctx, dust);
  for (const r of rivals) drawCar(ctx, r.car, false);
  drawCar(ctx, player, true);
  ctx.restore();
  drawSpeedLines(ctx, player.speed, player.angle, W, H, frameCount);

  if (state === 'menu') {
    menuButtons = drawMenu(ctx, { x: input.mouseX, y: input.mouseY });
    return;
  }
  const standings = currentStandings();
  const hudState = {
    lap: Math.min(playerLap, LAPS),
    laps: LAPS,
    speedKmh: player.kmh(),
    position: playerPosition(standings),
    racers: RACERS,
    time: raceTime,
    bestLap,
    message: state === 'countdown' ? String(Math.max(1, 3 - Math.floor(countdownT))) : message,
    messageSub,
    messageColor,
    cars: [
      { x: player.x, y: player.y, color: '#ff6a1f', isPlayer: true },
      ...rivals.map((r) => ({ x: r.car.x, y: r.car.y, color: r.car.color, isPlayer: false })),
    ],
  };
  drawHud(ctx, hudState);
  if (state === 'countdown') drawLights(ctx, Math.floor(countdownT) + 1);
  if (state === 'finished' && resultData) {
    resultButtons = drawResults(ctx, resultData, { x: input.mouseX, y: input.mouseY });
  }
}

function currentStandings() {
  const all = [
    { name: 'You', progress: progressOf(playerProgress, player) },
    ...rivals.map((r, i) => ({ name: r.name, progress: progressOf(rivalProgress[i], r.car) })),
  ];
  all.sort((a, b) => b.progress - a.progress);
  return all;
}

// Boot: place the field on the grid so the menu already shows the track
// behind it, then run. Shot mode jumps straight into a staged race frame.
placeOnGrid();
if (shot) {
  const n = parseInt(shot, 10);
  if (n >= 1 && n <= 4) stageShot(n);
}
requestAnimationFrame(frame);
