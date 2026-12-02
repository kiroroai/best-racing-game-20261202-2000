// car.js — one arcade car: throttle, brake, steering, drift.
// Model: the car keeps a true velocity vector. Each frame the engine pushes
// along the nose, steering turns the nose, and grip pulls the velocity back
// toward the nose. Hard steering at speed lowers the grip, so the tail steps
// out and the car slides: that slide is what leaves skid marks and dust.
// Because grip always pulls velocity back to the heading, the car can drift
// without ever spinning into donuts.

import { nearestOnTrack, TRACK_HALF } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

const ACCEL = 620; // world units per second squared
const BRAKE = 900;
const REVERSE_ACCEL = 320;
const TOP_SPEED = 560;
const REVERSE_TOP = 180;
const DRAG = 0.55; // per second, rolling drag
const OFFTRACK_DRAG = 2.4; // sand and dirt bite hard
const STEER_RATE = 2.6; // radians per second at full lock
const GRIP = 8.0; // per second, how fast velocity aligns to the nose
const DRIFT_GRIP = 2.4; // grip while sliding: low enough to feel, high enough to hold

export class Car {
  constructor(color, roofColor) {
    this.color = color;
    this.roofColor = roofColor;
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

    if (input.throttle > 0) fwd += ACCEL * input.throttle * dt;
    if (input.brake > 0) {
      if (fwd > 20) fwd -= BRAKE * input.brake * dt;
      else fwd -= REVERSE_ACCEL * input.brake * dt;
    }
    // Rolling drag, stronger off the asphalt.
    const drag = this.offTrack ? OFFTRACK_DRAG : DRAG;
    fwd -= fwd * drag * dt;
    if (fwd > TOP_SPEED) fwd = TOP_SPEED;
    if (fwd < -REVERSE_TOP) fwd = -REVERSE_TOP;
    // Commit the engine and drag back into the velocity vector before the
    // heading turns: without this line the throttle would be thrown away.
    this.vx = fx * fwd + -fy * lat;
    this.vy = fy * fwd + fx * lat;

    // Steering bites only while moving, and less at very high speed.
    const speedFactor = Math.min(1, Math.abs(fwd) / 220);
    const steerAuthority = STEER_RATE * speedFactor * (fwd >= 0 ? 1 : -1);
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
    // invent or destroy speed.
    const gx = Math.cos(this.angle);
    const gy = Math.sin(this.angle);
    fwd = this.vx * gx + this.vy * gy;
    lat = this.vx * -gy + this.vy * gx;
    const grip = this.drifting ? DRIFT_GRIP : GRIP;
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
    // A real slide: sideways speed high while moving fast.
    this.skidding = this.drifting && Math.abs(lat) > 90;
    if (this.skidding) events.skid = true;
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
    return [this.x - bx * 16, this.y - by * 16];
  }

  // Both rear wheels, so a slide leaves two parallel marks like a real car.
  rearWheels() {
    const bx = Math.cos(this.angle);
    const by = Math.sin(this.angle);
    const px = -by;
    const py = bx;
    return [
      [this.x - bx * 16 + px * 9, this.y - by * 16 + py * 9],
      [this.x - bx * 16 - px * 9, this.y - by * 16 - py * 9],
    ];
  }
}
