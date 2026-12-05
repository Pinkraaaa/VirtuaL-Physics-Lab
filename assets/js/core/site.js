/* Site-wide behaviour: mobile navigation, colour theme menu, back links, password Show/Hide buttons and quick checks on the log in and register forms. */
(function () {
  'use strict';

  // Back links: go back in the browser history when the visitor came from another page of this site,
  // otherwise follow the link to the parent page.
  // Back links now simply follow their href, so "Back to Waves and Optics" always goes there (UX audit, flow 1).
  // The browser's own Back button still returns to wherever the student came from.

  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        nav.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  // Theme menu: Lab green (default), Classic blue, Dark, or follow the device. Stored only in this browser.
  var THEMES = [
    ['light', 'Lab green', 'linear-gradient(135deg,#f5f2ec 50%,#1d6a5a 50%)'],
    ['blue', 'Classic blue', 'linear-gradient(135deg,#ffffff 50%,#1c5fb8 50%)'],
    ['dark', 'Dark', 'linear-gradient(135deg,#121716 50%,#5cc4a6 50%)'],
    ['', 'Match my device', 'linear-gradient(135deg,#f5f2ec 50%,#121716 50%)']
  ];
  window.vplSetTheme = function (t) {
    if (t) document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    try { if (t) localStorage.setItem('vpl.theme', t); else localStorage.removeItem('vpl.theme'); } catch (e) {}
  };
  var themeBtn = document.querySelector('.theme-toggle');
  if (themeBtn) {
    var wrap = document.createElement('div');
    wrap.className = 'theme-menu-wrap';
    themeBtn.parentNode.insertBefore(wrap, themeBtn);
    wrap.appendChild(themeBtn);
    var menu = document.createElement('div');
    menu.className = 'theme-menu';
    menu.id = 'theme-menu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Colour theme');
    menu.hidden = true;
    menu.innerHTML = '<p aria-hidden="true">Colour theme</p>' + THEMES.map(function (t) {
      return '<button type="button" role="menuitemradio" data-theme-pick="' + t[0] + '"><span class="theme-swatch" style="background:' + t[2] + '"></span>' + t[1] + '</button>';
    }).join('');
    wrap.appendChild(menu);
    themeBtn.setAttribute('aria-haspopup', 'true');
    themeBtn.setAttribute('aria-controls', 'theme-menu');
    // Updates the theme button and menu so they show the current choice.
    var sync = function () {
      var cur = document.documentElement.getAttribute('data-theme') || '';
      var name = 'Match my device';
      menu.querySelectorAll('[data-theme-pick]').forEach(function (b) {
        var on = b.getAttribute('data-theme-pick') === cur;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        if (on) name = b.textContent;
      });
      themeBtn.setAttribute('aria-label', 'Colour theme: ' + name);
      themeBtn.title = 'Colour theme: ' + name;
      themeBtn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
    };
    // Hides the theme menu; optionally puts focus back on its button.
    var close = function (focus) { menu.hidden = true; sync(); if (focus) themeBtn.focus(); };
    sync();
    themeBtn.addEventListener('click', function () {
      menu.hidden = !menu.hidden; sync();
      if (!menu.hidden) (menu.querySelector('[aria-checked="true"]') || menu.querySelector('button')).focus();
    });
    menu.addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme-pick]');
      if (!b) return;
      window.vplSetTheme(b.getAttribute('data-theme-pick'));
      close(true);
    });
    menu.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(menu.querySelectorAll('button'));
      var i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
    document.addEventListener('click', function (e) { if (!menu.hidden && !wrap.contains(e.target)) close(false); });
  }

  // Show/hide password buttons (UX audit, flow 4): one next to every password box
  var pws = document.querySelectorAll('input[type="password"]');
  for (var p = 0; p < pws.length; p++) {
    (function (inp) {
      var wrap = document.createElement('div');
      wrap.className = 'pw-wrap';
      inp.parentNode.insertBefore(wrap, inp);
      wrap.appendChild(inp);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pw-toggle';
      btn.textContent = 'Show';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Show password');
      btn.addEventListener('click', function () {
        var show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        btn.textContent = show ? 'Hide' : 'Show';
        btn.setAttribute('aria-pressed', String(show));
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      });
      wrap.appendChild(btn);
    })(pws[p]);
  }

  // Quick checks before an account form is sent, so typed passwords are not lost on a round trip
  var authForms = document.querySelectorAll('.auth-card form');
  for (var f = 0; f < authForms.length; f++) {
    authForms[f].addEventListener('submit', function (e) {
      var form = e.currentTarget, first = null;
      form.querySelectorAll('.inline-error').forEach(function (n) { n.remove(); });
      form.querySelectorAll('[aria-invalid="true"]').forEach(function (n) { n.removeAttribute('aria-invalid'); });
      // Shows a message under a field that needs fixing and marks it invalid for screen readers.
      function bad(inp, msg) {
        var id = inp.id + '-inline';
        var p = document.createElement('p');
        p.className = 'inline-error field-error'; p.id = id; p.textContent = msg;
        (inp.closest('.pw-wrap') || inp).insertAdjacentElement('afterend', p);
        inp.setAttribute('aria-invalid', 'true');
        inp.setAttribute('aria-describedby', ((inp.getAttribute('aria-describedby') || '') + ' ' + id).trim());
        if (!first) first = inp;
      }
      form.querySelectorAll('input[required]').forEach(function (inp) {
        var label = (form.querySelector('label[for="' + inp.id + '"]') || {}).textContent || 'This field';
        if (!inp.value.trim()) bad(inp, label.trim() + ' is required.');
        else if (inp.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(inp.value.trim())) bad(inp, 'Enter an email address like name@example.com.');
        else if (inp.minLength > 0 && inp.value.length < inp.minLength) bad(inp, label.trim() + ' must be at least ' + inp.minLength + ' characters.');
      });
      var pw = form.querySelector('#password'), cf = form.querySelector('#confirm');
      if (pw && cf && cf.value && pw.value !== cf.value) bad(cf, 'The two passwords do not match.');
      if (first) { e.preventDefault(); first.focus(); }
    });
  }

  // "On this page" list: highlight the section the student is reading as they scroll
  var toc = document.querySelector('.toc');
  if (toc && 'IntersectionObserver' in window) {
    var links = toc.querySelectorAll('a[href^="#"]');
    var sections = [];
    for (var t = 0; t < links.length; t++) {
      var sec = document.getElementById(links[t].getAttribute('href').slice(1));
      if (sec) sections.push(sec);
    }
    var mark = function (id) {
      for (var k = 0; k < links.length; k++) {
        if (links[k].getAttribute('href') === '#' + id) links[k].setAttribute('aria-current', 'location');
        else links[k].removeAttribute('aria-current');
      }
    };
    // Picks the last section whose heading has passed the top quarter of the screen
    var pick = function () {
      var current = sections[0], line = window.innerHeight * 0.25;
      for (var k = 0; k < sections.length; k++) if (sections[k].getBoundingClientRect().top <= line) current = sections[k];
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = sections[sections.length - 1];
      if (current) mark(current.id);
    };
    var io = new IntersectionObserver(pick, { rootMargin: '0px 0px -60% 0px' });
    sections.forEach(function (s2) { io.observe(s2); });
    window.addEventListener('scroll', pick, { passive: true });
    pick();
  }
})();
