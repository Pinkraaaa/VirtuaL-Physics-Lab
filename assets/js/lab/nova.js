/**
 * Nova, the laboratory assistant.
 * Rule-based: answers come from prepared notes for the current experiment plus the live bench
 * state. Nova is NOT connected to an AI service, and the panel says so.
 */
import { esc, announcer } from './util.js';

const PORTRAIT = `
<svg viewBox="0 0 120 120" role="img" aria-label="Nova, a laboratory assistant in a white lab coat">
  <defs>
    <linearGradient id="nv-skin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d5a3b"/><stop offset="1" stop-color="#6f4128"/></linearGradient>
    <linearGradient id="nv-coat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7f8f7"/><stop offset="1" stop-color="#d9dedc"/></linearGradient>
    <radialGradient id="nv-hair" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="#2b201c"/><stop offset="1" stop-color="#151010"/></radialGradient>
    <linearGradient id="nv-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8f0fb"/><stop offset="1" stop-color="#d4e3f7"/></linearGradient>
  </defs>
  <rect width="120" height="120" fill="url(#nv-bg)"/>
  
  <!-- hair (natural, rounded) -->
  <path d="M30 50c-3-20 12-35 30-35s33 15 30 35c-1 8-4 13-7 16l-46 0c-3-3-6-8-7-16z" fill="url(#nv-hair)"/>
  <!-- neck -->
  <path d="M52 72h16v14c-4 3-12 3-16 0z" fill="#6a3d26"/>
  <!-- coat and top -->
  <path d="M14 120c2-17 12-27 28-31l10-3c4 4 12 4 16 0l10 3c16 4 26 14 28 31z" fill="url(#nv-coat)"/>
  <path d="M52 86l8 16 8-16c-3 2-13 2-16 0z" fill="#2c7a6b"/>
  <path d="M42 89l18 31-6 0-16-27zM78 89l-18 31 6 0 16-27z" fill="#e8ecea" stroke="#c3cac7" stroke-width=".6"/>
  <rect x="79" y="102" width="14" height="8" rx="1.5" fill="#fff" stroke="#b9c1be" stroke-width=".6"/>
  <rect x="81" y="104.5" width="10" height="1.4" fill="#2c7a6b"/><rect x="81" y="107" width="7" height="1" fill="#9aa5a1"/>
  <!-- head -->
  <ellipse cx="60" cy="52" rx="17.5" ry="21" fill="url(#nv-skin)"/>
  <ellipse cx="42.6" cy="55" rx="2.8" ry="4" fill="#6f4128"/><ellipse cx="77.4" cy="55" rx="2.8" ry="4" fill="#6f4128"/>
  <circle cx="42.5" cy="60.5" r="1.3" fill="#e8c46a"/><circle cx="77.5" cy="60.5" r="1.3" fill="#e8c46a"/>
  <!-- hairline -->
  <path d="M42.5 47c2-12 10-18 17.5-18s15.5 6 17.5 18c-4-6-10-9-17.5-9s-13.5 3-17.5 9z" fill="url(#nv-hair)"/>
  <!-- brows, eyes -->
  <path d="M49 46.5c2.5-1.6 5.5-1.8 8-.6M63 45.9c2.5-1.2 5.5-1 8 .6" stroke="#1e1512" stroke-width="1.3" stroke-linecap="round" fill="none"/>
  <ellipse cx="53.5" cy="51.5" rx="2.4" ry="1.7" fill="#fff" opacity=".9"/><ellipse cx="66.5" cy="51.5" rx="2.4" ry="1.7" fill="#fff" opacity=".9"/>
  <circle cx="53.7" cy="51.6" r="1.35" fill="#241815"/><circle cx="66.7" cy="51.6" r="1.35" fill="#241815"/>
  <circle cx="54.2" cy="51.1" r=".45" fill="#fff"/><circle cx="67.2" cy="51.1" r=".45" fill="#fff"/>
  <!-- nose and smile -->
  <path d="M59 54.5c-.6 3-1.6 5-2.4 6 1.4.9 3.4 1 4.8.4" stroke="#5a3220" stroke-width=".9" fill="none" stroke-linecap="round"/>
  <path d="M54.5 64.2c3.4 2.6 7.6 2.6 11 0" stroke="#4d221a" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  <path d="M55.6 64.6c3 1.5 5.8 1.5 8.8 0" stroke="#a8645a" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".7"/>
  <!-- safety glasses resting on head -->
  <path d="M45 37c5-3 25-3 30 0" stroke="#bfe3dc" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".85"/>
</svg>`;

export class Nova {
  /** Sets up Nova, the lab helper: knows the experiment and builds the chat panel. */
  constructor(lab, root) {
    this.lab = lab;
    this.root = root;
    this.k = lab.activity.nova;
    this.started = false;
    this.render();
  }
  /** Portrait or Compact look. Only a class changes, so the conversation stays (UX audit B7). */
  applyStyle() { this.root.classList.toggle('nova-compact', this.lab.state.settings.novaStyle === 'compact'); }
  /** Builds Nova's panel once: header, quick buttons, topic chips, the conversation log and the question box. */
  render() {
    this.applyStyle();
    if (this.log) return;
    const topics = (this.k.faq || []).filter((f) => f.topic);
    this.root.innerHTML = `
      <div class="nova-hero">
        <div class="nova-portrait">${PORTRAIT}</div>
        <div><h2 id="nova-title">Nova</h2><p>Laboratory assistant for ${esc(this.lab.cfg.experiment ? this.lab.cfg.experiment.title : this.lab.cfg.areaName)}</p></div>
      </div>
      <p class="nova-disclaimer">Nova gives prepared answers about this experiment and reads your bench. It is not connected to an AI service.</p>
      <details class="nova-suggest" id="nova-suggest" open>
      <summary>Suggested questions</summary>
      <div class="nova-quick" role="group" aria-label="Ask Nova">
        <button class="lbtn" type="button" data-ask="explain">Explain this experiment</button>
        <button class="lbtn" type="button" data-ask="hint">Give me a hint</button>
        ${this.lab.guide ? '<button class="lbtn" type="button" data-ask="step">Guide me through this step</button>' : ''}
        <button class="lbtn" type="button" data-ask="reading">Explain this reading</button>
      </div>
      ${topics.length ? `<div class="nova-topics" role="group" aria-label="Topics Nova knows about">${topics.map((f, k) => `<button class="chip-btn" type="button" data-topic="${k}">${esc(f.topic)}</button>`).join('')}</div>` : ''}
      </details>
      <div class="nova-log" id="nova-log" role="log" aria-live="polite" aria-label="Conversation with Nova"></div>
      <form class="nova-form" id="nova-form">
        <label class="visually-hidden" for="nova-q">Ask Nova a question</label>
        <input id="nova-q" type="text" autocomplete="off" placeholder="Ask about this experiment, e.g. what is the normal?">
        <button class="lbtn lbtn-primary" type="submit">Ask</button>
      </form>`;
    this.log = this.root.querySelector('#nova-log');
    this.root.querySelectorAll('[data-ask]').forEach((b) => b.addEventListener('click', () => this.ask(b.dataset.ask, b.textContent)));
    this.root.querySelectorAll('[data-topic]').forEach((b) => b.addEventListener('click', () => {
      const f = topics[Number(b.dataset.topic)];
      this.user(f.topic);
      this.say([f.answer]);
    }));
    this.root.querySelector('#nova-q').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.root.querySelector('#nova-form').requestSubmit(); }
    });
    this.root.querySelector('#nova-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.root.querySelector('#nova-q');
      const q = inp.value.trim();
      if (!q) return;
      inp.value = '';
      this.ask('question', q);
    });
    this.started = false;
  }
  /** Runs when Nova's panel opens; says hello the first time. */
  onOpen() {
    if (!this.started) {
      this.started = true;
      this.say([`Hello, I'm Nova. Ask me about the experiment, or use the buttons above. I can see what is on your bench.`]);
    }
  }
  /** Adds Nova's reply (one or more paragraphs) to the conversation and reads it out. */
  say(paragraphs) {
    const div = document.createElement('div');
    div.className = 'msg msg-nova';
    div.innerHTML = paragraphs.map((p) => `<p>${esc(p)}</p>`).join('');
    this.log.appendChild(div);
    this.log.scrollTop = this.log.scrollHeight;
  }
  /** Adds the student's question to the conversation. */
  user(text) {
    // Fold the suggestions after the first question so the answer has room (they open again with one click)
    const sug = this.root.querySelector('#nova-suggest');
    if (sug && sug.open && !this.folded) { this.folded = true; sug.open = false; }
    const div = document.createElement('div');
    div.className = 'msg msg-user';
    div.textContent = text;
    this.log.appendChild(div);
  }
  /** Handles a quick button (Hint, Check my reading ...): shows the question, then the answer. */
  ask(kind, label) {
    this.started = true;
    this.user(label);
    const answer = this.answer(kind, label);
    setTimeout(() => this.say(answer), 180);
  }

  /** Chooses Nova's answer for a kind of question. */
  answer(kind, q) {
    const lab = this.lab;
    if (kind === 'explain') return this.k.explain;
    if (kind === 'step' && lab.guide) {
      const i = lab.guide.index;
      const st = lab.activity.steps[i];
      const res = st.check(lab);
      return [`Step ${i + 1}: ${st.title}.`, st.body, res === true ? 'You have done this step. Press "Next step" on the procedure card when you are ready.' : `What to do now: ${res}`];
    }
    if (kind === 'hint') return this.hint();
    if (kind === 'reading') return this.reading();
    return this.faq(q);
  }

  /** A hint for the next thing to do, based on what is on the bench. */
  hint() {
    const lab = this.lab;
    if (lab.guide) {
      const i = lab.guide.index;
      const res = lab.activity.steps[i].check(lab);
      if (res !== true) return [res];
      if (i < lab.activity.steps.length - 1) return ['This step is complete. Move on to the next step on the procedure card.'];
      return ['You have finished the procedure. Extension: keep the ray fixed and turn the mirror by 10°. How far does the reflected ray turn?'];
    }
    if (lab.activity.nova.hint) return lab.activity.nova.hint(lab);
    const sources = lab.sources();
    if (!sources.length) return ['Open the apparatus cabinet and add a ray box or the laser pointer.'];
    if (!sources.some((s) => s.props.on)) return ['Select your light source and switch it on.'];
    if (!lab.primaryEvent()) return ['Your ray is not meeting a mirror or block. Add a plane mirror and place it across the ray, or select the ray box and change its direction.'];
    if (lab.state.readings.length < 3) return ['Take several readings at different angles. Select the ray box and change "Angle of incidence", then press Record each time.'];
    return ['Open Results and look at your graph. Is it a straight line? What is its gradient telling you?'];
  }

  /** Nova's comment on the latest reading (is it sensible, what to check). */
  reading() {
    const lab = this.lab;
    if (lab.activity.nova.reading) return lab.activity.nova.reading(lab);
    const ev = lab.primaryEvent();
    if (!ev) return ['There is no reading yet, because no ray is meeting a mirror or block. Aim the ray at a surface first.'];
    const r = lab.shownReading();
    if (!r) return ['You have not measured this set-up yet. Select the protractor, centre it on the point where the ray meets the surface, and press "Read the protractor". Then ask me again and I will explain your reading.'];
    const res = lab.state.settings.resolution;
    const prec = `Readings are rounded to ${res}°, the precision of the protractor.`;
    if (ev.kind === 'reflection') {
      return [
        `The incident ray meets the mirror at ${r.i}° to the normal, so the angle of incidence i is ${r.i}°.`,
        `The reflected ray leaves at ${r.r}° to the normal on the other side, so the angle of reflection r is ${r.r}°.`,
        r.i === r.r ? 'They are equal, exactly as the second law of reflection predicts: i equals r.' : `They differ by ${Math.abs(r.i - r.r).toFixed(1)}°, which comes from rounding or reading error. The exact angles are equal.`,
        prec,
      ];
    }
    if (ev.kind === 'tir') {
      return [`Inside the block the ray meets the surface at ${r.i}° to the normal. That is more than the critical angle (about 41.8° for glass), so no light escapes: it is totally internally reflected at ${r.r}°.`, prec];
    }
    const n = Math.sin(ev.i * Math.PI / 180) / Math.sin(ev.out * Math.PI / 180);
    if (ev.kind === 'refraction-in') {
      return [`The ray enters the block at i = ${r.i}° and bends towards the normal, to r = ${r.r}°.`, `sin i divided by sin r is ${Number.isFinite(n) ? n.toFixed(2) : 'undefined at 0°'}: that is the refractive index n of the block (Snell's law).`, prec];
    }
    return [`The ray leaves the block, meeting the surface at ${r.i}° inside and bending away from the normal to ${r.r}° in air.`, prec];
  }

  /** Answers a typed question by matching its words with the experiment's question list. */
  faq(q) {
    const text = q.toLowerCase();
    let best = null, bestScore = 0;
    for (const item of this.k.faq) {
      const score = item.keys.reduce((s, k) => s + (text.includes(k) ? k.length : 0), 0);
      if (score > bestScore) { best = item; bestScore = score; }
    }
    if (/reading|value|angle now|what does it say/.test(text)) return this.reading();
    if (/hint|stuck|help|what do i do|next/.test(text)) return this.hint();
    if (best) return [best.answer];
    return [
      "I don't have a prepared answer for that. I can explain the experiment, give hints, talk you through the current step, or explain the reading on your bench.",
      'Try asking about the normal, the laws of reflection, how to read the protractor, or how to plot the graph.',
    ];
  }
}

/** Reads Nova's words out to screen reader users. */
export function announceNova(text) { announcer.polite(text); }
