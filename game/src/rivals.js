// rivals.js — three AI rivals that stay in the fight the whole race.
// Each one steers toward a point ahead on the centreline and brakes when the
// track ahead turns hard. Rubber-banding keeps the field close: a rival far
// behind the player gains a little top speed, one far ahead loses a little.
// The band is small on purpose, so a good drive still wins and a bad one loses.

import { Car } from './car.js';
import { pointAt, headingAt, turnAhead, track } from './track.js';

const RIVAL_DEFS = [
  { color: '#efe3c2', roof: '#c9b98a', skill: 0.97, name: 'Sari' },
  { color: '#7d8b6f', roof: '#5d6b52', skill: 0.93, name: 'Bimo' },
  { color: '#b06a52', roof: '#8a4f3c', skill: 0.89, name: 'Raka' },
];

export class Rival {
  constructor(def) {
    this.car = new Car(def.color, def.roof);
    this.name = def.name;
    this.skill = def.skill;
    this.lap = 1;
    this.checkpoint = 0;
    this.finished = false;
    this.finishTime = 0;
    this.wobble = Math.random() * Math.PI * 2;
  }

  place(x, y, angle) {
    this.car.place(x, y, angle);
  }

  // playerGap: player track progress minus this rival's, in world units.
  // Positive means the player is ahead.
  update(dt, playerGap, time) {
    const car = this.car;
    const ahead = 90 + Math.abs(car.speed) * 0.32;
    const target = pointAt(car.trackDistance + ahead);
    const desired = Math.atan2(target[1] - car.y, target[0] - car.x);
    let steer = angleDiff(desired, car.angle) / 0.9;
    steer = Math.max(-1, Math.min(1, steer));

    // Brake early for a hard turn ahead: the corner rewards it, and the
    // rivals visibly slow for the hairpin instead of sliding off.
    const turn = Math.abs(turnAhead(car.trackDistance, 260));
    let targetSpeed = 560 * this.skill;
    if (turn > 0.55) targetSpeed = 300;
    else if (turn > 0.3) targetSpeed = 420;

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
  progress() {
    return (this.lap - 1) * track.length + this.car.trackDistance;
  }
}

export function makeRivals() {
  return RIVAL_DEFS.map((d) => new Rival(d));
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
