/**
 * "Look through the glass": the eye-level view used in the pin method (WASSCE practical).
 *
 * The student crouches so their eye is level with the paper and looks through the glass block or prism
 * at pins P1 and P2. They move their head until the image of P2 hides the image of P1, then stick P3 and
 * P4 so that each hides the images (and P3). Where each pin appears is computed with Snell's law
 * (sims/sighting.js), so the images really shift sideways like they do through real glass, and the
 * part of a pin above the glass is seen directly ("broken pin").
 */
import { imageThrough, blocked } from '../sims/sighting.js';
import { add, sub, mul, len, norm, dirFromAngle, angleOf, wrap180, DEG } from '../sims/vec.js';
import { $, announcer, clamp, esc, toast } from './util.js';

const EYE_R = 300;      // mm from the centre of the glass to the eye
const EYE_H = 12;       // mm: eye just above the paper
const GLASS_H = 18;     // mm: height of the block or prism
const PIN_TOP = 28;     // mm of pin above the paper
const ALIGN = 0.15;     // degrees: "in line" for the hints (about what a careful eye can tell)

export class Sight {
  /** Sight view: looking along the paper through the glass to line up pins, as in the real pin method. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.isOpen = false;
    this.close = this.close.bind(this);
    this.frame = 0;
    if (!root) return;
    this.canvas = $('#sight-canvas', root);
    this.status = $('#sight-status', root);
    this.ctl = $('#sight-controls', root);
    $('[data-sight="close"]', root).addEventListener('click', () => this.close());
    this.canvas.addEventListener('keydown', (e) => this.onKey(e));
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onMove(e));
    this.canvas.addEventListener('pointerup', () => { this.drag = null; });
    this.canvas.addEventListener('pointercancel', () => { this.drag = null; });
    new ResizeObserver(() => this.isOpen && this.render()).observe(this.canvas);
  }

  /* ------------------------------------------------------------ Opening */
  open(glass) {
    this.glass = glass;
    this.holding = null;
    this.close_ = false;
    this.zoom = this.zoom || 'normal';
    const side = this.lab.activity.sightSide?.(this.lab, glass);
    if (typeof side === 'number') this.eye0 = side;
    else {
      // look from the side opposite the pins that are already in
      const pins = this.lab.objectsOf('pin');
      const avg = pins.reduce((a, p) => add(a, norm(sub(p, glass))), { x: 0, y: 0 });
      this.eye0 = pins.length ? angleOf(mul(avg, -1)) : 90;
    }
    if (this.eyeAngle === undefined || this.glassId !== glass.id) this.eyeAngle = this.eye0;
    this.glassId = glass.id;
    this.isOpen = true;
    this.root.hidden = false;
    document.querySelector('.lab')?.classList.add('sighting');
    this.renderControls();
    this.render();
    this.canvas.focus();
    this.lab.say(`You bent down so your eye is level with the paper and looked through the ${glass.type === 'prism' ? 'prism' : 'block'}. Move your head until the images of the pins line up.`, { quiet: true });
    announcer.polite('Looking through the glass at eye level. Use the left and right arrow keys to move your head.');
  }
  /** Closes the sight view and goes back to the bench. */
  close() {
    if (!this.isOpen) return;
    if (this.holding) this.pushIn({ quiet: true });
    this.isOpen = false;
    this.root.hidden = true;
    document.querySelector('.lab')?.classList.remove('sighting');
    this.lab.update();
    announcer.polite('Stood up from the bench.');
  }

  /* ----------------------------------------------------------- Geometry */
  eye() { const d = dirFromAngle(this.eyeAngle); return { x: this.glass.x + d.x * EYE_R, y: this.glass.y + d.y * EYE_R }; }
  viewAngle() { return angleOf(sub(this.glass, this.eye())); }
  /** The faces of the glass, used to bend the lines of sight. */
  surfaces() {
    const g = this.glass, def = this.lab.def(g.type);
    return def.surfaces ? def.surfaces(g) : [];
  }
  halfFov() { return this.zoom === 'close' ? 3.5 : 11; }
  /** Distance from the eye along the line of sight to the glass. */
  glassDistance() {
    const e = this.eye(), u = norm(sub(this.glass, e));
    let best = len(sub(this.glass, e));
    for (const s of this.surfaces()) {
      const ab = sub(s.b, s.a), den = u.x * ab.y - u.y * ab.x;
      if (Math.abs(den) < 1e-9) continue;
      const w = sub(s.a, e);
      const t = (w.x * ab.y - w.y * ab.x) / den, q = (w.x * u.y - w.y * u.x) / den;
      if (t > 0 && q >= 0 && q <= 1) best = Math.min(best, t);
    }
    return best;
  }
  /** Where each pin appears: lower part (through glass) and upper part (seen directly). */
  views() {
    const e = this.eye(), S = this.surfaces();
    // search for images only across the angle the glass covers
    const bs = S.map((s) => wrap180(angleOf(sub(s.a, e)) - this.viewAngle()));
    const centre = this.viewAngle() + (Math.max(...bs) + Math.min(...bs)) / 2;
    const span = (Math.max(...bs) - Math.min(...bs)) / 2 + 1;
    return this.lab.objectsOf('pin').map((p) => {
      const direct = { bearing: angleOf(sub(p, e)), dist: len(sub(p, e)) };
      const behind = blocked(e, p, S);
      const img = len(sub(p, e)) > this.glassDistance() - 2 ? imageThrough(e, p, S, centre, span, 0.1) : null;
      return { pin: p, label: p.props.label || '', direct, behind, img };
    });
  }

  /* -------------------------------------------------------- Pin in hand */
  /** Take a new pin and hold it upright on the near side of the glass, on your line of sight. */
  takePin() {
    if (this.holding) return;
    if (this.lab.countOf('pin') >= this.lab.def('pin').max) { toast('All four pins are in use.', { warn: true }); return; }
    const e = this.eye(), u = norm(sub(this.glass, e));
    const near = this.lab.objectsOf('pin').filter((p) => !blocked(e, p, this.surfaces()) && len(sub(p, e)) < this.glassDistance());
    const gap = near.length ? 105 : 45; // P3 about 4.5 cm from the glass, P4 6 cm further out
    const depth = Math.max(40, this.glassDistance() - gap);
    const pos = add(e, mul(u, depth));
    if (!this.lab.onPaper(pos)) { toast('There is no paper there. Move your head so you look across the paper.', { warn: true }); return; }
    const o = this.lab.stickPin(pos, { quiet: true });
    if (!o) return;
    this.holding = { id: o.id, depth, lat: 0, angle: this.viewAngle() };
    this.lab.select(null);
    this.renderControls();
    this.render();
    announcer.polite(`Holding pin ${o.props.label}. Move it left or right until it hides the images, then push it in.`);
  }
  /** Moves the pin being held along the paper by dmm millimetres. */
  movePin(dmm) {
    const h = this.holding;
    const o = h && this.lab.find(h.id);
    if (!o) return;
    h.lat = clamp(h.lat + dmm, -60, 60);
    const e = this.eye(), u = dirFromAngle(h.angle), perp = { x: -u.y, y: u.x };
    const pos = add(add(e, mul(u, h.depth)), mul(perp, h.lat));
    if (!this.lab.onPaper(pos)) return;
    o.x = pos.x; o.y = pos.y;
    this.lab.bench.positionObject(o);
    this.lab.update();
  }
  /** Pushes the held pin into the paper so it stays there. */
  pushIn({ quiet = false } = {}) {
    const o = this.holding && this.lab.find(this.holding.id);
    this.holding = null;
    this.renderControls();
    this.render();
    if (o && !quiet) {
      this.lab.say(`You pushed pin ${o.props.label} upright into the paper.`, { quiet: true });
      announcer.polite(`Pin ${o.props.label} pushed in.`);
    }
    this.lab.autosave();
  }
  /** Moves the student's head (viewing angle) left or right. */
  moveHead(d) {
    this.eyeAngle = wrap180(this.eyeAngle + d);
    if (this.holding) { // the pin stays where it is on the paper; keep holding it on the new line of sight
      const o = this.lab.find(this.holding.id);
      const e = this.eye();
      this.holding.angle = this.viewAngle();
      if (o) { this.holding.depth = len(sub(o, e)); const u = dirFromAngle(this.holding.angle); this.holding.lat = (o.x - e.x) * -u.y + (o.y - e.y) * u.x; }
    }
    const sl = $('#sight-head', this.root);
    if (sl) { sl.value = String(this.headValue()); sl.setAttribute('aria-valuetext', this.headText()); }
    this.render();
  }

  headValue() { return Math.round(-wrap180(this.eyeAngle - this.eye0) * 10) / 10; }
  headText() { const v = this.headValue(); return v === 0 ? 'Head straight in front' : `Head ${Math.abs(v)} degrees to the ${v > 0 ? 'right' : 'left'}`; }
  /** Smaller steps while looking closely, so the images can be lined up exactly. */
  headStep() { return this.zoom === 'close' ? 0.05 : 0.5; }

  /* ------------------------------------------------------------- Input */
  onKey(e) {
    const big = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const s = e.key === 'ArrowLeft' ? -1 : 1;
      if (this.holding) this.movePin(s * (this.zoom === 'close' ? 0.05 : 0.2) * big); else this.moveHead(-s * this.headStep() * big);
      e.preventDefault(); e.stopPropagation();
    } else if (e.key === 'Enter' && this.holding) { this.pushIn(); e.preventDefault(); }
    else if (e.key === 'Escape') { this.close(); e.preventDefault(); e.stopPropagation(); }
  }
  /** Pointer pressed on the sight view: start dragging the head. */
  onDown(e) {
    this.drag = { x: e.clientX };
    this.canvas.setPointerCapture?.(e.pointerId);
    this.canvas.focus();
  }
  /** Pointer moving on the sight view: move the head with the drag. */
  onMove(e) {
    if (!this.drag) return;
    const dx = e.clientX - this.drag.x;
    if (Math.abs(dx) < 1) return;
    this.drag.x = e.clientX;
    const W = this.canvas.clientWidth;
    const f = (W / 2) / Math.tan(this.halfFov() * DEG);
    if (this.holding) {
      const o = this.lab.find(this.holding.id);
      const D = o ? len(sub(o, this.eye())) : 200;
      this.movePin(dx / f * D);
    } else this.moveHead(-dx / f / DEG * 0.35);
  }

  /** Draws the buttons and sliders under the sight view. */
  renderControls() {
    const h = this.holding && this.lab.find(this.holding.id);
    this.ctl.innerHTML = `
      <div class="sight-group">
        <label for="sight-head">Move your head</label>
        <div class="ctl-row">
          <button class="lbtn lbtn-icon" type="button" data-head="-1" aria-label="Move your head left">◀</button>
          <input type="range" id="sight-head" min="-70" max="70" step="0.1" value="${this.headValue()}" aria-valuetext="${this.headText()}">
          <button class="lbtn lbtn-icon" type="button" data-head="1" aria-label="Move your head right">▶</button>
        </div>
      </div>
      <div class="sight-group">
        ${h ? `<span class="ctl-label">Pin ${esc(h.props.label)} in your hand</span>
          <div class="ctl-row">
            <button class="lbtn" type="button" data-pin="-1" aria-label="Move pin left">◀ Left</button>
            <button class="lbtn" type="button" data-pin="1" aria-label="Move pin right">Right ▶</button>
            <button class="lbtn lbtn-primary" type="button" data-act="push">Push it in</button>
          </div>`
        : `<span class="ctl-label">Pins</span>
          <div class="ctl-row">
            <button class="lbtn lbtn-primary" type="button" data-act="take" ${this.lab.countOf('pin') >= this.lab.def('pin').max ? 'disabled' : ''}>Stick a pin on this side</button>
          </div>`}
      </div>
      <div class="sight-group">
        <span class="ctl-label">View</span>
        <div class="ctl-row">
          <button class="lbtn" type="button" data-act="zoom" aria-pressed="${this.zoom === 'close'}">${this.zoom === 'close' ? 'Normal view' : 'Look closely'}</button>
          <button class="lbtn" type="button" data-act="done">Stand up</button>
        </div>
      </div>`;
    const sl = $('#sight-head', this.ctl);
    // The slider runs left to right like your head: right on the slider = head to the right (UX audit B2)
    sl.addEventListener('input', () => { this.eyeAngle = wrap180(this.eye0 - Number(sl.value)); this.moveHead(0); });
    this.ctl.querySelectorAll('[data-head]').forEach((b) => b.addEventListener('click', () => this.moveHead(-Number(b.dataset.head) * this.headStep())));
    this.ctl.querySelectorAll('[data-pin]').forEach((b) => b.addEventListener('click', () => this.movePin(Number(b.dataset.pin) * (this.zoom === 'close' ? 0.05 : 0.2))));
    $('[data-act="push"]', this.ctl)?.addEventListener('click', () => { this.pushIn(); this.canvas.focus(); });
    $('[data-act="take"]', this.ctl)?.addEventListener('click', () => { this.takePin(); this.canvas.focus(); });
    $('[data-act="zoom"]', this.ctl).addEventListener('click', () => { this.zoom = this.zoom === 'close' ? 'normal' : 'close'; this.renderControls(); this.render(); });
    $('[data-act="done"]', this.ctl).addEventListener('click', () => this.close());
  }

  /* ------------------------------------------------------------ Drawing */
  render() {
    if (!this.isOpen) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.draw());
  }
  /** Draws what the eye sees: pins, their images through the glass, and the glass edges. */
  draw() {
    const cv = this.canvas, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const e = this.eye(), va = this.viewAngle();
    const f = (W / 2) / Math.tan(this.halfFov() * DEG);
    const hz = H * 0.3;
    // Screen x for a direction (bearing) from the eye.
    const X = (bearing) => W / 2 + f * Math.tan(wrap180(bearing - va) * DEG);
    // Screen y for a height h at distance D from the eye.
    const Y = (h, D) => hz + f * (EYE_H - h) / Math.max(D, 1);

    // back wall and the paper on the drawing board, seen from the edge
    let gr = g.createLinearGradient(0, 0, 0, hz);
    gr.addColorStop(0, '#d9d2c4'); gr.addColorStop(1, '#ece6da');
    g.fillStyle = gr; g.fillRect(0, 0, W, hz);
    gr = g.createLinearGradient(0, hz, 0, H);
    gr.addColorStop(0, '#e9e6df'); gr.addColorStop(1, '#fbfaf7');
    g.fillStyle = gr; g.fillRect(0, hz, W, H - hz);
    g.strokeStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.moveTo(0, hz); g.lineTo(W, hz); g.stroke();

    const views = this.views();
    const glassD = len(sub(this.glass, e));
    // Draws one pin, or the part of it seen through the glass.
    const drawPin = (v, part) => {
      const { direct, img } = v;
      const w = Math.max(1.3, f * 0.7 / direct.dist);
      // Draws a pin shaft between two heights.
      const shaft = (x, h0, h1, D) => {
        g.strokeStyle = '#7c868c'; g.lineWidth = w; g.lineCap = 'butt';
        g.beginPath(); g.moveTo(x, Y(h0, D)); g.lineTo(x, Y(h1, D)); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = Math.max(0.5, w * 0.3);
        g.beginPath(); g.moveTo(x - w * 0.18, Y(h0, D)); g.lineTo(x - w * 0.18, Y(h1, D)); g.stroke();
      };
      if (part !== 'top') {
        if (img) shaft(X(img.bearing), 0, GLASS_H, img.dist); // seen through the glass
        if (!v.behind) shaft(X(direct.bearing), 0, PIN_TOP - 1.6, direct.dist); // seen directly, beside the glass
      }
      if (part !== 'bottom') {
        if (v.behind) shaft(X(direct.bearing), GLASS_H + 0.4, PIN_TOP - 1.6, direct.dist);
        const x = X(direct.bearing), y = Y(PIN_TOP, direct.dist), r = Math.max(2.2, f * 2.4 / direct.dist);
        const hg = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        hg.addColorStop(0, '#f2675d'); hg.addColorStop(1, '#a3150e');
        g.fillStyle = hg; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        if (v.label) {
          g.font = '600 12px Lexend, sans-serif'; g.fillStyle = '#5b1410'; g.textAlign = 'center';
          g.fillText(v.label, x, y - r - 5);
        }
      }
    };
    // far pins (behind the glass) first, then the glass, then the near pins
    const far = views.filter((v) => v.behind || v.img || v.direct.dist > glassD).sort((a, b) => b.direct.dist - a.direct.dist);
    const near = views.filter((v) => !far.includes(v)).sort((a, b) => b.direct.dist - a.direct.dist);
    far.forEach((v) => drawPin(v, 'bottom'));
    this.drawGlass(g, X, Y, e);
    far.forEach((v) => drawPin(v, 'top'));
    near.forEach((v) => drawPin(v, 'all'));

    // centre mark of the eye, and a reminder of what to do
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.setLineDash([3, 4]);
    g.beginPath(); g.moveTo(W / 2, H - 14); g.lineTo(W / 2, H - 4); g.stroke(); g.setLineDash([]);
    this.updateStatus(views);
  }
  /** Draws the glass block or prism as seen from low down. */
  drawGlass(g, X, Y, e) {
    const S = this.surfaces();
    if (!S.length) return;
    const pts = S.map((s) => s.a);
    const top = [], bottom = [];
    for (const p of pts) {
      const b = angleOf(sub(p, e)), D = len(sub(p, e));
      bottom.push({ x: X(b), y: Y(0, D) });
      top.push({ x: X(b), y: Y(GLASS_H, D) });
    }
    const hull = convexHull([...top, ...bottom]);
    g.fillStyle = 'rgba(160, 214, 200, 0.28)';
    g.strokeStyle = 'rgba(70, 130, 125, 0.75)'; g.lineWidth = 1.2;
    g.beginPath(); hull.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath(); top.forEach((p, k) => (k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,130,125,.45)'; g.lineWidth = 1;
    for (let k = 0; k < top.length; k++) { g.beginPath(); g.moveTo(top[k].x, top[k].y); g.lineTo(bottom[k].x, bottom[k].y); g.stroke(); }
  }
  /** Says whether the pins are lined up, and which way to move the head if not. */
  updateStatus(views) {
    const imgs = views.filter((v) => v.img).sort((a, b) => a.label.localeCompare(b.label));
    const fronts = views.filter((v) => !v.img && !v.behind);
    const hidden = views.filter((v) => v.behind && !v.img);
    let msg;
    if (!views.length) msg = 'There are no pins yet. Stick P1 and P2 on the incident line first.';
    else if (hidden.length) msg = `You cannot see ${hidden.map((v) => v.label).join(' and ')} through the glass from here. Move your head.`;
    else if (imgs.length < 2) msg = imgs.length ? `You can see the image of ${imgs[0].label} through the glass.` : 'Look through the glass towards the pins.';
    else {
      const [a, b] = imgs;
      const gap = wrap180(a.img.bearing - b.img.bearing);
      const inLine = Math.abs(gap) < ALIGN;
      const held = this.holding && views.find((v) => v.pin.id === this.holding.id);
      this.lastGap = gap;
      if (!inLine) msg = `Move your head ${gap < 0 ? 'right' : 'left'} until the image of ${b.label} hides the image of ${a.label} (the bottoms of the pins, seen through the glass).`;
      else if (held) {
        const off = wrap180(held.direct.bearing - a.img.bearing);
        msg = Math.abs(off) < ALIGN ? `${held.label} hides both images. Push it in.` : `Move ${held.label} ${off > 0 ? 'left' : 'right'} until it hides both images.`;
      } else if (fronts.length >= 2) msg = `The images and ${fronts.map((v) => v.label).join(' and ')} all look like one pin. Stand up and draw the line through them.`;
      else msg = `The images of ${a.label} and ${b.label} are in line. Stick a pin on this side so that it hides them.`;
      if (this.lab.state.settings.sightHints === false) msg = inLine ? 'Keep your head still and stick the pins in line.' : 'Move your head until the images line up.';
    }
    if (msg !== this.lastMsg) {
      this.lastMsg = msg;
      this.status.textContent = msg;
    }
    const aligned = imgs.length >= 2 && Math.abs(wrap180(imgs[0].img.bearing - imgs[1].img.bearing)) < ALIGN && this.lab.state.settings.sightHints !== false;
    this.status.classList.toggle('ok', aligned);
    const desc = views.map((v) => `${v.label}${v.img ? ' seen through the glass' : v.behind ? ' hidden' : ''}`).join(', ');
    this.canvas.setAttribute('aria-label', `Eye-level view through the ${this.glass.type === 'prism' ? 'prism' : 'glass block'}. ${desc}. ${msg}`);
  }
}

/** The outline round a set of points (used to draw the glass from the eye). */
function convexHull(points) {
  const p = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  // Which side of line o->a the point b is on.
  const crossZ = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && crossZ(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let k = p.length - 1; k >= 0; k--) { const q = p[k]; while (upper.length >= 2 && crossZ(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}
