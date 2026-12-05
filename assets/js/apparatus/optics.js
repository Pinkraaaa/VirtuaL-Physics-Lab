/**
 * Waves and Optics apparatus definitions.
 *
 * Each definition describes one kind of apparatus:
 *   name, category, keywords        used by the storage cabinet search and filters
 *   bbox                            local bounding box in mm (for selection and hit areas)
 *   defaults                        initial properties
 *   render(obj, lab)                SVG markup in the object's local frame (top view, mm units)
 *   surfaces(obj)                   optical surfaces for the ray model (bench coordinates)
 *   emitter(obj)                    light source description, if the item gives out light
 *   controls(obj, lab)              contextual controls shown when the item is selected
 *   describe(obj, lab)              plain-language description for screen readers
 *
 * All drawings share one light direction (from the top left), so shadows are added by the
 * workbench, not here.
 */
import { toWorld, rotate, dirFromAngle, wrap180 } from '../sims/vec.js';

/** Turns millimetres into centimetres with one decimal place, e.g. 125 -> "12.5". */
const fmtCm = (mm) => (mm / 10).toFixed(1);

/* ---------------------------------------------------------------- Ray box */
const rayBox = {
  type: 'raybox',
  name: 'Ray box',
  category: 'Light sources',
  keywords: 'ray box lamp light source slit beam',
  description: 'Lamp in a metal box with a single-slit plate. Gives one narrow ray.',
  max: 2,
  bbox: { x: -34, y: -19, w: 70, h: 38 },
  defaults: { on: true },
  /** Ray box: where its light comes out and which way it points (nothing when switched off). */
  emitter(obj) {
    if (!obj.props.on) return null;
    return { origin: toWorld(obj, { x: 33, y: 0 }), dir: dirFromAngle(obj.rot), colour: 'lamp', width: 1.3 };
  },
  /** Ray box: draws its SVG picture on the flat bench. */
  render(obj) {
    const on = obj.props.on;
    return `
      <path d="M-30 9 C -44 12, -46 22, -60 24" fill="none" stroke="#1a1d1f" stroke-width="3.2" stroke-linecap="round"/>
      <rect x="-30" y="-17" width="60" height="34" rx="4" fill="url(#g-metal-dark)" stroke="#15191b" stroke-width="0.8"/>
      <rect x="-26" y="-13" width="44" height="26" rx="2.5" fill="url(#g-metal-top)"/>
      <g stroke="#1b1f22" stroke-width="1.1" stroke-linecap="round">
        <path d="M-20 -8h28M-20 -4h28M-20 0h28M-20 4h28M-20 8h28"/>
      </g>
      <rect x="27" y="-16" width="5" height="32" rx="1" fill="#8f979c" stroke="#5e666b" stroke-width="0.5"/>
      <rect x="29" y="-1.1" width="4" height="2.2" fill="${on ? '#fff3c4' : '#3b4246'}"/>
      <circle cx="22" cy="-11" r="2" fill="${on ? '#7ef0a0' : '#4a5155'}" stroke="#111" stroke-width="0.4"/>
      <rect x="-27" y="10" width="14" height="4" rx="1" fill="#c9cfd2" opacity=".8"/>`;
  },
  /** Ray box: the on/off switch and angle slider shown in the Inspector. */
  controls(obj, lab) {
    const list = [
      { type: 'toggle', key: 'on', label: 'Lamp switched on', get: () => obj.props.on, set: (v) => { obj.props.on = v; } },
    ];
    const target = lab.aimTarget(obj);
    if (target) {
      list.push({
        type: 'range', key: 'incidence', label: 'Angle of incidence', unit: '°', min: 0, max: 85, step: 1,
        hint: `Moves the ray box around the point of incidence on the ${target.label}, keeping the ray aimed at it.`,
        get: () => Math.round(lab.incidenceFor(obj, target)),
        set: (val) => lab.setIncidence(obj, target, val),
      });
    }
    list.push(
      { type: 'range', key: 'rot', label: 'Direction', unit: '°', min: -180, max: 180, step: 1, get: () => Math.round(wrap180(obj.rot)), set: (val) => { obj.rot = val; } },
      { type: 'button', label: 'Mark the ray with pencil crosses', action: () => lab.markRay(obj) },
    );
    return list;
  },
  /** Ray box: the sentence a screen reader hears about it. */
  describe(obj) {
    return `Ray box, ${obj.props.on ? 'on' : 'off'}, pointing at ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/* ------------------------------------------------------------ Laser pointer */
const laser = {
  type: 'laser',
  name: 'Laser pointer',
  category: 'Light sources',
  keywords: 'laser pointer red beam light source',
  description: 'Low-power red laser. Very narrow, bright beam. Never look into it.',
  max: 1,
  bbox: { x: -48, y: -8, w: 96, h: 16 },
  defaults: { on: true },
  /** Laser: where its narrow beam starts and which way it points (nothing when switched off). */
  emitter(obj) {
    if (!obj.props.on) return null;
    return { origin: toWorld(obj, { x: 46, y: 0 }), dir: dirFromAngle(obj.rot), colour: 'laser', width: 0.7 };
  },
  /** Laser: draws its SVG picture on the flat bench. */
  render(obj) {
    return `
      <rect x="-45" y="-6" width="90" height="12" rx="6" fill="url(#g-metal-bar)" stroke="#5c6266" stroke-width="0.6"/>
      <rect x="30" y="-6" width="16" height="12" rx="2" fill="#2a2f33"/>
      <circle cx="46" cy="0" r="1.6" fill="${obj.props.on ? '#ff6a5c' : '#5a2a26'}"/>
      <rect x="-10" y="-3.2" width="10" height="6.4" rx="3" fill="${obj.props.on ? '#d12c25' : '#7a2a24'}"/>
      <path d="M-40 -4h24" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`;
  },
  /** Laser: the on/off switch and angle slider shown in the Inspector. */
  controls(obj, lab) {
    return rayBox.controls(obj, lab).filter((c) => c.type !== 'button').concat([
      { type: 'note', text: 'Safety: never look into a laser beam or point it at anyone.' },
      { type: 'button', label: 'Mark the ray with pencil crosses', action: () => lab.markRay(obj) },
    ]);
  },
  /** Laser: the sentence a screen reader hears about it. */
  describe(obj) {
    return `Laser pointer, ${obj.props.on ? 'on' : 'off'}, pointing at ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/* ------------------------------------------------------------ Plane mirror */
const MIRROR_LEN = 100;
const mirror = {
  type: 'mirror',
  name: 'Plane mirror',
  category: 'Mirrors and blocks',
  keywords: 'plane mirror reflect holder glass',
  description: 'Plane mirror, 10 cm long, standing upright in a holder. Reflects from its silvered surface.',
  max: 3,
  bbox: { x: -52, y: -6, w: 104, h: 20 },
  defaults: {},
  /** Plane mirror: the silvered line that reflects rays, given to the ray tracer. */
  surfaces(obj) {
    return [{
      kind: 'mirror', ownerId: obj.id,
      a: toWorld(obj, { x: -MIRROR_LEN / 2, y: 0 }),
      b: toWorld(obj, { x: MIRROR_LEN / 2, y: 0 }),
      normal: rotate({ x: 0, y: -1 }, obj.rot),
    }];
  },
  /** Plane mirror: draws the glass strip with its silvered back. */
  render() {
    return `
      <rect x="-32" y="1.5" width="64" height="10" rx="2" fill="url(#g-holder)" stroke="#1d2123" stroke-width="0.6"/>
      <rect x="-50" y="-3.2" width="100" height="3.2" fill="url(#g-glass-edge)" stroke="#6f8e98" stroke-width="0.4"/>
      <rect x="-50" y="0" width="100" height="1.6" fill="#4b565c"/>
      <path d="M-50 -3.2h100" stroke="#ffffff" stroke-width="0.6" stroke-opacity=".9"/>
      <rect x="-36" y="-4.4" width="6" height="6" rx="1" fill="#2a2f32"/>
      <rect x="30" y="-4.4" width="6" height="6" rx="1" fill="#2a2f32"/>`;
  },
  /** Plane mirror: the angle slider shown in the Inspector. */
  controls(obj, lab) {
    return [
      { type: 'range', key: 'rot', label: 'Mirror angle', unit: '°', min: -90, max: 90, step: 1,
        hint: 'Turn the mirror about its centre. If the mirror turns by α, the reflected ray turns by 2α.',
        get: () => Math.round(wrap180(obj.rot)), set: (v) => { obj.rot = v; } },
      { type: 'button', label: 'Stand on the mirror line', action: () => lab.snapToMirrorLine(obj, true), when: () => lab.hasMirrorLine() },
    ];
  },
  /** Plane mirror: the sentence a screen reader hears about it. */
  describe(obj) {
    return `Plane mirror at ${fmtCm(obj.x)} cm across and ${fmtCm(obj.y)} cm down from the centre of the paper, turned ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/* ------------------------------------------------------- Rectangular block */
const BLOCK_W = 100, BLOCK_H = 60;
const MATERIALS = { glass: { n: 1.5, label: 'Glass (n = 1.50)' }, perspex: { n: 1.49, label: 'Perspex (n = 1.49)' } };
const glassBlock = {
  type: 'block',
  name: 'Rectangular glass block',
  category: 'Mirrors and blocks',
  keywords: 'glass block perspex rectangular refraction snell',
  description: 'Rectangular block, 10 cm × 6 cm. Light bends as it enters and leaves.',
  max: 1,
  bbox: { x: -51, y: -31, w: 102, h: 62 },
  defaults: { material: 'glass' },
  /** Glass block: its four faces, with the refractive index of the chosen material, for the ray tracer. */
  surfaces(obj) {
    const n = (MATERIALS[obj.props.material] || MATERIALS.glass).n;
    const w = BLOCK_W / 2, h = BLOCK_H / 2;
    const c = [{ x: -w, y: -h }, { x: w, y: -h }, { x: w, y: h }, { x: -w, y: h }];
    const normals = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
    return c.map((p, k) => ({
      kind: 'refract', ownerId: obj.id, n,
      a: toWorld(obj, p), b: toWorld(obj, c[(k + 1) % 4]), normal: rotate(normals[k], obj.rot),
    }));
  },
  /** Glass block: draws the rectangular block seen from above. */
  render(obj) {
    const tint = obj.props.material === 'perspex' ? 'url(#g-perspex)' : 'url(#g-glass)';
    return `
      <rect x="-50" y="-30" width="100" height="60" rx="1.2" fill="${tint}" stroke="#5f8c8f" stroke-width="0.9"/>
      <rect x="-47" y="-27" width="94" height="54" rx="1" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="0.8"/>
      <path d="M-46 -26 L-20 -26 L-46 0 Z" fill="#ffffff" opacity=".18"/>`;
  },
  /** Glass block: the material choice (glass or perspex) and angle slider in the Inspector. */
  controls(obj, lab) {
    return [
      { type: 'select', key: 'material', label: 'Material', options: Object.entries(MATERIALS).map(([k, m]) => ({ value: k, label: m.label })),
        get: () => obj.props.material, set: (v) => { obj.props.material = v; } },
      { type: 'range', key: 'rot', label: 'Block angle', unit: '°', min: -90, max: 90, step: 1, get: () => Math.round(wrap180(obj.rot)), set: (v) => { obj.rot = v; } },
      ...glassTools(obj, lab),
    ];
  },
  /** Glass block: the sentence a screen reader hears about it. */
  describe(obj) {
    const m = MATERIALS[obj.props.material] || MATERIALS.glass;
    return `${m.label} rectangular block at ${fmtCm(obj.x)} cm across, ${fmtCm(obj.y)} cm down, turned ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/** Pencil and pin-method actions shared by the glass block and the prism. */
function glassTools(obj, lab) {
  if (!lab) return [];
  return [
    { type: 'button', label: 'Draw round it with the pencil', action: () => lab.traceOutline(obj), when: () => !lab.outlineOf(obj) },
    { type: 'button', label: 'Lift it off the paper', action: () => lab.liftOff(obj), when: () => !!lab.outlineOf(obj) && lab.onOutline(obj) },
    { type: 'button', label: 'Put it back on its outline', action: () => lab.putBack(obj), when: () => !!lab.outlineOf(obj) && !lab.onOutline(obj) },
    { type: 'button', label: 'Look through it at the pins', primary: true, action: () => lab.openSight(obj), when: () => lab.countOf('pin') > 0 },
  ];
}

/* ---------------------------------------------------------- Triangular prism */
export const PRISM_SIDE = 70;
const PRISM_H = PRISM_SIDE * Math.sqrt(3) / 2;
/** Corners in the prism's own frame, centroid at the origin: A (apex), B, C. */
export const PRISM_CORNERS = [
  { x: 0, y: -2 * PRISM_H / 3 }, { x: PRISM_SIDE / 2, y: PRISM_H / 3 }, { x: -PRISM_SIDE / 2, y: PRISM_H / 3 },
];
const prism = {
  type: 'prism',
  name: 'Triangular glass prism',
  category: 'Mirrors and blocks',
  keywords: 'prism triangular glass deviation minimum dispersion refraction',
  description: 'Equilateral glass prism, 7 cm sides, refracting angle 60°.',
  max: 1,
  bbox: { x: -37, y: -43, w: 74, h: 66 },
  defaults: { material: 'glass' },
  /** Prism: its three faces, with the refractive index of the chosen material, for the ray tracer. */
  surfaces(obj) {
    const n = (MATERIALS[obj.props.material] || MATERIALS.glass).n;
    const c = PRISM_CORNERS;
    return c.map((p, k) => {
      const q = c[(k + 1) % 3];
      const e = { x: q.x - p.x, y: q.y - p.y };
      const L = Math.hypot(e.x, e.y);
      const out = { x: e.y / L, y: -e.x / L }; // corners run clockwise on screen, so this points outwards
      return { kind: 'refract', ownerId: obj.id, n, a: toWorld(obj, p), b: toWorld(obj, q), normal: rotate(out, obj.rot) };
    });
  },
  /** Prism: draws the triangular prism seen from above. */
  render(obj) {
    const tint = obj.props.material === 'perspex' ? 'url(#g-perspex)' : 'url(#g-glass)';
    const pts = PRISM_CORNERS.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
    const inner = PRISM_CORNERS.map((p) => `${(p.x * 0.88).toFixed(2)},${(p.y * 0.88).toFixed(2)}`).join(' ');
    return `
      <polygon points="${pts}" fill="${tint}" stroke="#5f8c8f" stroke-width="0.9" stroke-linejoin="round"/>
      <polygon points="${inner}" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="0.8" stroke-linejoin="round"/>`;
  },
  /** Prism: the material choice and angle slider in the Inspector. */
  controls(obj, lab) {
    return [
      { type: 'range', key: 'rot', label: 'Prism angle', unit: '°', min: -180, max: 180, step: 1, get: () => Math.round(wrap180(obj.rot)), set: (v) => { obj.rot = v; } },
      ...glassTools(obj, lab),
    ];
  },
  /** Prism: the sentence a screen reader hears about it. */
  describe(obj) {
    return `Equilateral glass prism at ${fmtCm(obj.x)} cm across, ${fmtCm(obj.y)} cm down, turned ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/* --------------------------------------------------------------- Protractor */
const PR = 75; // radius in mm
/** Builds the protractor's tick marks and numbers once (every degree, longer every 5 and 10). */
function protractorTicks() {
  let s = '';
  for (let d = 0; d <= 180; d++) {
    const a = (180 + d) * Math.PI / 180; // from the left end, sweeping over the top (front side)
    const long = d % 10 === 0 ? 7 : d % 5 === 0 ? 5 : 3;
    const x1 = Math.cos(a) * PR, y1 = Math.sin(a) * PR;
    const x2 = Math.cos(a) * (PR - long), y2 = Math.sin(a) * (PR - long);
    s += `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }
  let labels = '';
  for (let d = 0; d <= 180; d += 10) {
    const a = (180 + d) * Math.PI / 180;
    const x = Math.cos(a) * (PR - 12), y = Math.sin(a) * (PR - 12);
    const rot = d - 90;
    labels += `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" transform="rotate(${rot} ${x.toFixed(2)} ${y.toFixed(2)})" text-anchor="middle" dominant-baseline="middle">${d}</text>`;
    const x2 = Math.cos(a) * (PR - 20), y2 = Math.sin(a) * (PR - 20);
    if (d !== 90) labels += `<text class="inner" x="${x2.toFixed(2)}" y="${y2.toFixed(2)}" transform="rotate(${rot} ${x2.toFixed(2)} ${y2.toFixed(2)})" text-anchor="middle" dominant-baseline="middle">${180 - d}</text>`;
  }
  return { path: s, labels };
}
const TICKS = protractorTicks();
const protractor = {
  type: 'protractor',
  name: 'Protractor',
  category: 'Measuring',
  keywords: 'protractor angle measure degrees semicircle',
  description: 'Clear 180° protractor, marked every 1°. Centre it on the point of incidence to read angles.',
  max: 1,
  bbox: { x: -79, y: -79, w: 158, h: 84 },
  defaults: {},
  /** Protractor: draws the half-circle scale with its centre mark. */
  render() {
    return `
      <path d="M${-PR - 3} 3 A ${PR + 3} ${PR + 3} 0 0 1 ${PR + 3} 3 Z" fill="url(#g-acrylic)" stroke="#4d6a76" stroke-width="0.7"/>
      <path d="M${-PR + 26} 0 A ${PR - 26} ${PR - 26} 0 0 1 ${PR - 26} 0 Z" fill="#ffffff" fill-opacity=".18" stroke="#4d6a76" stroke-width="0.4"/>
      <path d="${TICKS.path}" stroke="#23404b" stroke-width="0.35"/>
      <g class="pr-labels" font-family="Lexend, sans-serif" font-size="4.2" fill="#1e3640">${TICKS.labels}</g>
      <path d="M${-PR} 0H${PR}" stroke="#23404b" stroke-width="0.5"/>
      <path d="M0 0V${-PR + 8}" stroke="#23404b" stroke-width="0.35" stroke-dasharray="1.5 1.5"/>
      <circle r="1.4" fill="none" stroke="#c0392b" stroke-width="0.5"/>
      <path d="M-3 0h6M0 -3v6" stroke="#c0392b" stroke-width="0.4"/>`;
  },
  /** Protractor: the angle to mark (0 to 89) and which side of the normal, shown in the Inspector. */
  controls(obj, lab) {
    return [
      { type: 'button', label: 'Centre on the point of incidence', action: () => lab.centreProtractor(obj), when: () => !!lab.primaryEvent() },
      ...lab.measurePoints().filter((m) => m.point).map((m) => ({ type: 'button', label: `Centre on ${m.name}`, action: () => lab.centreProtractor(obj, m.id) })),
      { type: 'range', key: 'rot', label: 'Protractor angle', unit: '°', min: -180, max: 180, step: 1, get: () => Math.round(wrap180(obj.rot)), set: (v) => { obj.rot = v; } },
      { type: 'button', label: 'Read the protractor', primary: true, action: () => lab.readProtractor(obj) },
      // Angle to mark: a positive number of degrees from the normal plus a side, so nobody has to type -20 (UX audit)
      { type: 'range', key: 'markAngle', label: 'Angle from the normal to mark', unit: '°', min: 0, max: 89, step: 1,
        get: () => Math.round(Math.abs(obj.props.markAngle ?? obj.props.markAt ?? 0)),
        set: (v) => { obj.props.markAngle = v; obj.props.markAt = (obj.props.markSide === 'right' ? 1 : -1) * v; } },
      { type: 'select', key: 'markSide', label: 'Side of the normal', options: [{ value: 'left', label: 'Left of the normal' }, { value: 'right', label: 'Right of the normal' }],
        get: () => obj.props.markSide || ((obj.props.markAt || 0) > 0 ? 'right' : 'left'),
        set: (v) => { obj.props.markSide = v; obj.props.markAt = (v === 'right' ? 1 : -1) * Math.abs(obj.props.markAngle ?? obj.props.markAt ?? 0); } },
      { type: 'button', label: 'Mark this angle with a pencil dot', action: () => lab.markProtractorAngle(obj) },
    ];
  },
  /** Protractor: the sentence a screen reader hears, including what it is centred on. */
  describe(obj, lab) {
    const centred = lab.protractorCentred(obj);
    return `Protractor ${centred ? 'centred on the point of incidence' : `at ${fmtCm(obj.x)} cm across, ${fmtCm(obj.y)} cm down`}`;
  },
};

/* ------------------------------------------------------------------- Ruler */
function rulerTicks() {
  let s = '', labels = '';
  for (let mm = 0; mm <= 300; mm++) {
    const x = -150 + mm;
    const h = mm % 10 === 0 ? 6 : mm % 5 === 0 ? 4.2 : 2.6;
    s += `M${x} -15V${-15 + h}`;
    if (mm % 10 === 0) labels += `<text x="${x}" y="-4.5" text-anchor="middle">${mm / 10}</text>`;
  }
  return { s, labels };
}
const RT = rulerTicks();
const ruler = {
  type: 'ruler',
  name: '30 cm ruler',
  category: 'Measuring',
  keywords: 'ruler scale measure length cm mm',
  description: 'Clear 30 cm ruler marked in millimetres. Useful for drawing and measuring ray lines.',
  max: 1,
  bbox: { x: -156, y: -16, w: 312, h: 32 },
  defaults: {},
  /** Ruler: draws the 30 cm ruler with millimetre marks. */
  render() {
    return `
      <rect x="-156" y="-15" width="312" height="30" rx="2" fill="url(#g-ruler)" stroke="#8f8051" stroke-width="0.6"/>
      <path d="${RT.s}" stroke="#3b3115" stroke-width="0.3"/>
      <g font-family="Lexend, sans-serif" font-size="3.6" fill="#3b3115">${RT.labels}</g>
      <text x="0" y="9" text-anchor="middle" font-family="Lexend, sans-serif" font-size="4" fill="#6b5a2a" letter-spacing=".4">cm</text>`;
  },
  /** Ruler: has no settings, so the Inspector shows only a short note. */
  controls(obj) {
    return [{ type: 'range', key: 'rot', label: 'Ruler angle', unit: '°', min: -180, max: 180, step: 1, get: () => Math.round(wrap180(obj.rot)), set: (v) => { obj.rot = v; } }];
  },
  /** Ruler: the sentence a screen reader hears about it. */
  describe(obj) {
    return `30 centimetre ruler at ${fmtCm(obj.x)} cm across, ${fmtCm(obj.y)} cm down, turned ${Math.round(wrap180(obj.rot))} degrees`;
  },
};

/* ----------------------------------------------------------- Optical pin */
const pin = {
  type: 'pin',
  name: 'Optical pin',
  label: (obj) => obj.props.label ? `Pin ${obj.props.label}` : 'Optical pin',
  category: 'Drawing',
  keywords: 'optical pin pins pin method sight line',
  description: 'Pin stuck upright in the paper. Pins on a ray line appear in line when you look along the ray.',
  max: 4,
  bbox: { x: -6, y: -6, w: 12, h: 12 },
  defaults: {},
  /** Optical pin: draws the pin head and its label (P1, P2 ...). */
  render(obj, lab) {
    const on = lab.pinOnRay(obj);
    return `
      ${on ? '<circle r="5.6" fill="none" stroke="#1c5fb8" stroke-width="1" stroke-dasharray="1.6 1"/>' : ''}
      <path d="M0 0 L7 9" stroke="#7d868b" stroke-width="0.9" stroke-linecap="round" opacity=".7"/>
      <circle r="3" fill="url(#g-pinhead)" stroke="#6e1a12" stroke-width="0.4"/>
      <circle cx="-0.9" cy="-0.9" r="0.9" fill="#fff" opacity=".7"/>
      ${obj.props.label ? `<text x="4.5" y="-4" font-size="6.5" font-family="Lexend, sans-serif" font-weight="600" fill="#6e1a12">${obj.props.label}</text>` : ''}`;
  },
  /** Optical pin: its label and nudge buttons in the Inspector. */
  controls(obj, lab) {
    const out = [];
    if (lab.traces.length) out.push({ type: 'readout', label: 'Position on ray', get: () => lab.pinOnRay(obj) ? `On the ${lab.pinOnRay(obj)} ray` : 'Not on a ray line' });
    out.push({ type: 'button', label: 'Look through the glass at the pins', action: () => lab.openSight(), when: () => !!lab.glassPiece() });
    return out;
  },
  /** Optical pin: the sentence a screen reader hears, including whether it sits on a ray. */
  describe(obj, lab) {
    const on = lab.pinOnRay(obj);
    return `Optical pin${obj.props.label ? ' ' + obj.props.label : ''} at ${fmtCm(obj.x)} cm across, ${fmtCm(obj.y)} cm down${on ? `, on the ${on} ray` : ''}`;
  },
};

export const OPTICS_APPARATUS = { raybox: rayBox, laser, mirror, block: glassBlock, prism, protractor, ruler, pin };
export const OPTICS_CATEGORIES = ['Light sources', 'Mirrors and blocks', 'Measuring', 'Drawing'];
export const PIN_TOLERANCE_MM = 1.5;
