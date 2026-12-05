/**
 * Laws of Reflection: guided lab configuration.
 * Starting layout, procedure steps (with checks on the live bench state), results table set-up
 * and Nova's experiment knowledge. Science lives in sims/; this file only describes the activity.
 */
import { analyseReflection, REFLECTION } from '../../sims/reflection.js';
import { wrap180 } from '../../sims/vec.js';

// Point of incidence O: where the normal meets the mirror line (mm from the paper centre).
export const O = { x: 0, y: 45 };

/** The bench at the start: drawing board, paper, mirror line and ray box. */
export function initialScene() {
  const i = REFLECTION.incidence.default;
  const d = 150; // distance from O to the slit of the ray box
  const rad = i * Math.PI / 180;
  const emit = { x: O.x - d * Math.sin(rad), y: O.y - d * Math.cos(rad) };
  const rot = 90 - i; // pointing at O
  const r2 = rot * Math.PI / 180;
  return {
    objects: [
      { id: 'mirror1', type: 'mirror', x: O.x, y: O.y, rot: 0, props: {} },
      { id: 'raybox1', type: 'raybox', x: emit.x - 33 * Math.cos(r2), y: emit.y - 33 * Math.sin(r2), rot, props: { on: true } },
      { id: 'protractor1', type: 'protractor', x: 330, y: -40, rot: -20, props: {} },
      { id: 'ruler1', type: 'ruler', x: -322, y: 78, rot: 90, props: {} },
    ],
    marks: [
      { id: 'mirror-line', kind: 'line', role: 'mirror-line', a: { x: -120, y: O.y }, b: { x: 120, y: O.y }, label: 'mirror line', labelAt: { x: 70, y: O.y + 12 } },
      { id: 'normal', kind: 'line', role: 'normal', dashed: true, a: { x: O.x, y: O.y }, b: { x: O.x, y: O.y - 130 }, label: 'N', labelAt: { x: O.x + 4, y: O.y - 122 } },
      { id: 'O-label', kind: 'line', a: { x: O.x, y: O.y }, b: { x: O.x, y: O.y }, label: 'O', labelAt: { x: O.x - 10, y: O.y + 12 } },
    ],
  };
}

/** True when two points are within tol millimetres of each other. */
const near = (a, b, tol) => Math.hypot(a.x - b.x, a.y - b.y) <= tol;

/** Steps: each has a check(lab) so progress follows what the student actually does. */
export const steps = [
  {
    title: 'Check the set-up',
    body: 'The mirror line and the normal (N) are drawn on the paper. The mirror stands on the mirror line with its centre at O, where the normal meets it.',
    check: (lab) => {
      const m = lab.objectsOf('mirror')[0];
      return !!m && near(m, O, 2) && Math.abs(wrap180(m.rot)) < 1 ? true : 'Stand the mirror on the mirror line with its centre at O. Select it and choose "Stand on the mirror line".';
    },
  },
  {
    title: 'Aim the ray at O',
    body: 'Switch on the ray box and direct the ray so it strikes the mirror exactly at O.',
    check: (lab) => {
      const ev = lab.primaryEvent();
      if (!lab.objectsOf('raybox').concat(lab.objectsOf('laser')).some((s) => s.props.on)) return 'Select the ray box and switch the lamp on.';
      if (!ev) return 'The ray is not reaching the front of the mirror yet.';
      return near(ev.point, O, 1.5) ? true : 'Select the ray box and use "Angle of incidence" to aim the ray at O.';
    },
  },
  {
    title: 'Set the angle of incidence to 20°',
    body: 'The angle of incidence i is measured between the incident ray and the normal, not the mirror.',
    check: (lab) => {
      const ev = lab.primaryEvent();
      return ev && near(ev.point, O, 1.5) && Math.abs(ev.i - 20) < 0.5 ? true : 'Select the ray box and set "Angle of incidence" to 20°.';
    },
  },
  {
    title: 'Measure the angle of reflection',
    body: 'Place the protractor with its centre on O and its straight edge along the mirror. Read where the reflected ray crosses the scale, counting from the normal.',
    check: (lab) => {
      const p = lab.objectsOf('protractor')[0];
      return p && lab.protractorCentred(p) ? true : 'Select the protractor and choose "Centre on the point of incidence", or drag it onto O.';
    },
  },
  {
    title: 'Record readings from 20° to 70°',
    body: 'Press Record for i = 20°, 30°, 40°, 50°, 60° and 70°. Change the angle with the ray box control between readings.',
    targets: REFLECTION.targetAngles,
    check: (lab) => {
      const got = new Set(lab.state.readings.map((r) => Math.round(r.i)));
      const missing = REFLECTION.targetAngles.filter((a) => !got.has(a));
      return missing.length === 0 ? true : `Still to record: ${missing.map((a) => a + '°').join(', ')}.`;
    },
  },
  {
    title: 'Plot the graph and conclude',
    body: 'Open Results to see your table and the graph of r against i. Then write your conclusion in the notebook: how does r compare with i?',
    check: (lab) => (lab.state.flags.graphViewed && lab.state.notebook.trim().length > 20 ? true : !lab.state.flags.graphViewed ? 'Open Results and look at the graph.' : 'Write your conclusion in the notebook.'),
  },
];

export const results = {
  columns: [
    { key: 'i', label: 'i (°)', long: 'Angle of incidence, i, in degrees' },
    { key: 'r', label: 'r (°)', long: 'Angle of reflection, r, in degrees' },
  ],
  derived: [{ label: 'i − r (°)', long: 'Difference i minus r, in degrees', fn: (row) => row.i - row.r, digits: 1 }],
  graph: { x: 'i', y: 'r', xLabel: 'Angle of incidence, i (°)', yLabel: 'Angle of reflection, r (°)', min: 0, max: 90 },
  /** Works out the results: compares each i with r and comments on the law of reflection. */
  analyse(readings) {
    const a = analyseReflection(readings);
    if (!a) return null;
    return {
      items: [
        ['Readings', String(a.count)],
        ['Mean |i − r|', a.meanDiff.toFixed(1) + '°'],
        ['Largest |i − r|', a.maxDiff.toFixed(1) + '°'],
        ['Gradient of r against i', a.fit ? a.fit.m.toFixed(2) : '–'],
        ['Intercept', a.fit ? a.fit.c.toFixed(1) + '°' : '–'],
      ],
      conclusion: a.conclusion,
      fit: a.fit,
      summary: a.fit ? `The graph of r against i is a straight line with gradient ${a.fit.m.toFixed(2)} and intercept ${a.fit.c.toFixed(1)} degrees.` : 'Not enough readings for a line of best fit.',
    };
  },
};

/** Nova's knowledge for this experiment (rule-based, no AI service). */
export const nova = {
  explain: [
    'In this experiment you shine a narrow ray of light at a plane mirror and compare two angles, both measured from the normal: the angle of incidence i and the angle of reflection r.',
    'The normal is the dashed line N drawn at 90° to the mirror at O. You will find that r equals i for every angle you try. That is the second law of reflection.',
    'The first law says the incident ray, the reflected ray and the normal all lie in the same plane. On the drawing board that plane is the paper.',
  ],
  faq: [
    { topic: 'The normal', keys: ['normal', 'why normal', '90'], answer: 'The normal is a line at right angles (90°) to the mirror at the point of incidence. Angles in optics are measured from the normal because it is the same for every ray at that point, whatever direction the ray comes from.' },
    { topic: 'First law', keys: ['first law', 'same plane', 'plane'], answer: 'The first law: the incident ray, the reflected ray and the normal at the point of incidence all lie in the same plane. On this drawing board, all three lie on the paper.' },
    { topic: 'Second law', keys: ['second law', 'equal', 'i = r', 'i=r'], answer: 'The second law: the angle of incidence equals the angle of reflection, i = r, both measured from the normal.' },
    { topic: 'Reading the protractor', keys: ['protractor', 'read', 'measure angle'], answer: 'Put the centre mark of the protractor exactly on O and line up its straight edge with the mirror. The 90° mark then lies on the normal. Count the degrees from the 90° mark to where the reflected ray crosses the scale. Zoom in with the + button to read it more easily.' },
    { topic: 'Plotting the graph', keys: ['graph', 'plot', 'gradient', 'slope'], answer: 'Plot r on the vertical axis against i on the horizontal axis. If the law holds, the points lie on a straight line through the origin with gradient 1.' },
    { topic: 'Turning the mirror', keys: ['rotate mirror', 'turn mirror', '2α', 'twice', 'alpha'], answer: 'Extension: keep the ray fixed and turn the mirror by an angle α. The normal turns by α too, so the reflected ray turns by 2α. Try it: select the mirror and change its angle by 10°.' },
    { topic: 'Laser safety', keys: ['laser', 'safety', 'eye'], answer: 'Never look into a laser beam or point it at anyone, even a low-power school laser. In the virtual lab you can use the laser pointer safely to see a sharper ray.' },
    { topic: 'When i and r differ', keys: ['error', 'wrong', 'different', 'not equal'], answer: 'If r and i differ, check that the ray strikes the mirror exactly at O and that the protractor is centred on O. In real practicals, thick lines, a mirror off the line, or reading the protractor at an angle all cause errors of a degree or two.' },
    { topic: 'Pin method', keys: ['pin', 'pins', 'pin method'], answer: 'Pin method: stick two pins on the incident ray line. Look into the mirror and place two more pins so that all four appear in one straight line. The last two pins mark the reflected ray. In this lab, a pin shows a dotted ring when it sits on a ray.' },
    { topic: 'At 0°', keys: ['zero', '0°', 'straight back'], answer: 'At i = 0° the ray travels along the normal and reflects straight back along itself, so r = 0°.' },
    { topic: 'The mirror surface', keys: ['mirror', 'silvered', 'back'], answer: 'The mirror reflects from its silvered surface, which stands on the mirror line. The back of the mirror is painted, so light hitting it from behind is absorbed.' },
  ],
};
