/** Shared helpers for the lab: DOM, safe browser storage, announcements, toasts, ids. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** Makes text safe to put inside HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** A short random id, e.g. "run-k3j9x2". */
export function uid(prefix = '') {
  return prefix + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
}

/** Keeps v between lo and hi. */
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** localStorage that never throws (private windows, blocked storage). */
export const store = {
  /** Reads a saved value from this browser (fallback if missing or blocked). */
  get(key, fallback = null) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch { return fallback; }
  },
  /** Writes a value to this browser; returns false if storage is blocked. */
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  },
  remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};

/** Screen reader announcements through live regions (AC-SR-03, AC-SR-05). */
let lastPolite = 0;
export const announcer = {
  mode: 'change', // 'off' | 'change'
  /** Reads a message out politely (after current speech), skipping repeats. */
  polite(text, { force = false } = {}) {
    if (this.mode === 'off' && !force) return;
    const el = document.getElementById('sr-polite');
    if (!el) return;
    const now = Date.now();
    const delay = now - lastPolite < 400 ? 400 : 0;
    lastPolite = now;
    setTimeout(() => { el.textContent = ''; requestAnimationFrame(() => { el.textContent = text; }); }, delay);
  },
  /** Reads an urgent message out straight away. */
  assertive(text) {
    const el = document.getElementById('sr-assertive');
    if (!el) return;
    el.textContent = '';
    requestAnimationFrame(() => { el.textContent = text; });
  },
};

/** Debounce: run fn once activity stops for ms milliseconds. */
export function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/** Short visual message with an optional action button (e.g. Undo). */
export function toast(text, { action, actionLabel = 'Undo', actions = [], warn = false, timeout = 5000 } = {}) {
  const zone = document.getElementById('toasts');
  if (!zone) return;
  const t = document.createElement('div');
  t.className = 'toast' + (warn ? ' warn' : '');
  t.setAttribute('role', 'status');
  t.textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = actionLabel;
    b.addEventListener('click', () => { action(); t.remove(); });
    t.appendChild(b);
  }
  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = a.label;
    b.addEventListener('click', () => { a.run(); t.remove(); });
    t.appendChild(b);
  }
  zone.appendChild(t);
  // Keep at most two messages on screen so the bench stays visible
  while (zone.children.length > 2) zone.firstElementChild.remove();
  setTimeout(() => t.remove(), timeout);
}

/** POST JSON to the PHP API with the CSRF token. */
export async function api(path, body) {
  const token = document.querySelector('meta[name="csrf-token"]')?.content || '';
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
    credentials: 'same-origin',
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok || !data || data.ok === false) {
    throw new Error((data && data.error) || `The server could not complete the request (${res.status}).`);
  }
  return data;
}

/** Trigger a file download in the browser. */
export function download(filename, text, type = 'text/csv') {
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
