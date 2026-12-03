// rivals.js — five AI rivals that stay in the fight the whole race.
// v3: the field grows from 4 cars to 6, and the two new cars are real
// drivers, not paint swaps. Each one has its own handling profile AND its
// own silhouette, so the field is decided by driving, not by rubber-banding:
//   Sari — hatchback, high grip, low top speed: wins the corners.
//   Bimo — sedan, high top speed, low grip: wins the straights.
//   Raka — boxy ute, balanced: quick everywhere, best nowhere.
//   Dini — coupe, fast and nervous: quickest on a clean lap, loses time
//     whenever it has to brake twice for the same corner.
//   Agus — estate wagon, heavy and steady: slowest on one lap, never
//     makes an unforced mistake, so he is always there at the end.
// Mistakes are emergent in v3, not scheduled: at every hard-corner entry
// a rival rolls against its entry speed, so a lock-up is something the
// driving caused (too fast into the braking zone), not a script that fires
// once a lap. Rivals also fight each other: each one holds its own line
// through the corners and moves off it to pass a slower car ahead, so the
// back of the field is a race, not a procession.

import { Car } from './car.js';
import { pointAt, headingAt, turnAhead, track, CORNER_ENTRIES } from './track.js';

const RIVAL_DEFS = [
  {
    color: '#efe3c2', roof: '#c9b98a', skill: 0.97, name: 'Sari',
    profile: { topSpeed: 520, accel: 700, grip: 9.5, steerRate: 2.9, driftGrip: 2.8, length: 40, width: 24, body: 'hatch' },
  },
  {
    color: '#7d8b6f', roof: '#5d6b52', skill: 0.93, name: 'Bimo',
    profile: { topSpeed: 600, accel: 560, grip: 7.0, steerRate: 2.4, driftGrip: 2.2, length: 50, width: 22, body: 'sedan' },
  },
  {
    color: '#b06a52', roof: '#8a4f3c', skill: 0.89, name: 'Raka',
    profile: { topSpeed: 565, accel: 640, grip: 8.0, steerRate: 2.6, driftGrip: 2.4, length: 46, width: 28, body: 'boxy' },
  },
  {
    color: '#d9a441', roof: '#a87f2e', skill: 0.95, name: 'Dini',
    profile: { topSpeed: 590, accel: 660, grip: 7.4, steerRate: 3.0, driftGrip: 2.1, length: 48, width: 22, body: 'coupe' },
  },
  {
    color: '#5f7a6e', roof: '#46604f', skill: 0.86, name: 'Agus',
    profile: { topSpeed: 540, accel: 580, grip: 8.6, steerRate: 2.5, driftGrip: 2.6, length: 52, width: 24, body: 'estate' },
  },
];

// Small seeded RNG per rival, so mistakes are repeatable within a race
// instead of changing every frame a run is replayed.
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Rival {
  constructor(def, index) {
    this.car = new Car(def.color, def.roof, def.profile);
    this.name = def.name;
    this.skill = def.skill;
    this.topSpeed = def.profile.topSpeed;
    this.grip = def.profile.grip;
    this.finished = false;
    this.finishTime = 0;
    this.wobble = Math.random() * Math.PI * 2;
    this.index = index;
    this.rng = makeRng(1234 + index * 777);
    // Each rival holds its own line through the corners: a fixed lateral
    // offset from the centreline, seeded per rival, so the field does not
    // drive one single line. Agus, the steady one, holds the middle.
    this.lineOffset = def.name === 'Agus' ? 0 : (this.rng() - 0.5) * 90;
    this.lockupUntil = -1;
    this.prevProgress = 0;
  }

  place(x, y, angle) {
    this.car.place(x, y, angle);
    // Fresh seeded stream per race: the mistake rolls below are repeatable
    // in sequence, so the same race plays the same mistakes.
    this.rng = makeRng(1234 + this.index * 777);
    // Skip the constructor's line-offset roll so the stream lines up.
    this.rng();
    this.lockupUntil = -1;
    this.car.lockup = false;
    this.prevProgress = (track.length - 40);
  }

  // Force a lock-up right now (screenshot staging only). dur is how long
  // the lock-up lasts; the staged frame is frozen, so a lock-up longer
  // than the staged sim is still visibly locked in the final frame.
  forceLockup(now, dur = 1.2) {
    this.lockupUntil = now + dur;
    this.car.lockup = true;
  }

  // playerGap: player track progress minus this rival's, in world units.
  // Positive means the player is ahead. lap is this rival's current lap,
  // tracked by the race loop (the class does not own the lap count).
  // traffic: [{ progress, speed, lateral }] for every other car on track,
  // so rivals fight each other instead of only chasing the player.
  update(dt, playerGap, time, lap, traffic) {
    const car = this.car;
    const progress = (lap - 1) * track.length + car.trackDistance;

    // A mistake: lock the wheels before a corner and run wide. The car
    // keeps its heading while the road turns away, so it leaves the line,
    // scrubs speed on the dirt, and the driver behind gets a real chance.
    if (time < this.lockupUntil) {
      car.lockup = true;
      this.prevProgress = progress;
      return car.update({ throttle: 0, brake: 1, steer: 0 }, dt);
    }
    if (car.lockup) car.lockup = false;
    // Emergent, not scheduled: at every hard-corner entry the rival rolls
    // against its entry speed. Coming in too hot is what locks the wheels;
    // a careful entry almost never does. Agus (skill 0.86, steady) rolls
    // with a lower base chance, so his mistakes are rare by character.
    for (const entry of CORNER_ENTRIES) {
      const absEntry = (lap - 1) * track.length + entry;
      if (this.prevProgress < absEntry && progress >= absEntry) {
        const over = Math.max(0, Math.min(1, (Math.abs(car.speed) - 300) / 300));
        const base = this.name === 'Agus' ? 0.06 : 0.15;
        if (this.rng() < base + 0.45 * over) {
          this.lockupUntil = time + 0.9;
          car.lockup = true;
          this.prevProgress = progress;
          return car.update({ throttle: 0, brake: 1, steer: 0 }, dt);
        }
      }
    }
    this.prevProgress = progress;

    // Brake early for a hard turn ahead — and the corner speed now depends
    // on grip, so the hatch carries speed where the sedan has to lift.
    const turn = Math.abs(turnAhead(car.trackDistance, 260));
    let targetSpeed = this.topSpeed * this.skill;
    if (turn > 0.55) targetSpeed = 240 + this.grip * 16;
    else if (turn > 0.3) targetSpeed = 360 + this.grip * 12;

    // Rubber band, capped so it never looks rigged.
    if (playerGap > 500) targetSpeed *= 1.12;
    else if (playerGap > 250) targetSpeed *= 1.06;
    else if (playerGap < -500) targetSpeed *= 0.9;
    else if (playerGap < -250) targetSpeed *= 0.95;

    // Traffic: a slower car directly ahead is something to pass, not to
    // queue behind. Move to the side with room and carry a little extra
    // speed while alongside; otherwise hold this rival's own line.
    let lineOffset = this.lineOffset;
    if (traffic) {
      let ahead = null;
      for (const t of traffic) {
        const gap = t.progress - progress;
        if (gap > 10 && gap < 170 && (!ahead || gap < ahead.gap)) ahead = { gap, ...t };
      }
      if (ahead && ahead.speed < targetSpeed) {
        lineOffset = ahead.lateral >= car.lateral ? -55 : 55;
        targetSpeed *= 1.04;
      }
    }

    const ahead = 90 + Math.abs(car.speed) * 0.32;
    const targetD = car.trackDistance + ahead;
    const target = pointAt(targetD);
    const h = headingAt(targetD);
    const nx = -Math.sin(h);
    const ny = Math.cos(h);
    const desired = Math.atan2(target[1] + ny * lineOffset - car.y, target[0] + nx * lineOffset - car.x);
    let steer = angleDiff(desired, car.angle) / 0.9;
    steer = Math.max(-1, Math.min(1, steer));

    // A little human wobble so the five rivals do not drive one line.
    const wob = Math.sin(time * 0.7 + this.wobble) * 0.08;
    steer = Math.max(-1, Math.min(1, steer + wob));

    const input = {
      throttle: car.speed < targetSpeed ? 1 : 0,
      brake: car.speed > targetSpeed + 30 ? 1 : 0,
      steer,
    };
    return car.update(input, dt);
  }

  // Progress used for the live standings: laps completed, then distance.
  progress(lap) {
    return (lap - 1) * track.length + this.car.trackDistance;
  }
}

export function makeRivals() {
  return RIVAL_DEFS.map((d, i) => new Rival(d, i));
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
