/**
 * Lab settings: measurement display and precision, ray styles, announcements,
 * Nova's presentation, keyboard shortcuts and the optional timed practice.
 * Only settings relevant to the current experiment are shown.
 */
import { $, $$, esc, announcer, toast } from './util.js';

export const DEFAULT_SETTINGS = {
  autoMeasure: false,   // show the angle of reflection without reading the protractor
  explain: true,        // explain what each action did, under the readings
  names: true,          // apparatus names shown on the bench
  sightHints: true,     // eye-level view says when the pin images are in line
  resolution: 1,        // protractor precision in degrees
  realistic: false,     // add small reading errors
  rayStyles: true,      // dashed outgoing rays (not colour alone)
  lights: 'dim',        // room lights: 'dim' or 'on'
  announce: 'change',   // screen reader: 'change' or 'off'
  novaStyle: 'portrait',
  shortcuts: true,
  timedPractice: false,
  timerMinutes: 15,
};

export class Settings {
  /** Settings panel: lights, sound, theme, Nova's look and the timer. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.timer = null;
    this.render();
  }
  get s() { return this.lab.state.settings; }

  /** HTML for an on/off switch setting. */
  toggle(key, label, help) {
    return `<div class="setting"><label class="ctl-toggle" for="set-${key}">${esc(label)}<span class="switch"><input type="checkbox" role="switch" id="set-${key}" data-set="${key}" ${this.s[key] ? 'checked' : ''}><span></span></span></label>${help ? `<p>${esc(help)}</p>` : ''}</div>`;
  }
  /** HTML for a setting with a few choices (segmented buttons). */
  seg(key, label, options, help) {
    return `<div class="setting"><span class="ctl-label" id="lbl-${key}">${esc(label)}</span><div class="seg" role="group" aria-labelledby="lbl-${key}">${options.map(([v, t]) => `<button type="button" data-seg="${key}" data-v="${esc(String(v))}" aria-pressed="${String(this.s[key]) === String(v)}">${esc(t)}</button>`).join('')}</div>${help ? `<p>${esc(help)}</p>` : ''}</div>`;
  }

  /** Draws the Settings panel and connects its controls. */
  render() {
    const s = this.s;
    this.root.innerHTML = `
      <h3>Measurements</h3>
      ${this.toggle('autoMeasure', 'Show angles without the protractor', 'Off: you measure the angle of reflection with the protractor, as in a real practical. On: the angles are shown for you.')}
      ${this.lab.cfg.area === 'optics' ? this.toggle('sightHints', 'Hints when lining up pins', 'When you look through the glass, a note says whether the images are in line. Turn off to practise as in the exam.') : ''}
      ${this.toggle('explain', 'Explain what each action does', 'A short note under the readings says what you just did and what it changed.')}
      ${this.seg('resolution', 'Protractor precision', [[1, '1°'], [0.5, '0.5°']], 'Readings are rounded to this precision, like a real instrument.')}
      ${this.toggle('realistic', 'Realistic reading errors', 'Adds small random reading errors so your graph shows scatter, as in a real practical.')}
      <h3>Display</h3>
      <div class="setting"><span class="ctl-label" id="lbl-theme">Colour theme</span><div class="seg" role="group" aria-labelledby="lbl-theme">${[['light', 'Lab green'], ['blue', 'Classic blue'], ['dark', 'Dark'], ['', 'Match my device']].map(([v, t]) => `<button type="button" data-theme-pick="${v}" aria-pressed="${(document.documentElement.getAttribute('data-theme') || '') === v}">${t}</button>`).join('')}</div><p>Changes the colours of the whole website. In Dark, the paper on the drawing board stays white, like paper under a desk lamp.</p></div>
      ${this.toggle('names', 'Show apparatus names on the bench', 'Each piece of apparatus is labelled with its name.')}
      ${this.toggle('rayStyles', 'Dashed lines for reflected and refracted rays', 'Tells rays apart by line style as well as by label.')}
      ${this.seg('novaStyle', 'Nova appears as', [['portrait', 'Portrait'], ['compact', 'Compact']])}

      <h3>Accessibility</h3>
      ${this.seg('announce', 'Screen reader announcements', [['change', 'When readings change'], ['off', 'Off']])}
      ${this.toggle('shortcuts', 'Keyboard shortcuts', 'R record, M read the protractor, A cabinet, P pencil, L line, E eraser, H hide panels, V 3D or top view, + and − zoom, 0 recentre, arrow keys slide the view. Ctrl+Z undo, Ctrl+Y redo.')}
      <h3>Practice</h3>
      ${this.toggle('timedPractice', 'Timed practice', 'Optional countdown, like an exam practical. Off by default.')}
      <div id="timer-ctl" ${s.timedPractice ? '' : 'hidden'}>
        <div class="setting">
          <label class="ctl-label" for="set-minutes">Time allowed (minutes)</label>
          <div class="ctl-row"><input type="number" id="set-minutes" class="lab-input" min="1" max="120" step="1" value="${s.timerMinutes}"><button class="lbtn lbtn-primary" type="button" id="timer-start">${this.timer ? 'Restart' : 'Start'}</button></div>
          <p class="form-error" id="timer-err" role="alert"></p>
          ${this.timer ? '<button class="lbtn" type="button" id="timer-stop" style="margin-top:8px">Stop timer</button>' : ''}
        </div>
      </div>
      <h3>Paper</h3>
      <div class="setting"><button class="lbtn" type="button" id="clear-marks">Rub out my pencil crosses</button></div>`;

    $$('[data-set]', this.root).forEach((inp) => inp.addEventListener('change', () => {
      this.s[inp.dataset.set] = inp.checked;
      this.applied(inp.dataset.set);
    }));
    $$('[data-theme-pick]', this.root).forEach((b) => b.addEventListener('click', () => {
      const t = b.dataset.themePick;
      if (window.vplSetTheme) window.vplSetTheme(t);
      else if (t) document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
      $$('[data-theme-pick]', this.root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      this.lab.bench.refreshTheme?.();
      announcer.polite(`Colour theme: ${b.textContent}.`);
    }));
    $$('[data-seg]', this.root).forEach((b) => b.addEventListener('click', () => {
      const key = b.dataset.seg;
      this.s[key] = key === 'resolution' ? Number(b.dataset.v) : b.dataset.v;
      $$(`[data-seg="${key}"]`, this.root).forEach((x) => x.setAttribute('aria-pressed', x === b ? 'true' : 'false'));
      this.applied(key);
    }));
    $('#timer-start', this.root)?.addEventListener('click', () => this.startTimer());
    $('#timer-stop', this.root)?.addEventListener('click', () => this.stopTimer());
    $('#clear-marks', this.root).addEventListener('click', () => { this.lab.clearPencilMarks(); toast('Pencil crosses rubbed out'); });
  }

  /** Applies a setting straight away after it changes. */
  applied(key) {
    const lab = this.lab;
    if (key === 'lights') lab.bench.setLights(this.s.lights);
    if (key === 'announce') announcer.mode = this.s.announce;
    if (key === 'novaStyle') lab.nova.applyStyle();
    if (key === 'names') lab.bench.refreshTags();
    if (key === 'explain' && !this.s.explain) lab.lastAction = '';
    if (key === 'timedPractice') {
      $('#timer-ctl', this.root).hidden = !this.s.timedPractice;
      if (!this.s.timedPractice) this.stopTimer();
    }
    lab.update();
    lab.results.render();
    lab.autosave();
    announcer.polite('Setting changed.');
  }

  /** Starts the practical-exam timer. */
  startTimer() {
    const m = Number($('#set-minutes', this.root).value);
    if (!Number.isInteger(m) || m < 1 || m > 120) { $('#timer-err', this.root).textContent = 'Choose a whole number of minutes from 1 to 120.'; return; }
    this.s.timerMinutes = m;
    this.stopTimer(false);
    const end = Date.now() + m * 60000;
    const el = document.getElementById('timer');
    el.hidden = false;
    el.classList.remove('done');
    // Counts down one second and warns when time is nearly up.
    const tick = () => {
      const left = Math.max(0, end - Date.now());
      const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
      el.textContent = `${mm}:${String(ss).padStart(2, '0')}`;
      el.setAttribute('aria-label', `Time left: ${mm} minutes ${ss} seconds`);
      if (left === 0) {
        this.stopTimer(false);
        el.classList.add('done');
        el.textContent = "Time's up";
        announcer.assertive('Time is up for this practice.');
        toast("Time's up. You can keep working; this was only practice.", { timeout: 8000 });
      }
    };
    tick();
    this.timer = setInterval(tick, 1000);
    announcer.polite(`Timer started: ${m} minutes.`, { force: true });
    this.render();
  }
  /** Timer button in the top bar: open the practice timer controls. */
  showTimer() {
    if (!this.s.timedPractice) { this.s.timedPractice = true; this.render(); }
    const box = $('#timer-ctl', this.root);
    box.hidden = false;
    box.scrollIntoView({ block: 'center' });
    setTimeout(() => $('#set-minutes', this.root)?.focus(), 80);
  }
  /** Stops the timer. */
  stopTimer(rerender = true) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (rerender) { document.getElementById('timer').hidden = true; this.render(); }
  }
}
