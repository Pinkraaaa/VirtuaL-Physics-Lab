/**
 * Notebook, results table and graph, saving, and the "Describe setup" summary.
 */
import { $, $$, esc, announcer, toast, store, uid, api, download, debounce } from './util.js';
import { validateAngle } from '../sims/reflection.js';

/* =============================================================== Notebook */
export class Notebook {
  /** Notebook: the student's own notes, saved with the bench. */
  constructor(lab) {
    this.lab = lab;
    this.ta = $('#notebook');
    this.status = $('#nb-saved');
    this.load();
    const saved = debounce(() => { this.status.textContent = this.lab.cfg.loggedIn ? 'Saved in this browser. Use Save to keep it in your account.' : 'Saved in this browser'; }, 500);
    this.ta.addEventListener('input', () => {
      this.lab.state.notebook = this.ta.value;
      this.status.textContent = 'Saving…';
      this.lab.autosave();
      saved();
      this.lab.guide?.render();
    });
    $('#nb-insert-reading').addEventListener('click', () => {
      const r = this.lab.shownReading();
      if (!r) { toast(this.lab.currentReading() ? 'Read the protractor first, then insert the reading.' : 'There is no reading to insert yet.', { warn: true }); return; }
      this.insert(`Reading: ${this.lab.formatReading(r)}`);
    });
    $('#nb-insert-results').addEventListener('click', () => {
      const rows = this.lab.state.readings;
      if (!rows.length) { toast('Record some readings first.', { warn: true }); return; }
      const a = this.lab.activity.results.analyse(rows);
      const lines = ['Results:', ...rows.map((r, k) => `${k + 1}. ${this.lab.formatReading(r)}`)];
      if (a) lines.push(...a.items.map(([k, v]) => `${k}: ${v}`));
      this.insert(lines.join('\n'));
    });
    $('#nb-insert-heading').addEventListener('click', () => {
      const d = new Date();
      this.insert(`Observation (${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}): `, true);
    });
  }
  load() { this.ta.value = this.lab.state.notebook || ''; }
  /** Adds text to the end of the notebook (e.g. a recorded reading). */
  insert(text, placeCaret = false) {
    const ta = this.ta;
    const before = ta.value && !ta.value.endsWith('\n') ? '\n' : '';
    ta.value += before + text + (placeCaret ? '' : '\n');
    this.lab.state.notebook = ta.value;
    this.lab.autosave();
    ta.focus();
    ta.selectionStart = ta.selectionEnd = ta.value.length;
    ta.scrollTop = ta.scrollHeight;
    announcer.polite('Added to the notebook.');
    this.lab.guide?.render();
  }
}

/**
 * Turns an axis title and a value into tooltip text.
 * "Angle of deviation, D (°)" and 47 give "D = 47°"; "sin r" and 0.3411 give "sin r = 0.341".
 */
function axisText(label, v) {
  const sym = label.includes(',') ? label.split(',').pop().trim() : label.trim();
  const deg = /\(°\)/.test(sym);
  const name = sym.replace(/\s*\(.*\)\s*/, '');
  return `${name} = ${deg ? Math.round(v * 10) / 10 + '°' : Number(v).toFixed(3)}`;
}

/* ================================================================ Results */
export class Results {
  /** Results: the readings table, the graph and the analysis. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.cfg = lab.activity.results;
    this.editing = null;
    this.manualOpen = false;
    this.chart = null;
  }
  /** Updates the number on the Results button. */
  badge() {
    const b = $('#results-badge');
    const n = this.lab.state.readings.length;
    b.hidden = n === 0;
    b.textContent = n;
  }
  showManualForm() { this.manualOpen = true; this.render(); setTimeout(() => $('#man-i')?.focus(), 50); }

  /** Draws the Results panel: table, graph, analysis and the hand-entry form. */
  render() {
    this.badge();
    if (!document.getElementById('side-panel').classList.contains('open') || this.lab.openPanelName !== 'results') return;
    const rows = this.lab.state.readings;
    const cols = this.cfg.columns;
    const cur = this.lab.shownReading() || this.lab.currentReading();
    let html = `<div class="panel-tools">
        <button class="lbtn lbtn-primary" type="button" data-r="record">Record reading</button>
        <button class="lbtn" type="button" data-r="manual" aria-expanded="${this.manualOpen}">Enter by hand</button>
        <button class="lbtn" type="button" data-r="csv" ${rows.length ? '' : 'disabled'}>Export CSV</button>
      </div>`;
    if (this.manualOpen) {
      html += `<form class="manual-form" data-r="manual-form" novalidate>
          <label>${esc(cols.filter((c) => !c.text)[0].label)}<input class="lab-input" id="man-i" inputmode="decimal" value="${cur ? cur[cols.filter((c) => !c.text)[0].key] ?? '' : ''}"></label>
          <label>${esc(cols.filter((c) => !c.text)[1].label)}<input class="lab-input" id="man-r" inputmode="decimal" value="" placeholder="read it"></label>
          <button class="lbtn lbtn-primary" type="submit">Add</button>
          <p class="form-error" id="man-err" role="alert"></p>
        </form>`;
    }
    if (!rows.length) {
      html += `<div class="table-scroll"><p class="empty-results">No readings yet. ${this.lab.activity.measure ? 'Trace a ray with the pins, measure it with the protractor' : 'Set an angle on the bench'} and press <strong>Record</strong>.</p></div>`;
    } else {
      html += `<div class="table-scroll"><table class="results-table">
        <caption class="visually-hidden">Recorded readings</caption>
        <thead><tr><th scope="col">#</th>${cols.map((c) => `<th scope="col"><abbr title="${esc(c.long)}" style="text-decoration:none">${esc(c.label)}</abbr></th>`).join('')}${this.cfg.derived.map((d) => `<th scope="col"><abbr title="${esc(d.long)}" style="text-decoration:none">${esc(d.label)}</abbr></th>`).join('')}<th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead>
        <tbody>${rows.map((r, k) => this.rowHtml(r, k)).join('')}</tbody></table></div>`;
      const a = this.cfg.analyse(rows);
      if (a) {
        html += `<div class="analysis" aria-labelledby="an-title"><h3 id="an-title" style="margin-top:0">Analysis</h3><dl>${a.items.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p>${esc(a.conclusion)}</p></div>`;
        html += `<h3>Graph: ${esc(this.cfg.graph.yLabel.split(',')[0])} against ${esc(this.cfg.graph.xLabel.split(',')[0].toLowerCase())}</h3>
          <div class="chart-box"><canvas id="res-chart" role="img" aria-label="Scatter graph of ${esc(this.cfg.graph.yLabel)} against ${esc(this.cfg.graph.xLabel)}. ${esc(a.summary)} The data are in the table above."></canvas></div>
          <p class="visually-hidden" id="chart-summary">${esc(a.summary)}</p>
          <p style="font-size:var(--text-xs);margin-top:6px">${esc(a.summary)} Hover over or tap a point to see its values.</p>`;
      }
    }
    this.root.innerHTML = html;
    this.bind();
    if (rows.length) this.drawChart(rows);
  }
  /** One row of the readings table, with its Delete button. */
  rowHtml(r, k) {
    const cols = this.cfg.columns;
    if (this.editing === r.id) {
      return `<tr data-id="${r.id}"><td>${k + 1}</td>${cols.map((c) => c.text ? `<td>${esc(r[c.key] ?? '')}</td>` : `<td><input class="lab-input" data-edit="${c.key}" value="${esc(r[c.key])}" aria-label="${esc(c.long)}, reading ${k + 1}" inputmode="decimal"></td>`).join('')}${this.cfg.derived.map(() => '<td>–</td>').join('')}
        <td class="actions"><button class="lbtn" type="button" data-row="save" aria-label="Save reading ${k + 1}">✓</button><button class="lbtn" type="button" data-row="cancel" aria-label="Cancel editing">✕</button></td></tr>`;
    }
    return `<tr data-id="${r.id}"><td>${k + 1}</td>${cols.map((c) => `<td>${esc(c.text ? (r[c.key] ?? '') : r[c.key])}</td>`).join('')}${this.cfg.derived.map((d) => `<td>${d.fn(r).toFixed(d.digits)}</td>`).join('')}
      <td class="actions"><button class="lbtn" type="button" data-row="edit" aria-label="Edit reading ${k + 1}"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:16px;height:16px"><path d="M4 20h4l10-10-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button><button class="lbtn lbtn-danger" type="button" data-row="delete" aria-label="Delete reading ${k + 1}"><svg viewBox="0 0 24 24" aria-hidden="true" style="width:16px;height:16px"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg></button></td></tr>`;
  }
  /** Connects the Results panel buttons (record, enter by hand, delete, export). */
  bind() {
    // Shortcut to find an element inside the Results panel.
    const q = (s) => this.root.querySelector(s);
    q('[data-r="record"]').addEventListener('click', () => {
      this.lab.recordFromBench();
      this.render();
    });
    q('[data-r="manual"]').addEventListener('click', () => { this.manualOpen = !this.manualOpen; this.render(); if (this.manualOpen) setTimeout(() => $('#man-i')?.focus(), 30); });
    q('[data-r="csv"]').addEventListener('click', () => this.exportCsv());
    const form = q('[data-r="manual-form"]');
    if (form) form.addEventListener('submit', (e) => {
      e.preventDefault();
      const [c1, c2] = this.cfg.columns.filter((c) => !c.text);
      const iv = $('#man-i').value.trim(), rv = $('#man-r').value.trim();
      // The symbol of a column, e.g. "D" from "D (°)".
      const sym = (c) => c.label.replace(/\s*\(.*\)\s*/, '');
      const err = validateAngle(iv, sym(c1)) || validateAngle(rv, sym(c2));
      if (err) { $('#man-err').textContent = err; return; }
      const row = this.lab.recordReading({ [c1.key]: Number(iv), [c2.key]: Number(rv) });
      if (row) this.render();
      setTimeout(() => $('#man-r')?.focus(), 30);
    });
    $$('[data-row]', this.root).forEach((b) => b.addEventListener('click', () => {
      const id = b.closest('tr').dataset.id;
      const act = b.dataset.row;
      const rows = this.lab.state.readings;
      const idx = rows.findIndex((r) => r.id === id);
      if (act === 'edit') {
        this.editing = id; this.render();
        const inp = this.root.querySelector(`tr[data-id="${id}"] input`);
        if (inp) { inp.focus(); const n = inp.value.length; inp.setSelectionRange(n, n); } // caret after the value
      }
      else if (act === 'cancel') { this.editing = null; this.render(); }
      else if (act === 'save') {
        const row = rows[idx];
        const inputs = $$(`tr[data-id="${id}"] [data-edit]`, this.root);
        for (const inp of inputs) { const e = validateAngle(inp.value, inp.dataset.edit); if (e) { toast(e, { warn: true }); inp.focus(); return; } }
        inputs.forEach((inp) => { row[inp.dataset.edit] = Number(inp.value); });
        this.editing = null;
        this.lab.autosave(); this.lab.update(); this.render();
        announcer.polite(`Reading ${idx + 1} updated.`);
      } else if (act === 'delete') {
        const r = rows[idx];
        this.lab.confirm(`Delete reading ${idx + 1}?`, `${this.lab.formatReading(r)}. You can undo this afterwards.`, 'Delete').then((yes) => {
          if (!yes) return;
          const at = rows.findIndex((x) => x.id === id);
          if (at < 0) return;
          const [removed] = rows.splice(at, 1);
          this.lab.autosave(); this.lab.update(); this.render();
          announcer.polite(`Reading ${at + 1} deleted.`);
          toast(`Reading ${at + 1} deleted`, { action: () => { rows.splice(at, 0, removed); this.lab.autosave(); this.lab.update(); this.render(); } });
        });
      }
    }));
  }
  /** Draws the graph of the readings with Chart.js, with a best-fit line or curve. */
  drawChart(rows) {
    const canvas = document.getElementById('res-chart');
    if (!canvas || !window.Chart) return;
    const g = this.cfg.graph;
    const pts = rows.map((r) => ({ x: g.xFn ? g.xFn(r) : r[g.x], y: g.yFn ? g.yFn(r) : r[g.y] }));
    const a = this.cfg.analyse(rows);
    const datasets = [{
      type: 'scatter', label: 'Readings', data: pts,
      pointStyle: 'crossRot', pointRadius: 7, pointHoverRadius: 9, borderWidth: 2.2, borderColor: '#1c5fb8', backgroundColor: '#1c5fb8',
    }];
    if (a?.curve && g.curve) {
      datasets.push({ type: 'line', label: 'Smooth curve', data: a.curve, borderColor: '#b5541c', borderWidth: 1.8, pointRadius: 0, fill: false, tension: 0.45, cubicInterpolationMode: 'monotone' });
    } else if (a?.fit) {
      const xs = pts.map((p) => p.x);
      const x0 = Math.min(0, ...xs), x1 = g.xMax !== undefined ? Math.max(...xs) * 1.05 : Math.max(...xs, 10);
      datasets.push({
        type: 'line', label: `Best-fit line (gradient ${a.fit.m.toFixed(2)})`, data: [{ x: x0, y: a.fit.m * x0 + a.fit.c }, { x: x1, y: a.fit.m * x1 + a.fit.c }],
        borderColor: '#b5541c', borderWidth: 1.8, borderDash: [6, 4], pointRadius: 0, fill: false,
      });
    }
    if (this.chart) this.chart.destroy();
    const font = { family: 'Lexend, sans-serif', size: 13 };
    this.chart = new window.Chart(canvas, {
      data: { datasets },
      options: {
        animation: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 300 },
        maintainAspectRatio: false,
        scales: {
          x: { type: 'linear', min: g.xMin ?? g.min, max: g.xMax ?? g.max, title: { display: true, text: g.xLabel, font, color: '#222' }, ticks: { stepSize: g.step ?? 10, color: '#333', font }, grid: { color: '#e3e8ef' } },
          y: { type: 'linear', min: g.yMin ?? g.min, max: g.yMax ?? g.max, title: { display: true, text: g.yLabel, font, color: '#222' }, ticks: { stepSize: g.step ?? 10, color: '#333', font }, grid: { color: '#e3e8ef' } },
        },
        plugins: {
          legend: { labels: { color: '#222', font, usePointStyle: true } },
          tooltip: { callbacks: { label: (ctx) => ctx.dataset.type === 'line' ? ctx.dataset.label : `${axisText(g.xLabel, ctx.parsed.x)}, ${axisText(g.yLabel, ctx.parsed.y)}` } },
        },
      },
    });
  }
  /** Downloads the readings as a CSV file for a spreadsheet. */
  exportCsv() {
    const cols = this.cfg.columns, der = this.cfg.derived;
    const head = ['Reading', ...cols.map((c) => c.long), ...der.map((d) => d.long)];
    const lines = [head, ...this.lab.state.readings.map((r, k) => [k + 1, ...cols.map((c) => r[c.key] ?? ''), ...der.map((d) => d.fn(r).toFixed(d.digits))])]
      .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const name = (this.lab.cfg.experiment?.slug || `${this.lab.cfg.area}-independent`) + '-results.csv';
    download(name, '﻿' + lines.join('\r\n'));
    announcer.polite('Results downloaded as a CSV file.', { force: true });
  }
}

/* =================================================================== Save */
export class SavePanel {
  /** Save dialog: saves the bench to the account or to this browser. */
  constructor(lab) {
    this.lab = lab;
    this.dlg = $('#dlg-save');
    $('#save-form').addEventListener('submit', (e) => { e.preventDefault(); this.save(); });
  }
  /** Opens the Save dialog with a suggested name and the right choices. */
  open() {
    const lab = this.lab;
    const where = lab.cfg.loggedIn && lab.cfg.dbAvailable
      ? `Saved to your account, ${esc(lab.cfg.userName)}, so you can open it on any computer.`
      : lab.cfg.loggedIn ? 'The database is not available right now, so this will be saved in this browser only.'
        : `You are a guest, so this is saved in this browser only. <a href="register.php?return=${encodeURIComponent(location.pathname.split('/').pop() + location.search)}">Create an account</a> to keep work on any computer. You will come straight back here.`;
    $('#save-where').innerHTML = where;
    const base = lab.cfg.experiment ? lab.cfg.experiment.title : `${lab.cfg.areaName} exploration`;
    // If this bench was saved before, offer to update that copy (UX audit: every save used to make a duplicate)
    const prev = this.previous();
    $('#save-choice').hidden = !prev;
    if (prev) $('#save-update-label').textContent = `Update "${prev.title}"`;
    $('#save-title').value = prev ? prev.title : `${base}, ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`;
    $('#save-error').textContent = '';
    this.dlg.showModal();
    $('#save-title').select();
  }
  /** The copy this bench was last saved to or opened from, if it still matches where we save now. */
  previous() {
    const s = this.lab.state.savedAs;
    if (!s) return null;
    const server = this.lab.cfg.loggedIn && this.lab.cfg.dbAvailable;
    if (server && s.where === 'server') return s;
    if (!server && s.where === 'local' && store.get('vpl.runs', []).some((r) => r.id === s.id)) return s;
    return null;
  }
  /** A short summary of the saved work (how many readings). */
  summary() {
    const a = this.lab.activity.results.analyse(this.lab.state.readings);
    return a ? { items: a.items, conclusion: a.conclusion } : null;
  }
  /** Saves the work: updates the saved copy or makes a new one, in the account or this browser. */
  async save() {
    const lab = this.lab;
    const title = $('#save-title').value.trim();
    if (!title) { $('#save-error').textContent = 'Give your saved work a name.'; return; }
    lab.saveLocal();
    const payload = {
      title, key: lab.key, mode: lab.cfg.mode, area: lab.cfg.area,
      experiment: lab.cfg.experiment?.slug || null,
      state: lab.state, readings: lab.state.readings, notebook: lab.state.notebook, results: this.summary(),
    };
    const prev = this.previous();
    const update = !!prev && this.dlg.querySelector('input[name="save-how"]:checked')?.value === 'update';
    try {
      if (lab.cfg.loggedIn && lab.cfg.dbAvailable) {
        const res = await api('api/runs.php', { action: 'save', ...payload, ...(update ? { id: prev.id } : {}) });
        lab.state.savedAs = { where: 'server', id: res.id, title };
        toast(update ? 'Saved copy updated in your account' : 'Saved to your account');
      } else {
        const runs = store.get('vpl.runs', []);
        const id = update ? prev.id : uid('run');
        lab.state.savedAs = { where: 'local', id, title };
        const entry = { id, title, key: lab.key, mode: lab.cfg.mode, area: lab.cfg.area, experiment: payload.experiment, savedAt: new Date().toISOString(), readings: lab.state.readings.length, state: lab.state };
        const rest = runs.filter((r) => r.id !== id);
        rest.unshift(entry);
        if (!store.set('vpl.runs', rest.slice(0, 40))) throw new Error('This browser is not allowing saved data. Try another browser or create an account.');
        toast(update ? 'Saved copy updated in this browser' : 'Saved in this browser');
      }
      lab.autosave();
      this.dlg.close();
      announcer.polite('Saved. Find it under My work.', { force: true });
      document.getElementById('save-status').textContent = 'Saved ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      $('#save-error').textContent = err.message;
    }
  }
}

/* ======================================================== Describe setup */
export function describeSetup(lab) {
  const items = lab.state.objects.map((o) => `<li>${esc(lab.def(o.type).describe(o, lab))}.</li>`).join('') || '<li>The bench is empty.</li>';
  const marks = lab.state.marks.filter((m) => m.label).map((m) => m.label);
  const crosses = lab.state.marks.filter((m) => m.kind === 'cross').length;
  const ev = lab.primaryEvent();
  let rays = '<p>No ray is reaching a surface.</p>';
  if (ev) {
    const r = lab.shownReading();
    const what = ev.kind === 'reflection' ? 'reflects from the plane mirror' : ev.kind === 'tir' ? 'is totally internally reflected' : ev.kind === 'refraction-in' ? 'enters the block and bends towards the normal' : 'leaves the block and bends away from the normal';
    rays = r ? `<p>The ray ${what}. Angle of incidence ${r.i} degrees; ${ev.kind === 'reflection' ? 'angle of reflection' : 'angle out'} ${r.r} degrees, measured from the normal.</p>`
      : `<p>The ray ${what}. The angles have not been measured yet: centre the protractor on the point of incidence and read it.</p>`;
  }
  if (lab.activity.describe) rays = lab.activity.describe(lab);
  $('#describe-text').innerHTML = `
    <p>Positions are measured from the centre of the paper, in centimetres: across to the right and down towards you.</p>
    <h3>Apparatus</h3><ul>${items}</ul>
    <h3>On the paper</h3><p>${marks.length ? 'Pencil lines: ' + esc(marks.join(', ')) + '.' : 'No pencil lines.'} ${crosses ? crosses + ' pencil crosses.' : ''}</p>
    <h3>Light</h3>${rays}
    <h3>Results</h3><p>${lab.state.readings.length} reading${lab.state.readings.length === 1 ? '' : 's'} recorded.</p>`;
  $('#dlg-describe').showModal();
}
