/**
 * Waves and Optics independent lab: an empty drawing board and the full optics cabinet.
 * No fixed procedure. Readings record the first surface each ray meets.
 */
import { linearFit } from '../../sims/reflection.js';

/** The bench at the start of free exploration. */
export function initialScene() {
  return {
    objects: [
      { id: 'raybox1', type: 'raybox', x: -150, y: -60, rot: 25, props: { on: true } },
    ],
    marks: [],
  };
}

export const steps = null; // independent: no procedure

export const results = {
  columns: [
    { key: 'surface', label: 'Surface', long: 'Surface the ray met', text: true },
    { key: 'i', label: 'In (°)', long: 'Angle between the arriving ray and the normal, in degrees' },
    { key: 'r', label: 'Out (°)', long: 'Angle between the leaving ray and the normal, in degrees' },
  ],
  derived: [],
  graph: { x: 'i', y: 'r', xLabel: 'Angle in (°)', yLabel: 'Angle out (°)', min: 0, max: 90 },
  /** Summarises the readings taken during free exploration. */
  analyse(readings) {
    const rows = readings.filter((r) => Number.isFinite(r.i) && Number.isFinite(r.r));
    if (!rows.length) return null;
    const fit = linearFit(rows.map((p) => ({ x: p.i, y: p.r })));
    const refr = rows.filter((r) => /refraction/.test(r.kind || '') && r.i > 0 && r.r > 0);
    const items = [['Readings', String(rows.length)], ['Gradient of out against in', fit ? fit.m.toFixed(2) : '–']];
    if (refr.length) {
      const ns = refr.map((r) => Math.sin(r.i * Math.PI / 180) / Math.sin(r.r * Math.PI / 180));
      const mean = ns.reduce((a, b) => a + b, 0) / ns.length;
      items.push(['Mean sin(in) / sin(out), entering a block', mean.toFixed(2)]);
    }
    return {
      items, fit,
      conclusion: 'Compare your readings with the laws you know: for a mirror, out = in; entering a block, sin(in) / sin(out) is constant (the refractive index).',
      summary: fit ? `Line of best fit: gradient ${fit.m.toFixed(2)}, intercept ${fit.c.toFixed(1)} degrees.` : 'Not enough readings for a line of best fit.',
    };
  },
};

export const nova = {
  explain: [
    'This is your own optics bench. Take apparatus from the cabinet and try any arrangement: two mirrors at an angle, a periscope, a ray through a glass block.',
    'Rays are traced with real optics: mirrors follow the law of reflection (r = i) and glass blocks follow Snell\'s law, n₁ sin θ₁ = n₂ sin θ₂, including total internal reflection.',
    'Press Record to save the angles at the first surface a ray meets. Your notebook and results are kept when you leave.',
  ],
  faq: [
    { topic: 'Refraction', keys: ['refraction', 'bend', 'snell', 'glass', 'block'], answer: 'When light enters glass it slows down and bends towards the normal. Snell\'s law: n₁ sin θ₁ = n₂ sin θ₂. For glass n is about 1.50, so a ray at 30° in air travels at about 19.5° inside the glass.' },
    { topic: 'Total internal reflection', keys: ['total internal', 'critical', 'tir'], answer: 'Inside glass, if the ray meets the surface at more than the critical angle (about 41.8° for glass), it cannot escape and is totally internally reflected. Try steep angles through the glass block.' },
    { topic: 'Two mirrors', keys: ['two mirrors', 'periscope', 'corner'], answer: 'Two mirrors facing each other at 45° to a ray make a periscope. Two mirrors at 90° send a ray back parallel to where it came from. Add a second mirror from the cabinet and try it.' },
    { topic: 'The normal', keys: ['normal'], answer: 'The normal is a line at 90° to a surface at the point where the ray meets it. The lab draws it as a dotted blue line, and all angles are measured from it.' },
    { topic: 'Lateral displacement', keys: ['lateral', 'shift', 'parallel', 'emergent'], answer: 'A ray that passes right through a rectangular block leaves parallel to the ray that went in, but shifted sideways. This is lateral displacement.' },
  ],
};
