// rivals.js — three AI rivals that stay in the fight the whole race.
// v2: the three cars are no longer the same car in different paint. Each
// one has its own handling profile AND its own silhouette, so the field is
// decided by driving, not by rubber-banding:
//   Sari — hatchback, high grip, low top speed: wins the corners.
//   Bimo — sedan, high top speed, low grip: wins the straights.
//   Raka — boxy ute, balanced: quick everywhere, best nowhere.
// Each rival also makes a real mistake about once a lap: it locks up
// before a corner and runs wide, so overtaking chances are earned, not
// handed out by the rubber band (which stays small and capped).

import { Car } from './car.js';
import { pointAt, headingAt, turnAhead, track, nextCornerAfter } from './track.js';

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
    this.mistakeAt = Infinity; // absolute progress of the next lock-up
    this.lockupUntil = -1;
  }

  place(x, y, angle) {
    this.car.place(x, y, angle);
    // First mistake at the next hard corner after the start, so every race
    // has one early: the field is never decided by the grid alone.
    // Progress starts at ~track.length - 40 (the grid sits just before the
    // line), so the target is an absolute progress past the line.
    this.rng = makeRng(1234 + this.index * 777);
    this.mistakeAt = nextCornerAfter(track.length - 40 + 200 + this.rng() * 600);
    this.lockupUntil = -1;
    this.car.lockup = false;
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
  update(dt, playerGap, time, lap) {
    const car = this.car;
    const progress = (lap - 1) * track.length + car.trackDistance;

    // A mistake: lock the wheels before a corner and run wide. The car
    // keeps its heading while the road turns away, so it leaves the line,
    // scrubs speed on the dirt, and the driver behind gets a real chance.
    if (time < this.lockupUntil) {
      car.lockup = true;
      return car.update({ throttle: 0, brake: 1, steer: 0 }, dt);
    }
    if (car.lockup) car.lockup = false;
    if (progress >= this.mistakeAt) {
      this.lockupUntil = time + 0.9;
      car.lockup = true;
      // Next mistake at a corner roughly a lap from now.
      this.mistakeAt = nextCornerAfter(progress + track.length * (0.85 + this.rng() * 0.5));
      return car.update({ throttle: 0, brake: 1, steer: 0 }, dt);
    }

    const ahead = 90 + Math.abs(car.speed) * 0.32;
    const target = pointAt(car.trackDistance + ahead);
    const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
    let steer = angleDiff(desired, car.angle) / 0.9;
    steer = Math.max(-1, Math.min(1, steer));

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

    // A little human wobble so the three rivals do not drive one line.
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
