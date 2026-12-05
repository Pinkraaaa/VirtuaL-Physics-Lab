/**
 * Refraction through a triangular prism by the pin method: angle of deviation and minimum deviation
 * (WASSCE Paper 3 style, after the May/June 2015 and 2019 prism questions).
 *
 * Trace outline ABC, draw the normal at N on AB, rule the incident ray at i, stick P1 and P2, put the prism
 * back, look through side AC and stick P3 and P4 in line with the images. Remove the prism, rule P4 P3
 * to meet AC at E and produce it backwards; produce the incident ray forwards; they meet at Z. The angle
 * between them at Z is the angle of deviation D. Repeat for i = 30° to 70°, plot D against i, read the
 * minimum deviation Dm and find n = sin((A + Dm)/2) / sin(A/2).
 */
import { add, sub, mul, len, norm, rotate, angleBetween, cross, distToSegment } from '../../sims/vec.js';
import * as P from './pin-method.js';

const TARGETS = [30, 40, 50, 60, 70];
const A_DEG = 60;
/** Sine of an angle given in degrees. */
const sin = (d) => Math.sin(d * Math.PI / 180);

/** The bench at the start: drawing board, paper and the apparatus already out. */
export function initialScene() {
  return {
    objects: [
      { id: 'prism1', type: 'prism', x: -20, y: 5, rot: 0, props: { material: 'glass' } },
      { id: 'protractor1', type: 'protractor', x: 330, y: 70, rot: 0, props: { markAt: -40, markAngle: 40, markSide: 'left' } },
      { id: 'ruler1', type: 'ruler', x: -335, y: 30, rot: 90, props: {} },
    ],
    marks: [],
  };
}

/** Where two infinite lines (point + direction) cross. */
function meet(p, u, q, v) {
  const den = cross(u, v);
  if (Math.abs(den) < 1e-9) return null;
  const t = cross(sub(q, p), v) / den;
  return add(p, mul(u, t));
}

/** Finds what the student has drawn so far: outline, N, the incident ray, the emergent ray and Z. */
function state(lab) {
  const AB = P.face(lab, 'A', 'B'), AC = P.face(lab, 'A', 'C');
  const nrm = AB ? P.findNormal(lab, AB) : null;
  const N = nrm?.N || null;
  const inc = N ? P.findIncident(lab, AB, N, nrm.line) : null;
  const p12 = inc ? P.pinsOn(lab, inc.far, N, AB) : [];
  const beyond = AC ? P.pinsBeyond(lab, AC).filter((p) => !p12.includes(p)) : [];
  const em = AC && beyond.length >= 2 ? P.findEmergent(lab, AC, beyond) : null;
  const refr = em ? P.findJoin(lab, N, em.E) : null;
  const Z = inc && em ? meet(N, inc.dir, em.E, em.dir) : null;
  // produced lines: some line of the student's passes through Z along each ray
  const along = (dir) => P.userLines(lab).some((l) => distToSegment(Z, l.a, l.b) < 3 && Math.abs(cross(norm(sub(l.b, l.a)), dir)) < 0.04);
  const produced = !!Z && along(inc.dir) && along(em.dir);
  return { AB, AC, nrm, N, inc, p12, beyond, em, refr, Z, produced };
}
// The next angle of incidence to try, skipping ones already recorded.
const nextTarget = (lab) => TARGETS.find((a) => !lab.state.readings.some((r) => Math.round(r.i) === a)) ?? 40;
// True when the prism sits on its pencil outline.
const prismOn = (lab) => { const g = P.glass(lab); return !!g && lab.onOutline(g); };

export const measure = {
  fields: [
    { key: 'i', label: 'Incidence, i', short: 'i' },
    { key: 'd', label: 'Deviation, D', short: 'D' },
  ],
  noPoint: 'Draw round the prism and draw the normal at N first.',
  /** Measuring points on the paper (N, and Z where the two rays meet). */
  points(lab) {
    const s = state(lab);
    const out = [];
    if (s.N) out.push({
      id: 'N', name: 'N', label: 'N, where the normal meets AB', point: s.N, axis: s.AB.out,
      read: () => (s.inc ? { values: { i: s.inc.i } } : { missing: 'Rule the incident ray to N first.' }),
    });
    if (s.Z) out.push({
      id: 'Z', name: 'Z', label: 'Z, where the produced rays meet', point: s.Z, axis: s.inc.dir,
      read: () => (s.produced ? { values: { d: angleBetween(s.inc.dir, s.em.dir) } } : { missing: 'Produce the incident ray forwards and the emergent ray backwards until they meet at Z, then measure the angle between them there.' }),
    });
    return out;
  },
  /** A short "fingerprint" of the drawing, so the lab knows when it has changed. */
  sig(lab) {
    const s = state(lab);
    return [s.N, s.inc?.far, s.em?.E, s.Z].map((p) => (p ? `${p.x.toFixed(1)},${p.y.toFixed(1)}` : '-')).join('|');
  },
  hint(lab) { for (const st of steps) { const r = st.check(lab); if (r !== true) return r; } return 'Measure i at N and D at Z.'; },
};
/** Points that drawing snaps to (N and Z). */
export const keyPoints = (lab) => { const s = state(lab); return [s.N, s.Z].filter(Boolean); };
/** Which side of the prism the student should look from when lining up pins. */
export const sightSide = (lab, g) => {
  const AC = P.face(lab, 'A', 'C');
  if (!AC) return g.rot + 30;
  return Math.atan2(AC.out.y, AC.out.x) * 180 / Math.PI + 45;
};

export const steps = [
  {
    title: 'Draw round the prism',
    body: 'Stand the prism on the paper and draw round it with a sharp pencil. Label the corners A (the top), B and C, so that AB is the face on your left.',
    check: (lab) => (P.outline(lab) ? true : 'Select the prism and choose "Draw round it with the pencil".'),
    auto: (lab) => lab.traceOutline(P.glass(lab)),
  },
  {
    title: 'Draw the normal at N on AB',
    body: 'Lift the prism off. Mark N near the middle of AB and draw the normal at N with the line tool (it squares itself to AB). The refracting angle A of this prism is 60°.',
    check: (lab) => {
      if (!P.outline(lab)) return 'Draw round the prism first.';
      if (state(lab).N) return true;
      return prismOn(lab) ? 'Lift the prism off first: select it and choose "Lift it off the paper".' : 'Choose the line tool, press on AB at N and drag outwards at 90° to AB.';
    },
    auto: (lab) => {
      const g = P.glass(lab);
      if (lab.onOutline(g)) lab.liftOff(g);
      P.drawNormalAt(lab, state(lab).AB, 0.55, 55, 25);
      lab.update({ full: true });
    },
  },
  {
    title: 'Rule the incident ray at i',
    body: 'Centre the protractor on N, set "Angle from the normal" to the angle of incidence (30° for i = 30°) on the left of the normal, mark a pencil dot, then rule a line from the dot to N. The ray must come from below the normal (the base side).',
    targets: TARGETS,
    check: (lab) => {
      const s = state(lab);
      if (!s.N) return 'Draw the normal at N first.';
      return s.inc ? true : `Rule the incident ray at i = ${nextTarget(lab)}° from your pencil dot to N.`;
    },
    auto: (lab) => {
      const s = state(lab);
      const i = nextTarget(lab);
      const prot = lab.objectsOf('protractor')[0];
      if (prot) { lab.centreProtractor(prot, 'N'); prot.props.markAt = -i; prot.props.markAngle = i; prot.props.markSide = 'left'; lab.markProtractorAngle(prot); }
      P.addLine(lab, add(s.N, mul(rotate(s.AB.out, -i), 72)), s.N);
      if (prot) { prot.x = 330; prot.y = 70; prot.rot = 0; lab.bench.positionObject(prot); }
      lab.update({ full: true });
    },
  },
  {
    title: 'Stick P1 and P2 on the incident ray',
    body: 'With the pin tool, stick two pins upright on the incident ray, at least 4 cm apart.',
    check: (lab) => {
      const s = state(lab);
      if (!s.inc) return 'Rule the incident ray first.';
      if (s.p12.length < 2) return `Stick ${s.p12.length ? 'one more pin' : 'two pins'} exactly on the incident ray.`;
      return P.spread(s.p12).d >= P.MIN_PIN_GAP ? true : 'Move the pins further apart: at least 4 cm.';
    },
    auto: (lab) => {
      const s = state(lab);
      for (const p of lab.objectsOf('pin')) lab.returnToStorage(p.id);
      lab.stickPin(add(s.N, mul(s.inc.from, 68)), { quiet: true });
      lab.stickPin(add(s.N, mul(s.inc.from, 24)), { quiet: true });
    },
  },
  {
    title: 'Put the prism back on ABC',
    body: 'Put the prism back exactly on its outline.',
    check: (lab) => (prismOn(lab) ? true : 'Select the prism and choose "Put it back on its outline".'),
    auto: (lab) => lab.putBack(P.glass(lab)),
  },
  {
    title: 'Look through side AC and stick P3 and P4',
    body: 'Press the eye button (G). Looking through face AC, move your head until the image of P2 hides the image of P1. The images are bent a long way towards the base BC, so look for them there. Stick P3 and P4 in line with the images, at least 4 cm apart.',
    check: (lab) => {
      const s = state(lab);
      if (!prismOn(lab)) return 'Put the prism back on its outline first.';
      if (s.beyond.length < 2) return 'Look through side AC and stick P3 and P4 in line with the images of P1 and P2.';
      return P.spread(s.beyond).d >= P.MIN_PIN_GAP ? true : 'P3 and P4 are too close together.';
    },
    auto: (lab) => {
      const [p1, p2] = [lab.pinLabelled('P1'), lab.pinLabelled('P2')];
      const t = p1 && p2 && P.trueEmergent(lab, p1, p2);
      if (!t) return;
      lab.stickPin(add(t.E, mul(t.dir, 45)), { quiet: true });
      lab.stickPin(add(t.E, mul(t.dir, 100)), { quiet: true });
    },
  },
  {
    title: 'Draw the rays and find Z',
    body: 'Lift the prism off. Rule from P4 through P3 to meet AC at E, and keep going past E (produce it backwards). Rule from P1 through P2 past N (produce the incident ray forwards). The two produced lines cross at Z. Join N to E for the ray inside the prism.',
    check: (lab) => {
      const s = state(lab);
      if (s.beyond.length < 2) return 'Stick P3 and P4 first.';
      if (prismOn(lab)) return 'Lift the prism off first.';
      if (!s.em) return 'Rule a line from P4 through P3 to meet AC.';
      if (!s.refr) return 'Join N to E, where the emergent ray meets AC.';
      return s.produced ? true : 'Produce the incident ray forwards and the emergent ray backwards until they cross at Z.';
    },
    auto: (lab) => {
      const g = P.glass(lab);
      if (lab.onOutline(g)) lab.liftOff(g);
      const s = state(lab);
      const sp = P.spread(s.beyond);
      const far = len(sub(sp.a, s.AC.a)) > len(sub(sp.b, s.AC.a)) ? sp.a : sp.b;
      const other = far === sp.a ? sp.b : sp.a;
      const E = P.lineMeetsFace(far, other, s.AC, 5);
      if (!E) return;
      const emDir = norm(sub(far, E));
      const Z = meet(s.N, s.inc.dir, E, emDir);
      P.addLine(lab, { x: far.x, y: far.y }, add(Z, mul(emDir, -8)));
      P.addLine(lab, s.inc.far, add(Z, mul(s.inc.dir, 8)));
      P.addLine(lab, s.N, E);
      lab.update({ full: true });
    },
  },
  {
    title: 'Measure i and the angle of deviation D',
    body: 'Centre the protractor on N and press "Read protractor" for i. Then centre it on Z and read again for D, the angle between the incident ray produced and the emergent ray. Press Record.',
    check: (lab) => {
      const s = state(lab);
      if (!s.produced) return 'Draw the produced rays to Z first.';
      if (lab.shownReading()) return true;
      if (s.inc && lab.state.readings.some((r) => Math.abs(r.i - Math.round(s.inc.i)) < 0.6)) return true;
      return 'Read the protractor at N and at Z.';
    },
    auto: (lab) => {
      const prot = lab.objectsOf('protractor')[0];
      if (!prot) return;
      lab.centreProtractor(prot, 'N'); lab.readProtractor(prot);
      lab.centreProtractor(prot, 'Z'); lab.readProtractor(prot);
    },
  },
  {
    title: 'Record, then repeat for 30° to 70°',
    body: 'Press Record. Choose "Start a new trace" and repeat for i = 30°, 40°, 50°, 60° and 70°.',
    targets: TARGETS,
    action: { label: 'Start a new trace', run: (lab) => lab.newTrace() },
    check: (lab) => {
      const missing = TARGETS.filter((a) => !lab.state.readings.some((r) => Math.round(r.i) === a));
      return missing.length ? `Still to do: ${missing.map((a) => a + '°').join(', ')}.` : true;
    },
  },
  {
    title: 'Plot D against i and find Dm',
    body: 'Open Results. Plot D on the vertical axis against i, and draw a smooth curve (not a straight line). Read the minimum deviation Dm from the lowest point, then work out n = sin((A + Dm)/2) / sin(A/2) with A = 60°. Write n and two precautions in the notebook.',
    check: (lab) => (lab.state.flags.graphViewed && lab.state.notebook.trim().length > 40 ? true : !lab.state.flags.graphViewed ? 'Open Results and look at the graph.' : 'Write Dm, n and two precautions in the notebook.'),
  },
];

/** Smooth estimate of the minimum: a parabola through the lowest reading and its neighbours. */
export function minimumDeviation(rows) {
  const pts = rows.filter((r) => Number.isFinite(r.i) && Number.isFinite(r.d)).map((r) => ({ x: r.i, y: r.d })).sort((a, b) => a.x - b.x);
  if (pts.length < 3) return null;
  let k = pts.reduce((b, p, j) => (p.y < pts[b].y ? j : b), 0);
  k = Math.min(Math.max(k, 1), pts.length - 2);
  const [a, b, c] = [pts[k - 1], pts[k], pts[k + 1]];
  const den = (a.x - b.x) * (a.x - c.x) * (b.x - c.x);
  const A = (c.x * (b.y - a.y) + b.x * (a.y - c.y) + a.x * (c.y - b.y)) / den;
  const B = (c.x * c.x * (a.y - b.y) + b.x * b.x * (c.y - a.y) + a.x * a.x * (b.y - c.y)) / den;
  const C = (b.x * c.x * (b.x - c.x) * a.y + c.x * a.x * (c.x - a.x) * b.y + a.x * b.x * (a.x - b.x) * c.y) / den;
  if (A <= 0) return { i: b.x, d: b.y };
  const x = -B / (2 * A);
  if (x < a.x || x > c.x) return { i: b.x, d: Math.min(a.y, b.y, c.y) };
  return { i: x, d: A * x * x + B * x + C };
}

export const results = {
  columns: [
    { key: 'i', label: 'i (°)', long: 'Angle of incidence, i, in degrees' },
    { key: 'd', label: 'D (°)', long: 'Angle of deviation, D, in degrees' },
  ],
  derived: [],
  graph: { x: 'i', y: 'd', xLabel: 'Angle of incidence, i (°)', yLabel: 'Angle of deviation, D (°)', xMin: 0, xMax: 90, yMin: 0, yMax: 90, step: 10, curve: true },
  /** Works out the results: the minimum deviation D, the refractive index and a comment. */
  analyse(readings) {
    const rows = readings.filter((r) => Number.isFinite(r.i) && Number.isFinite(r.d));
    if (!rows.length) return null;
    const m = minimumDeviation(rows);
    const n = m ? sin((A_DEG + m.d) / 2) / sin(A_DEG / 2) : null;
    return {
      items: [
        ['Readings', String(rows.length)],
        ['Refracting angle A', `${A_DEG}°`],
        ['Minimum deviation Dm', m ? m.d.toFixed(1) + '°' : '–'],
        ['At i =', m ? m.i.toFixed(1) + '°' : '–'],
        ['n = sin((A + Dm)/2) / sin(A/2)', n ? n.toFixed(2) : '–'],
      ],
      curve: [...rows].sort((a, b) => a.i - b.i).map((r) => ({ x: r.i, y: r.d })),
      conclusion: m
        ? `D falls and then rises again as i increases. The minimum deviation is Dm = ${m.d.toFixed(1)}° at about i = ${m.i.toFixed(0)}°, which gives n = ${n.toFixed(2)} for the glass${Math.abs(n - 1.5) <= 0.08 ? ', close to the accepted 1.50.' : '. The accepted value is 1.50: check your pins and lines.'}`
        : 'Record at least three readings either side of the minimum to find Dm.',
      summary: m ? `D against i is a curve with a minimum of ${m.d.toFixed(1)} degrees near i = ${m.i.toFixed(0)} degrees.` : 'Not enough readings to find the minimum.',
    };
  },
};

/** A text description of the drawing for screen reader users. */
export function describe(lab) {
  const s = state(lab);
  const parts = [P.outline(lab) ? 'The outline ABC of the prism is drawn on the paper.' : 'The prism has not been drawn round yet.'];
  if (s.N) parts.push('The normal at N on AB is drawn.');
  if (s.inc) parts.push(`An incident ray is ruled to N at about ${Math.round(s.inc.i)} degrees to the normal.`);
  parts.push(`${lab.countOf('pin')} pins in the paper.`);
  if (s.em) parts.push('The emergent ray meets AC at E.');
  if (s.Z) parts.push('The produced rays meet at Z.');
  return `<p>${parts.join(' ')}</p>`;
}

export const nova = {
  explain: [
    'This is the WASSCE triangular prism practical. You trace rays through a 60° glass prism with optical pins and measure how much each ray is turned from its original direction: the angle of deviation D.',
    'As the angle of incidence i increases, D first falls and then rises. The smallest value is the minimum deviation Dm. At minimum deviation the ray passes symmetrically through the prism.',
    'From Dm and the refracting angle A you get the refractive index: n = sin((A + Dm)/2) / sin(A/2). For glass with A = 60°, Dm is about 37° and n is about 1.5.',
  ],
  faq: [
    { topic: 'Lining up the pins', keys: ['image', 'line up', 'look through', 'eye', 'find'], answer: 'Look through face AC with your eye at the level of the paper. The images of P1 and P2 are bent towards the base BC, so turn your head well round towards the base. Move until the image of P2 hides the image of P1, then stick P3 and P4 in line with them.' },
    { topic: 'Angle of deviation', keys: ['deviation', 'd ', 'angle of deviation'], answer: 'The angle of deviation D is the angle between the direction of the incident ray and the direction of the emergent ray. Produce the incident ray forwards and the emergent ray backwards; they cross at Z, and D is the angle between them there.' },
    { topic: 'Minimum deviation', keys: ['minimum', 'dm', 'curve', 'graph'], answer: 'Plot D against i and draw a smooth curve through the points, not a straight line. The lowest point of the curve gives the minimum deviation Dm. WAEC examiners note that many candidates lose marks by joining the points with straight lines.' },
    { topic: 'Refractive index', keys: ['refractive', 'n =', 'formula'], answer: 'n = sin((A + Dm)/2) / sin(A/2). With A = 60° and Dm = 37.2°, n = sin 48.6° / sin 30° = 1.50.' },
    { topic: 'Exam precautions', keys: ['precaution', 'precautions', 'accurate'], answer: 'Precautions: pins stuck vertically and at least 4 cm apart; the bottoms of the pins (seen through the prism) lined up, not the heads; a sharp pencil; the prism put back exactly on its outline; parallax avoided when reading the protractor.' },
    { topic: 'Dispersion', keys: ['dispersion', 'colour', 'spectrum'], answer: 'Dispersion is the splitting of white light into its colours, because each colour has a slightly different refractive index in glass. Violet is deviated most and red least. This lab uses one colour of light.' },
  ],
  /** What Nova says about the student's latest reading. */
  reading(lab) {
    const r = lab.shownReading();
    if (!r) return ['Measure i at N and D at Z with the protractor first, then ask me again.'];
    return [`At i = ${r.i}° your ray is deviated by D = ${r.d}°.`, 'Repeat for other angles. D will fall to a minimum and then rise again.'];
  },
};
