/**
 * Geometric optics model: traces a single narrow ray across the bench.
 *
 * Model and assumptions (see docs/SCIENCE.md):
 *  - Light travels in straight lines between surfaces (geometric optics, one colour).
 *  - Plane mirror: perfect reflection at the silvered surface; the angle of reflection equals
 *    the angle of incidence (r = i), measured from the normal. The back of the mirror absorbs.
 *  - Transparent block: refraction by Snell's law n1 sin θ1 = n2 sin θ2, total internal reflection
 *    when sin θ2 would exceed 1. Weak partial reflections are not traced.
 *
 * Surfaces are supplied by apparatus definitions as plain data, so this file has no drawing code.
 *   { kind: 'mirror', a, b, normal, ownerId }      normal = unit vector on the reflecting side
 *   { kind: 'refract', a, b, normal, n, ownerId }  normal = outward unit normal of the block
 */
import { add, sub, mul, dot, norm, raySegment, angleBetween } from './vec.js';

export const MAX_INTERACTIONS = 24;
export const RAY_MAX_LENGTH = 3000; // mm

/** Reflect direction d about the surface normal n (both unit vectors). */
export function reflect(d, n) {
  return norm(sub(d, mul(n, 2 * dot(d, n))));
}

/**
 * Refract direction d through a boundary with normal n (pointing back towards the incoming side).
 * Returns { dir, tir } where tir is true for total internal reflection.
 */
export function refract(d, n, n1, n2) {
  const cosi = -dot(n, d);
  const eta = n1 / n2;
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return { dir: reflect(d, n), tir: true };
  return { dir: norm(add(mul(d, eta), mul(n, eta * cosi - Math.sqrt(k)))), tir: false };
}

/**
 * Trace one ray.
 * @param {{x:number,y:number}} origin  start point in mm
 * @param {{x:number,y:number}} dir     unit direction
 * @param {Array} surfaces              surfaces from all apparatus on the bench
 * @param {object} bounds               { minX, maxX, minY, maxY } where the ray stops
 * @returns {{ segments: Array, events: Array }}
 *   segments: [{ a, b, medium }] drawable straight pieces
 *   events:   [{ kind, point, normal, incidentDir, outDir, i, out, ownerId, tir }]
 */
export function traceRay(origin, dir, surfaces, bounds) {
  const segments = [];
  const events = [];
  let o = origin;
  let d = norm(dir);
  let mediumN = 1.0;        // refractive index of the medium the ray is in
  let insideOwner = null;   // id of the block the ray is inside, if any

  for (let step = 0; step <= MAX_INTERACTIONS; step++) {
    let best = null;
    for (const s of surfaces) {
      const hit = raySegment(o, d, s.a, s.b);
      if (hit && (!best || hit.t < best.hit.t)) best = { s, hit };
    }
    if (!best || step === MAX_INTERACTIONS) {
      segments.push({ a: o, b: clipToBounds(o, d, bounds), medium: mediumN });
      break;
    }
    const { s, hit } = best;
    const p = hit.point;
    segments.push({ a: o, b: p, medium: mediumN });

    if (s.kind === 'mirror') {
      if (dot(d, s.normal) >= 0) {
        // Ray reached the painted back of the mirror: absorbed.
        events.push({ kind: 'absorbed', point: p, ownerId: s.ownerId });
        break;
      }
      const out = reflect(d, s.normal);
      events.push({
        kind: 'reflection', point: p, normal: s.normal, incidentDir: d, outDir: out, ownerId: s.ownerId,
        i: angleBetween(mul(d, -1), s.normal), out: angleBetween(out, s.normal),
      });
      d = out;
    } else if (s.kind === 'refract') {
      const entering = dot(d, s.normal) < 0;
      const nFace = entering ? s.normal : mul(s.normal, -1); // normal facing the incoming ray
      const n1 = entering ? 1.0 : s.n;
      const n2 = entering ? s.n : 1.0;
      const res = refract(d, nFace, n1, n2);
      events.push({
        kind: res.tir ? 'tir' : (entering ? 'refraction-in' : 'refraction-out'),
        point: p, normal: nFace, incidentDir: d, outDir: res.dir, ownerId: s.ownerId, tir: res.tir,
        n1, n2,
        i: angleBetween(mul(d, -1), nFace),
        out: res.tir ? angleBetween(res.dir, nFace) : angleBetween(res.dir, mul(nFace, -1)),
      });
      if (!res.tir) {
        mediumN = n2;
        insideOwner = entering ? s.ownerId : null;
      }
      d = res.dir;
    }
    // Step off the surface slightly to avoid hitting it again.
    o = add(p, mul(d, 1e-4));
  }
  return { segments, events, insideOwner };
}

/** Cuts a ray off where it would leave the bench. */
function clipToBounds(o, d, b) {
  let t = RAY_MAX_LENGTH;
  if (d.x > 0) t = Math.min(t, (b.maxX - o.x) / d.x);
  if (d.x < 0) t = Math.min(t, (b.minX - o.x) / d.x);
  if (d.y > 0) t = Math.min(t, (b.maxY - o.y) / d.y);
  if (d.y < 0) t = Math.min(t, (b.minY - o.y) / d.y);
  return add(o, mul(d, Math.max(0, t)));
}
