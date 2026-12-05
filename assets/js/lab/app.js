/**
 * Lab controller: owns the experiment state and connects the science models, the workbench
 * and the panels. Entry point for lab.php.
 *
 * State (saved automatically in this browser, and to the server when the student saves):
 *   objects   apparatus on the bench: { id, type, x, y, rot, props }
 *   marks     pencil marks on the paper
 *   readings  rows of the results table
 *   notebook  free text
 *   settings  measurement and display options
 */
import { BENCH_BOUNDS, PAPER } from './bench.js';
import { BenchViews } from './views.js';
import { traceRay } from '../sims/optics.js';
import { readAngle } from '../sims/reflection.js';
import { add, sub, mul, len, norm, rotate, toWorld, angleOf, dirFromAngle, distToSegment, wrap180, angleBetween, dot } from '../sims/vec.js';
import { OPTICS_APPARATUS, OPTICS_CATEGORIES, PIN_TOLERANCE_MM } from '../apparatus/optics.js';
import * as reflectionExp from './experiments/reflection.js';
import * as opticsIndependent from './experiments/optics-independent.js';
import * as glassBlockExp from './experiments/glass-block.js';
import * as prismExp from './experiments/prism.js';
import { Sight } from './sight.js';
import { PRISM_CORNERS } from '../apparatus/optics.js';
import { $, $$, store, announcer, toast, uid, clamp, debounce } from './util.js';
import { Storage, Inspector, Hud, Guide } from './panels.js';
import { Notebook, Results, SavePanel, describeSetup } from './records.js';
import { Nova } from './nova.js';
import { Settings, DEFAULT_SETTINGS } from './settings.js';

const config = JSON.parse(document.getElementById('lab-config').textContent);

/** What to do next with each piece of apparatus, shown when it is placed on the bench. */
const PLACE_HINT = {
  raybox: 'Switch it on and aim the ray at a mirror or block.',
  laser: 'Switch it on and aim the beam. Never look into a laser.',
  mirror: 'Stand it on the mirror line, across the path of the ray.',
  block: 'Put it in the path of the ray and draw round its outline.',
  protractor: 'Centre it on the point where the ray meets the surface to measure angles.',
  ruler: 'Use the line or pencil tool along its edge to rule straight lines.',
  pin: 'Stick pins along a line to mark a ray. Look through the glass to line them up.',
  prism: 'Put it on the paper and draw round it with the pencil.',
};

/** Corner letters for pencil outlines, as in WASSCE questions (ABCD for a block, ABC for a prism). */
const OUTLINE = {
  block: { pts: [{ x: -50, y: -30 }, { x: 50, y: -30 }, { x: 50, y: 30 }, { x: -50, y: 30 }], names: ['A', 'B', 'C', 'D'] },
  prism: { pts: PRISM_CORNERS, names: ['A', 'C', 'B'] },
};
const SNAP_MM = 2.5;

/** Which apparatus set and activity to load for this page. */
const ACTIVITIES = {
  'laws-of-reflection': reflectionExp,
  'snells-law': glassBlockExp,
  'prism-deviation': prismExp,
  'independent:optics': opticsIndependent,
};
const APPARATUS_BY_AREA = { optics: { defs: OPTICS_APPARATUS, categories: OPTICS_CATEGORIES } };

class Lab {
  /** Sets up a lab: reads the page settings, loads the activity and saved work, then builds the bench and panels. */
  constructor(cfg) {
    this.cfg = cfg;
    this.key = cfg.mode === 'guided' ? cfg.experiment.slug : `independent:${cfg.area}`;
    this.activity = ACTIVITIES[this.key];
    this.apparatus = APPARATUS_BY_AREA[cfg.area];
    this.storageKey = `vpl.lab.${this.key}`;
    this.selectedId = null;
    this.traces = [];
    this.history = null; // snapshot for Undo after reset

    this.state = this.loadAutosave() || this.freshState();
    this.state.settings = { ...DEFAULT_SETTINGS, ...(this.state.settings || {}) };
    this.state.flags = this.state.flags || {};
    // Review feedback (Dec 2026): students now read the protractor themselves by default.
    if (!this.state.settings.v2) { this.state.settings.v2 = true; this.state.settings.autoMeasure = false; }
    announcer.mode = this.state.settings.announce;
    this.measured = null;      // last protractor reading { sig, i, r }
    this.lastAction = '';      // plain-language note about the last thing the student did
    this.undoStack = [];
    this.redoStack = [];

    this.tool = 'move';
    this.bench = new BenchViews(document.getElementById('bench'), document.querySelector('.bench-wrap'), this);
    this.hud = new Hud(this, document.getElementById('hud'));
    this.inspector = new Inspector(this, document.getElementById('inspector'));
    this.storage = new Storage(this, document.getElementById('storage'));
    this.guide = this.activity.steps ? new Guide(this, document.getElementById('guide')) : null;
    this.notebook = new Notebook(this);
    this.results = new Results(this, document.getElementById('results-body'));
    this.nova = new Nova(this, document.getElementById('nova-root'));
    this.settings = new Settings(this, document.getElementById('settings-body'));
    this.saver = new SavePanel(this);
    this.sight = new Sight(this, document.getElementById('sight'));

    const saveSoon = debounce(() => this.saveLocal(), 400);
    this.historyBase = this.snapshot();
    this.commitHistory = debounce(() => this.recordHistory(), 350);
    this.autosave = () => { saveSoon(); this.commitHistory(); };
    this.bindChrome();
    this.update({ full: true });
    if (this.state.view) this.bench.setView(this.state.view); else this.bench.recentre();
    this.bench.setLights(this.state.settings.lights);
    this.loadRequestedRun();
    this.historyBase = this.snapshot();
    this.updateUndoButtons();
    // The About note opens on the first visit, unless the student arrived from the introduction or tutorial,
    // which already explain the experiment (UX audit: "double onboarding wall").
    const fromIntro = /\/(experiment|tutorial)\.php/.test(document.referrer || '');
    if (!this.state.flags.introSeen && !fromIntro) setTimeout(() => this.showAbout(), 400);
    else if (!this.state.flags.introSeen) { this.state.flags.introSeen = true; toast('Tip: the About button under More explains this experiment again.'); }
    if (cfg.mode === 'independent' && this.state.objects.length <= 1 && !this.state.readings.length) this.openStorage();
  }

  /* ------------------------------------------------------------ State */
  freshState() {
    const scene = this.activity.initialScene();
    return {
      version: 1, key: this.key, objects: scene.objects, marks: scene.marks, readings: [], notebook: '',
      settings: { ...DEFAULT_SETTINGS }, flags: {}, step: 0, view: null,
    };
  }
  /** Returns this lab's autosaved work from the browser, if there is any valid copy. */
  loadAutosave() {
    const s = store.get(this.storageKey);
    return s && s.version === 1 && Array.isArray(s.objects) ? s : null;
  }
  /** Saves the current bench to this browser and shows "Saved" in the top bar. */
  saveLocal() {
    this.state.view = this.bench.view;
    const ok = store.set(this.storageKey, this.state);
    const st = document.getElementById('save-status');
    if (st) st.textContent = ok ? (this.cfg.loggedIn ? 'Autosaved in this browser' : 'Guest: autosaved in this browser') : 'Browser storage is unavailable; use Save';
  }
  /** Replace the whole state (used by reset, undo and opening saved work). */
  replaceState(next, { keepNotebook = false } = {}) {
    const notebook = this.state.notebook;
    this.state = JSON.parse(JSON.stringify(next));
    this.state.settings = { ...DEFAULT_SETTINGS, ...(this.state.settings || {}) };
    this.state.flags = this.state.flags || {};
    if (keepNotebook) this.state.notebook = notebook;
    this.selectedId = null;
    this.notebook.load();
    this.settings.render();
    this.bench.setLights(this.state.settings.lights);
    this.update({ full: true });
    this.autosave();
  }

  /* ------------------------------------------------------- Apparatus */
  def(type) { return this.apparatus.defs[type]; }
  find(id) { return this.state.objects.find((o) => o.id === id); }
  selected() { return this.selectedId ? this.find(this.selectedId) : null; }
  objectsOf(type) { return this.state.objects.filter((o) => o.type === type); }
  countOf(type) { return this.objectsOf(type).length; }

  /** Takes a piece of apparatus out of the cabinet and puts it on the bench (respecting the maximum allowed). */
  addApparatus(type, at) {
    const def = this.def(type);
    if (!def) return;
    if (this.countOf(type) >= def.max) {
      toast(`All the ${def.name.toLowerCase()}s are already on the bench.`, { warn: true });
      announcer.assertive(`No more ${def.name}s in the cabinet.`);
      return;
    }
    const pos = at || this.freeSpot();
    const o = { id: uid(type), type, x: clamp(pos.x, BENCH_BOUNDS.minX + 40, BENCH_BOUNDS.maxX - 40), y: clamp(pos.y, BENCH_BOUNDS.minY + 40, BENCH_BOUNDS.maxY - 40), rot: 0, props: JSON.parse(JSON.stringify(def.defaults || {})) };
    if (type === 'raybox' || type === 'laser') o.rot = angleOf(sub({ x: 0, y: 0 }, o)) || 0; // point towards the paper centre
    if (type === 'pin') o.props.label = this.nextPinLabel();
    this.state.objects.push(o);
    this.update({ full: true });
    this.select(o.id);
    this.bench.focusObject(o.id);
    announcer.polite(`${def.name} added to the bench. Use the arrow keys to move it.`);
    this.say(`You placed a ${def.name.toLowerCase()} on the bench. ${PLACE_HINT[type] || ''}`.trim(), { quiet: true });
    this.autosave();
  }
  /** The next free pin label (P1 to P8). */
  nextPinLabel() {
    const used = new Set(this.objectsOf('pin').map((p) => p.props.label));
    for (let k = 1; k <= 8; k++) if (!used.has('P' + k)) return 'P' + k;
    return '';
  }
  pinLabelled(label) { return this.objectsOf('pin').find((p) => p.props.label === label) || null; }
  /** Stick a pin into the paper where the student taps (pin tool), or at a given point. */
  stickPin(p, { quiet = false } = {}) {
    if (!this.onPaper(p)) { toast('Stick pins into the paper on the drawing board.', { warn: true }); return null; }
    if (this.countOf('pin') >= this.def('pin').max) { toast('All four pins are in use. Pull one out (select it and return it to the cabinet) first.', { warn: true }); return null; }
    const o = { id: uid('pin'), type: 'pin', x: p.x, y: p.y, rot: 0, props: { label: this.nextPinLabel() } };
    this.state.objects.push(o);
    this.update({ full: true });
    if (!quiet) {
      announcer.polite(`Pin ${o.props.label} stuck in at ${(o.x / 10).toFixed(1)}, ${(o.y / 10).toFixed(1)} centimetres.`);
      this.say(`You stuck pin ${o.props.label} upright in the paper.`, { quiet: true });
    }
    this.autosave();
    return o;
  }

  /* ------------------------------------------- Glass outlines (pin method) */
  glassPiece() { return this.state.objects.find((o) => o.type === 'block' || o.type === 'prism') || null; }
  outlineOf(o) { return o ? this.state.marks.find((m) => m.role === 'outline' && m.owner === o.id) || null : null; }
  /** Corners of a piece of glass on the bench, with their letters. */
  glassCorners(o, pose = o) {
    const def = OUTLINE[o.type];
    return def.pts.map((p, k) => ({ ...toWorld(pose, p), name: def.names[k] }));
  }
  outlineCorner(o, name) { const m = this.outlineOf(o); return m ? m.corners.find((c) => c.name === name) : null; }
  /** Draws a pencil outline round the glass block or prism on the paper, with its corners named. */
  traceOutline(o) {
    if (this.outlineOf(o)) return;
    const corners = this.glassCorners(o);
    const c = { x: o.x, y: o.y };
    this.state.marks = this.state.marks.filter((m) => !(m.role === 'outline-label' && m.owner === o.id));
    this.state.marks.push({ id: uid('outline'), kind: 'path', role: 'outline', owner: o.id, user: true, pose: { x: o.x, y: o.y, rot: o.rot },
      corners: corners.map(({ x, y, name }) => ({ x, y, name })), pts: [...corners, corners[0]].map(({ x, y }) => ({ x, y })) });
    for (const k of corners) {
      const away = norm(sub(k, c));
      this.state.marks.push({ id: uid('lbl'), kind: 'text', role: 'outline-label', owner: o.id, user: true, text: k.name, p: add(k, add(mul(away, 6), { x: -2, y: 2.5 })) });
    }
    this.bench.drawMarks(this.state.marks);
    this.update();
    this.autosave();
    const name = o.type === 'prism' ? 'ABC' : 'ABCD';
    announcer.polite(`Outline ${name} drawn round the ${this.def(o.type).name.toLowerCase()}.`);
    this.say(`You drew round the ${o.type === 'prism' ? 'prism' : 'block'} with a sharp pencil. The outline is labelled ${name}.`, { quiet: true });
  }
  /** True if p is covered by a glass block or prism standing on the paper. */
  underGlass(p) {
    return this.state.objects.some((o) => {
      if (!OUTLINE[o.type]) return false;
      const c = this.glassCorners(o);
      let inside = true;
      for (let k = 0; k < c.length; k++) {
        const a = c[k], b = c[(k + 1) % c.length];
        const e = norm(sub(b, a));
        const side = (p.x - a.x) * e.y - (p.y - a.y) * e.x; // > 0 on one side
        const centreSide = (o.x - a.x) * e.y - (o.y - a.y) * e.x;
        if (side * Math.sign(centreSide) < 0.5) { inside = false; break; }
      }
      return inside;
    });
  }
  /** True when the glass sits exactly on its pencil outline. */
  onOutline(o) {
    const m = this.outlineOf(o);
    return !!m && len(sub(o, m.pose)) < 0.4 && Math.abs(wrap180(o.rot - m.pose.rot)) < 0.4;
  }
  /** Lifts the glass off the paper and sets it beside the sheet, so lines can be drawn through the outline. */
  liftOff(o) {
    this.beginManip(o);
    o.x = PAPER.w / 2 + 95; o.y = clamp(o.y, -PAPER.h / 2 + 60, PAPER.h / 2 - 60);
    this.bench.positionObject(o);
    this.update();
    this.autosave();
    this.say(`You lifted the ${o.type === 'prism' ? 'prism' : 'block'} off the paper. Your pencil lines are underneath.`, { quiet: true });
    announcer.polite('Lifted off the paper and put beside the drawing board.');
  }
  /** Puts the glass back exactly on its pencil outline. */
  putBack(o) {
    const m = this.outlineOf(o);
    if (!m) return;
    o.x = m.pose.x; o.y = m.pose.y; o.rot = m.pose.rot;
    this.bench.positionObject(o);
    this.update();
    this.autosave();
    this.say(`You put the ${o.type === 'prism' ? 'prism' : 'block'} back exactly on its outline.`, { quiet: true });
    announcer.polite('Put back on its outline.');
  }
  /** Opens the "look through the glass" view used to line up pins. */
  openSight() {
    const g = this.glassPiece();
    if (!g) { toast('Put a glass block or prism on the paper first.', { warn: true }); return; }
    if (this.outlineOf(g) && !this.onOutline(g)) { toast('Put the glass back on its outline before you look through it.', { warn: true }); return; }
    this.sight.open(g);
  }
  /** Start a fresh trace: keep the outline and the normal, rub out the rest and pull the pins out. */
  newTrace() {
    // Marks to keep for the next trace: the outline, the normal and anything the activity wants kept.
    const keep = (m) => m.role === 'outline' || m.role === 'outline-label' || m.role === 'normal' || !m.user && m.kind !== 'cross' || this.activity.keepMark?.(m);
    this.state.marks = this.state.marks.filter(keep);
    this.state.objects = this.state.objects.filter((o) => o.type !== 'pin');
    const g = this.glassPiece();
    if (g && this.outlineOf(g)) { const m = this.outlineOf(g); g.x = m.pose.x; g.y = m.pose.y; g.rot = m.pose.rot; }
    this.measured = null;
    this.select(null);
    this.update({ full: true });
    this.autosave();
    this.say('Fresh trace: the outline and the normal stay; the other lines are rubbed out and the pins pulled out.', { quiet: true });
    announcer.polite('Ready for the next angle of incidence.');
    if (this.guide) {
      const k = this.activity.steps.findIndex((s) => /incident ray/i.test(s.title));
      if (k >= 0) this.guide.go(k);
    }
  }

  /* ------------------------------------------------- Snapping for lines */
  /** Points a ruler line can start or end on: pins, pencil crosses, outline corners and line ends. */
  keyPoints() {
    const pts = this.objectsOf('pin').map((p) => ({ x: p.x, y: p.y, pin: p.id }));
    for (const m of this.state.marks) {
      if (m === this.drawing) continue;
      if (m.kind === 'cross') pts.push(m.p);
      if (m.kind === 'line') pts.push(m.a, m.b);
      if (m.role === 'outline') pts.push(...m.corners);
    }
    return pts.concat(this.activity.keyPoints ? this.activity.keyPoints(this) : []);
  }
  /** Straight edges a line can end on: the pencil outline of the glass. */
  keyEdges() {
    const out = [];
    for (const m of this.state.marks) if (m.role === 'outline') for (let k = 0; k < m.pts.length - 1; k++) out.push({ a: m.pts[k], b: m.pts[k + 1] });
    return out;
  }
  /** Snaps a point being drawn to a nearby key point, pin or pencil line, so drawing is easy to get exact. */
  snapPoint(p) {
    let best = null, bd = SNAP_MM;
    for (const q of this.keyPoints()) { const d = len(sub(q, p)); if (d < bd) { bd = d; best = q; } }
    if (best) return { p: { x: best.x, y: best.y }, pin: best.pin || null, kind: 'point' };
    for (const e of this.keyEdges()) {
      if (distToSegment(p, e.a, e.b) < SNAP_MM * 0.8) {
        const ab = sub(e.b, e.a), t = clamp(dot(sub(p, e.a), ab) / dot(ab, ab), 0, 1);
        return { p: add(e.a, mul(ab, t)), edge: e, kind: 'edge' };
      }
    }
    return null;
  }
  /** Where the straight line from a in direction u crosses the nearest outline edge beyond t0. */
  edgeHit(a, u, tMin = 0) {
    let best = null;
    for (const e of this.keyEdges()) {
      const ab = sub(e.b, e.a), den = u.x * ab.y - u.y * ab.x;
      if (Math.abs(den) < 1e-9) continue;
      const w = sub(e.a, a);
      const t = (w.x * ab.y - w.y * ab.x) / den, s = (w.x * u.y - w.y * u.x) / den;
      if (t > tMin && s >= -0.001 && s <= 1.001 && (!best || t < best.t)) best = { t, p: add(a, mul(u, t)), edge: e };
    }
    return best;
  }
  /** Shape a straight line while it is drawn: lock through a second pin, square off at an edge, end on an edge. */
  shapeLine(d, p) {
    const s = this.snapPoint(p);
    const a = d.a;
    if (d.fromKey) {
      // like holding a ruler against two pins (or a pin and a marked point): the line goes exactly through the next one it passes
      const targets = [...this.objectsOf('pin'), ...this.state.marks.filter((m) => m.kind === 'cross').map((m) => m.p), ...(this.activity.keyPoints ? this.activity.keyPoints(this) : [])];
      const through = targets.find((q) => len(sub(q, a)) > 3 && distToSegment(q, a, p) < 2);
      if (through) {
        const u = norm(sub(through, a));
        const t = Math.max(len(sub(through, a)), dot(sub(p, a), u));
        const hit = this.edgeHit(a, u, len(sub(through, a)) - 0.01);
        if (hit && Math.abs(hit.t - t) < 6) return hit.p;
        return add(a, mul(u, t));
      }
    }
    if (d.fromEdge) {
      // a set square on the edge: lines close to 90° to the edge become exactly perpendicular
      const ab = norm(sub(d.fromEdge.b, d.fromEdge.a)), nrm = { x: -ab.y, y: ab.x };
      const v = sub(p, a), L = len(v);
      if (L > 5 && Math.abs(dot(norm(v), ab)) < Math.sin(2.5 * Math.PI / 180)) return add(a, mul(nrm, dot(v, nrm)));
    }
    return s ? s.p : p;
  }
  /** Finds an empty place on the paper for new apparatus. */
  freeSpot() {
    // Try a ring of spots on the paper and pick the one furthest from existing apparatus.
    let best = { x: 0, y: 0 }, bestD = -1;
    for (let k = 0; k < 16; k++) {
      const p = { x: Math.cos(k * 0.785) * (60 + (k % 2) * 60), y: Math.sin(k * 0.785) * (50 + (k % 2) * 40) };
      const d = Math.min(1e9, ...this.state.objects.map((o) => len(sub(o, p))));
      if (d > bestD) { bestD = d; best = p; }
    }
    return best;
  }
  /** Puts a piece of apparatus back into the cabinet. */
  returnToStorage(id) {
    const o = this.find(id);
    if (!o) return;
    const def = this.def(o.type);
    const snapshot = JSON.parse(JSON.stringify(o));
    this.state.objects = this.state.objects.filter((x) => x.id !== id);
    if (this.selectedId === id) this.select(null);
    this.update({ full: true });
    announcer.polite(`${def.name} returned to the cabinet.`);
    this.say(`You put the ${def.name.toLowerCase()} back in the cabinet.`, { quiet: true });
    toast(`${def.name} returned to the cabinet`, { action: () => { this.state.objects.push(snapshot); this.update({ full: true }); this.autosave(); } });
    this.autosave();
  }
  /** Remember how things were when the student starts changing an object, to explain the change after. */
  beginManip(o) {
    if (this.manip && this.manip.id === o.id) return;
    const ev = this.primaryEvent();
    this.manip = { id: o.id, x: o.x, y: o.y, rot: o.rot, ev: ev ? { i: ev.i, out: ev.out, kind: ev.kind } : null };
  }
  /** Moves apparatus to a point, kept inside the bench and snapped to guides. */
  moveObject(o, p, { dragging = false } = {}) {
    this.beginManip(o);
    o.x = clamp(p.x, BENCH_BOUNDS.minX + 10, BENCH_BOUNDS.maxX - 10);
    o.y = clamp(p.y, BENCH_BOUNDS.minY + 10, BENCH_BOUNDS.maxY - 10);
    const guide = this.applySnapping(o, dragging);
    this.bench.drawGuide(guide);
    this.bench.positionObject(o);
    this.update();
  }
  /** Turns apparatus to an angle, snapped to guides where useful. */
  rotateObject(o, rot, { dragging = false } = {}) {
    this.beginManip(o);
    o.rot = wrap180(rot);
    const guide = this.applySnapping(o, dragging);
    this.bench.drawGuide(guide);
    this.bench.positionObject(o);
    this.update();
  }
  /** Finishes a drag or turn: saves, announces the new position and updates the steps. */
  endManipulation(id, kind, { keyboard = false } = {}) {
    const o = this.find(id);
    this.bench.drawGuide(null);
    if (!o) return;
    this.bench.refreshObject(o);
    this.inspector.render();
    const def = this.def(o.type);
    announcer.polite(keyboard && kind === 'drag' ? `${def.name} at ${(o.x / 10).toFixed(1)}, ${(o.y / 10).toFixed(1)} centimetres` : def.describe(o, this));
    this.explainChange(o);
    this.autosave();
  }
  /** Mavis's review: tell the student, in words, what their action did to the experiment. */
  explainChange(o) {
    const m = this.manip;
    this.manip = null;
    if (!m || m.id !== o.id) return;
    const name = this.def(o.type).name.toLowerCase();
    const moved = len(sub(o, m)) >= 0.5, turned = Math.abs(wrap180(o.rot - m.rot)) >= 0.5;
    if (!moved && !turned) return;
    let what = turned && !moved ? `You turned the ${name} by ${Math.round(Math.abs(wrap180(o.rot - m.rot)))}°.`
      : moved && !turned ? `You moved the ${name} ${(len(sub(o, m)) / 10).toFixed(1)} cm.`
        : `You moved and turned the ${name}.`;
    const ev = this.primaryEvent();
    const before = m.ev;
    const showNumbers = this.state.settings.autoMeasure;
    let effect = '';
    if (before && !ev) effect = 'The ray no longer meets a mirror or block, so there is nothing to measure.';
    else if (!before && ev) effect = ev.kind === 'reflection' ? 'The ray now strikes the mirror and is reflected.' : 'The ray now meets the glass block.';
    else if (before && ev) {
      const di = ev.i - before.i;
      if (Math.abs(di) >= 0.5) {
        if (ev.kind === 'reflection') {
          effect = showNumbers
            ? `The angle of incidence changed from ${Math.round(before.i)}° to ${Math.round(ev.i)}°, and the reflected ray turned with it: the angle of reflection is now ${Math.round(ev.out)}°.`
            : `The angle of incidence ${di > 0 ? 'got bigger' : 'got smaller'}, and the reflected ray turned the other way by the same amount. Read the protractor to measure the new angles.`;
        } else if (ev.kind.startsWith('refraction')) {
          effect = showNumbers
            ? `The angle of incidence changed to ${Math.round(ev.i)}°, so the refracted ray now makes ${Math.round(ev.out)}° with the normal.`
            : 'The angle at which the ray meets the block changed, so the refracted ray bent by a different amount.';
        } else if (ev.kind === 'tir') {
          effect = 'Inside the block the ray now meets the surface beyond the critical angle, so it is totally internally reflected.';
        }
      } else if (o.type === 'mirror' || o.type === 'block') {
        effect = 'The angles did not change, only where the ray meets the surface.';
      }
    }
    this.say(`${what} ${effect}`.trim(), { quiet: true });
  }
  /** Show a short explanation of the last action under the readings (and send it to screen readers). */
  say(text, { quiet = false } = {}) {
    if (!this.state.settings.explain) return;
    this.lastAction = text;
    this.hud.render(this.primaryEvent());
    if (!quiet) announcer.polite(text);
  }

  /**
   * Snapping keeps the set-up physically sensible:
   *  - a mirror close to the pencil mirror line stands on it (and on O when close);
   *  - a protractor close to the point of incidence centres on it and lines up with the surface.
   */
  applySnapping(o, dragging) {
    if (o.type === 'mirror') return this.snapToMirrorLine(o, false);
    if (o.type === 'protractor') {
      const ev = this.primaryEvent();
      if (ev && len(sub(o, ev.point)) < 8) {
        o.x = ev.point.x; o.y = ev.point.y;
        const target = this.protractorRotFor(ev);
        if (Math.abs(wrap180(o.rot - target)) < 12) o.rot = target;
        return { a: add(ev.point, mul(ev.normal, -10)), b: add(ev.point, mul(ev.normal, 80)), point: ev.point };
      }
    }
    return null;
  }
  hasMirrorLine() { return this.state.marks.some((m) => m.role === 'mirror-line'); }
  /** Snaps a mirror onto the pencil line marked for it, when it is close enough. */
  snapToMirrorLine(o, force) {
    const line = this.state.marks.find((m) => m.role === 'mirror-line');
    if (!line) return null;
    const dirL = norm(sub(line.b, line.a));
    const lineAngle = angleOf(dirL);
    const rel = sub(o, line.a);
    const t = dot(rel, dirL);
    const foot = add(line.a, mul(dirL, t));
    const dist = len(sub(o, foot));
    const angleOff = Math.abs(wrap180(o.rot - lineAngle));
    if (!force && (dist > 6 || angleOff > 6)) return null;
    o.x = foot.x; o.y = foot.y; o.rot = lineAngle;
    const normal = this.state.marks.find((m) => m.role === 'normal');
    if (normal && (force || len(sub(o, normal.a)) < 8)) { o.x = normal.a.x; o.y = normal.a.y; }
    if (force) { this.bench.positionObject(o); this.update(); this.autosave(); announcer.polite('Mirror standing on the mirror line, centred at O.'); }
    return { a: line.a, b: line.b, point: normal ? normal.a : null };
  }

  /* -------------------------------------------------------- Light sources */
  sources() { return this.state.objects.filter((o) => this.def(o.type).emitter); }
  emitLocal(o) { return o.type === 'laser' ? { x: 46, y: 0 } : { x: 33, y: 0 }; }
  /** The surface a source is aimed at, used by the "Angle of incidence" control. */
  aimTarget(src) {
    const candidates = [];
    for (const m of this.objectsOf('mirror')) candidates.push({ point: { x: m.x, y: m.y }, normal: rotate({ x: 0, y: -1 }, m.rot), label: 'mirror', id: m.id });
    for (const b of this.objectsOf('block')) {
      const faces = [[{ x: 0, y: -30 }, { x: 0, y: -1 }], [{ x: 50, y: 0 }, { x: 1, y: 0 }], [{ x: 0, y: 30 }, { x: 0, y: 1 }], [{ x: -50, y: 0 }, { x: -1, y: 0 }]];
      for (const [p, n] of faces) candidates.push({ point: toWorld(b, p), normal: rotate(n, b.rot), label: 'glass block', id: b.id });
    }
    const emit = toWorld(src, this.emitLocal(src));
    // only surfaces whose front faces the source
    const facing = candidates.filter((c) => dot(sub(emit, c.point), c.normal) > 0);
    if (!facing.length) return null;
    // Prefer the surface the ray hits now; otherwise the nearest.
    const tr = this.traces.find((t) => t.sourceId === src.id);
    const firstHit = tr?.events[0];
    if (firstHit) {
      const hitOwner = facing.filter((c) => c.id === firstHit.ownerId);
      if (hitOwner.length) return hitOwner.sort((a, b) => len(sub(a.point, firstHit.point)) - len(sub(b.point, firstHit.point)))[0];
    }
    return facing.sort((a, b) => len(sub(a.point, emit)) - len(sub(b.point, emit)))[0];
  }
  /** Angle of incidence between a ray from this source and the normal at the surface it hits. */
  incidenceFor(src, target) {
    const emit = toWorld(src, this.emitLocal(src));
    return angleBetween(sub(emit, target.point), target.normal);
  }
  /** Move a source around the target point so the ray meets it at the requested angle of incidence. */
  setIncidence(src, target, deg) {
    deg = clamp(Number(deg), 0, 85);
    const emit = toWorld(src, this.emitLocal(src));
    const rel = sub(emit, target.point);
    const d = clamp(len(rel), 90, 260);
    const side = Math.sign(target.normal.x * rel.y - target.normal.y * rel.x) || -1;
    const newEmit = add(target.point, mul(rotate(target.normal, side * deg), d));
    const dir = norm(sub(target.point, newEmit));
    src.rot = angleOf(dir);
    const c = sub(newEmit, rotate(this.emitLocal(src), src.rot));
    src.x = c.x; src.y = c.y;
    this.bench.positionObject(src);
    this.update();
  }
  /** Marks two pencil crosses along the ray, as students do with a real ray box. */
  markRay(src) {
    const tr = this.traces.find((t) => t.sourceId === src.id);
    if (!tr) { toast('Switch the lamp on first.', { warn: true }); return; }
    const seg = tr.segments[1] || tr.segments[0];
    const segLen = len(sub(seg.b, seg.a));
    const dir = mul(sub(seg.b, seg.a), 1 / (segLen || 1));
    const at = tr.segments[1] ? [45, 105] : [segLen * 0.35, segLen * 0.7];
    for (const dist of at) this.state.marks.push({ id: uid('x'), kind: 'cross', p: add(seg.a, mul(dir, Math.min(dist, segLen))) });
    this.bench.drawMarks(this.state.marks);
    announcer.polite(tr.segments[1] ? 'Two pencil crosses mark the reflected ray. They stay on the paper if you move the mirror.' : 'Two pencil crosses mark the ray.');
    toast('Pencil crosses added to the paper', { action: () => { this.state.marks.splice(-2, 2); this.bench.drawMarks(this.state.marks); this.autosave(); } });
    this.autosave();
  }
  /** Rubs out every pencil mark the student made, keeping the ones that came with the experiment. */
  clearPencilMarks() {
    const keep = this.activity.initialScene().marks.map((m) => m.id);
    this.state.marks = this.state.marks.filter((m) => keep.includes(m.id));
    this.bench.drawMarks(this.state.marks);
    this.autosave();
  }

  /* ------------------------------------------------ Drawing on the paper */
  /** Tools: move (pick up apparatus), pencil (freehand), line (straight line), cross, eraser. */
  setTool(tool) {
    this.tool = tool;
    $$('#tools [data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    document.querySelector('.bench-wrap')?.classList.toggle('drawing', tool !== 'move');
    if (tool !== 'move') this.select(null);
    const names = { move: 'Move apparatus', pencil: 'Pencil', line: 'Straight line', cross: 'Pencil cross', eraser: 'Eraser', pin: 'Optical pin' };
    announcer.polite(`${names[tool]} tool`);
    const banner = document.getElementById('tool-banner');
    if (banner) {
      banner.hidden = tool === 'move';
      banner.innerHTML = tool === 'move' ? '' : `<span><strong>${names[tool]}</strong> is on. To pick up apparatus, press Esc or</span> <button class="lbtn" type="button">Move apparatus</button>`;
      banner.querySelector('button')?.addEventListener('click', () => this.setTool('move'));
    }
  }
  onPaper(p) { return !!p && Math.abs(p.x) <= PAPER.w / 2 && Math.abs(p.y) <= PAPER.h / 2; }
  clampToPaper(p) { return { x: clamp(p.x, -PAPER.w / 2, PAPER.w / 2), y: clamp(p.y, -PAPER.h / 2, PAPER.h / 2) }; }
  /** Starts drawing a line or a cross where the pencil touches the paper. */
  drawStart(p) {
    if (!this.onPaper(p)) {
      toast('Draw on the sheet of paper on the drawing board.', { warn: true });
      return false;
    }
    const t = this.tool;
    if (t !== 'eraser' && this.underGlass(p)) {
      const g = this.glassPiece();
      toast(`The ${g.type === 'prism' ? 'prism' : 'block'} is in the way. Lift it off the paper to draw underneath.`, { warn: true, timeout: 7000, actionLabel: `Select the ${g.type === 'prism' ? 'prism' : 'block'}`, action: () => { this.setTool('move'); this.select(g.id); } });
      return false;
    }
    if (t === 'pin') { this.stickPin(p); return false; }
    let startSnap = null;
    if (t === 'line') { startSnap = this.snapPoint(p); if (startSnap) p = startSnap.p; }
    const edge = (t === 'pencil' || (t === 'line' && !startSnap)) ? this.rulerEdgeNear(p) : null;
    if (edge) p = this.onEdge(edge, p);
    else if ((t === 'pencil' || t === 'line') && this.underRuler(p)) { toast('The ruler is in the way. Draw along its edge to rule a line.', { warn: true }); return false; }
    if (t === 'pencil') this.drawing = { id: uid('pen'), kind: 'path', user: true, pts: [p], edge };
    else if (t === 'line') this.drawing = { id: uid('ln'), kind: 'line', user: true, a: p, b: p, edge, fromKey: startSnap?.kind === 'point', fromEdge: startSnap?.edge || null };
    else if (t === 'cross') { this.addUserMark({ id: uid('x'), kind: 'cross', user: true, p }); return true; }
    else if (t === 'eraser') { this.drawing = { erasing: true, removed: [] }; this.eraseAt(p); return true; }
    else return false;
    if (edge) announcer.polite('Ruling along the edge of the ruler.');
    this.state.marks.push(this.drawing);
    this.bench.drawMarks(this.state.marks);
    return true;
  }
  /** Follows the pencil (or rubber) as it moves. */
  drawMove(p) {
    const d = this.drawing;
    if (!d) return;
    if (d.erasing) { this.eraseAt(p); return; }
    p = this.clampToPaper(p);
    if (d.edge) p = this.clampToPaper(this.onEdge(d.edge, p));
    else if (this.underRuler(p)) return; // the pencil stops at the ruler
    if (this.underGlass(p)) return; // and at the glass
    if (d.kind === 'path') {
      const last = d.pts[d.pts.length - 1];
      if (len(sub(p, last)) < 0.8) return;
      d.pts.push(p);
    } else if (d.kind === 'line') {
      d.b = d.edge ? p : this.shapeLine(d, p);
    }
    this.bench.drawMarks(this.state.marks);
  }
  /** Finishes the line being drawn, keeps it if it is long enough and announces it. */
  drawEnd() {
    const d = this.drawing;
    this.drawing = null;
    if (!d) return;
    if (d.erasing) {
      if (d.removed.length) {
        toast(`Rubbed out ${d.removed.length === 1 ? 'one mark' : d.removed.length + ' marks'}`, { action: () => { this.state.marks.push(...d.removed); this.bench.drawMarks(this.state.marks); this.autosave(); } });
      }
      this.autosave();
      return;
    }
    const tooSmall = d.kind === 'line' ? len(sub(d.b, d.a)) < 2 : d.pts.length < 2;
    if (tooSmall) { this.state.marks = this.state.marks.filter((m) => m !== d); this.bench.drawMarks(this.state.marks); return; }
    if (d.kind === 'path') d.pts = d.pts.map((q) => ({ x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }));
    const ruled = !!d.edge;
    if (d.edge && d.kind === 'path' && d.pts.length > 1) { // a ruled pencil line is stored as a straight line
      const i = this.state.marks.indexOf(d);
      this.state.marks[i] = { id: d.id, kind: 'line', user: true, a: d.pts[0], b: d.pts[d.pts.length - 1] };
      this.bench.drawMarks(this.state.marks);
    }
    delete d.edge; delete d.fromKey; delete d.fromEdge;
    this.activity.onLineDrawn?.(this, d);
    this.say(ruled ? 'You ruled a straight line along the edge of the ruler.' : d.kind === 'line' ? 'You drew a straight line on the paper.' : 'You drew on the paper with the pencil.', { quiet: true });
    if (d.kind === 'line') announcer.polite(`Line drawn, ${(len(sub(d.b, d.a)) / 10).toFixed(1)} centimetres long.`);
    this.autosave();
  }
  /** Cancels the line being drawn (for example when Escape is pressed). */
  drawCancel() {
    const d = this.drawing;
    this.drawing = null;
    if (d && !d.erasing) { this.state.marks = this.state.marks.filter((m) => m !== d); this.bench.drawMarks(this.state.marks); }
  }
  /** Ruler edges (bench coordinates) within 5 mm of p, as { a, b, n } with n pointing away from the ruler. */
  rulerEdgeNear(p) {
    for (const r of this.objectsOf('ruler')) {
      for (const side of [-1, 1]) {
        const a = toWorld(r, { x: -150, y: side * 15.6 }), b = toWorld(r, { x: 150, y: side * 15.6 });
        const d = distToSegment(p, a, b);
        if (d <= 5) return { a, b };
      }
    }
    return null;
  }
  /** Nearest point on a straight edge to point p (used to draw along the ruler). */
  onEdge(edge, p) {
    const ab = sub(edge.b, edge.a), L = len(ab), u = mul(ab, 1 / L);
    const t = clamp(dot(sub(p, edge.a), u), 0, L);
    return add(edge.a, mul(u, t));
  }
  /** True when point p is under a ruler on the bench. */
  underRuler(p) {
    return this.objectsOf('ruler').some((r) => {
      const l = rotate(sub(p, r), -r.rot);
      return Math.abs(l.x) <= 156 && Math.abs(l.y) <= 15;
    });
  }

  /* -------------------------------------------------------- Undo and redo */
  snapshot() {
    const s = this.state;
    return JSON.stringify({ objects: s.objects, marks: s.marks, readings: s.readings });
  }
  /** Called shortly after every change: the previous state goes on the undo stack. */
  recordHistory() {
    const now = this.snapshot();
    if (now === this.historyBase) return;
    this.undoStack.push(this.historyBase);
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
    this.historyBase = now;
    this.updateUndoButtons();
  }
  /** Puts the bench back to a saved snapshot (used by Undo and Redo). */
  restoreSnapshot(json) {
    const snap = JSON.parse(json);
    Object.assign(this.state, snap);
    this.historyBase = json;
    if (this.selectedId && !this.find(this.selectedId)) this.selectedId = null;
    this.drawing = null;
    this.update({ full: true });
    this.results.render();
    this.updateUndoButtons();
  }
  /** Undoes the last change on the bench. */
  undo() {
    this.recordHistory(); // include a change made in the last moment
    if (!this.undoStack.length) { toast('Nothing to undo.'); return; }
    this.redoStack.push(this.snapshot());
    this.restoreSnapshot(this.undoStack.pop());
    announcer.polite('Undone.', { force: true });
    this.say('You undid your last change.', { quiet: true });
  }
  /** Redoes a change that was undone. */
  redo() {
    if (!this.redoStack.length) { toast('Nothing to redo.'); return; }
    this.undoStack.push(this.snapshot());
    this.restoreSnapshot(this.redoStack.pop());
    announcer.polite('Redone.', { force: true });
    this.say('You redid the change.', { quiet: true });
  }
  /** Turns the Undo and Redo buttons on or off depending on what can be undone. */
  updateUndoButtons() {
    const u = document.getElementById('tool-undo-all'), r = document.getElementById('tool-redo');
    if (u) u.disabled = !this.undoStack.length && this.snapshot() === this.historyBase;
    if (r) r.disabled = !this.redoStack.length;
  }

  /** Ask before something that loses work. Resolves true when the student confirms. */
  confirm(title, text, okLabel = 'OK') {
    const dlg = document.getElementById('dlg-confirm');
    $('#dlg-confirm-title').textContent = title;
    $('#dlg-confirm-text').textContent = text;
    const ok = $('#confirm-ok');
    ok.textContent = okLabel;
    return new Promise((resolve) => {
      // done(): closes the dialog and gives the answer; yes()/no(): the two ways to close it.
      const done = (v) => { ok.removeEventListener('click', yes); dlg.removeEventListener('close', no); if (dlg.open) dlg.close(); resolve(v); };
      const yes = () => done(true);
      const no = () => done(false);
      ok.addEventListener('click', yes);
      dlg.addEventListener('close', no);
      dlg.showModal();
      setTimeout(() => dlg.querySelector('[data-dialog-close]')?.focus(), 30);
    });
  }

  /* ---------------------------------------------- Intro, focus mode */
  /** Opens the About note. When it closes, focus goes back to where the student was, or to the procedure. */
  showAbout() {
    const dlg = document.getElementById('dlg-about');
    if (!dlg) return;
    this.state.flags.introSeen = true;
    this.autosave();
    const opener = document.activeElement && document.activeElement !== document.body && !document.activeElement.closest('#more-menu') ? document.activeElement : $('#btn-more');
    dlg.addEventListener('close', () => {
      const step = $('#guide-body .guide-step-title');
      // True when an element is on screen and can take focus.
      const shown = (el) => el && el !== document.body && el.offsetParent !== null;
      const first = this.introClosedOnce ? [opener, step] : [step, opener];
      this.introClosedOnce = true;
      const target = [...first, $('#guide-toggle'), $('#btn-more')].find(shown);
      if (target) { if (target === step) step.setAttribute('tabindex', '-1'); target.focus(); }
    }, { once: true });
    dlg.showModal();
  }
  /** Clear view: hides the panels so only the bench shows (or brings them back). */
  toggleFocus(force) {
    const lab = document.querySelector('.lab');
    const on = typeof force === 'boolean' ? force : !lab.classList.contains('focus-mode');
    lab.classList.toggle('focus-mode', on);
    lab.classList.remove('focus-guide');   // Clear view starts with the bench alone; Procedure can add the card back
    $('#btn-procedure')?.setAttribute('aria-pressed', String(!on && !!this.guide && !this.guide.hidden));
    const b = document.getElementById('btn-focus');
    if (b) { b.setAttribute('aria-pressed', String(on)); b.title = on ? 'Show the procedure and readings again (H)' : 'Hide the procedure and readings to see the bench (H)'; }
    announcer.polite(on ? 'Clear view: only the bench is shown. Press Procedure to read the procedure on its own, or H to bring everything back.' : 'Panels shown.', { force: true });
    if (this.guide) requestAnimationFrame(() => this.guide.place());
  }

  /** Adds a pencil mark made by the student and announces it. */
  addUserMark(m) {
    this.state.marks.push(m);
    this.bench.drawMarks(this.state.marks);
    announcer.polite('Pencil cross marked.');
    this.autosave();
  }
  /** The eraser only rubs out marks the student made; the printed construction lines stay. */
  eraseAt(p) {
    const R = 3;
    // True when the rubber at p touches this mark.
    const hit = (m) => {
      if (!m.user && m.kind !== 'cross') return false;
      if (m.kind === 'cross') return len(sub(m.p, p)) < R + 2;
      if (m.kind === 'line') return distToSegment(p, m.a, m.b) < R;
      if (m.kind === 'path') return m.pts.some((q, k) => (k ? distToSegment(p, m.pts[k - 1], q) : len(sub(q, p))) < R);
      if (m.kind === 'text') return len(sub(m.p, p)) < R + 2;
      return false;
    };
    const gone = this.state.marks.filter(hit);
    if (!gone.length) return;
    this.drawing?.removed?.push(...gone);
    // rubbing out an outline also rubs out its corner letters
    const owners = new Set(gone.filter((m) => m.role === 'outline').map((m) => m.owner));
    this.state.marks = this.state.marks.filter((m) => !gone.includes(m) && !(m.role === 'outline-label' && owners.has(m.owner)));
    this.bench.drawMarks(this.state.marks);
    this.update();
  }
  /** Rubs out the last pencil mark the student made. */
  undoLastMark() {
    for (let k = this.state.marks.length - 1; k >= 0; k--) {
      const m = this.state.marks[k];
      if (m.user || m.kind === 'cross') {
        this.state.marks.splice(k, 1);
        this.bench.drawMarks(this.state.marks);
        this.autosave();
        announcer.polite('Last pencil mark removed.');
        return;
      }
    }
    toast('There are no pencil marks of yours to undo.', { warn: true });
  }

  /* ---------------------------------------------------- Measurements */
  /** The first surface event of the selected source (or the first source that is on). */
  primaryEvent() {
    if (this.activity.measure) return null; // pin-method experiments are measured from the student's own lines
    const sel = this.selected();
    // The ray from the selected lamp, or the first ray if no lamp is selected.
    const tr = (sel && this.traces.find((t) => t.sourceId === sel.id)) || this.traces[0];
    if (!tr) return null;
    const ev = tr.events[0];
    return ev && ev.kind !== 'absorbed' ? ev : null;
  }
  /** Angle to turn the protractor so its 90° line lies along the normal. */
  protractorRotFor(ev) {
    // local -y of the protractor (its 90° mark) should lie along the normal on the incoming side
    return wrap180(Math.atan2(ev.normal.x, -ev.normal.y) * 180 / Math.PI);
  }
  /* Pin-method experiments describe their own measuring points (for example N, where the ray enters). */
  measurePoints() { return this.activity.measure ? this.activity.measure.points(this).filter(Boolean) : []; }
  protractorRotForAxis(axis) { return wrap180(Math.atan2(axis.x, -axis.y) * 180 / Math.PI); }
  /** The measuring point (such as N) that the protractor centre is sitting on, if any. */
  centredPoint(p) {
    return this.measurePoints().find((m) => m.point && len(sub(p, m.point)) < 1.5) || null;
  }
  /** True when the protractor is centred on a measuring point and lined up with its normal. */
  protractorCentred(p) {
    if (this.activity.measure) {
      const m = this.centredPoint(p);
      return !!m && Math.abs(wrap180(p.rot - this.protractorRotForAxis(m.axis))) < 1.5;
    }
    const ev = this.primaryEvent();
    if (!ev) return false;
    return len(sub(p, ev.point)) < 1 && Math.abs(wrap180(p.rot - this.protractorRotFor(ev))) < 1.5;
  }
  /** Places the protractor exactly on a measuring point, lined up with the normal. */
  centreProtractor(p, id) {
    if (this.activity.measure) {
      const pts = this.measurePoints().filter((m) => m.point);
      const m = pts.find((q) => q.id === id) || pts[0];
      if (!m) { toast(this.activity.measure.noPoint || 'Draw the lines first.', { warn: true }); return; }
      p.x = m.point.x; p.y = m.point.y; p.rot = this.protractorRotForAxis(m.axis);
      this.bench.positionObject(p);
      this.update();
      this.autosave();
      announcer.polite(`Protractor centred on ${m.label}, with its 90 degree mark along the normal.`);
      this.say(`You centred the protractor on ${m.label}. Its 90° mark lies along the normal.`, { quiet: true });
      return;
    }
    const ev = this.primaryEvent();
    if (!ev) { toast('There is no point of incidence yet: aim a ray at a surface.', { warn: true }); return; }
    p.x = ev.point.x; p.y = ev.point.y; p.rot = this.protractorRotFor(ev);
    this.bench.positionObject(p);
    this.update();
    this.autosave();
    announcer.polite('Protractor centred on the point of incidence, with its 90 degree mark on the normal.');
  }
  /** Pencil dot at an angle on the protractor scale, counted from the 90° mark (the normal). */
  markProtractorAngle(p) {
    const a = Number(p.props.markAt) || 0;
    const dir = rotate(rotate({ x: 0, y: -1 }, p.rot), a);
    const at = add(p, mul(dir, 72));
    if (!this.onPaper(at)) { toast('That mark would fall off the paper.', { warn: true }); return; }
    this.state.marks.push({ id: uid('x'), kind: 'cross', user: true, p: at, small: true });
    this.bench.drawMarks(this.state.marks);
    this.autosave();
    const side = a < 0 ? 'left of' : a > 0 ? 'right of' : 'on';
    announcer.polite(`Pencil dot marked at ${Math.abs(a)} degrees ${side} the normal.`);
    this.say(`You marked ${Math.abs(a)}° ${side} the normal with a pencil dot. Now lift the protractor away and rule a line from the dot to the centre point.`, { quiet: true });
  }
  /** Reads the angles from the protractor, the way a student reads a real one. */
  readProtractor(p) {
    if (this.activity.measure) return this.readMeasure(p);
    const ev = this.primaryEvent();
    if (!ev || len(sub(p, ev.point)) > 1.5) {
      announcer.polite('The protractor is not centred on the point of incidence, so it cannot measure the angles yet.', { force: true });
      toast('Centre the protractor on the point of incidence first', { warn: true });
      return;
    }
    const axis = rotate({ x: 0, y: -1 }, p.rot);
    const res = this.state.settings.resolution;
    const a1 = readAngle(angleBetween(mul(ev.incidentDir, -1), axis), res);
    const outAxis = ev.kind === 'reflection' || ev.kind === 'tir' ? axis : mul(axis, -1);
    const a2 = readAngle(angleBetween(ev.outDir, outAxis), res);
    const outName = ev.kind === 'reflection' ? 'reflected' : ev.kind === 'tir' ? 'internally reflected' : 'refracted';
    const msg = `Protractor reading: the incident ray is ${a1}° from the normal mark; the ${outName} ray is ${a2}° from it.`;
    this.measured = { sig: this.readingSig(ev), i: a1, r: a2 };
    announcer.polite(msg, { force: true });
    this.update();
    this.say(`You read the protractor: i = ${a1}°, ${ev.kind === 'reflection' ? 'r' : 'angle out'} = ${a2}°. Press Record to put this reading in your table.`, { quiet: true });
  }
  /** One reading in words, for the notebook and messages. */
  formatReading(r) {
    const M = this.activity.measure;
    if (M) return M.fields.map((f) => `${f.short} = ${r[f.key]}°`).join(', ');
    return r.kind === 'reflection' || !r.surface ? `i = ${r.i}°, r = ${r.r}°` : `(${r.surface}) angle in = ${r.i}°, angle out = ${r.r}°`;
  }
  /** Reads angles for pin-method experiments from the pencil lines drawn at the measuring point. */
  readMeasure(p) {
    const M = this.activity.measure;
    const m = this.centredPoint(p);
    if (!m) {
      const names = this.measurePoints().filter((q) => q.point).map((q) => q.name).join(' or ');
      toast(names ? `Centre the protractor on ${names} first.` : (M.noPoint || 'Draw the lines first.'), { warn: true });
      announcer.polite('The protractor is not centred on a point you can measure from.', { force: true });
      return;
    }
    const got = m.read(this);
    if (got.missing) { toast(got.missing, { warn: true, timeout: 6000 }); announcer.polite(got.missing, { force: true }); return; }
    const res = this.state.settings.resolution;
    const values = {};
    for (const [k, v] of Object.entries(got.values)) values[k] = readAngle(v, res);
    const sig = M.sig(this);
    this.measured = this.measured && this.measured.sig === sig ? { sig, values: { ...this.measured.values, ...values } } : { sig, values };
    const text = Object.entries(values).map(([k, v]) => `${M.fields.find((f) => f.key === k)?.short || k} = ${v}°`).join(', ');
    const left = M.fields.filter((f) => !(f.key in this.measured.values));
    announcer.polite(`Protractor reading at ${m.name}: ${text}.`, { force: true });
    this.update();
    this.say(`You read the protractor at ${m.name}: ${text}.${left.length ? ` Still to measure: ${left.map((f) => f.label.toLowerCase()).join(', ')}.` : ' Press Record to put this reading in your table.'}`, { quiet: true });
  }
  /** Current reading at the instrument's precision, as a student would record it. */
  readingSig(ev) { return ev ? [ev.point.x, ev.point.y, ev.i, ev.out].map((v) => Number(v || 0).toFixed(2)).join('|') : ''; }
  /**
   * The reading the student is allowed to see. With automatic readings off (the default), the angle of
   * reflection only appears once the protractor has been read for the current set-up (Afia's review).
   */
  shownReading() {
    if (this.activity.measure) {
      const M = this.activity.measure;
      if (this.state.settings.autoMeasure) return this.currentReading();
      const v = this.measured?.values;
      if (v && this.measured.sig === M.sig(this) && M.fields.every((f) => f.key in v)) return { ...v, fromProtractor: true };
      return null;
    }
    const cur = this.currentReading();
    if (!cur || this.state.settings.autoMeasure) return cur;
    const ev = this.primaryEvent();
    if (this.measured && this.measured.sig === this.readingSig(ev)) return { ...cur, i: this.measured.i, r: this.measured.r, fromProtractor: true };
    return null;
  }
  /** Record button: uses the protractor reading (or the automatic one); otherwise asks for a typed reading. */
  recordFromBench() {
    if (this.activity.measure) {
      const shown = this.shownReading();
      if (shown) return this.recordReading(shown);
      const hint = this.activity.measure.hint?.(this) || 'Measure the angles with the protractor first.';
      toast(hint, { warn: true, timeout: 8000, actions: this.recordActions() });
      announcer.assertive(hint);
      return null;
    }
    if (!this.currentReading()) return this.recordReading();
    const shown = this.shownReading();
    if (shown) return this.recordReading({ i: shown.i, r: shown.r });
    toast('There is no reading to record yet. Read the protractor first.', { warn: true, timeout: 8000, actions: this.recordActions() });
    announcer.assertive('No measured reading yet. Read the protractor first, or type your reading in Results.');
    return null;
  }
  /** What a student can do when they press Record too early (UX audit, flow 2). */
  recordActions() {
    const p = this.objectsOf('protractor')[0];
    const acts = [];
    if (p && this.protractorCentred(p)) acts.push({ label: 'Read protractor', run: () => { this.readProtractor(p); } });
    else if (p && (this.activity.measure ? this.measurePoints().some((m) => m.point) : this.primaryEvent())) acts.push({ label: 'Place protractor', run: () => { this.centreProtractor(p, this.nextMeasurePoint()?.id); } });
    acts.push({ label: 'Type it in', run: () => { this.openPanel('results'); this.results.showManualForm(); } });
    return acts;
  }
  /** The measuring point that still needs a reading (N before Z in the prism). */
  nextMeasurePoint() {
    if (!this.activity.measure) return null;
    const pts = this.measurePoints().filter((m) => m.point);
    const got = this.measured && this.measured.sig === this.activity.measure.sig(this) ? this.measured.values : {};
    return pts.find((m) => { const v = m.read(this)?.values || {}; return Object.keys(v).some((k) => !(k in got)); }) || pts[0] || null;
  }
  /** The angles that would be recorded now, or null if nothing can be measured yet. */
  currentReading() {
    if (this.activity.measure) {
      const M = this.activity.measure;
      const all = {};
      for (const m of this.measurePoints()) { const got = m.point ? m.read(this) : null; if (got?.values) Object.assign(all, got.values); }
      if (!M.fields.every((f) => Number.isFinite(all[f.key]))) return null;
      const s = this.state.settings;
      const out = { kind: 'pins' };
      for (const f of M.fields) out[f.key] = readAngle(all[f.key], s.resolution);
      return out;
    }
    const ev = this.primaryEvent();
    if (!ev) return null;
    const s = this.state.settings;
    return {
      i: readAngle(ev.i, s.resolution, s.realistic),
      r: readAngle(ev.out, s.resolution, s.realistic),
      kind: ev.kind,
      surface: ev.kind === 'reflection' ? 'Mirror' : ev.kind === 'tir' ? 'Inside block (TIR)' : ev.kind === 'refraction-in' ? 'Air → block' : 'Block → air',
      exact: { i: ev.i, r: ev.out },
    };
  }
  /** Checks whether a pin stands on a ray, and on which part of the ray. */
  pinOnRay(pin) {
    for (const tr of this.traces) {
      for (let k = 0; k < tr.segments.length; k++) {
        const s = tr.segments[k];
        if (distToSegment(pin, s.a, s.b) <= PIN_TOLERANCE_MM) {
          if (k === 0) return 'incident';
          const ev = tr.events[k - 1];
          return ev?.kind === 'reflection' ? 'reflected' : ev?.kind === 'refraction-in' ? 'refracted' : 'emergent';
        }
      }
    }
    return null;
  }

  /* ---------------------------------------------------------- Update */
  update({ full = false } = {}) {
    if (full) {
      this.bench.syncObjects(this.state.objects);
      this.bench.drawMarks(this.state.marks);
      this.storage?.renderShelf();
      this.results?.render();
    }
    // Trace every source that is switched on
    const surfaces = this.state.objects.flatMap((o) => (this.def(o.type).surfaces ? this.def(o.type).surfaces(o) : []));
    this.traces = this.sources().map((o) => {
      const em = this.def(o.type).emitter(o);
      if (!em) return null;
      const t = traceRay(em.origin, em.dir, surfaces, BENCH_BOUNDS);
      return { ...t, sourceId: o.id, colour: em.colour, width: em.width };
    }).filter(Boolean);
    this.bench.drawRays(this.traces, { distinguish: this.state.settings.rayStyles });

    // Pins change their ring when they sit on a ray
    for (const p of this.objectsOf('pin')) this.bench.refreshObject(p);

    const ev = this.primaryEvent();
    const s = this.state.settings;
    if (ev) {
      const reading = this.currentReading();
      const outLabel = ev.kind === 'reflection' ? 'reflected ray' : ev.kind === 'tir' ? 'reflected ray (TIR)' : 'refracted ray';
      this.bench.drawMeasure({
        point: ev.point, normal: ev.normal, inDir: ev.incidentDir,
        outDir: ev.outDir,
        outNormal: ev.kind.startsWith('refraction') ? mul(ev.normal, -1) : ev.normal,
        showValues: true, hideOut: !this.shownReading(),
        iText: `i = ${(this.shownReading() || reading).i}°`, rText: this.shownReading() ? `r = ${this.shownReading().r}°` : 'r = ?', outLabel,
      });
    } else {
      this.bench.drawMeasure(null);
    }
    this.hud.render(ev);
    if (this.sight?.isOpen) this.sight.render();
    if (this.guide) this.guide.render();
    if (full) this.inspector.render();
    else this.inspector.refreshValues();
    this.announceReadingChange(ev);
    this.autosave();
  }
  /** Tells screen reader users when the measured angles change. */
  announceReadingChange(ev) {
    const r = ev ? this.shownReading() : null;
    const text = r ? (r.kind === 'reflection' ? `Incidence ${r.i} degrees, reflection ${r.r} degrees` : `Angle in ${r.i} degrees, angle out ${r.r} degrees`)
      : ev ? 'The ray meets a surface. Read the protractor to measure the angles.' : 'No ray is reaching a surface.';
    if (text !== this.lastAnnounced) {
      this.lastAnnounced = text;
      clearTimeout(this.announceTimer);
      this.announceTimer = setTimeout(() => announcer.polite(text), 700);
    }
  }

  /** Selects a piece of apparatus: highlights it, fills the Inspector and announces it. */
  select(id, { fromFocus = false } = {}) {
    if (this.selectedId === id) return;
    const prev = this.selectedId;
    this.selectedId = id;
    if (prev && this.find(prev)) this.bench.refreshObject(this.find(prev));
    if (id && this.find(id)) this.bench.refreshObject(this.find(id));
    this.bench.drawSelection();
    this.inspector.render();
    this.update();
    if (!fromFocus && id) this.bench.focusObject(id);
  }
  focusInspector() { this.inspector.focusFirst(); }

  /* ----------------------------------------------------------- Readings */
  recordReading(manual) {
    if (this.activity.measure) {
      const F = this.activity.measure.fields;
      const row = { id: uid('r'), kind: 'pins', t: Date.now() };
      // a typed reading arrives as { i, r } from the form: map it onto this experiment's fields
      if (manual && !(F[1].key in manual) && 'r' in manual) manual = { [F[0].key]: manual.i, [F[1].key]: manual.r };
      for (const f of F) row[f.key] = Number(manual[f.key]);
      this.state.readings.push(row);
      this.results.render();
      this.update();
      const msg = `Reading ${this.state.readings.length} recorded: ${F.map((f) => `${f.short} = ${row[f.key]}°`).join(', ')}`;
      announcer.polite(msg, { force: true });
      toast(msg, { action: () => { this.state.readings = this.state.readings.filter((x) => x.id !== row.id); this.results.render(); this.update(); } });
      this.say('Reading recorded. For the next angle, choose "Start a new trace" on the procedure card, or rub out your lines and pull out the pins.', { quiet: true });
      return row;
    }
    const auto = this.currentReading();
    if (!auto) {
      toast('No reading yet: the ray must strike a surface.', { warn: true });
      announcer.assertive('No reading to record. Aim a ray at the mirror first.');
      return null;
    }
    const row = { id: uid('r'), i: manual ? manual.i : auto.i, r: manual ? manual.r : auto.r, kind: auto.kind, surface: auto.surface, t: Date.now() };
    this.state.readings.push(row);
    this.results.render();
    this.update();
    const msg = `Reading ${this.state.readings.length} recorded: i = ${row.i}°, ${row.kind === 'reflection' ? 'r' : 'out'} = ${row.r}°`;
    announcer.polite(msg, { force: true });
    toast(msg, { action: () => { this.state.readings = this.state.readings.filter((x) => x.id !== row.id); this.results.render(); this.update(); } });
    return row;
  }

  /* ------------------------------------------------------------ Reset */
  reset() {
    this.history = JSON.parse(JSON.stringify(this.state));
    const fresh = this.freshState();
    fresh.settings = this.state.settings;
    fresh.readings = this.state.readings; // results are kept; the bench is reset
    this.replaceState(fresh, { keepNotebook: true });
    this.bench.recentre();
    toast('Bench reset to the starting setup. Readings and notes kept.', { action: () => this.undoReset(), timeout: 8000 });
    announcer.polite('Bench reset. Press Undo to restore it.', { force: true });
  }
  /** Brings back the bench as it was before Reset. */
  undoReset() {
    if (!this.history) return;
    this.replaceState(this.history);
    this.history = null;
    announcer.polite('Bench restored.', { force: true });
  }

  /* ---------------------------------------------------- Panels and dock */
  openStorage() {
    document.querySelector('.lab')?.classList.add('cabinet-open');
    this.closePanel();
    const st = document.getElementById('storage');
    st.classList.add('open');
    $('#dock-storage').setAttribute('aria-expanded', 'true');
    setTimeout(() => $('#storage-q').focus(), 60);
  }
  /** Closes the apparatus cabinet, and puts focus back on its button if asked. */
  closeStorage({ returnFocus = true } = {}) {
    document.querySelector('.lab')?.classList.remove('cabinet-open');
    const st = document.getElementById('storage');
    if (!st.classList.contains('open')) return;
    st.classList.remove('open');
    $('#dock-storage').setAttribute('aria-expanded', 'false');
    if (returnFocus) $('#dock-storage').focus();
  }
  /** Opens a side panel (Notebook, Results, Nova or Settings) and closes any other. */
  openPanel(name) {
    this.closeStorage({ returnFocus: false });
    const panel = document.getElementById('side-panel');
    $$('#side-panel > section').forEach((s) => { s.hidden = s.id !== `panel-${name}`; });
    panel.classList.add('open');
    this.openPanelName = name;
    $$('.dock [data-panel]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.panel === name ? 'true' : 'false'));
    if (name === 'results') { this.state.flags.graphViewed = true; this.results.render(); this.guide?.render(); this.autosave(); }
    if (name === 'nova') this.nova.onOpen();
    setTimeout(() => {
      const first = $(`#panel-${name} .panel-body textarea, #panel-${name} input, #panel-${name} button:not([data-close])`);
      (first || panel).focus();
    }, 60);
  }
  /** Closes the side panel and puts focus back on the button that opened it. */
  closePanel() {
    const panel = document.getElementById('side-panel');
    if (!panel.classList.contains('open')) return;
    panel.classList.remove('open');
    const btn = $(`.dock [data-panel="${this.openPanelName}"]`);
    $$('.dock [data-panel]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
    this.openPanelName = null;
    btn?.focus();
  }

  /** Connects all the buttons around the bench (dock, top bar, tools, More menu) to what they do. */
  bindChrome() {
    $('#dock-storage').addEventListener('click', () => (document.getElementById('storage').classList.contains('open') ? this.closeStorage() : this.openStorage()));
    $$('.dock [data-panel]').forEach((b) => b.addEventListener('click', () => (this.openPanelName === b.dataset.panel ? this.closePanel() : this.openPanel(b.dataset.panel))));
    $$('[data-close="storage"]').forEach((b) => b.addEventListener('click', () => this.closeStorage()));
    $$('[data-close="panel"]').forEach((b) => b.addEventListener('click', () => this.closePanel()));
    $('#btn-record').addEventListener('click', () => this.recordFromBench());
    $('#tool-undo-all')?.addEventListener('click', () => this.undo());
    $('#tool-redo')?.addEventListener('click', () => this.redo());
    this.bindMoreMenu();
    $('#btn-about')?.addEventListener('click', () => this.showAbout());
    $('#btn-focus')?.addEventListener('click', () => this.toggleFocus());
    $('#btn-timer')?.addEventListener('click', () => { this.openPanel('settings'); this.settings.showTimer(); });
    $('#btn-procedure')?.addEventListener('click', () => {
      if (!this.guide) return;
      const lab = document.querySelector('.lab');
      if (lab.classList.contains('focus-mode')) {
        // In Clear view, Procedure shows or hides the procedure card by itself, with nothing else
        const show = !lab.classList.contains('focus-guide');
        lab.classList.toggle('focus-guide', show);
        if (show && this.guide.hidden) this.guide.setHidden(false, { quiet: true });
        $('#btn-procedure').setAttribute('aria-pressed', String(show));
        announcer.polite(show ? 'Procedure shown on its own.' : 'Procedure hidden.', { force: true });
        if (show) { this.guide.place(); $('#guide-toggle')?.focus(); }
        return;
      }
      this.guide.setHidden(!this.guide.hidden);
    });
    $('#view-slide')?.addEventListener('click', () => this.bench.toggleSlide()); 
    $('#zoom-in').addEventListener('click', () => this.bench.zoomBy(1.25));
    $('#zoom-out').addEventListener('click', () => this.bench.zoomBy(0.8));
    $('#zoom-fit').addEventListener('click', () => this.bench.recentre());
    $('#view-mode')?.addEventListener('click', () => this.bench.toggleMode());
    $('#btn-sight')?.addEventListener('click', () => (this.sight.isOpen ? this.sight.close() : this.openSight()));
    $('#view-top')?.addEventListener('click', () => this.bench.topView());
    $$('#tools [data-tool]').forEach((b) => b.addEventListener('click', () => this.setTool(b.dataset.tool)));
    $('#btn-describe').addEventListener('click', () => describeSetup(this));
    $('#btn-save').addEventListener('click', () => this.saver.open());
    $('#btn-reset').addEventListener('click', async () => {
      if (await this.confirm('Reset the experiment?', 'The bench returns to its starting setup. Your readings and notebook are kept. You can undo straight after.', 'Reset')) this.reset();
    });
    $$('[data-dialog-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

    // Escape closes the open drawer and returns focus to the control that opened it (AC-KB-06)
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (this.sight?.isOpen) { this.sight.close(); e.preventDefault(); return; }
      if (!document.getElementById('more-menu')?.hidden) return; // the More menu closes itself
      if (this.tool !== 'move' && !document.getElementById('storage').classList.contains('open') && !document.getElementById('side-panel').classList.contains('open')) { this.setTool('move'); e.preventDefault(); return; }
      if (document.getElementById('storage').classList.contains('open')) { this.closeStorage(); e.preventDefault(); }
      else if (document.getElementById('side-panel').classList.contains('open')) { this.closePanel(); e.preventDefault(); }
    });
    // Single-key shortcuts, only when the bench has focus and shortcuts are on (AC-KB-10)
    // Shortcuts work anywhere in the lab except while typing (Afia's review: they only worked with the bench focused).
    document.addEventListener('keydown', (e) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.target.closest('input, textarea, select, [contenteditable]')) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.shiftKey ? this.redo() : this.undo(); e.preventDefault(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { this.redo(); e.preventDefault(); return; }
      if (!this.state.settings.shortcuts || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest('.side-panel, .storage')) return;
      if (e.key.startsWith('Arrow') && !e.target.closest('[data-obj], .inspector, button')) {
        const step = e.shiftKey ? 60 : 20;
        const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
        this.bench.panBy(d[0], d[1]);
        e.preventDefault();
        return;
      }
      if (e.target.closest('.inspector')) return;
      if (k === 'r' && !e.target.closest('[data-obj]')) { this.recordFromBench(); e.preventDefault(); }
      else if (k === 'a') { this.openStorage(); e.preventDefault(); }
      else if (k === '+' || k === '=') { this.bench.zoomBy(1.25); e.preventDefault(); }
      else if (k === '-') { this.bench.zoomBy(0.8); e.preventDefault(); }
      else if (k === '0') { this.bench.recentre(); e.preventDefault(); }
      else if (k === 'v') { this.bench.toggleMode(); e.preventDefault(); }
      else if (k === 'p') { this.setTool(this.tool === 'pencil' ? 'move' : 'pencil'); e.preventDefault(); }
      else if (k === 'l') { this.setTool(this.tool === 'line' ? 'move' : 'line'); e.preventDefault(); }
      else if (k === 'e') { this.setTool(this.tool === 'eraser' ? 'move' : 'eraser'); e.preventDefault(); }
      else if (k === 'i' && $('[data-tool="pin"]')) { this.setTool(this.tool === 'pin' ? 'move' : 'pin'); e.preventDefault(); }
      else if (k === 'g' && $('#btn-sight')) { if (this.sight.isOpen) this.sight.close(); else this.openSight(); e.preventDefault(); }
      else if (k === 'h') { this.toggleFocus(); e.preventDefault(); }
      else if (k === 'm') { const p = this.objectsOf('protractor')[0]; if (p) this.readProtractor(p); e.preventDefault(); }
    });
    window.addEventListener('beforeunload', () => this.saveLocal());
  }

  /** "More" menu in the top bar: About, Describe setup, Timer and Reset (UX audit 6.1). */
  bindMoreMenu() {
    const btn = $('#btn-more'), menu = $('#more-menu');
    if (!btn || !menu) return;
    // items(): the menu buttons; close()/open(): hide or show the More menu and move focus.
    const items = () => $$('#more-menu button');
    const close = (focusBtn = true) => { if (menu.hidden) return; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus(); };
    const open = () => { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); items()[0]?.focus(); };
    btn.addEventListener('click', () => (menu.hidden ? open() : close()));
    // Safari does not give a button focus when it is clicked: pressing the mouse only takes focus away
    // from the menu. That used to close the menu before the click could land, so no item worked in Safari.
    // Keeping focus where it is while the mouse is pressed lets the click reach the item in every browser.
    btn.parentElement.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    menu.addEventListener('click', (e) => { if (e.target.closest('button')) close(false); });
    menu.addEventListener('keydown', (e) => {
      const list = items(), k = list.indexOf(document.activeElement);
      if (e.key === 'Escape') { close(); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'ArrowDown') { list[(k + 1) % list.length].focus(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { list[(k - 1 + list.length) % list.length].focus(); e.preventDefault(); }
      else if (e.key === 'Home') { list[0].focus(); e.preventDefault(); }
      else if (e.key === 'End') { list[list.length - 1].focus(); e.preventDefault(); }
    });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.more-wrap')) close(false); });
    // Close when keyboard focus leaves the menu (for example with Tab). The check waits a moment so it
    // sees where focus really went, and a click on its way to a menu item is never cut off.
    menu.addEventListener('focusout', () => {
      setTimeout(() => { if (!document.activeElement || !document.activeElement.closest('.more-wrap')) close(false); }, 0);
    });
  }

  onCameraChange() { this.autosave?.(); }

  /** Open saved work if the URL asks for it (?run= for an account, ?local= for this browser). */
  async loadRequestedRun() {
    try {
      let saved = null;
      if (this.cfg.localId) {
        const runs = store.get('vpl.runs', []);
        saved = runs.find((r) => r.id === this.cfg.localId)?.state || null;
        if (!saved) toast('That saved experiment was not found in this browser.', { warn: true });
      } else if (this.cfg.runId) {
        const { api } = await import('./util.js');
        const data = await api(`api/runs.php?id=${this.cfg.runId}`);
        saved = data.run.state;
      }
      if (saved && saved.key === this.key) {
        // remember which copy was opened, so Save can update it
        saved.savedAs = this.cfg.localId ? { where: 'local', id: this.cfg.localId, title: store.get('vpl.runs', []).find((r) => r.id === this.cfg.localId)?.title || 'Saved experiment' }
          : { where: 'server', id: this.cfg.runId, title: saved.savedAs?.title || 'Saved experiment' };
        this.replaceState(saved);
        toast('Saved experiment opened');
        // Remove the query so a refresh keeps the autosave instead of reloading the old copy
        history.replaceState(null, '', location.pathname + location.search.replace(/[?&](run|local)=[^&]*/g, '').replace(/^&/, '?'));
      }
    } catch (err) {
      toast(err.message, { warn: true });
    }
  }
}

// Boot
try {
  window.vplLab = new Lab(config);
} catch (err) {
  console.error(err);
  const hud = document.getElementById('hud');
  if (hud) hud.innerHTML = '<p class="hud-msg">The laboratory could not start. Please reload the page.</p>';
}
