/**
 * Two views of the same bench: the realistic 3D view (default) and the flat top view.
 *
 * The lab controller talks to this object exactly as it would to one bench. Drawing calls go to both
 * views so switching is instant. The top view also stays in the page (invisible in 3D mode) because
 * it holds the keyboard focus targets for every piece of apparatus (AC-KB-03).
 */
import { Bench } from './bench.js';
import { toast } from './util.js';

const PREF = 'vpl.view';
const FORWARD = ['syncObjects', 'refreshObject', 'positionObject', 'drawMarks', 'drawRays', 'drawMeasure', 'drawGuide', 'drawSelection', 'setLifted', 'setLights'];

export class BenchViews {
  /** Switches between the 3D bench and the flat top view. */
  constructor(svg, host, lab) {
    this.lab = lab;
    this.host = host;
    this.b2 = new Bench(svg, lab);
    this.b3 = null;
    this.mode = '2d';
    this.calls = new Map(); // last arguments of each drawing call, replayed when the 3D view arrives
    for (const name of FORWARD) {
      this[name] = (...args) => {
        this.calls.set(name, args);
        this.b2[name](...args);
        if (this.b3) this.b3[name](...args);
      };
    }
    let pref = '3d';
    try { pref = localStorage.getItem(PREF) || '3d'; } catch { /* storage blocked */ }
    if (pref === '3d') this.load3D(); else this.setMode('2d', { quiet: true });
  }

  /** Loads the 3D code only when it is needed (keeps the page fast). */
  async load3D() {
    try {
      const mod = await import('./bench3d.js');
      if (!mod.webglAvailable()) throw new Error('WebGL 2 is not available');
      if (!this.b3) {
        this.b3 = new mod.Bench3D(this.host, this.lab);
        // bring the 3D view up to date with everything already drawn
        this.b3.syncObjects(this.lab.state.objects);
        for (const [name, args] of this.calls) if (name !== 'syncObjects' && name !== 'refreshObject' && name !== 'positionObject') this.b3[name](...args);
        this.lab.storage?.renderShelf();
      }
      this.setMode('3d', { quiet: true });
    } catch (err) {
      console.warn('3D view unavailable:', err.message);
      this.setMode('2d', { quiet: true });
      toast('The 3D view needs WebGL, which this browser does not support. Showing the top view.', { warn: true });
    }
  }

  /** Shows the 3D or flat view and updates the view buttons. */
  setMode(mode, { quiet = false } = {}) {
    if (mode === '3d' && !this.b3) { this.load3D(); return; }
    this.mode = mode;
    const is3d = mode === '3d';
    this.host.classList.toggle('is-3d', is3d);
    this.b3?.setActive(is3d);
    this.b2.applyCamera();
    try { localStorage.setItem(PREF, mode); } catch { /* storage blocked */ }
    const btn = document.getElementById('view-mode');
    if (btn) {
      btn.setAttribute('aria-pressed', String(is3d));
      const spans = btn.querySelectorAll('span');
      spans[0].textContent = is3d ? '3D' : '2D';
      if (spans[1]) spans[1].textContent = is3d ? ' view, switch to the flat top view' : ' view, switch to the 3D view';
      btn.title = is3d ? '3D view. Press to switch to the flat top view (V)' : 'Top view (2D). Press to switch to the 3D view (V)';
      btn.removeAttribute('aria-label');
    }
    const top = document.getElementById('view-top');
    if (top) top.hidden = !is3d;
    const slide = document.getElementById('view-slide');
    if (slide) slide.hidden = !is3d; // in 2D, dragging already slides the view (UX audit B8)
    const tip = document.getElementById('view-tip');
    if (tip) tip.textContent = is3d ? 'Drag empty space to turn the view. Right-drag or two fingers to slide it. Drag apparatus to move it.' : 'Drag empty space to slide the view. Drag apparatus to move it.';
    if (!quiet) toast(is3d ? '3D view' : 'Top view (2D)');
  }
  toggleMode() { this.setMode(this.mode === '3d' ? '2d' : '3d'); }
  topView() { if (this.b3 && this.mode === '3d') this.b3.topView(); }

  get active() { return this.mode === '3d' && this.b3 ? this.b3 : this.b2; }
  get view() { return this.b2.view; }
  setView(v) { this.b2.setView(v); }
  recentre() { this.b2.recentre(); if (this.b3) this.b3.recentre(); }
  zoomBy(f, pt) { this.active.zoomBy(f, pt); }
  focusObject(id) { this.b2.focusObject(id); }
  panBy(dx, dy) { this.active.panBy(dx, dy); }
  /** Redraws both views after the theme changes. */
  refreshTheme() {
    this.b3?.refreshTheme();
    const id = this.lab.selectedId;
    if (id) { this.lab.select(null); this.lab.select(id); }
  }
  /** Moves the name tags to follow their apparatus. */
  refreshTags() {
    for (const o of this.lab.state.objects) this.b2.positionObject(o);
    this.b3?.refreshTags();
  }
  /** Tilts the 3D board up (slide view) or lays it flat. */
  toggleSlide() {
    this.slide = !this.slide;
    this.b3?.setSlide(this.slide);
    const b = document.getElementById('view-slide');
    if (b) b.setAttribute('aria-pressed', String(this.slide));
    toast(this.slide ? 'Drag to slide the view. Right-drag turns it.' : 'Drag to turn the view. Right-drag slides it.');
  }
  thumbnail(type, props) { return this.b3 ? this.b3.thumbnail(type, props) : null; }
}
