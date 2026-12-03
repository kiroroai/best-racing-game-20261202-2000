// track.js — Mudlight Rally v3 track: a FOLDED circuit, built from control
// points with a Catmull-Rom spline. Purpose: a shape you can remember, with
// a detour hairpin that juts into the infield (the fold), a chicane where the
// track dives in and back out, a hairpin on the right, an S-curve on the
// left, a fast sweeper and a plank bridge over a creek on the top straight.
// Progress is measured by distance along the centreline, never by raw x/y.
// v3 replaces the v2 simple loop: the lap is ~35% longer (4889 units) so
// best laps run ~14 s instead of ~10 s, and the fold gives the race two
// hairpins, a chicane and an S-curve instead of one of each.

export const WORLD_W = 2400;
export const WORLD_H = 1700;
export const TRACK_HALF = 85;

// Control points, driving order. Start/finish sits on the bottom straight.
// The fold: after the bottom straight the road turns up into a tight
// hairpin (points 3-6) and comes back down to rejoin the straight, so the
// circuit reads as folded, not a plain oval.
const CONTROL = [
  [600, 1420],
  [1250, 1430],
  [1500, 1380],
  [1560, 1150],
  [1700, 1000],
  [1850, 1180],
  [1900, 1400],
  [2100, 1280],
  [2160, 1050],
  [2050, 820],
  [1780, 650],
  [1400, 580],
  [1000, 560],
  [720, 660],
  [540, 880],
  [500, 1150],
  [580, 1330],
];

export const SAMPLE_COUNT = 1600;

// Catmull-Rom interpolation for a closed loop of points.
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    const steps = Math.round(SAMPLE_COUNT / n);
    for (let s = 0; s < steps; s++) {
      pts.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Cumulative distance along the loop.
  const dist = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    dist.push(dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return { pts, dist, length: dist[pts.length] };
}

export const track = buildSamples();

// Distance (world units) -> point on the centreline.
export function pointAt(distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.dist.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.dist[mid] <= d) lo = mid;
    else hi = mid;
  }
  const segLen = track.dist[lo + 1] - track.dist[lo];
  const t = segLen > 0 ? (d - track.dist[lo]) / segLen : 0;
  const a = track.pts[lo % track.pts.length];
  const b = track.pts[(lo + 1) % track.pts.length];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Distance -> heading angle of the centreline.
export function headingAt(distance) {
  const a = pointAt(distance - 6);
  const b = pointAt(distance + 6);
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

// Curvature ahead: how much the track turns over the next `ahead` units,
// normalised to [-PI, PI] so the heading wrap at +-PI never reads as a turn.
// Used by rivals to brake early and by the player as a fair warning.
export function turnAhead(distance, ahead) {
  let d = headingAt(distance + ahead) - headingAt(distance);
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Nearest centreline sample to (x, y), searching around a previous index so
// the cost stays tiny per frame. Returns { index, distance, lateral } where
// lateral is signed sideways offset (positive = left of travel direction).
export function nearestOnTrack(x, y, lastIndex) {
  const n = track.pts.length;
  const span = 90;
  let best = -1;
  let bestD2 = Infinity;
  for (let k = -span; k <= span; k++) {
    const i = (((lastIndex + k) % n) + n) % n;
    const p = track.pts[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // Fell off the window (teleport, reset, shot staging): full scan once.
  if (bestD2 > 400 * 400) {
    for (let i = 0; i < n; i++) {
      const p = track.pts[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const p = track.pts[best];
  const next = track.pts[(best + 1) % n];
  const tx = next[0] - p[0];
  const ty = next[1] - p[1];
  const len = Math.hypot(tx, ty) || 1;
  const rx = x - p[0];
  const ry = y - p[1];
  const lateral = (rx * -ty + ry * tx) / len;
  const along = track.dist[best];
  return { index: best, distance: along, lateral, offTrack: Math.abs(lateral) > TRACK_HALF };
}

// Start/finish line: across the track at the first control point.
export const START_DISTANCE = 0;
export function startPose(laneOffset) {
  const p = pointAt(START_DISTANCE - 40);
  const h = headingAt(START_DISTANCE - 40);
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  return { x: p[0] + nx * laneOffset, y: p[1] + ny * laneOffset, angle: h };
}

// Hard-corner entries (track distance), from the curvature scan of the v3
// fold (track length 4889): the detour entry turns at ~700, the detour
// hairpin tip at ~1100, the right-hand hairpin at ~1650, the S-curve on
// the left at ~3600, and the bottom-left close at ~4600. A braking zone is
// the 250 units before each entry: brake there and the corner pays you back.
export const CORNER_ENTRIES = [700, 1100, 1650, 3600, 4600];
export const BRAKING_ZONES = CORNER_ENTRIES.map((e) => [e - 250, e]);

// Distance (normalised into one lap) -> braking zone or null.
export function inBrakingZone(distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  for (const [from, to] of BRAKING_ZONES) {
    if (d >= from && d <= to) return [from, to];
  }
  return null;
}

// Absolute progress (may exceed one lap) -> absolute distance of the next
// corner entry at or after it.
export function nextCornerAfter(progress) {
  const lap = Math.floor(progress / track.length);
  const inLap = progress - lap * track.length;
  for (const e of CORNER_ENTRIES) {
    if (e >= inLap) return lap * track.length + e;
  }
  return (lap + 1) * track.length + CORNER_ENTRIES[0];
}

// Checkpoints at quarter laps, in driving order. A lap counts only when the
// car crosses them in order, so cutting a corner cannot skip a lap.
export const CHECKPOINTS = [0.25, 0.5, 0.75].map((f) => f * track.length);

// Creek crossing on the top straight (visual: plank bridge over water).
export const CREEK_X = 1480;
