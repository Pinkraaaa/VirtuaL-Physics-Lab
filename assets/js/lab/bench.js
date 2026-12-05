/**
 * The workbench: an SVG scene in millimetres, viewed from above.
 *
 * Responsibilities: drawing the bench, board, paper, pencil marks, apparatus, light rays and
 * measurement overlays; the camera (zoom and pan); pointer and keyboard interaction with apparatus.
 * It never calculates physics; it asks the lab controller (app.js) for that.
 */
import { toWorld, rotate, add, mul, sub, len, angleOf } from '../sims/vec.js';
import { clamp, esc } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
/** The lab's accent colour, read from the current theme. */
const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--lab-accent').trim() || '#1d6a5a';
export const PAPER = { w: 420, h: 297 };
export const BOARD = { w: 470, h: 345 };
export const BENCH_BOUNDS = { minX: -560, maxX: 560, minY: -360, maxY: 360 };
const FIT_RECT = { w: 820, h: 520 }; // mm shown when the view is recentred
const ZOOM_MIN = 0.6, ZOOM_MAX = 7;

/** Creates an SVG element with attributes and adds it to a parent. */
function el(name, attrs = {}, parent) {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
}
/** Rounds a number to two decimal places for SVG coordinates. */
const f2 = (n) => Number(n).toFixed(2);

export class Bench {
  /** Sets up the flat (2D) bench: the SVG layers, the camera and the mouse, touch and keyboard handlers. */
  constructor(svg, lab) {
    this.svg = svg;
    this.lab = lab;
    this.view = { cx: 0, cy: 0, zoom: 1 };
    this.groups = new Map();   // object id -> { outer, inner }
    this.pointers = new Map(); // active pointers for pinch zoom
    this.action = null;        // current drag / rotate / pan
    this.build();
    this.bindEvents();
    new ResizeObserver(() => this.applyCamera()).observe(svg);
  }

  /* ------------------------------------------------------------ Scene */
  build() {
    const svg = this.svg;
    svg.setAttribute('xmlns', NS);
    svg.innerHTML = `
      <defs>
        <pattern id="p-grid" patternUnits="userSpaceOnUse" width="10" height="10"><path d="M10 0H0V10" fill="none" stroke="#dbe6f3" stroke-width=".4"/></pattern>
        <linearGradient id="g-metal-dark" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b5567"/><stop offset="1" stop-color="#4b5567"/></linearGradient>
        <linearGradient id="g-metal-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b6780"/><stop offset="1" stop-color="#5b6780"/></linearGradient>
        <linearGradient id="g-metal-bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3cddb"/><stop offset="1" stop-color="#c3cddb"/></linearGradient>
        <linearGradient id="g-holder" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f4b63"/><stop offset="1" stop-color="#3f4b63"/></linearGradient>
        <linearGradient id="g-glass-edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3ef"/><stop offset="1" stop-color="#cfe3ef"/></linearGradient>
        <linearGradient id="g-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d7ecf2" stop-opacity=".7"/><stop offset="1" stop-color="#d7ecf2" stop-opacity=".7"/></linearGradient>
        <linearGradient id="g-perspex" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e3ecf6" stop-opacity=".7"/><stop offset="1" stop-color="#e3ecf6" stop-opacity=".7"/></linearGradient>
        <linearGradient id="g-acrylic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2f0f6" stop-opacity=".55"/><stop offset="1" stop-color="#e2f0f6" stop-opacity=".55"/></linearGradient>
        <linearGradient id="g-ruler" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf3d6"/><stop offset="1" stop-color="#fbf3d6"/></linearGradient>
        <radialGradient id="g-pinhead" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#d9362b"/><stop offset="1" stop-color="#d9362b"/></radialGradient>
        <filter id="f-shadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#14213d" flood-opacity=".14"/>
        </filter>
        <filter id="f-lift" x="-40%" y="-40%" width="190%" height="200%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#14213d" flood-opacity=".18"/>
        </filter>
        <marker id="m-arrow-lamp" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="#b46f00" stroke-width="1.6"/></marker>
        <marker id="m-arrow-laser" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" markerUnits="userSpaceOnUse" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="#b0120f" stroke-width="1.6"/></marker>
      </defs>
      <g id="camera">
        <rect x="-1400" y="-1000" width="2800" height="2000" style="fill: var(--lab-bench)"/>
        <g id="layer-board">
          <rect x="${-BOARD.w / 2}" y="${-BOARD.h / 2}" width="${BOARD.w}" height="${BOARD.h}" rx="6" style="fill: var(--lab-board); stroke: var(--line-strong)" stroke-width="1"/>
          <rect id="paper" x="${-PAPER.w / 2}" y="${-PAPER.h / 2}" width="${PAPER.w}" height="${PAPER.h}" fill="#ffffff" stroke="#c3cddb" stroke-width=".6"/>
          <rect x="${-PAPER.w / 2}" y="${-PAPER.h / 2}" width="${PAPER.w}" height="${PAPER.h}" fill="url(#p-grid)" pointer-events="none"/>
          ${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => `<circle cx="${sx * (PAPER.w / 2 - 9)}" cy="${sy * (PAPER.h / 2 - 9)}" r="3" fill="#c3cddb" stroke="#8a96ab" stroke-width=".5"/>`).join('')}
        </g>
        <g id="layer-marks"></g>
        <g id="layer-rays"></g>
        <g id="layer-objects"></g>
        <g id="layer-measure" pointer-events="none"></g>
        <g id="layer-guides" pointer-events="none"></g>
        <g id="layer-select"></g>
      </g>`;
    this.cam = svg.querySelector('#camera');
    this.layers = {
      marks: svg.querySelector('#layer-marks'),
      rays: svg.querySelector('#layer-rays'),
      objects: svg.querySelector('#layer-objects'),
      measure: svg.querySelector('#layer-measure'),
      guides: svg.querySelector('#layer-guides'),
      select: svg.querySelector('#layer-select'),
    };
    // Rays are drawn above the apparatus so they stay visible over blocks and mirrors.
    this.cam.appendChild(this.layers.rays.cloneNode(false)).id = 'layer-rays-glow';
    this.layers.raysTop = svg.querySelector('#layer-rays-glow');
    this.layers.raysTop.setAttribute('pointer-events', 'none');
    // Overlays (measurements, guides, selection) stay on top.
    this.cam.appendChild(this.layers.measure);
    this.cam.appendChild(this.layers.guides);
    this.cam.appendChild(this.layers.select);
  }

  setLights() { /* flat textbook style: no room-light overlay */ }

  /** Slides the view of the bench by dx, dy screen pixels. */
  panBy(dx, dy) {
    const s = this.pxPerMm;
    this.setView({ cx: this.view.cx + dx * 3 / s, cy: this.view.cy + dy * 3 / s, zoom: this.view.zoom });
  }

  /* ----------------------------------------------------------- Camera */
  get size() {
    const r = this.svg.getBoundingClientRect();
    return { w: Math.max(1, r.width), h: Math.max(1, r.height) };
  }
  /** How many screen pixels one millimetre of bench takes at the current zoom. */
  get pxPerMm() {
    const { w, h } = this.size;
    return Math.min(w / FIT_RECT.w, h / FIT_RECT.h) * this.view.zoom;
  }
  /** Applies the current pan and zoom to the SVG. */
  applyCamera() {
    const { w, h } = this.size;
    const s = this.pxPerMm;
    const vw = w / s, vh = h / s;
    this.svg.setAttribute('viewBox', `${f2(this.view.cx - vw / 2)} ${f2(this.view.cy - vh / 2)} ${f2(vw)} ${f2(vh)}`);
    const zl = document.getElementById('zoom-level');
    if (zl && !this.svg.parentElement?.classList.contains('is-3d')) zl.textContent = Math.round(this.view.zoom * 100) + '%';
    this.drawSelection();
    this.lab.onCameraChange?.(this.view);
  }
  /** Sets the pan and zoom (used when loading saved work). */
  setView(v) {
    this.view = { cx: clamp(v.cx, -500, 500), cy: clamp(v.cy, -340, 340), zoom: clamp(v.zoom, ZOOM_MIN, ZOOM_MAX) };
    this.applyCamera();
  }
  /** Centres the view on the paper again. */
  recentre() {
    // Small screens: fit the paper rather than the whole bench.
    this.setView({ cx: 0, cy: 0, zoom: this.size.w < 640 ? 1.9 : 1 });
  }
  /** Zooms in or out, keeping the point under the mouse still. */
  zoomBy(factor, screenPt) {
    const before = screenPt ? this.toWorld(screenPt) : { x: this.view.cx, y: this.view.cy };
    const zoom = clamp(this.view.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    const k = this.view.zoom / zoom;
    // keep the point under the cursor fixed
    this.setView({ cx: before.x + (this.view.cx - before.x) * k, cy: before.y + (this.view.cy - before.y) * k, zoom });
  }
  /** Turns a screen point (mouse position) into bench millimetres. */
  toWorld(pt) {
    const ctm = this.cam.getScreenCTM();
    const p = new DOMPoint(pt.x, pt.y).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  /* ------------------------------------------------------- Apparatus */
  syncObjects(objects) {
    const ids = new Set(objects.map((o) => o.id));
    for (const [id, g] of this.groups) if (!ids.has(id)) { g.outer.remove(); this.groups.delete(id); }
    for (const o of objects) {
      if (!this.groups.has(o.id)) this.createGroup(o);
      this.refreshObject(o);
    }
    // keep drawing order: protractor and ruler above sources so they stay readable, pins on top
    const order = { block: 0, mirror: 1, raybox: 2, laser: 2, ruler: 3, protractor: 4, pin: 5 };
    [...objects].sort((a, b) => (order[a.type] ?? 2) - (order[b.type] ?? 2))
      .forEach((o) => this.layers.objects.appendChild(this.groups.get(o.id).outer));
  }
  /** Creates the SVG group that holds one piece of apparatus. */
  createGroup(o) {
    const outer = el('g', { 'data-obj': o.id, tabindex: '0', role: 'button', filter: 'url(#f-shadow)' });
    const inner = el('g', {}, outer);
    outer.addEventListener('focus', () => this.lab.select(o.id, { fromFocus: true }));
    outer.addEventListener('keydown', (e) => this.onObjectKey(e, o.id));
    this.layers.objects.appendChild(outer);
    this.groups.set(o.id, { outer, inner });
  }
  /** Redraws a piece of apparatus after its settings change. */
  refreshObject(o) {
    const g = this.groups.get(o.id);
    if (!g) return;
    const def = this.lab.def(o.type);
    g.inner.innerHTML = `<rect x="${def.bbox.x - 3}" y="${def.bbox.y - 3}" width="${def.bbox.w + 6}" height="${def.bbox.h + 6}" fill="transparent"/>` + def.render(o, this.lab);
    g.outer.setAttribute('aria-label', def.describe(o, this.lab) + (this.lab.selectedId === o.id ? ', selected' : ''));
    this.positionObject(o);
  }
  /** Moves and turns a piece of apparatus to its current position. */
  positionObject(o) {
    const g = this.groups.get(o.id);
    if (!g) return;
    // Translation on the outer group (which carries the shadow) keeps the light direction fixed;
    // rotation happens on the inner group.
    g.outer.setAttribute('transform', `translate(${f2(o.x)} ${f2(o.y)})`);
    g.inner.setAttribute('transform', `rotate(${f2(o.rot)})`);
    // name under the apparatus (Mavis's review), placed below its turned outline
    const def = this.lab.def(o.type), b = def.bbox;
    const corners = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => rotate({ x, y }, o.rot));
    let t = g.outer.querySelector('text.name-tag2d');
    if (!t) { t = el('text', { class: 'name-tag2d', 'text-anchor': 'middle', 'aria-hidden': 'true' }, g.outer); }
    t.textContent = def.label ? def.label(o) : def.name;
    t.setAttribute('y', f2(Math.max(...corners.map((c) => c.y)) + 9));
    t.style.display = this.lab.state.settings.names === false || o.type === 'pin' ? 'none' : ''; // pins carry their own P1… label
    if (this.lab.selectedId === o.id) this.drawSelection();
  }
  /** Gives keyboard focus to a piece of apparatus on the bench. */
  focusObject(id) {
    this.groups.get(id)?.outer.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------ Selection UI */
  drawSelection() {
    const layer = this.layers.select;
    layer.innerHTML = '';
    const o = this.lab.selected();
    if (!o) return;
    const def = this.lab.def(o.type);
    const px = 1 / this.pxPerMm;   // one screen pixel in mm
    const b = def.bbox, pad = 5 * px + 2;
    const g = el('g', { transform: `translate(${f2(o.x)} ${f2(o.y)}) rotate(${f2(o.rot)})` }, layer);
    el('rect', {
      x: b.x - pad, y: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2, rx: 4 * px + 1,
      fill: 'none', stroke: accent(), 'stroke-width': 2 * px, 'stroke-dasharray': `${6 * px} ${4 * px}`, 'pointer-events': 'none',
    }, g);
    if (def.fixedRotation) return;
    const top = b.y - pad;
    const hy = top - 26 * px;
    el('line', { x1: 0, y1: top, x2: 0, y2: hy, stroke: accent(), 'stroke-width': 2 * px, 'pointer-events': 'none' }, g);
    const handle = el('g', { 'data-handle': 'rotate', 'aria-hidden': 'true' }, g);
    el('circle', { cx: 0, cy: hy, r: 13 * px, fill: 'transparent' }, handle);
    el('circle', { cx: 0, cy: hy, r: 8 * px, fill: '#ffffff', stroke: accent(), 'stroke-width': 2 * px }, handle);
    el('path', { d: `M${-3.5 * px} ${hy - 1 * px} a ${3.5 * px} ${3.5 * px} 0 1 1 ${3.5 * px} ${3.5 * px}`, fill: 'none', stroke: '#fff', 'stroke-width': 1.6 * px }, handle);
  }
  /** Shows a bigger shadow while apparatus is picked up. */
  setLifted(id, lifted) {
    const g = this.groups.get(id);
    if (g) g.outer.setAttribute('filter', lifted ? 'url(#f-lift)' : 'url(#f-shadow)');
  }

  /* ------------------------------------------------------------ Marks */
  drawMarks(marks) {
    const L = this.layers.marks;
    L.innerHTML = '';
    for (const m of marks) {
      if (m.kind === 'line') {
        el('line', { x1: m.a.x, y1: m.a.y, x2: m.b.x, y2: m.b.y, stroke: '#4b4f52', 'stroke-width': 0.45, 'stroke-opacity': 0.85, 'stroke-dasharray': m.dashed ? '3 2' : 'none', 'stroke-linecap': 'round' }, L);
        if (m.label) {
          const t = el('text', { x: m.labelAt?.x ?? m.b.x, y: m.labelAt?.y ?? m.b.y, 'font-size': 8, 'font-family': 'Lexend, sans-serif', fill: '#4b4f52', 'font-style': 'italic' }, L);
          t.textContent = m.label;
        }
      } else if (m.kind === 'path' && m.pts?.length) {
        el('polyline', { points: m.pts.map((p) => `${f2(p.x)},${f2(p.y)}`).join(' '), fill: 'none', stroke: '#2a2c2e', 'stroke-width': 0.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, L);
      } else if (m.kind === 'text' && m.text) {
        const t = el('text', { x: m.p.x, y: m.p.y, 'font-size': 7, 'font-family': 'Lexend, sans-serif', fill: '#3f4346' }, L);
        t.textContent = m.text;
      } else if (m.kind === 'cross') {
        const s = m.small ? 1.4 : 2.4;
        el('path', { d: `M${m.p.x - s} ${m.p.y - s}L${m.p.x + s} ${m.p.y + s}M${m.p.x + s} ${m.p.y - s}L${m.p.x - s} ${m.p.y + s}`, stroke: '#3f4346', 'stroke-width': 0.5, 'stroke-linecap': 'round' }, L);
      }
    }
  }

  /* ------------------------------------------------------------- Rays */
  drawRays(traces, { distinguish = true } = {}) {
    const L = this.layers.raysTop;
    L.innerHTML = '';
    for (const tr of traces) {
      const laser = tr.colour === 'laser';
      const coreCol = laser ? '#d8150f' : '#c77700';
      tr.segments.forEach((s, k) => {
        const d = `M${f2(s.a.x)} ${f2(s.a.y)}L${f2(s.b.x)} ${f2(s.b.y)}`;
        const core = el('path', { d, stroke: coreCol, 'stroke-width': tr.width, 'stroke-linecap': 'round', fill: 'none' }, L);
        if (distinguish && k > 0) core.setAttribute('stroke-dasharray', '6 3');
        // direction arrow in the middle of longer segments
        const segLen = len(sub(s.b, s.a));
        if (segLen > 40) {
          const mid = add(s.a, mul(sub(s.b, s.a), segLen > 160 ? 80 / segLen : 0.5));
          const dir = mul(sub(s.b, s.a), 1 / segLen);
          el('path', { d: `M${f2(mid.x - dir.x * 2)} ${f2(mid.y - dir.y * 2)}L${f2(mid.x + dir.x * 2)} ${f2(mid.y + dir.y * 2)}`, stroke: 'none', 'marker-end': `url(#m-arrow-${laser ? 'laser' : 'lamp'})` }, L);
        }
      });
    }
  }

  /* -------------------------------------------------- Measurement overlay */
  drawMeasure(m) {
    const L = this.layers.measure;
    L.innerHTML = '';
    if (!m) return;
    const { point: O, normal: n, inDir, outDir, showValues, iText, rText, outLabel } = m;
    const outN = m.outNormal || n;
    const through = outN !== n; // refraction: the normal continues into the block
    // Construction normal (dotted) so angles are always measured from the normal
    const a = add(O, mul(n, 70)), b = add(O, mul(n, through ? -70 : -12));
    el('line', { x1: b.x, y1: b.y, x2: a.x, y2: a.y, stroke: '#2f6f9f', 'stroke-width': 0.5, 'stroke-dasharray': '1.2 1.6' }, L);
    if (!showValues) return;
    const back = mul(inDir, -1);
    // Draws an angle arc of radius r between two directions.
    const arc = (from, to, r, col) => {
      const p1 = add(O, mul(from, r)), p2 = add(O, mul(to, r));
      const sweep = (from.x * to.y - from.y * to.x) > 0 ? 1 : 0;
      el('path', { d: `M${f2(p1.x)} ${f2(p1.y)}A${r} ${r} 0 0 ${sweep} ${f2(p2.x)} ${f2(p2.y)}`, fill: 'none', stroke: col, 'stroke-width': 0.9 }, L);
    };
    arc(back, n, 22, '#b5541c');
    arc(outN, outDir, 30, '#167a5f');
    // Writes an angle label (e.g. "i = 30°") between two directions.
    const label = (dirA, dirB, r, text, col) => {
      const sum = add(dirA, dirB);
      const mid = len(sum) < 1e-6 ? dirA : mul(sum, 1 / len(sum)); // bisector of the two directions
      const p = add(O, mul(mid, r));
      const g = el('g', { transform: `translate(${f2(p.x)} ${f2(p.y)})` }, L);
      const w = text.length * 4.4 + 7;
      el('rect', { x: -w / 2, y: -6.2, width: w, height: 12.4, rx: 3, fill: '#ffffff', 'fill-opacity': 0.92, stroke: col, 'stroke-width': 0.5 }, g);
      const t = el('text', { x: 0, y: 0.3, 'text-anchor': 'middle', 'dominant-baseline': 'middle', 'font-size': 7.4, 'font-family': 'Lexend, sans-serif', fill: col, 'font-weight': 500 }, g);
      t.textContent = text;
    };
    label(back, n, 50, iText, '#9a4413');
    label(outN, outDir, 66, rText, '#0f6650');
    // ray names next to the rays
    const nameAt = (dir, dist, text) => {
      const p = add(O, mul(dir, dist));
      const t = el('text', { x: p.x, y: p.y, 'font-size': 6.6, 'font-family': 'Lexend, sans-serif', fill: '#5b4a2c', 'text-anchor': 'middle', 'paint-order': 'stroke', stroke: '#f8f6f0', 'stroke-width': 2 }, L);
      t.textContent = text;
    };
    nameAt(rotate(back, 9), 105, 'incident ray');
    nameAt(rotate(outDir, -9), 105, outLabel || 'reflected ray');
    el('circle', { cx: O.x, cy: O.y, r: 1.1, fill: '#2f6f9f' }, L);
  }

  /** Short-lived alignment guide while an object snaps into place. */
  drawGuide(guide) {
    const L = this.layers.guides;
    L.innerHTML = '';
    if (!guide) return;
    el('line', { x1: guide.a.x, y1: guide.a.y, x2: guide.b.x, y2: guide.b.y, stroke: accent(), 'stroke-width': 1.2 / this.pxPerMm * 2, 'stroke-dasharray': '4 3' }, L);
    if (guide.point) el('circle', { cx: guide.point.x, cy: guide.point.y, r: 3, fill: 'none', stroke: accent(), 'stroke-width': 0.8 }, L);
  }

  /* ----------------------------------------------------------- Events */
  bindEvents() {
    const svg = this.svg;
    svg.addEventListener('pointerdown', (e) => this.onDown(e));
    svg.addEventListener('pointermove', (e) => this.onMove(e));
    svg.addEventListener('pointerup', (e) => this.onUp(e));
    svg.addEventListener('pointercancel', (e) => this.onUp(e));
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
      this.zoomBy(factor, { x: e.clientX, y: e.clientY });
    }, { passive: false });
    // Drag and drop from the storage cabinet
    const wrap = svg.parentElement;
    svg.addEventListener('dragover', (e) => {
      if (e.dataTransfer.types.includes('application/x-vpl-apparatus')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; wrap.classList.add('drop-target'); }
    });
    svg.addEventListener('dragleave', () => wrap.classList.remove('drop-target'));
    svg.addEventListener('drop', (e) => {
      wrap.classList.remove('drop-target');
      const type = e.dataTransfer.getData('application/x-vpl-apparatus');
      if (!type) return;
      e.preventDefault();
      this.lab.addApparatus(type, this.toWorld({ x: e.clientX, y: e.clientY }));
    });
  }

  /** Pointer pressed on the bench: pick up apparatus, start drawing, or start panning. */
  onDown(e) {
    if (e.button !== undefined && e.button > 0) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.svg.setPointerCapture(e.pointerId);
    if (this.pointers.size === 2) { // start pinch zoom
      if (this.action?.kind === 'draw') this.lab.drawCancel();
      const [p1, p2] = [...this.pointers.values()];
      this.action = { kind: 'pinch', dist: Math.hypot(p1.x - p2.x, p1.y - p2.y), zoom: this.view.zoom };
      return;
    }
    const world = this.toWorld({ x: e.clientX, y: e.clientY });
    if (this.lab.tool && this.lab.tool !== 'move') {
      if (this.lab.drawStart(world)) { this.action = { kind: 'draw' }; e.preventDefault(); return; }
    }
    const handle = e.target.closest('[data-handle="rotate"]');
    const objEl = e.target.closest('[data-obj]');
    if (handle && this.lab.selected()) {
      const o = this.lab.selected();
      this.action = { kind: 'rotate', id: o.id, startRot: o.rot, startAngle: angleOf(sub(world, o)), moved: false };
      this.svg.classList.add('dragging');
    } else if (objEl) {
      const id = objEl.getAttribute('data-obj');
      const o = this.lab.find(id);
      this.lab.select(id);
      this.action = { kind: 'drag', id, dx: world.x - o.x, dy: world.y - o.y, startX: e.clientX, startY: e.clientY, moved: false };
      this.svg.classList.add('dragging');
      e.preventDefault();
    } else {
      this.action = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: this.view.cx, cy: this.view.cy, moved: false };
      this.svg.classList.add('panning');
    }
  }

  /** Pointer moving: drag or turn apparatus, draw, or pan the view. */
  onMove(e) {
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = this.action;
    if (!a) return;
    if (a.kind === 'pinch' && this.pointers.size === 2) {
      const [p1, p2] = [...this.pointers.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      this.zoomBy((a.zoom * d / a.dist) / this.view.zoom, mid);
      return;
    }
    if (a.kind === 'draw') { this.lab.drawMove(this.toWorld({ x: e.clientX, y: e.clientY })); return; }
    if (a.kind === 'pan') {
      const s = this.pxPerMm;
      if (Math.abs(e.clientX - a.sx) + Math.abs(e.clientY - a.sy) > 3) a.moved = true;
      this.setView({ cx: a.cx - (e.clientX - a.sx) / s, cy: a.cy - (e.clientY - a.sy) / s, zoom: this.view.zoom });
      return;
    }
    const world = this.toWorld({ x: e.clientX, y: e.clientY });
    const o = this.lab.find(a.id);
    if (!o) return;
    if (a.kind === 'drag') {
      if (!a.moved && Math.abs(e.clientX - a.startX) + Math.abs(e.clientY - a.startY) < 3) return;
      if (!a.moved) { a.moved = true; this.setLifted(o.id, true); }
      this.lab.moveObject(o, { x: world.x - a.dx, y: world.y - a.dy }, { dragging: true });
    } else if (a.kind === 'rotate') {
      a.moved = true;
      const ang = angleOf(sub(world, o));
      let rot = a.startRot + (ang - a.startAngle);
      rot = e.shiftKey ? Math.round(rot / 15) * 15 : Math.round(rot);
      this.lab.rotateObject(o, rot, { dragging: true });
    }
  }

  /** Pointer released: finish the drag, turn or line. */
  onUp(e) {
    this.pointers.delete(e.pointerId);
    try { this.svg.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    const a = this.action;
    if (!a) return;
    if (a.kind === 'pinch') { if (this.pointers.size === 0) this.action = null; return; }
    this.action = null;
    if (a.kind === 'draw') { this.lab.drawEnd(); return; }
    this.svg.classList.remove('dragging', 'panning');
    if (a.kind === 'pan' && !a.moved) this.lab.select(null);
    if ((a.kind === 'drag' || a.kind === 'rotate')) {
      this.setLifted(a.id, false);
      if (a.moved) this.lab.endManipulation(a.id, a.kind);
    }
  }

  /** Keyboard control of a focused piece of apparatus (AC-KB-03). */
  onObjectKey(e, id) {
    const o = this.lab.find(id);
    if (!o) return;
    const big = e.shiftKey;
    const step = big ? 10 : 1;
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft': this.lab.moveObject(o, { x: o.x - step, y: o.y }); break;
      case 'ArrowRight': this.lab.moveObject(o, { x: o.x + step, y: o.y }); break;
      case 'ArrowUp': this.lab.moveObject(o, { x: o.x, y: o.y - step }); break;
      case 'ArrowDown': this.lab.moveObject(o, { x: o.x, y: o.y + step }); break;
      case '[': case '{': this.lab.rotateObject(o, o.rot - (big ? 15 : 1)); break;
      case ']': case '}': this.lab.rotateObject(o, o.rot + (big ? 15 : 1)); break;
      case 'Delete': case 'Backspace': this.lab.returnToStorage(id); break;
      case 'Enter': this.lab.focusInspector(); break;
      case 'Escape': this.lab.select(null); this.svg.focus(); break;
      default: handled = false;
    }
    if (handled) {
      e.preventDefault();
      if (e.key.startsWith('Arrow') || '[]{}'.includes(e.key)) this.lab.endManipulation(id, e.key.startsWith('Arrow') ? 'drag' : 'rotate', { keyboard: true });
    }
  }
}

export { toWorld };
export const escSvg = esc;
