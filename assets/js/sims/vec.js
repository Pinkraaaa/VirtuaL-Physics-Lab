/**
 * Small 2-D vector helpers used by the optics models.
 * Coordinates are in millimetres on the bench; +x is right, +y is towards the student (down the screen).
 * Angles are in degrees, measured clockwise on screen (the SVG convention).
 */
export const DEG = Math.PI / 180;

/** Makes a point or vector {x, y}. */
export const v = (x, y) => ({ x, y });
/** Adds two vectors. */
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
/** Subtracts vector b from a. */
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
/** Multiplies a vector by a number. */
export const mul = (a, k) => ({ x: a.x * k, y: a.y * k });
/** Dot product (how much two vectors point the same way). */
export const dot = (a, b) => a.x * b.x + a.y * b.y;
/** Cross product (positive when b is anticlockwise from a). */
export const cross = (a, b) => a.x * b.y - a.y * b.x;
/** Length of a vector. */
export const len = (a) => Math.hypot(a.x, a.y);
/** Same direction, length 1. */
export const norm = (a) => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
/** Unit vector pointing at an angle in degrees. */
export const dirFromAngle = (deg) => ({ x: Math.cos(deg * DEG), y: Math.sin(deg * DEG) });
/** Angle of a vector in degrees. */
export const angleOf = (a) => Math.atan2(a.y, a.x) / DEG;
/** Turns a vector by an angle in degrees. */
export const rotate = (a, deg) => {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  return { x: a.x * c - a.y * s, y: a.x * s + a.y * c };
};
/** Transform a point from an object's local frame into bench coordinates. */
export const toWorld = (obj, p) => add({ x: obj.x, y: obj.y }, rotate(p, obj.rot));
/** Transform a bench point into an object's local frame. */
export const toLocal = (obj, p) => rotate(sub(p, { x: obj.x, y: obj.y }), -obj.rot);
/** Normalise an angle to the range (-180, 180]. */
export const wrap180 = (deg) => { let a = ((deg + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };
/** Unsigned angle in degrees between two directions (0 to 180). */
export const angleBetween = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(norm(a), norm(b))))) / DEG;

/** Distance from point p to segment a-b. */
export function distToSegment(p, a, b) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return len(sub(p, add(a, mul(ab, t))));
}

/**
 * Intersect ray (origin o, unit direction d) with segment a-b.
 * Returns { t, point, u } where t is the distance along the ray, or null.
 */
export function raySegment(o, d, a, b) {
  const e = sub(b, a);
  const denom = cross(d, e);
  if (Math.abs(denom) < 1e-12) return null; // parallel
  const ao = sub(a, o);
  const t = cross(ao, e) / denom;
  const u = cross(ao, d) / denom;
  if (t <= 1e-6 || u < 0 || u > 1) return null;
  return { t, u, point: add(o, mul(d, t)) };
}
