/**
 * Refraction through a rectangular glass block by the pin method (WASSCE Paper 3 style).
 *
 * As in the WAEC practical: trace the outline ABCD, draw the normal at N on AB, rule the incident ray at
 * angle i, stick pins P1 and P2 on it, put the block back, look through side DC and stick P3 and P4 in
 * line with the images of P1 and P2, remove the block, join P3 P4 to meet DC at E, join NE, measure r.
 * Repeat for i = 20°, 30°, 40°, 50°, 60°, then plot sin i against sin r: the slope is the refractive index.
 */
import { linearFit } from '../../sims/reflection.js';
import { add, sub, mul, len, norm, rotate, angleBetween } from '../../sims/vec.js';
import * as P from './pin-method.js';

const TARGETS = [20, 30, 40, 50, 60];
/** Sine of an angle given in degrees. */
const sin = (d) => Math.sin(d * Math.PI / 180);

/** The bench at the start: drawing board, paper and the apparatus already out. */
export function initialScene() {
  return {
    objects: [
      { id: 'block1', type: 'block', x: 0, y: -15, rot: 0, props: { material: 'glass' } },
      { id: 'protractor1', type: 'protractor', x: 325, y: 60, rot: 0, props: { markAt: -20, markAngle: 20, markSide: 'left' } },
      { id: 'ruler1', type: 'ruler', x: -330, y: 40, rot: 90, props: {} },
    ],
    marks: [],
  };
}

/* ------------------------------------------------------------ What is on the paper */
function state(lab) {
  const AB = P.face(lab, 'A', 'B'), DC = P.face(lab, 'D', 'C');
  const nrm = AB ? P.findNormal(lab, AB) : null;
  const N = nrm?.N || null;
  const inc = N ? P.findIncident(lab, AB, N, nrm.line) : null;
  const p12 = inc ? P.pinsOn(lab, inc.far, N, AB) : [];
  const beyond = DC ? P.pinsBeyond(lab, DC) : [];
  const em = DC && beyond.length >= 2 ? P.findEmergent(lab, DC, beyond) : null;
  const refr = em ? P.findJoin(lab, N, em.E) : null;
  return { AB, DC, nrm, N, inc, p12, beyond, em, refr };
}
// The next angle of incidence to try (20, 30, 40 ...), skipping ones already recorded.
const nextTarget = (lab) => TARGETS.find((a) => !lab.state.readings.some((r) => Math.round(r.i) === a)) ?? 30;

/* ------------------------------------------------------------ Measuring */
export const measure = {
  fields: [
    { key: 'i', label: 'Incidence, i', short: 'i' },
    { key: 'r', label: 'Refraction, r', short: 'r' },
  ],
  noPoint: 'Draw round the block and draw the normal at N first.',
  /** Measuring points on the paper (N, where the ray enters the block). */
  points(lab) {
    const s = state(lab);
    if (!s.N) return [];
    return [{
      id: 'N', name: 'N', label: 'N, where the normal meets AB', point: s.N, axis: s.AB.out,
      /** Takes the angles i and r from the lines drawn at N. */
      read() {
        if (!s.inc) return { missing: 'There is no incident ray at N yet. Rule a line from your pencil dot to N.' };
        const values = { i: s.inc.i };
        if (!s.refr) return { values, missing: 'Draw the refracted ray first: join N to E, where the emergent ray meets DC.' };
        values.r = angleBetween(sub(s.em.E, s.N), mul(s.AB.out, -1));
        return { values };
      },
    }];
  },
  /** A short "fingerprint" of the drawing, so the lab knows when it has changed. */
  sig(lab) {
    const s = state(lab);
    return [s.N, s.inc?.far, s.em?.E].map((p) => (p ? `${p.x.toFixed(1)},${p.y.toFixed(1)}` : '-')).join('|');
  },
  hint(lab) { return hintText(lab); },
};
/** Points that drawing snaps to (N). */
export const keyPoints = (lab) => { const s = state(lab); return s.N ? [s.N] : []; };
/** Which side of the block the student should look from when lining up pins. */
export const sightSide = (lab, g) => {
  const DC = P.face(lab, 'D', 'C');
  return DC ? Math.atan2(DC.out.y, DC.out.x) * 180 / Math.PI : g.rot + 90;
};

/* ------------------------------------------------------------ Procedure */
const near = (a, b, t = 1) => len(sub(a, b)) <= t;
/** True when the glass block sits on its pencil outline. */
function blockOn(lab) { const g = P.glass(lab); return !!g && lab.onOutline(g); }

export const steps = [
  {
    title: 'Draw round the block',
    body: 'The paper is pinned to the drawing board. Place the glass block in the middle and draw round it with a sharp pencil. Label the outline ABCD, with AB the side facing away from you.',
    check: (lab) => (P.outline(lab) ? true : 'Select the glass block and choose "Draw round it with the pencil".'),
    auto: (lab) => lab.traceOutline(P.glass(lab)),
  },
  {
    title: 'Draw the normal at N',
    body: 'Lift the block off the paper. Mark N on AB, about a quarter of the way from A. With the line tool, start on AB at N and draw a line straight across at 90° to AB. The line tool squares itself to the edge, like a set square.',
    check: (lab) => {
      if (!P.outline(lab)) return 'Draw round the block first.';
      if (state(lab).N) return true;
      return blockOn(lab) ? 'Lift the block off first: select it and choose "Lift it off the paper".' : 'Choose the line tool, press on AB at N and drag across at 90° to AB.';
    },
    auto: (lab) => {
      const g = P.glass(lab);
      if (lab.onOutline(g)) lab.liftOff(g);
      P.drawNormalAt(lab, state(lab).AB, 0.25, 55, 75);
      lab.update({ full: true });
    },
  },
  {
    title: 'Rule the incident ray at i',
    body: 'Select the protractor and choose "Centre on N". Set "Angle from the normal" to the angle of incidence (20° for i = 20°), on the left of the normal, and mark a pencil dot. Then rule a line from the dot to N. This is the incident ray.',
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
      const from = rotate(s.AB.out, -i);
      P.addLine(lab, add(s.N, mul(from, 72)), s.N);
      if (prot) { prot.x = 325; prot.y = 60; prot.rot = 0; lab.bench.positionObject(prot); }
      lab.update({ full: true });
    },
  },
  {
    title: 'Stick pins P1 and P2 on the incident ray',
    body: 'Choose the pin tool and stick two pins upright on the incident ray, at least 4 cm apart. P1 is the one further from the block.',
    check: (lab) => {
      const s = state(lab);
      if (!s.inc) return 'Rule the incident ray first.';
      const sp = P.spread(s.p12);
      if (s.p12.length < 2) return `Stick ${s.p12.length ? 'one more pin' : 'two pins'} exactly on the incident ray. Zoom in to place them carefully.`;
      return sp.d >= P.MIN_PIN_GAP ? true : 'Move the pins further apart: at least 4 cm.';
    },
    auto: (lab) => {
      const s = state(lab);
      for (const p of lab.objectsOf('pin')) lab.returnToStorage(p.id);
      lab.stickPin(add(s.N, mul(s.inc.from, 68)), { quiet: true });
      lab.stickPin(add(s.N, mul(s.inc.from, 24)), { quiet: true });
    },
  },
  {
    title: 'Put the block back on ABCD',
    body: 'Put the glass block back exactly on its outline.',
    check: (lab) => (blockOn(lab) ? true : 'Select the block and choose "Put it back on its outline".'),
    auto: (lab) => lab.putBack(P.glass(lab)),
  },
  {
    title: 'Look through side DC and stick P3 and P4',
    body: 'Press the eye button (G) to bring your eye down to the paper on the DC side. Move your head until the image of P2 hides the image of P1. Then stick P3 so it hides both images, and P4 so it hides P3 and the images. Keep P3 and P4 at least 4 cm apart.',
    check: (lab) => {
      const s = state(lab);
      if (!blockOn(lab)) return 'Put the block back on its outline first.';
      if (s.beyond.length < 2) return 'Look through side DC (eye button, or G) and stick P3 and P4 in line with the images of P1 and P2.';
      const sp = P.spread(s.beyond);
      return sp.d >= P.MIN_PIN_GAP ? true : 'P3 and P4 are too close together. Pull one out and stick it further away.';
    },
    auto: (lab) => {
      const s = state(lab);
      const [p1, p2] = [lab.pinLabelled('P1'), lab.pinLabelled('P2')];
      const t = p1 && p2 && P.trueEmergent(lab, p1, p2);
      if (!t) return;
      lab.stickPin(add(t.E, mul(t.dir, 45)), { quiet: true });
      lab.stickPin(add(t.E, mul(t.dir, 100)), { quiet: true });
      void s;
    },
  },
  {
    title: 'Draw the emergent and refracted rays',
    body: 'Lift the block off. With the line tool, rule from P4 through P3 to meet DC at E: this is the emergent ray. Then join N to E: this is the refracted ray inside the glass.',
    check: (lab) => {
      const s = state(lab);
      if (s.beyond.length < 2) return 'Stick P3 and P4 first.';
      if (blockOn(lab)) return 'Lift the block off first.';
      if (!s.em) return 'Rule a line from P4 through P3 until it meets DC. The line tool holds the line on the pins.';
      return s.refr ? true : 'Now join N to E (where your emergent line meets DC).';
    },
    auto: (lab) => {
      const g = P.glass(lab);
      if (lab.onOutline(g)) lab.liftOff(g);
      const s = state(lab);
      const sp = P.spread(s.beyond);
      const far = len(sub(sp.a, s.DC.a)) > len(sub(sp.b, s.DC.a)) ? sp.a : sp.b;
      const other = far === sp.a ? sp.b : sp.a;
      const E = P.lineMeetsFace(far, other, s.DC, 5);
      if (!E) return;
      P.addLine(lab, { x: far.x, y: far.y }, E);
      P.addLine(lab, s.N, E);
      lab.update({ full: true });
    },
  },
  {
    title: 'Measure the angle of refraction, r',
    body: 'Select the protractor and choose "Centre on N". Press "Read protractor" to measure i and r from your lines, then press Record.',
    check: (lab) => {
      const s = state(lab);
      if (!s.refr) return 'Draw the refracted ray NE first.';
      if (lab.shownReading()) return true;
      if (s.inc && lab.state.readings.some((r) => Math.abs(r.i - Math.round(s.inc.i)) < 0.6)) return true;
      return 'Centre the protractor on N and press "Read protractor".';
    },
    auto: (lab) => {
      const prot = lab.objectsOf('protractor')[0];
      if (!prot) return;
      lab.centreProtractor(prot, 'N');
      lab.readProtractor(prot);
    },
  },
  {
    title: 'Record, then repeat for 20° to 60°',
    body: 'Press Record. Then choose "Start a new trace" and repeat for i = 20°, 30°, 40°, 50° and 60°. The outline and the normal stay on the paper.',
    targets: TARGETS,
    action: { label: 'Start a new trace', run: (lab) => lab.newTrace() },
    check: (lab) => {
      const missing = TARGETS.filter((a) => !lab.state.readings.some((r) => Math.round(r.i) === a));
      return missing.length ? `Still to do: ${missing.map((a) => a + '°').join(', ')}.` : true;
    },
  },
  {
    title: 'Plot sin i against sin r',
    body: 'Open Results: the table gives sin i and sin r to 3 decimal places. Plot sin i on the vertical axis against sin r. The slope is the refractive index n. In the notebook, write the value of n and two precautions you took.',
    check: (lab) => (lab.state.flags.graphViewed && lab.state.notebook.trim().length > 40 ? true : !lab.state.flags.graphViewed ? 'Open Results and look at the graph.' : 'Write n and two precautions in the notebook.'),
  },
];

/** The hint Nova gives, based on how far the student has got. */
function hintText(lab) {
  for (const st of steps) { const r = st.check(lab); if (r !== true) return r; }
  return 'Read the protractor at N to measure i and r.';
}

/* ------------------------------------------------------------ Results */
export const results = {
  columns: [
    { key: 'i', label: 'i (°)', long: 'Angle of incidence, i, in degrees' },
    { key: 'r', label: 'r (°)', long: 'Angle of refraction, r, in degrees' },
  ],
  derived: [
    { label: 'sin i', long: 'Sine of the angle of incidence', fn: (row) => sin(row.i), digits: 3 },
    { label: 'sin r', long: 'Sine of the angle of refraction', fn: (row) => sin(row.r), digits: 3 },
    { label: 'sin i / sin r', long: 'Ratio sin i over sin r', fn: (row) => sin(row.i) / sin(row.r), digits: 2 },
  ],
  graph: {
    xFn: (r) => sin(r.r), yFn: (r) => sin(r.i), xLabel: 'sin r', yLabel: 'sin i', xMin: 0, xMax: 1, yMin: 0, yMax: 1, step: 0.1,
  },
  /** Works out the results: sin i, sin r, the slope of the graph (refractive index) and a comment. */
  analyse(readings) {
    const rows = readings.filter((r) => r.i > 0 && r.r > 0);
    if (!rows.length) return null;
    const fit = linearFit(rows.map((r) => ({ x: sin(r.r), y: sin(r.i) })));
    const ratios = rows.map((r) => sin(r.i) / sin(r.r));
    const mean = ratios.reduce((a, b) => a + b, 0) / ratios.length;
    const n = fit ? fit.m : mean;
    return {
      items: [
        ['Readings', String(rows.length)],
        ['Slope of sin i against sin r', fit ? fit.m.toFixed(2) : '–'],
        ['Mean sin i / sin r', mean.toFixed(2)],
        ['Refractive index of the glass (accepted)', '1.50'],
      ],
      fit,
      conclusion: fit
        ? `The graph of sin i against sin r is a straight line through the origin, so sin i / sin r is constant (Snell's law). Its slope gives the refractive index of the glass, n = ${n.toFixed(2)}. ${Math.abs(n - 1.5) <= 0.08 ? 'This is close to the accepted value of 1.50.' : 'This differs from the accepted value of 1.50: check that your pins are exactly in line and your lines pass through the pin holes.'}`
        : 'Record at least two readings to draw the graph.',
      summary: fit ? `sin i against sin r: slope ${fit.m.toFixed(2)}, intercept ${fit.c.toFixed(3)}.` : 'Not enough readings for a line of best fit.',
    };
  },
};

/** A text description of the drawing for screen reader users. */
export function describe(lab) {
  const s = state(lab);
  const parts = [];
  parts.push(P.outline(lab) ? 'The outline ABCD of the block is drawn on the paper.' : 'The block has not been drawn round yet.');
  if (s.N) parts.push('The normal at N on AB is drawn.');
  if (s.inc) parts.push(`An incident ray is ruled to N at about ${Math.round(s.inc.i)} degrees to the normal.`);
  parts.push(`${lab.countOf('pin')} pin${lab.countOf('pin') === 1 ? '' : 's'} in the paper${s.beyond.length ? `, ${s.beyond.length} beyond side DC` : ''}.`);
  if (s.em) parts.push('The emergent ray through P3 and P4 meets DC at E.');
  if (s.refr) parts.push('The refracted ray NE is drawn.');
  return `<p>${parts.join(' ')}</p>`;
}

/* ------------------------------------------------------------ Nova */
export const nova = {
  explain: [
    'This is the WASSCE glass block practical. You trace a ray of light through a rectangular glass block using optical pins, then measure how much it bends.',
    'Light bends towards the normal when it enters glass, because it slows down. Snell\'s law says sin i / sin r is the same for every angle: that constant is the refractive index n of the glass, about 1.5.',
    'The pin method works because you see a pin\'s image along the path its light takes. When P1, P2, P3 and P4 all look like one pin, the light from P1 and P2 reaches your eye along the line P3 P4, so that line is the emergent ray.',
  ],
  faq: [
    { topic: 'Lining up the pins', keys: ['image', 'line up', 'in line', 'look through', 'eye'], answer: 'Bring your eye down to the level of the paper on the DC side and look through the block at the bottoms of P1 and P2. Move your head left or right until the image of P2 exactly hides the image of P1. Then stick P3 so it hides both, and P4 so it hides P3 and both images.' },
    { topic: 'Why pins look broken', keys: ['broken', 'top', 'head', 'bottom'], answer: 'The heads of the pins stick up above the glass, so you see them directly, but the bottoms are seen through the glass, shifted sideways. That is why a pin looks broken at the top of the block. Always line up the parts you see through the glass.' },
    { topic: 'Exam precautions', keys: ['precaution', 'precautions', 'accurate', 'accuracy'], answer: 'Precautions WAEC examiners accept: the pins were stuck vertically; pins were placed at least 4 cm apart; parallax was avoided when reading the protractor; a sharp pencil was used for thin lines; the block was put back exactly on its outline; the faces of the block were clean.' },
    { topic: "Snell's law", keys: ['snell', 'law', 'refractive index', 'n ='], answer: 'Snell\'s law: for light going from one medium to another, sin i / sin r is a constant. From air into glass that constant is the refractive index n of the glass. It also equals the speed of light in air divided by the speed of light in the glass.' },
    { topic: 'Plotting the graph', keys: ['graph', 'slope', 'gradient', 'plot'], answer: 'Plot sin i on the vertical axis against sin r on the horizontal axis, using values to 3 decimal places. The points lie on a straight line through the origin. Find the slope from a large right-angled triangle on the line: that slope is n.' },
    { topic: 'Lateral displacement', keys: ['lateral', 'displacement', 'parallel', 'shifted'], answer: 'The emergent ray is parallel to the incident ray but shifted sideways, because the two faces AB and DC are parallel. The sideways shift is called the lateral displacement. It gets bigger for larger i and thicker blocks.' },
    { topic: 'The normal', keys: ['normal', '90'], answer: 'The normal is a line at 90° to AB at N. All angles are measured from the normal: i outside the block, r inside it.' },
    { topic: 'Total internal reflection', keys: ['total internal', 'critical'], answer: 'Total internal reflection happens only when light goes from glass to air and meets the surface at more than the critical angle (about 42° for glass). In this experiment the light enters through AB and leaves through DC, so it does not happen.' },
  ],
  /** What Nova says about the student's latest reading. */
  reading(lab) {
    const r = lab.shownReading();
    if (!r) return ['You have not measured this trace yet. Centre the protractor on N and press "Read protractor".'];
    const n = sin(r.i) / sin(r.r);
    return [`Your incident ray makes i = ${r.i}° with the normal and your refracted ray NE makes r = ${r.r}°.`, `sin ${r.i}° ÷ sin ${r.r}° = ${n.toFixed(2)}. For glass this should be close to 1.50.`, Math.abs(n - 1.5) > 0.1 ? 'Your value is some way off. Check that P3 and P4 really hide the images of P1 and P2, and that your lines pass through the pin holes.' : 'That is a good result.'];
  },
};
