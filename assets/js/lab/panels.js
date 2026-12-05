/**
 * Workspace panels that sit over the bench: storage cabinet, contextual inspector,
 * readings HUD and guided procedure card.
 */
import { $, $$, esc, announcer, store } from './util.js';

/* ================================================================ Storage */
export class Storage {
  /** Apparatus cabinet: the shelves of apparatus the student can take out. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.category = 'All';
    this.query = '';
    this.renderCats();
    $('#storage-q').addEventListener('input', (e) => { this.query = e.target.value.trim().toLowerCase(); this.renderShelf(); });
    this.renderShelf();
  }
  /** Draws the category tabs (Light sources, Measuring ...). */
  renderCats() {
    const cats = ['All', ...this.lab.apparatus.categories];
    const wrap = $('#storage-cats');
    wrap.innerHTML = cats.map((c) => `<button type="button" aria-pressed="${c === this.category}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    $$('button', wrap).forEach((b) => b.addEventListener('click', () => {
      this.category = b.dataset.cat;
      $$('button', wrap).forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      this.renderShelf();
    }));
  }
  /** A small picture of a piece of apparatus for the cabinet shelf. */
  thumb(def) {
    const url = this.lab.bench.thumbnail?.(def.type, { ...(def.defaults || {}), on: false });
    if (url) return `<img src="${url}" alt="" width="76" height="64">`;
    const b = def.bbox, pad = 6;
    const fake = { id: 'thumb', type: def.type, x: 0, y: 0, rot: 0, props: { ...(def.defaults || {}), on: false } };
    return `<svg viewBox="${b.x - pad} ${b.y - pad} ${b.w + pad * 2} ${b.h + pad * 2}" aria-hidden="true" focusable="false"><g filter="url(#f-shadow)">${def.render(fake, this.lab)}</g></svg>`;
  }
  /** Draws the shelf for the chosen category, showing how many of each are on the bench. */
  renderShelf() {
    const shelf = $('#shelf');
    const defs = Object.values(this.lab.apparatus.defs).filter((d) => {
      const inCat = this.category === 'All' || d.category === this.category;
      const q = this.query;
      return inCat && (!q || d.name.toLowerCase().includes(q) || d.keywords.includes(q) || d.description.toLowerCase().includes(q));
    });
    $('#storage-count').textContent = `${defs.length} item${defs.length === 1 ? '' : 's'} found`;
    if (!defs.length) {
      shelf.innerHTML = `<p class="shelf-empty">Nothing matches "${esc(this.query)}". This cabinet holds ${esc(this.lab.cfg.areaName)} apparatus only.</p>`;
      return;
    }
    shelf.innerHTML = defs.map((d) => {
      const n = this.lab.countOf(d.type);
      const full = n >= d.max;
      return `<article class="item" draggable="${full ? 'false' : 'true'}" data-type="${d.type}">
        <div class="item-thumb">${this.thumb(d)}</div>
        <div>
          <h3>${esc(d.name)}</h3>
          <p>${esc(d.description)}</p>
          <div class="item-actions">
            <button class="lbtn lbtn-primary" type="button" data-add="${d.type}" ${full ? 'disabled' : ''}>Add to bench<span class="visually-hidden">: ${esc(d.name)}</span></button>
            <span class="item-count">${n} of ${d.max} on bench</span>
          </div>
        </div>
      </article>`;
    }).join('');
    $$('[data-add]', shelf).forEach((b) => b.addEventListener('click', () => {
      this.lab.addApparatus(b.dataset.add);
      this.renderShelf();
      if (window.matchMedia('(max-width: 640px)').matches) this.lab.closeStorage({ returnFocus: false });
    }));
    $$('.item[draggable="true"]', shelf).forEach((it) => it.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/x-vpl-apparatus', it.dataset.type);
      e.dataTransfer.effectAllowed = 'copy';
    }));
  }
}

/* ============================================================== Inspector */
export class Inspector {
  /** Inspector: shows the settings of the selected apparatus (angle, switch, material ...). */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.inputs = [];
  }
  /** Builds the Inspector for the selected apparatus and connects its controls. */
  render() {
    const o = this.lab.selected();
    if (!o) { this.root.hidden = true; this.root.innerHTML = ''; this.inputs = []; return; }
    const def = this.lab.def(o.type);
    const controls = def.controls(o, this.lab).filter((c) => !c.when || c.when());
    this.inputs = [];
    const wide = this.root.classList.contains('wide');
    let html = `<div class="inspector-head">
        <h2>${esc(def.label ? def.label(o) : def.name)}</h2>
        <button class="lbtn lbtn-icon" type="button" data-act="wide" aria-pressed="${wide}" aria-label="${wide ? 'Make the controls narrower' : 'Make the controls wider'}" title="${wide ? 'Narrower' : 'Wider'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${wide ? 'M14 6l6 6-6 6M10 6l-6 6 6 6' : 'M9 6l-6 6 6 6M15 6l6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="lbtn lbtn-icon" type="button" data-act="deselect" aria-label="Close controls"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
      </div>`;
    controls.forEach((c, k) => {
      const id = `ctl-${o.id}-${k}`;
      if (c.type === 'range') {
        const v = c.get();
        html += `<div class="ctl">
          <div class="ctl-label"><label for="${id}-n">${esc(c.label)}</label></div>
          <div class="ctl-row">
            <input type="range" id="${id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}" aria-label="${esc(c.label)} slider" data-k="${k}">
            <input type="number" id="${id}-n" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}" data-k="${k}" inputmode="decimal">
          </div>
          ${c.hint ? `<p class="ctl-hint">${esc(c.hint)}</p>` : ''}
          <p class="ctl-hint field-error" id="${id}-err" role="alert" hidden></p>
        </div>`;
      } else if (c.type === 'toggle') {
        html += `<div class="ctl"><label class="ctl-toggle" for="${id}">${esc(c.label)}<span class="switch"><input type="checkbox" role="switch" id="${id}" data-k="${k}" ${c.get() ? 'checked' : ''}><span></span></span></label></div>`;
      } else if (c.type === 'select') {
        html += `<div class="ctl"><label class="ctl-label" for="${id}">${esc(c.label)}</label><select id="${id}" data-k="${k}">${c.options.map((op) => `<option value="${esc(op.value)}" ${op.value === c.get() ? 'selected' : ''}>${esc(op.label)}</option>`).join('')}</select></div>`;
      } else if (c.type === 'button') {
        html += `<button class="lbtn ${c.primary ? 'lbtn-primary' : ''}" type="button" data-k="${k}">${esc(c.label)}</button>`;
      } else if (c.type === 'readout') {
        html += `<div class="ctl ctl-readout"><span>${esc(c.label)}</span><strong data-readout="${k}">${esc(c.get())}</strong></div>`;
      } else if (c.type === 'note') {
        html += `<p class="ctl ctl-note">${esc(c.text)}</p>`;
      }
    });
    // Move and turn without dragging (for touch pads, keyboards and switch users)
    html += `<div class="ctl nudge" role="group" aria-label="Move or turn the ${esc(def.name.toLowerCase())}">
        <span class="ctl-label">Move${def.fixedRotation ? '' : ' and turn'}</span>
        <div class="nudge-pad">
          <button class="lbtn lbtn-icon" type="button" data-nudge="0,-5" aria-label="Move away from you 5 mm">↑</button>
          <button class="lbtn lbtn-icon" type="button" data-nudge="-5,0" aria-label="Move left 5 mm">←</button>
          <button class="lbtn lbtn-icon" type="button" data-nudge="5,0" aria-label="Move right 5 mm">→</button>
          <button class="lbtn lbtn-icon" type="button" data-nudge="0,5" aria-label="Move towards you 5 mm">↓</button>
          ${def.fixedRotation ? '' : `<button class="lbtn lbtn-icon" type="button" data-turn="-5" aria-label="Turn anticlockwise 5 degrees">⟲</button>
          <button class="lbtn lbtn-icon" type="button" data-turn="5" aria-label="Turn clockwise 5 degrees">⟳</button>`}
        </div>
      </div>`;
    html += `<div class="inspector-foot"><button class="lbtn" type="button" data-act="return">Return to cabinet</button></div>`;
    this.root.innerHTML = html;
    this.root.hidden = false;
    this.controls = controls;

    this.root.querySelector('[data-act="deselect"]').addEventListener('click', () => this.lab.select(null));
    this.root.querySelector('[data-act="wide"]').addEventListener('click', () => { this.root.classList.toggle('wide'); this.render(); this.root.querySelector('[data-act="wide"]').focus(); });
    $$('[data-nudge]', this.root).forEach((b) => b.addEventListener('click', () => {
      const [dx, dy] = b.dataset.nudge.split(',').map(Number);
      this.lab.moveObject(o, { x: o.x + dx, y: o.y + dy });
      this.lab.endManipulation(o.id, 'drag', { keyboard: true });
    }));
    $$('[data-turn]', this.root).forEach((b) => b.addEventListener('click', () => {
      this.lab.rotateObject(o, o.rot + Number(b.dataset.turn));
      this.lab.endManipulation(o.id, 'rotate');
    }));
    this.root.querySelector('[data-act="return"]').addEventListener('click', () => this.lab.returnToStorage(o.id));
    $$('input[type="range"]', this.root).forEach((inp) => {
      inp.addEventListener('input', () => this.apply(o, Number(inp.dataset.k), inp.value, false));
      inp.addEventListener('change', () => this.apply(o, Number(inp.dataset.k), inp.value, true));
    });
    $$('input[type="number"]', this.root).forEach((inp) => {
      inp.addEventListener('change', () => this.apply(o, Number(inp.dataset.k), inp.value, true, inp));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.apply(o, Number(inp.dataset.k), inp.value, true, inp); });
    });
    $$('input[type="checkbox"]', this.root).forEach((inp) => inp.addEventListener('change', () => {
      const c = controls[Number(inp.dataset.k)];
      c.set(inp.checked);
      this.lab.bench.refreshObject(o);
      this.lab.update();
      announcer.polite(`${c.label}: ${inp.checked ? 'on' : 'off'}`);
      if (c.key === 'on') this.lab.say(inp.checked ? `You switched the ${def.name.toLowerCase()} on. A narrow ray of light now leaves it.` : `You switched the ${def.name.toLowerCase()} off, so there is no ray.`, { quiet: true });
      this.lab.autosave();
    }));
    $$('select', this.root).forEach((sel) => sel.addEventListener('change', () => {
      controls[Number(sel.dataset.k)].set(sel.value);
      this.lab.bench.refreshObject(o);
      this.lab.update();
      announcer.polite(`${controls[Number(sel.dataset.k)].label}: ${sel.options[sel.selectedIndex].text}`);
    }));
    $$('button[data-k]', this.root).forEach((b) => b.addEventListener('click', () => {
      controls[Number(b.dataset.k)].action();
      this.render();
    }));
  }
  /** Validate and apply a numeric control (AC-KB-05: out-of-range values get a message). */
  apply(o, k, raw, commit, numberInput) {
    const c = this.controls[k];
    const errEl = this.root.querySelector(`#ctl-${o.id}-${k}-err`);
    const v = Number(raw);
    if (raw === '' || !Number.isFinite(v) || v < c.min || v > c.max) {
      if (errEl) { errEl.hidden = false; errEl.textContent = `Enter a value from ${c.min} to ${c.max}${c.unit || ''}.`; }
      if (numberInput) numberInput.setAttribute('aria-invalid', 'true');
      return;
    }
    if (errEl) errEl.hidden = true;
    numberInput?.removeAttribute('aria-invalid');
    this.lab.beginManip(o);
    c.set(v);
    this.lab.bench.positionObject(o);
    this.lab.update();
    this.syncPair(k, v);
    if (commit) { this.lab.bench.refreshObject(o); this.lab.explainChange(o); this.lab.autosave(); }
  }
  /** Keeps a slider and its number box showing the same value. */
  syncPair(k, v) {
    $$(`[data-k="${k}"]`, this.root).forEach((inp) => { if (inp.matches('input') && document.activeElement !== inp) inp.value = v; });
  }
  /** Keep slider values in step when the object is dragged on the bench. */
  refreshValues() {
    if (this.root.hidden || !this.controls) return;
    this.controls.forEach((c, k) => {
      if (c.type === 'range') this.syncPair(k, c.get());
      if (c.type === 'readout') { const r = this.root.querySelector(`[data-readout="${k}"]`); if (r) r.textContent = c.get(); }
    });
  }
  /** Moves focus to the first control in the Inspector. */
  focusFirst() {
    const f = this.root.querySelector('input, select, button:not([data-act="deselect"])');
    (f || this.root).focus();
  }
}

/* =================================================================== HUD */
export class Hud {
  constructor(lab, root) { this.lab = lab; this.root = root; }
  /** HUD: the small box on the bench showing the current angles and the protractor button. */
  render(ev) {
    const s = this.lab.state.settings;
    const note = this.lab.lastAction && s.explain ? `<p class="hud-note">${esc(this.lab.lastAction)}</p>` : '';
    let main;
    const M = this.lab.activity.measure;
    if (M) {
      const shown = this.lab.shownReading();
      const got = this.lab.measured && this.lab.measured.sig === M.sig(this.lab) ? this.lab.measured.values : {};
      const hasProtractor = this.lab.objectsOf('protractor').length > 0;
      main = `<div class="hud-row">
        ${M.fields.map((f, k) => `${k ? '<div class="hud-sep" aria-hidden="true"></div>' : ''}<div class="hud-item"><span class="lbl">${esc(f.label)}</span><span class="val ${k ? 'r' : 'i'}">${f.key in got ? got[f.key] + '°' : (shown && f.key in shown ? shown[f.key] + '°' : '?')}</span></div>`).join('')}
        ${shown ? '' : this.readButton()}
      </div>
      ${shown ? '' : `<p class="hud-msg">${esc(M.hint?.(this.lab) || '')}</p>`}`;
      this.root.innerHTML = main + note;
      this.bindRead();
      return;
    }
    if (!ev) {
      const anyOn = this.lab.sources().some((o) => o.props.on);
      const msg = !this.lab.sources().length ? 'Add a ray box from the apparatus cabinet.' : !anyOn ? 'Switch a light source on to begin.' : 'Aim the ray at a mirror or block to take a reading.';
      main = `<p class="hud-msg">${esc(msg)}</p>`;
    } else {
      const shown = this.lab.shownReading();
      const cur = this.lab.currentReading();
      const outName = ev.kind === 'reflection' ? 'Reflection, r' : ev.kind === 'tir' ? 'Reflection (TIR)' : 'Refraction, r';
      const hasProtractor = this.lab.objectsOf('protractor').length > 0;
      main = `<div class="hud-row">
        <div class="hud-item"><span class="lbl">Incidence, i</span><span class="val i">${(shown || cur).i}°</span></div>
        <div class="hud-sep" aria-hidden="true"></div>
        <div class="hud-item"><span class="lbl">${outName}</span><span class="val r">${shown ? shown.r + '°' : '?'}</span></div>
        ${shown ? '' : this.readButton()}
        <span class="visually-hidden">${shown ? `Readings rounded to ${s.resolution} degree${s.resolution === 1 ? '' : 's'}.` : 'The angle of reflection is not measured yet.'}</span>
      </div>`;
    }
    this.root.innerHTML = main + note;
    this.bindRead();
  }
  /** The HUD's one action: place the protractor where it is needed, then read it (UX audit, flow 2). */
  readButton() {
    const lab = this.lab;
    const p = lab.objectsOf('protractor')[0];
    if (!p) return '<button class="lbtn hud-read" type="button" data-hud="cabinet" title="Take a protractor from the apparatus cabinet">Get a protractor</button>';
    if (lab.protractorCentred(p)) return '<button class="lbtn lbtn-primary hud-read" type="button" data-hud="read" title="Read the angles on the protractor (M)">Read protractor</button>';
    if (lab.activity.measure) {
      const m = lab.nextMeasurePoint();
      if (!m) return '';
      return `<button class="lbtn lbtn-primary hud-read" type="button" data-hud="place" data-point="${esc(m.id)}" title="Put the protractor's centre on ${esc(m.label)} with its 90° mark on the normal">Place protractor at ${esc(m.name || m.label)}</button>`;
    }
    if (!lab.primaryEvent()) return '';
    return '<button class="lbtn lbtn-primary hud-read" type="button" data-hud="place" title="Put the protractor\'s centre on O with its 90° mark on the normal">Place protractor at O</button>';
  }
  /** Connects the HUD button (get, place or read the protractor). */
  bindRead() {
    const b = this.root.querySelector('.hud-read');
    if (!b) return;
    b.addEventListener('click', () => {
      const p = this.lab.objectsOf('protractor')[0];
      if (b.dataset.hud === 'cabinet') { this.lab.openStorage(); return; }
      if (!p) return;
      if (b.dataset.hud === 'place') this.lab.centreProtractor(p, b.dataset.point);
      else this.lab.readProtractor(p);
      this.root.querySelector('.hud-read')?.focus();
    });
  }
}

/* ================================================================= Guide */
export class Guide {
  /** Guide: the step-by-step procedure card with Back, Skip and Next. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.body = $('#guide-body');
    this.steps = lab.activity.steps;
    const tog = $('#guide-toggle');
    tog.addEventListener('click', () => {
      const collapsed = root.classList.toggle('collapsed');
      tog.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      tog.setAttribute('aria-label', collapsed ? 'Show procedure' : 'Hide procedure');
      tog.querySelector('path').setAttribute('d', collapsed ? 'M6 9l6 6 6-6' : 'M6 15l6-6 6 6');
      this.place?.();
    });
    this.lastDone = null;
    // On phones the procedure starts folded so the bench is visible
    if (window.matchMedia('(max-width: 640px)').matches) tog.click();
    $('#guide-close')?.addEventListener('click', () => this.setHidden(true));
    this.setHidden(!!lab.state.flags.guideHidden, { quiet: true });
    // Where the student put the card and how big they made it (kept in this browser)
    this.box = store.get('vpl.guideBox', null);
    this.fit = () => this.place();
    window.addEventListener('resize', this.fit);
    requestAnimationFrame(this.fit);
    this.bindMove();
  }
  /**
   * Places the card. If the student moved or resized it, that spot and size are used (kept on screen).
   * Otherwise it sits top left; when the drawing tools would cover it (short screens) it moves to their
   * right, and it grows only as far down as there is room.
   */
  place() {
    const g = this.root, stage = g.offsetParent;
    if (!stage || g.hidden) return;
    const S = stage.getBoundingClientRect();
    if (this.box) {
      const w = Math.min(Math.max(this.box.w || 340, 260), S.width - 16);
      const h = this.box.h ? Math.min(Math.max(this.box.h, 160), S.height - 16) : null;
      const x = Math.min(Math.max(this.box.x, 8), S.width - w - 8);
      const y = Math.min(Math.max(this.box.y, 8), S.height - (h || 160) - 8);
      Object.assign(g.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h && !g.classList.contains('collapsed') ? h + 'px' : '' });
      g.classList.add('placed');
      g.style.setProperty('--guide-max', (S.height - y - 16) + 'px');
      return;
    }
    g.classList.remove('placed');
    Object.assign(g.style, { left: '', top: '', width: '', height: '' });
    const tools = document.getElementById('tools');
    const T = tools && tools.offsetParent ? tools.getBoundingClientRect() : null;
    let r = g.getBoundingClientRect();
    let bottom = S.bottom - 100;                       // stay above the dock
    if (T && T.top < r.top + 240) {
      // The tools rail reaches up beside the card: move the card to the right of the rail
      const left = T.right - S.left + 10;
      const hud = document.getElementById('hud');
      const H = hud && !hud.hidden && hud.offsetParent ? hud.getBoundingClientRect() : null;
      let w = Math.min(360, S.width - left - 12);
      if (H && H.top < r.top + 200 && H.left - S.left - left - 10 >= 260) w = Math.min(w, H.left - S.left - left - 10);
      g.style.left = left + 'px';
      g.style.width = w + 'px';
      r = g.getBoundingClientRect();
    } else if (T) {
      bottom = T.top - 12;                             // grow down to just above the tools
    }
    g.style.setProperty('--guide-max', Math.max(window.innerWidth <= 640 ? 130 : 200, Math.round(bottom - r.top)) + 'px');
  }
  /** Remembers the card's spot and size, then places it. */
  saveBox(box) {
    this.box = box;
    if (box) store.set('vpl.guideBox', box); else { try { localStorage.removeItem('vpl.guideBox'); } catch (e) { /* storage blocked */ } }
    this.place();
  }
  /** Current spot and size of the card, relative to the bench. */
  currentBox() {
    const r = this.root.getBoundingClientRect(), S = this.root.offsetParent.getBoundingClientRect();
    return { x: Math.round(r.left - S.left), y: Math.round(r.top - S.top), w: Math.round(r.width), h: this.root.classList.contains('collapsed') ? (this.box?.h || null) : Math.round(r.height) };
  }
  /**
   * Moving and resizing: drag the card by its heading or the grip button; drag the corner to resize;
   * or, on the grip button, use the arrow keys (Shift + arrows to resize, Home to put it back).
   */
  bindMove() {
    const g = this.root, head = g.querySelector('.guide-head'), grip = $('#guide-move');
    let drag = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || (e.target.closest('button') && !e.target.closest('#guide-move'))) return;
      const b = this.currentBox();
      drag = { sx: e.clientX, sy: e.clientY, b };
      head.setPointerCapture(e.pointerId);
      g.classList.add('dragging');
      e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.saveBox({ ...drag.b, x: drag.b.x + e.clientX - drag.sx, y: drag.b.y + e.clientY - drag.sy });
    });
    const end = () => { if (!drag) return; drag = null; g.classList.remove('dragging'); };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    grip.addEventListener('dblclick', () => { this.saveBox(null); announcer.polite('Procedure card put back in its usual place.', { force: true }); });
    grip.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (e.key === 'Home') { e.preventDefault(); this.saveBox(null); announcer.polite('Procedure card put back in its usual place.', { force: true }); return; }
      if (!d) return;
      e.preventDefault();
      const b = this.currentBox(), step = 20;
      if (e.shiftKey) this.saveBox({ ...b, w: b.w + d[0] * step, h: (b.h || 300) + d[1] * step });
      else this.saveBox({ ...b, x: b.x + d[0] * step, y: b.y + d[1] * step });
    });
    // The resize corner (CSS resize, bottom right): remember the new size when the student lets go
    let resizing = false;
    g.addEventListener('pointerdown', (e) => {
      const r = g.getBoundingClientRect();
      if (!g.classList.contains('collapsed') && e.clientX > r.right - 22 && e.clientY > r.bottom - 22) resizing = true;
    });
    const doneResize = () => { if (!resizing) return; resizing = false; this.saveBox(this.currentBox()); };
    window.addEventListener('pointerup', doneResize);
    window.addEventListener('mouseup', doneResize);
  }
  get hidden() { return this.root.hidden; }
  /** Afia's review: the procedure must be able to go away completely. The Procedure button brings it back. */
  setHidden(h, { quiet = false } = {}) {
    this.root.hidden = h;
    this.lab.state.flags.guideHidden = h;
    const b = $('#btn-procedure');
    if (b) b.setAttribute('aria-pressed', String(!h));
    if (!quiet) {
      this.lab.autosave();
      announcer.polite(h ? 'Procedure hidden. Use the Procedure button to show it again.' : 'Procedure shown.', { force: true });
      if (!h) $('#guide-toggle')?.focus();
    }
  }
  get index() { return Math.min(this.lab.state.step || 0, this.steps.length - 1); }
  /** Goes to step i of the procedure. */
  go(i) {
    this.startNote = '';
    this.lab.state.step = Math.max(0, Math.min(this.steps.length - 1, i));
    this.lastDone = null;
    this.render();
    this.lab.autosave();
    announcer.polite(`Step ${this.lab.state.step + 1}: ${this.steps[this.lab.state.step].title}`, { force: true });
  }
  /** Draws the current step: title, instructions, tick list and buttons. */
  render() {
    const lab = this.lab;
    if (!lab.state.flags.guideStarted && lab.traces) {
      lab.state.flags.guideStarted = true;
      let k = 0;
      while (k < this.steps.length - 1 && this.steps[k].check(lab) === true) k++;
      lab.state.step = k;
      this.startNote = k > 0 ? `Step${k > 1 ? 's 1 to ' + k + ' are' : ' 1 is'} already set up for you, so you start at step ${k + 1}.` : '';
    }
    const i = this.index;
    const step = this.steps[i];
    const result = step.check(this.lab);
    const done = result === true;
    const doneMap = this.steps.map((s) => s.check(this.lab) === true);
    const targets = step.targets ? `<ul class="guide-targets" aria-label="Angles to record">${step.targets.map((a) => `<li class="${this.lab.state.readings.some((r) => Math.round(r.i) === a) ? 'done' : ''}">${a}°</li>`).join('')}</ul>` : '';
    const html = `
      <div class="guide-progress" aria-hidden="true">${this.steps.map((s, k) => `<span class="${k === i ? 'current' : doneMap[k] ? 'done' : ''}"></span>`).join('')}</div>
      <p class="visually-hidden">Step ${i + 1} of ${this.steps.length}</p>
      ${this.startNote && i === this.lab.state.step ? `<p class="guide-start-note">${esc(this.startNote)}</p>` : ''}
      <h3 class="guide-step-title"><span aria-hidden="true">${i + 1}. </span>${esc(step.title)}</h3>
      <p class="guide-step-body">${esc(step.body)}</p>
      ${targets}
      <p class="guide-check ${done ? 'ok' : ''}">
        ${done ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4 10-10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg> Done' : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v5M12 16v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg> ${esc(result)}`}
      </p>
      ${step.action || (step.auto && !done) ? `<div class="guide-extra">
        ${step.action ? `<button class="lbtn" type="button" data-g="action">${esc(step.action.label)}</button>` : ''}
        ${step.auto && !done ? '<button class="lbtn lbtn-quiet" type="button" data-g="auto" title="Do this step for me, so I can see how it is done">Show me</button>' : ''}
      </div>` : ''}
      <div class="guide-nav">
        <button class="lbtn" type="button" data-g="prev" ${i === 0 ? 'disabled' : ''}>Back</button>
        ${i === this.steps.length - 1
          ? '<button class="lbtn lbtn-primary" type="button" data-g="results">Open results</button>'
          : `<button class="lbtn ${done ? 'lbtn-primary' : ''}" type="button" data-g="next">${done ? 'Next step' : 'Skip'}</button>`}
      </div>`;
    // Avoid re-rendering (and losing focus) when nothing visible changed
    if (html === this.lastHtml) return;
    const focused = document.activeElement?.dataset?.g;
    this.lastHtml = html;
    this.body.innerHTML = html;
    this.body.querySelector('[data-g="prev"]').addEventListener('click', () => this.go(i - 1));
    this.body.querySelector('[data-g="next"]')?.addEventListener('click', () => this.go(i + 1));
    this.body.querySelector('[data-g="results"]')?.addEventListener('click', () => this.lab.openPanel('results'));
    this.body.querySelector('[data-g="action"]')?.addEventListener('click', () => { step.action.run(this.lab); this.lab.update({ full: true }); });
    this.body.querySelector('[data-g="auto"]')?.addEventListener('click', () => {
      step.auto(this.lab);
      this.lab.bench.drawMarks(this.lab.state.marks);
      this.lab.update({ full: true });
      this.lab.autosave();
      announcer.polite(`Shown: ${step.title}.`);
    });
    if (focused) this.body.querySelector(`[data-g="${focused}"]`)?.focus({ preventScroll: true });
    if (this.shownIndex !== i) { this.shownIndex = i; this.body.scrollTop = 0; }
    this.fit?.();
    if (done && this.lastDone !== i) {
      this.lastDone = i;
      announcer.polite(`Step ${i + 1} complete.`);
    }
  }
}
