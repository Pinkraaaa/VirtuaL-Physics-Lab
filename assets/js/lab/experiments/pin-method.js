/**
 * Shared geometry for the pin-method experiments (glass block and prism), as set in WASSCE Paper 3.
 *
 * Everything is measured from what the student actually drew and where they stuck the pins, never from
 * the "true" ray, so careless lines or pins give a wrong reading, as they would on real paper.
 */
import { traceRay } from '../../sims/optics.js';
import { add, sub, mul, dot, len, norm, rotate, distToSegment, angleBetween, cross } from '../../sims/vec.js';

const TOL = 1.2;  // mm: how close a pin or line end must be to count as "on" a point or line
export const MIN_PIN_GAP = 38; // mm: WAEC examiners ask for pins at least about 4 cm apart

/** The glass block or prism on the bench. */
export const glass = (lab) => lab.glassPiece();
/** The pencil outline of the glass, if it has been drawn. */
export const outline = (lab) => lab.outlineOf(glass(lab));
/** A named corner of the outline (A, B, C, D). */
export const corner = (lab, name) => { const o = outline(lab); return o ? o.corners.find((c) => c.name === name) : null; };

/** A face of the outline from corner p to corner q, with its outward normal (away from the glass). */
export function face(lab, p, q) {
  const o = outline(lab);
  if (!o) return null;
  const a = corner(lab, p), b = corner(lab, q);
  const cx = o.corners.reduce((s, c) => add(s, c), { x: 0, y: 0 });
  const centre = mul(cx, 1 / o.corners.length);
  const e = norm(sub(b, a));
  let out = { x: e.y, y: -e.x };
  if (dot(out, sub(a, centre)) < 0) out = mul(out, -1);
  return { a, b, out, name: p + q };
}

/** Straight lines the student has drawn (long enough to count). */
export const userLines = (lab) => lab.state.marks.filter((m) => m.kind === 'line' && m.user && len(sub(m.b, m.a)) > 3);

/** Intersection of the infinite line through l1 (a,b) with segment f (a,b); null if it misses the segment. */
export function lineMeetsFace(a, b, f, slack = 0.6) {
  const u = norm(sub(b, a)), ab = sub(f.b, f.a);
  const den = cross(u, ab);
  if (Math.abs(den) < 1e-9) return null;
  const w = sub(f.a, a);
  const t = cross(w, ab) / den, s = cross(w, u) / den;
  const L = len(ab);
  if (s * L < -slack || s * L > L + slack) return null;
  return add(a, mul(u, t));
}

/** The normal the student drew at a face: a line at 90° to the face that touches or crosses it. */
export function findNormal(lab, f) {
  if (!f) return null;
  const along = norm(sub(f.b, f.a));
  for (const l of userLines(lab)) {
    const u = norm(sub(l.b, l.a));
    if (Math.abs(dot(u, along)) > Math.sin(1.5 * Math.PI / 180)) continue;
    const N = lineMeetsFace(l.a, l.b, f);
    if (!N || distToSegment(N, l.a, l.b) > TOL) continue;
    return { N, line: l };
  }
  return null;
}

/** The incident ray drawn to N from outside the glass. */
export function findIncident(lab, f, N, normalLine) {
  if (!N) return null;
  for (const l of userLines(lab)) {
    if (l === normalLine) continue;
    if (distToSegment(N, l.a, l.b) > TOL) continue;
    for (const far of [l.a, l.b]) {
      const v = sub(far, N);
      if (dot(v, f.out) < 5) continue;
      const i = angleBetween(v, f.out);
      if (i < 1) continue; // that is the normal itself
      return { line: l, far, from: norm(v), dir: norm(sub(N, far)), i };
    }
  }
  return null;
}

/** Pins standing on a line (within TOL), on the outside of face f. */
export function pinsOn(lab, a, b, f) {
  return lab.objectsOf('pin').filter((p) => {
    const u = norm(sub(b, a));
    const off = Math.abs(cross(u, sub(p, a)));
    return off <= TOL && dot(sub(p, f.a), f.out) > 2;
  });
}
/** Pins on the far side of the exit face. */
export function pinsBeyond(lab, f) {
  return lab.objectsOf('pin').filter((p) => dot(sub(p, f.a), f.out) > 3);
}
/** The two pins furthest apart; WAEC marks favour pins well spread out. */
export function spread(pins) {
  let best = null;
  for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
    const d = len(sub(pins[i], pins[j]));
    if (!best || d > best.d) best = { d, a: pins[i], b: pins[j] };
  }
  return best;
}

/** The emergent ray the student drew through the two pins beyond the exit face, and where it meets the face (E). */
export function findEmergent(lab, f, pins) {
  if (!pins || pins.length < 2) return null;
  const sp = spread(pins);
  for (const l of userLines(lab)) {
    if (distToSegment(sp.a, l.a, l.b) > TOL || distToSegment(sp.b, l.a, l.b) > TOL) continue;
    const E = lineMeetsFace(l.a, l.b, f, 3);
    if (!E || distToSegment(E, l.a, l.b) > 1.5) continue;
    // direction of travel: from the face outwards
    const outward = dot(sub(l.b, l.a), f.out) > 0 ? norm(sub(l.b, l.a)) : norm(sub(l.a, l.b));
    return { line: l, E, dir: outward };
  }
  return null;
}
/** The pencil line the student drew joining points P and Q, if there is one. */
export function findJoin(lab, P, Q) {
  if (!P || !Q) return null;
  return userLines(lab).find((l) => (len(sub(l.a, P)) < 1.5 && len(sub(l.b, Q)) < 1.5) || (len(sub(l.b, P)) < 1.5 && len(sub(l.a, Q)) < 1.5)) || null;
}

/* ------------------------------------------------------------ "Show me" helpers */
export function addLine(lab, a, b, extra = {}) {
  lab.state.marks.push({ id: 'ln' + Math.random().toString(36).slice(2, 9), kind: 'line', user: true, a, b, ...extra });
}
/** Mark a point on face p→q a fraction t of the way along, and draw the normal through it. */
export function drawNormalAt(lab, f, t, outLen = 55, inLen = 40) {
  const N = add(f.a, mul(sub(f.b, f.a), t));
  addLine(lab, add(N, mul(f.out, outLen)), add(N, mul(f.out, -inLen)));
  return N;
}
/** The path the light really takes from P1 through P2 (used only to demonstrate a step). */
export function trueEmergent(lab, P1, P2) {
  const g = glass(lab);
  const surfaces = lab.def(g.type).surfaces(g);
  const { segments, events } = traceRay(P1, norm(sub(P2, P1)), surfaces, { minX: -2000, maxX: 2000, minY: -2000, maxY: 2000 });
  if (events.length < 2) return null;
  const last = segments[segments.length - 1];
  return { E: last.a, dir: norm(sub(last.b, last.a)), events };
}
export const rotateDir = rotate;
