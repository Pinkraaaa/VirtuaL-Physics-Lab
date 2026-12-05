/**
 * Sighting model for the pin method (WASSCE practical): where does a pin appear when you look at it
 * through a glass block or prism, or in a mirror?
 *
 * Light from the foot of a pin reaches the eye along a path that obeys Snell's law at each glass face
 * (and the law of reflection at a mirror). Because light paths are reversible, we trace rays *from the
 * eye* in different directions and find the direction whose path passes exactly through the pin.
 * That direction is where the student sees the pin's image. The part of a pin that stands above the
 * glass is seen directly, so a pin behind a block looks "broken" at the top face of the glass,
 * exactly as it does in a real laboratory.
 *
 * Pure functions, no drawing code, so they can be unit tested (tests/science.test.mjs).
 */
import { traceRay } from './optics.js';
import { sub, len, norm, dot, cross, angleOf, dirFromAngle, raySegment, wrap180 } from './vec.js';

const BOUNDS = { minX: -5000, maxX: 5000, minY: -5000, maxY: 5000 };

/** True if the straight segment from a to b crosses any optical surface. */
export function blocked(a, b, surfaces) {
  const d = sub(b, a), L = len(d);
  if (L < 1e-9) return false;
  const u = norm(d);
  return surfaces.some((s) => { const h = raySegment(a, u, s.a, s.b); return h && h.t < L - 1e-6; });
}

/** Trace from the eye at angle deg and describe where the final straight piece of the path goes. */
function probe(eye, deg, surfaces, target) {
  const { segments, events } = traceRay(eye, dirFromAngle(deg), surfaces, BOUNDS);
  if (!events.length || events.some((e) => e.kind === 'absorbed')) return null;
  // The pin must lie on the piece of path after the last surface event.
  const last = segments[segments.length - 1];
  const dir = norm(sub(last.b, last.a));
  const rel = sub(target, last.a);
  if (dot(dir, rel) <= 0) return null;
  const sig = events.map((e) => `${e.ownerId}:${e.kind}`).join('|');
  let path = 0;
  for (const s of segments.slice(0, -1)) path += len(sub(s.b, s.a));
  return { offset: cross(dir, rel), sig, dist: path + dot(dir, rel) };
}

/**
 * Bearing (degrees, bench convention) at which a point on the paper is seen from the eye.
 * @returns {{ bearing:number, through:boolean, dist:number } | null}
 *   through: true when the line of sight passes through glass (or reflects in a mirror).
 *   null when the point cannot be seen at all along a refracted path (for example total internal reflection).
 */
export function apparentBearing(eye, point, surfaces, { span = 35, step = 0.25 } = {}) {
  const direct = angleOf(sub(point, eye));
  if (!blocked(eye, point, surfaces)) return { bearing: direct, through: false, dist: len(sub(point, eye)) };
  const img = imageThrough(eye, point, surfaces, direct, span, step);
  return img ? { ...img, through: true } : null;
}

/**
 * The image of a point seen through the glass (a path from the eye that passes through at least one
 * surface and then through the point), searching bearings centre ± span. Returns { bearing, dist } or null.
 */
export function imageThrough(eye, point, surfaces, centre, span = 35, step = 0.25) {
  const direct = angleOf(sub(point, eye));
  let best = null;
  let prev = null;
  for (let a = centre - span; a <= centre + span + 1e-9; a += step) {
    const p = probe(eye, a, surfaces, point);
    const cur = p ? { a, ...p } : null;
    if (cur && prev && cur.sig === prev.sig && Math.sign(cur.offset) !== Math.sign(prev.offset)) {
      // bisection between prev.a and cur.a
      let lo = prev, hi = cur;
      for (let k = 0; k < 48; k++) {
        const mid = (lo.a + hi.a) / 2;
        const pm = probe(eye, mid, surfaces, point);
        if (!pm || pm.sig !== lo.sig) break;
        const m = { a: mid, ...pm };
        if (Math.sign(m.offset) === Math.sign(lo.offset)) lo = m; else hi = m;
      }
      const root = Math.abs(lo.offset) < Math.abs(hi.offset) ? lo : hi;
      // A real image has the path passing through the pin; a jump at a corner of the glass does not.
      if (Math.abs(root.offset) > 0.05) { prev = cur; continue; }
      const n = root.sig.split('|').length;
      if (!best || n < best.n || (n === best.n && Math.abs(wrap180(root.a - direct)) < Math.abs(wrap180(best.a - direct)))) best = { ...root, n };
    }
    prev = cur;
  }
  return best ? { bearing: best.a, dist: best.dist } : null;
}

/**
 * Where the eye must be, on a circle of radius R about centre c, for the images of two pins seen through
 * the glass to line up (the student moves their head until one image hides the other).
 * Searches eye angles in [from, to] degrees and returns { angle, eye } or null.
 */
export function alignEye(c, R, p1, p2, surfaces, from, to) {
  // Where the eye is when looking from an angle deg.
  const eyeAt = (deg) => { const d = dirFromAngle(deg); return { x: c.x + d.x * R, y: c.y + d.y * R }; };
  // How far apart the two pin images look from that eye position.
  const diff = (deg) => {
    const e = eyeAt(deg);
    const a = apparentBearing(e, p1, surfaces), b = apparentBearing(e, p2, surfaces);
    return a && b && a.through && b.through ? wrap180(a.bearing - b.bearing) : null;
  };
  let prev = null;
  for (let a = from; a <= to; a += 0.5) {
    const d = diff(a);
    if (d !== null && prev && prev.d !== null && Math.sign(d) !== Math.sign(prev.d) && Math.abs(d - prev.d) < 5) {
      let lo = prev.a, hi = a, dlo = prev.d;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2, dm = diff(mid);
        if (dm === null) break;
        if (Math.sign(dm) === Math.sign(dlo)) { lo = mid; dlo = dm; } else hi = mid;
      }
      const angle = (lo + hi) / 2;
      return { angle, eye: eyeAt(angle) };
    }
    prev = { a, d };
  }
  return null;
}
