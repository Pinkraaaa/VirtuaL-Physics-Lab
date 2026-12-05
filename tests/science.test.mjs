/**
 * Unit tests for the physics models, using the worked values from the
 * "Tools and Experiment Documentation". Run with:  node tests/science.test.mjs
 */
import assert from 'node:assert/strict';
import { traceRay, refract } from '../assets/js/sims/optics.js';
import { readAngle, analyseReflection, linearFit, validateAngle } from '../assets/js/sims/reflection.js';
import { dirFromAngle, DEG } from '../assets/js/sims/vec.js';
import { apparentBearing, alignEye } from '../assets/js/sims/sighting.js';

let passed = 0;
// Runs one test and prints "ok" when it passes.
const test = (name, fn) => { fn(); passed++; console.log('  ok  ' + name); };
const bounds = { minX: -1000, maxX: 1000, minY: -1000, maxY: 1000 };

// A mirror along the x axis, reflecting side facing up (-y).
const mirror = [{ kind: 'mirror', a: { x: -50, y: 0 }, b: { x: 50, y: 0 }, normal: { x: 0, y: -1 }, ownerId: 'm' }];

for (const i of [0, 20, 45, 70]) {
  test(`reflection: i = ${i}° gives r = ${i}°`, () => {
    // Incident ray from the upper left travelling towards the origin.
    const start = { x: -100 * Math.sin(i * DEG), y: -100 * Math.cos(i * DEG) };
    const dir = { x: Math.sin(i * DEG), y: Math.cos(i * DEG) };
    const { events } = traceRay(start, dir, mirror, bounds);
    assert.equal(events[0].kind, 'reflection');
    assert.ok(Math.abs(events[0].i - i) < 1e-6);
    assert.ok(Math.abs(events[0].out - i) < 1e-6);
  });
}

test('mirror rotated by α turns the reflected ray by 2α', () => {
  const dir = { x: 0, y: 1 }; // straight down at the mirror
  const a = 10;
  const n = { x: Math.sin(a * DEG), y: -Math.cos(a * DEG) };
  const m = [{ kind: 'mirror', a: { x: -50 * Math.cos(a * DEG), y: -50 * Math.sin(a * DEG) }, b: { x: 50 * Math.cos(a * DEG), y: 50 * Math.sin(a * DEG) }, normal: n, ownerId: 'm' }];
  const { events } = traceRay({ x: 0, y: -100 }, dir, m, bounds);
  const out = events[0].outDir;
  const turned = Math.acos(-out.y) / DEG; // angle away from straight back (0,-1)
  assert.ok(Math.abs(turned - 2 * a) < 1e-6);
});

test('back of mirror absorbs light', () => {
  const { events } = traceRay({ x: 0, y: 100 }, { x: 0, y: -1 }, mirror, bounds);
  assert.equal(events[0].kind, 'absorbed');
});

test("Snell's law: air to glass 30° gives 19.5°", () => {
  const d = dirFromAngle(90 - 30); // 30° from the normal (0,1)
  const { dir } = refract(d, { x: 0, y: -1 }, 1, 1.5);
  const r = Math.asin(Math.abs(dir.x)) / DEG;
  assert.ok(Math.abs(r - 19.47) < 0.05, r);
});

test('total internal reflection beyond the critical angle (glass 41.8°)', () => {
  const d = dirFromAngle(90 - 45);
  assert.equal(refract(d, { x: 0, y: -1 }, 1.5, 1).tir, true);
  const d2 = dirFromAngle(90 - 40);
  assert.equal(refract(d2, { x: 0, y: -1 }, 1.5, 1).tir, false);
});

test('reading rounds to the protractor resolution', () => {
  assert.equal(readAngle(29.6, 1), 30);
  assert.equal(readAngle(29.6, 0.5), 29.5);
  assert.equal(readAngle(29.76, 0.5), 30);
});

test('angle validation', () => {
  assert.equal(validateAngle(''), 'Angle is required.');
  assert.ok(validateAngle('abc'));
  assert.ok(validateAngle(95));
  assert.equal(validateAngle(45), null);
});

test('linear fit gives gradient 1 for i = r data', () => {
  const f = linearFit([20, 30, 40, 50].map((x) => ({ x, y: x })));
  assert.ok(Math.abs(f.m - 1) < 1e-9 && Math.abs(f.c) < 1e-9);
});

test('analysis verifies the law for the worked values', () => {
  const res = analyseReflection([{ i: 20, r: 20 }, { i: 45, r: 45 }, { i: 70, r: 70 }]);
  assert.ok(res.conclusion.includes('verified'));
});

// ---- Pin method (WASSCE): line up pins with images seen through a glass block (n = 1.5)
const bc = [{ x: -50, y: -30 }, { x: 50, y: -30 }, { x: 50, y: 30 }, { x: -50, y: 30 }];
const bn = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
const block = bc.map((p, k) => ({ kind: 'refract', ownerId: 'b', n: 1.5, a: p, b: bc[(k + 1) % 4], normal: bn[k] }));
for (const i of [20, 40, 60]) {
  test(`pin method through a block: i = ${i}° gives r = asin(sin i / 1.5)`, () => {
    const N = { x: -25, y: -30 }, u = { x: -Math.sin(i * DEG), y: -Math.cos(i * DEG) };
    const P1 = { x: N.x + u.x * 90, y: N.y + u.y * 90 }, P2 = { x: N.x + u.x * 35, y: N.y + u.y * 35 };
    const al = alignEye({ x: 0, y: 0 }, 260, P1, P2, block, 20, 160); // move the head until the images line up
    const d = dirFromAngle(apparentBearing(al.eye, P2, block).bearing);
    const at = (y) => ({ x: al.eye.x + d.x * (y - al.eye.y) / d.y, y }); // P3, P4 on the line of sight
    const P3 = at(70), P4 = at(130), s = (30 - P4.y) / (P3.y - P4.y);
    const E = { x: P4.x + (P3.x - P4.x) * s, y: 30 };
    const r = Math.atan2(E.x - N.x, E.y - N.y) / DEG;
    assert.ok(Math.abs(r - Math.asin(Math.sin(i * DEG) / 1.5) / DEG) < 0.3, `r = ${r}`);
  });
}

test('60° prism, n = 1.5: minimum deviation is about 37.2°', () => {
  const H = 70 * Math.sqrt(3) / 2, pc = [{ x: 0, y: -2 * H / 3 }, { x: 35, y: H / 3 }, { x: -35, y: H / 3 }];
  const cx = 0, cy = 0;
  const prism = pc.map((a, k) => {
    const b = pc[(k + 1) % 3], e = { x: b.x - a.x, y: b.y - a.y }, L = Math.hypot(e.x, e.y);
    let nrm = { x: e.y / L, y: -e.x / L };
    if (nrm.x * (a.x - cx) + nrm.y * (a.y - cy) < 0) nrm = { x: -nrm.x, y: -nrm.y };
    return { kind: 'refract', ownerId: 'p', n: 1.5, a, b, normal: nrm };
  });
  // left face pc[2] -> pc[0]; aim rays at its midpoint from outside at angle i to its normal
  const f = prism[2], M = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 }, n0 = f.normal;
  let best = 180;
  for (let i = 25; i <= 70; i += 0.25) {
    const c = Math.cos(i * DEG), s = Math.sin(i * DEG);
    const into = { x: -(n0.x * c - n0.y * s), y: -(n0.x * s + n0.y * c) }; // inward, turned i from the normal
    const start = { x: M.x - into.x * 80, y: M.y - into.y * 80 };
    const { segments } = traceRay(start, into, prism, bounds);
    const last = segments[segments.length - 1], out = { x: last.b.x - last.a.x, y: last.b.y - last.a.y };
    const D = Math.acos((into.x * out.x + into.y * out.y) / Math.hypot(out.x, out.y)) / DEG;
    if (segments.length >= 3) best = Math.min(best, D);
  }
  assert.ok(Math.abs(best - 37.18) < 0.2, `Dm = ${best}`);
});

console.log(`\n${passed} tests passed`);
