// car.js — one arcade car: throttle, brake, steering, drift.
// Model: the car keeps a true velocity vector. Each frame the engine pushes
// along the nose, steering turns the nose, and grip pulls the velocity back
// toward the nose. Hard steering at speed lowers the grip, so the tail steps
// out and the car slides: that slide is what leaves skid marks and dust.
// Because grip always pulls velocity back to the heading, the car can drift
// without ever spinning into donuts.

import { nearestOnTrack, TRACK_HALF, inBrakingZone } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

// One handling profile per car. The player keeps the v1 numbers; rivals get
// theirs from rivals.js, so cars that look different also drive different:
// a grippy car carries speed through corners, a fast car wins the straights.
const DEFAULT_PROFILE = {
  topSpeed: 560,
  accel: 620,
  grip: 8.0,
  steerRate: 2.6,
  driftGrip: 2.4,
  length: CAR_LENGTH,
  width: CAR_WIDTH,
  body: 'rally',
};

const BRAKE = 900;
const REVERSE_ACCEL = 320;
const REVERSE_TOP = 180;
const DRAG = 0.55; // per second, rolling drag
const OFFTRACK_DRAG = 2.4; // sand and dirt bite hard

export class Car {
  constructor(color, roofColor, profile = {}) {
    this.color = color;
    this.roofColor = roofColor;
    const p = { ...DEFAULT_PROFILE, ...profile };
    this.topSpeed = p.topSpeed;
    this.accel = p.accel;
    this.grip = p.grip;
    this.steerRate = p.steerRate;
    this.driftGrip = p.driftGrip;
    this.length = p.length;
    this.width = p.width;
    this.body = p.body;
    this.x = 0;
    this.y = 0;
    this.angle = 0;
    this.speed = 0; // forward speed along the nose, for HUD and sound
    this.vx = 0; // true velocity, world axes
    this.vy = 0;
    this.trackIndex = 0;
    this.trackDistance = 0;
    this.lateral = 0;
    this.offTrack = false;
    this.skidding = false;
    this.drifting = false;
    this.braking = false; // brake pedal down at speed: brake glow shows
    this.lockup = false; // wheels locked (rival mistake): smoke and marks
    this.cleanEntry = 0; // seconds of grip bonus from braking in a zone
    this.distanceDriven = 0;
    this._prevWheels = null;
  }

  place(x, y, angle) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.vx = 0;
    this.vy = 0;
    const near = nearestOnTrack(x, y, 0);
    this.trackIndex = near.index;
    this.trackDistance = near.distance;
    this.lateral = near.lateral;
    this.offTrack = near.offTrack;
    this._prevWheels = null;
  }

  // input: { throttle: 0..1, brake: 0..1, steer: -1..1 }, dt in seconds.
  // Returns events the game loop turns into marks, dust and sound.
  update(input, dt) {
    const events = { skid: false, dust: false, hard: false };
    const fx = Math.cos(this.angle);
    const fy = Math.sin(this.angle);
    // Split velocity into forward (along the nose) and sideways.
    let fwd = this.vx * fx + this.vy * fy;
    let lat = this.vx * -fy + this.vy * fx;

    if (input.throttle > 0) fwd += this.accel * input.throttle * dt;
    if (input.brake > 0) {
      // Locked wheels slide: a locked tyre brakes with kinetic friction,
      // far less than rolling grip, so a locked-up car keeps sliding
      // forward instead of stopping dead — that is why a lock-up runs wide.
      const brakePower = this.lockup ? BRAKE * 0.45 : BRAKE;
      if (fwd > 20) fwd -= brakePower * input.brake * dt;
      else fwd -= REVERSE_ACCEL * input.brake * dt;
    }
    // Braking in a braking zone, at speed, is a clean entry: the car holds
    // its line through the corner that follows, so braking early pays.
    this.braking = input.brake > 0 && fwd > 20;
    if (this.braking && fwd > 300 && inBrakingZone(this.trackDistance)) {
      this.cleanEntry = 1.2;
    }
    if (this.cleanEntry > 0) this.cleanEntry -= dt;
    // Rolling drag, stronger off the asphalt.
    const drag = this.offTrack ? OFFTRACK_DRAG : DRAG;
    fwd -= fwd * drag * dt;
    if (fwd > this.topSpeed) fwd = this.topSpeed;
    if (fwd < -REVERSE_TOP) fwd = -REVERSE_TOP;
    // Commit the engine and drag back into the velocity vector before the
    // heading turns: without this line the throttle would be thrown away.
    this.vx = fx * fwd + -fy * lat;
    this.vy = fy * fwd + fx * lat;

    // Steering bites only while moving, and less at very high speed.
    const speedFactor = Math.min(1, Math.abs(fwd) / 220);
    const steerAuthority = this.steerRate * speedFactor * (fwd >= 0 ? 1 : -1);
    const wasDrifting = this.drifting;
    this.drifting = Math.abs(input.steer) > 0.75 && Math.abs(fwd) > 300;
    if (this.drifting) {
      // The nose turns past the grip limit while the tail hangs out.
      this.angle += input.steer * steerAuthority * 1.3 * dt;
      events.hard = !wasDrifting;
    } else {
      this.angle += input.steer * steerAuthority * dt;
    }

    // Grip pulls the sideways slide back toward the nose. Recompute the
    // split against the new heading first, so the turn itself does not
    // invent or destroy speed. A clean entry (braked in the zone) grips
    // harder through the corner that follows.
    const gx = Math.cos(this.angle);
    const gy = Math.sin(this.angle);
    fwd = this.vx * gx + this.vy * gy;
    lat = this.vx * -gy + this.vy * gx;
    const baseGrip = this.drifting ? this.driftGrip : this.grip;
    const grip = this.cleanEntry > 0 ? baseGrip * 1.35 : baseGrip;
    lat *= Math.exp(-grip * dt);
    this.vx = gx * fwd + -gy * lat;
    this.vy = gy * fwd + gx * lat;

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.distanceDriven += Math.abs(fwd) * dt;
    this.speed = fwd;

    const near = nearestOnTrack(this.x, this.y, this.trackIndex);
    this.trackIndex = near.index;
    this.trackDistance = near.distance;
    this.lateral = near.lateral;
    this.offTrack = near.offTrack;
    if (this.offTrack && Math.abs(fwd) > 120) events.dust = true;
    if (this.offTrack && fwd > 240) fwd -= 260 * dt;
    // A real slide: sideways speed high while moving fast. Locked wheels
    // under hard braking leave marks too — that is what a lock-up looks like.
    this.skidding = (this.drifting && Math.abs(lat) > 90) || (this.braking && fwd > 260);
    if (this.skidding) events.skid = true;
    if (this.lockup && fwd > 120) events.dust = true;
    return events;
  }

  // Speed shown to the player: world units mapped to a believable km/h.
  kmh() {
    return Math.round(Math.abs(this.speed) * 0.42);
  }

  // Rear axle world position, where skid marks and dust start.
  rearAxle() {
    const bx = Math.cos(this.angle);
    const by = Math.sin(this.angle);
    return [this.x - bx * (this.length / 2 - 7), this.y - by * (this.length / 2 - 7)];
  }

  // Both rear wheels, so a slide leaves two parallel marks like a real car.
  rearWheels() {
    const bx = Math.cos(this.angle);
    const by = Math.sin(this.angle);
    const px = -by;
    const py = bx;
    const back = this.length / 2 - 7;
    const half = this.width / 2 - 3;
    return [
      [this.x - bx * back + px * half, this.y - by * back + py * half],
      [this.x - bx * back - px * half, this.y - by * back - py * half],
    ];
  }
}
