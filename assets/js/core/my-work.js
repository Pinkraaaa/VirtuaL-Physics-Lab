/* My work page: lists work saved in this browser and lets signed-in students manage saved runs. */
(function () {
  'use strict';
  var AREAS = window.VPL_AREAS || {};
  var EXPS = window.VPL_EXPERIMENTS || {};
  var loggedIn = document.body.getAttribute('data-logged-in') === '1';
  var token = (document.querySelector('meta[name="csrf-token"]') || {}).content || '';

  /** Reads a saved value from this browser's storage (fallback if missing or blocked). */
  function get(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; }
  }
  /** Writes a value to this browser's storage; returns false if storage is blocked. */
  function set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  /** Makes text safe to put inside HTML. */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  /** The lab page address for a saved experiment key. */
  function labUrl(key) {
    return key.indexOf('independent:') === 0 ? 'lab.php?area=' + encodeURIComponent(key.split(':')[1]) + '&mode=independent' : 'lab.php?exp=' + encodeURIComponent(key);
  }
  /** Which area (optics, mechanics ...) a saved experiment belongs to. */
  function areaOf(key, area) { return area || (key.indexOf('independent:') === 0 ? key.split(':')[1] : 'optics'); }
  /** A readable name for a saved experiment key. */
  function nameOf(key) { return key.indexOf('independent:') === 0 ? (AREAS[key.split(':')[1]] || '') + ' independent lab' : (EXPS[key] || key); }
  /**
   * A styled, accessible dialog in place of window.confirm and window.alert (UX audit).
   * ask(title, text, okLabel) resolves true or false; with no okLabel it is a simple notice.
   */
  var dlg = document.createElement('dialog');
  dlg.className = 'site-dialog';
  dlg.setAttribute('aria-labelledby', 'mw-dlg-title');
  dlg.innerHTML = '<h2 id="mw-dlg-title"></h2><p id="mw-dlg-text"></p><div class="cluster site-dialog-foot"><button class="btn" type="button" data-no>Cancel</button><button class="btn btn-danger" type="button" data-yes>Delete</button></div>';
  document.body.appendChild(dlg);
  function ask(title, text, okLabel) {
    return new Promise(function (resolve) {
      var opener = document.activeElement;
      dlg.querySelector('#mw-dlg-title').textContent = title;
      dlg.querySelector('#mw-dlg-text').textContent = text;
      var yes = dlg.querySelector('[data-yes]'), no = dlg.querySelector('[data-no]');
      yes.hidden = !okLabel; yes.textContent = okLabel || '';
      no.textContent = okLabel ? 'Cancel' : 'OK';
      // Closes the dialog, puts focus back where it was and reports the answer.
      function done(v) { yes.onclick = no.onclick = null; dlg.onclose = null; if (dlg.open) dlg.close(); if (opener && opener.focus) opener.focus(); resolve(v); }
      yes.onclick = function () { done(true); };
      no.onclick = function () { done(false); };
      dlg.onclose = function () { done(false); };
      dlg.showModal();
      no.focus();
    });
  }

  /** Sends a request to api/runs.php with the security token and returns the JSON answer. */
  function post(body) {
    return fetch('api/runs.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.ok) throw new Error(d.error || 'Request failed'); return d; }); });
  }

  // Saved in this browser
  var localWrap = document.getElementById('local-runs');
  /** Lists the experiments saved in this browser, with Open, Copy and Delete buttons. */
  function renderLocal() {
    var runs = get('vpl.runs', []);
    if (!runs.length) {
      localWrap.innerHTML = '<p class="empty-state">Nothing saved in this browser yet.</p>';
      return;
    }
    localWrap.innerHTML = runs.map(function (r) {
      var area = areaOf(r.key, r.area);
      return '<article class="work-item" data-area="' + esc(area) + '">' +
        '<div><h3>' + esc(r.title) + '</h3><p>' + esc(AREAS[area] || '') + ' · ' + (r.mode === 'guided' ? 'Guided experiment' : 'Independent lab') + ' · ' + (r.readings || 0) + ' readings · saved ' + esc(new Date(r.savedAt).toLocaleString()) + '</p></div>' +
        '<div class="exp-actions">' +
        '<a class="btn btn-sm btn-primary" href="' + labUrl(r.key) + '&local=' + encodeURIComponent(r.id) + '">Open<span class="visually-hidden">: ' + esc(r.title) + '</span></a>' +
        (loggedIn ? '<button class="btn btn-sm" type="button" data-copy="' + esc(r.id) + '">Copy to my account</button>' : '') +
        '<button class="btn btn-sm btn-danger" type="button" data-del-local="' + esc(r.id) + '">Delete<span class="visually-hidden">: ' + esc(r.title) + '</span></button>' +
        '</div></article>';
    }).join('');
  }
  renderLocal();

  // After signing up: offer to copy every browser save into the account at once
  var pending = get('vpl.runs', []);
  if (loggedIn && pending.length && localWrap) {
    var bar = document.createElement('div');
    bar.className = 'alert alert-info copy-all';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span>You have ' + pending.length + ' experiment' + (pending.length === 1 ? '' : 's') + ' saved in this browser only.</span> <button class="btn btn-sm btn-primary" type="button">Copy all to my account</button>';
    localWrap.parentNode.insertBefore(bar, localWrap);
    bar.querySelector('button').addEventListener('click', function (e) {
      var btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Copying…';
      pending.reduce(function (chain, r) {
        return chain.then(function () { return post({ action: 'save', title: r.title, mode: r.mode, area: areaOf(r.key, r.area), experiment: r.mode === 'guided' ? r.key : null, state: r.state, readings: r.state.readings || [], notebook: r.state.notebook || '' }); });
      }, Promise.resolve())
        .then(function () { location.reload(); })
        .catch(function (err) { btn.disabled = false; btn.textContent = 'Copy all to my account'; ask('Could not copy everything', err.message); });
    });
  }

  localWrap.addEventListener('click', function (e) {
    var del = e.target.closest('[data-del-local]');
    var copy = e.target.closest('[data-copy]');
    if (del) {
      var id = del.getAttribute('data-del-local');
      var runs = get('vpl.runs', []);
      var run = runs.filter(function (r) { return r.id === id; })[0];
      if (!run) return;
      ask('Delete this saved experiment?', '"' + run.title + '" will be removed from this browser. This cannot be undone.', 'Delete').then(function (ok) {
        if (!ok) return;
        set('vpl.runs', get('vpl.runs', []).filter(function (r) { return r.id !== id; }));
        renderLocal();
      });
    }
    if (copy) {
      var r = get('vpl.runs', []).filter(function (x) { return x.id === copy.getAttribute('data-copy'); })[0];
      if (!r) return;
      copy.disabled = true;
      copy.textContent = 'Copying…';
      post({ action: 'save', title: r.title, mode: r.mode, area: areaOf(r.key, r.area), experiment: r.mode === 'guided' ? r.key : null, state: r.state, readings: r.state.readings || [], notebook: r.state.notebook || '' })
        .then(function () { location.reload(); })
        .catch(function (err) { copy.disabled = false; copy.textContent = 'Copy to my account'; ask('Could not copy', err.message); });
    }
  });

  // Server runs: delete
  var serverWrap = document.getElementById('server-runs');
  if (serverWrap) {
    serverWrap.addEventListener('click', function (e) {
      var b = e.target.closest('[data-delete-run]');
      if (!b) return;
      var item = b.closest('.work-item');
      var title = item.querySelector('h3').textContent;
      ask('Delete this saved experiment?', '"' + title + '" will be removed from your account. This cannot be undone.', 'Delete').then(function (ok) {
        if (!ok) return;
        b.disabled = true;
        post({ action: 'delete', id: Number(b.getAttribute('data-delete-run')) })
          .then(function () { item.remove(); })
          .catch(function (err) { b.disabled = false; ask('Could not delete', err.message); });
      });
    });
  }

  // Autosaved benches
  var auto = document.getElementById('autosaves');
  var rows = [];
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf('vpl.lab.') === 0) {
        var st = get(k, null);
        if (st && st.key) { st.storeKey = k; rows.push(st); }
      }
    }
  } catch (e) { /* storage blocked */ }
  // Each unfinished lab can be continued or cleared (UX audit: autosaves could not be removed before)
  function renderAuto() {
    auto.innerHTML = rows.length ? rows.map(function (st) {
      var area = areaOf(st.key);
      return '<article class="work-item" data-area="' + esc(area) + '"><div><h3>' + esc(nameOf(st.key)) + '</h3><p>' + (st.readings ? st.readings.length : 0) + ' readings · notebook ' + (st.notebook && st.notebook.trim() ? 'started' : 'empty') + '</p></div>' +
        '<div class="exp-actions"><a class="btn btn-sm btn-primary" href="' + labUrl(st.key) + '">Continue<span class="visually-hidden">: ' + esc(nameOf(st.key)) + '</span></a>' +
        '<button class="btn btn-sm btn-danger" type="button" data-clear-auto="' + esc(st.storeKey) + '">Clear<span class="visually-hidden">: ' + esc(nameOf(st.key)) + '</span></button></div></article>';
    }).join('') : '<p class="empty-state">No lab sessions in this browser yet.</p>';
  }
  renderAuto();
  auto.addEventListener('click', function (e) {
    var b = e.target.closest('[data-clear-auto]');
    if (!b) return;
    var k = b.getAttribute('data-clear-auto');
    ask('Clear this lab session?', 'The bench, readings and notebook for "' + b.closest('.work-item').querySelector('h3').textContent + '" will be cleared from this browser. Work you saved to My work is kept.', 'Clear').then(function (ok) {
      if (!ok) return;
      try { localStorage.removeItem(k); } catch (err) { /* storage blocked */ }
      rows = rows.filter(function (r) { return r.storeKey !== k; });
      renderAuto();
    });
  });
})();
