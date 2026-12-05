/* Homepage preview: a ray reflecting from a plane mirror (top view of a drawing board). */
(function () {
  'use strict';
  var svg = document.getElementById('hero-demo-svg');
  var input = document.getElementById('hero-angle');
  var out = document.getElementById('hero-readout');
  if (!svg || !input) return;

  var NS = 'http://www.w3.org/2000/svg';
  var O = { x: 180, y: 200 };      // point of incidence on the mirror
  var L = 175;                      // ray length drawn
  /** Creates an SVG element with the given attributes. */
  function el(name, attrs) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }
  // Static scene: faint grid, mirror line, normal, mirror in holder
  var g = el('g', {});
  for (var x = 0; x <= 360; x += 20) g.appendChild(el('line', { x1: x, y1: 0, x2: x, y2: 260, stroke: '#e4e0d6', 'stroke-width': 1 }));
  for (var y = 0; y <= 260; y += 20) g.appendChild(el('line', { x1: 0, y1: y, x2: 360, y2: y, stroke: '#e4e0d6', 'stroke-width': 1 }));
  svg.appendChild(g);
  svg.appendChild(el('line', { x1: O.x, y1: 30, x2: O.x, y2: O.y, stroke: '#6b6f73', 'stroke-width': 1.4, 'stroke-dasharray': '5 5' }));
  var normalLabel = el('text', { x: O.x + 6, y: 42, fill: '#55595d', 'font-size': 12, 'font-family': 'Lexend, sans-serif' });
  normalLabel.textContent = 'normal';
  svg.appendChild(normalLabel);
  // mirror shadow + glass + silvering
  svg.appendChild(el('rect', { x: 64, y: O.y + 4, width: 236, height: 16, rx: 3, fill: '#000', opacity: 0.14 }));
  svg.appendChild(el('rect', { x: 60, y: O.y, width: 240, height: 9, rx: 2, fill: '#cfe1e6', stroke: '#7d9aa3' }));
  svg.appendChild(el('rect', { x: 60, y: O.y + 7, width: 240, height: 5, fill: '#5c6970' }));
  svg.appendChild(el('rect', { x: 140, y: O.y + 9, width: 80, height: 14, rx: 3, fill: '#2f3437' }));

  var arcI = el('path', { fill: 'none', stroke: '#b3461f', 'stroke-width': 1.6 });
  var arcR = el('path', { fill: 'none', stroke: '#1d6a5a', 'stroke-width': 1.6 });
  var incGlow = el('line', { stroke: '#ffcf5a', 'stroke-width': 7, opacity: 0.35, 'stroke-linecap': 'round' });
  var inc = el('line', { stroke: '#e0a100', 'stroke-width': 2.4, 'stroke-linecap': 'round' });
  var refGlow = el('line', { stroke: '#ffcf5a', 'stroke-width': 7, opacity: 0.35, 'stroke-linecap': 'round' });
  var ref = el('line', { stroke: '#e0a100', 'stroke-width': 2.4, 'stroke-dasharray': '9 5', 'stroke-linecap': 'round' });
  var box = el('g', {});
  box.appendChild(el('rect', { x: -26, y: -11, width: 36, height: 22, rx: 4, fill: '#2b3033' }));
  box.appendChild(el('rect', { x: 10, y: -4, width: 4, height: 8, fill: '#ffd77a' }));
  var lblI = el('text', { 'font-size': 13, 'font-family': 'Lexend, sans-serif', fill: '#8a3415' });
  var lblR = el('text', { 'font-size': 13, 'font-family': 'Lexend, sans-serif', fill: '#14503f' });
  [arcI, arcR, incGlow, refGlow, inc, ref, box, lblI, lblR].forEach(function (n) { svg.appendChild(n); });

  /** Point at an angle (degrees) and distance from the centre of the demo. */
  function polar(deg, len) {
    // angle measured from the normal (pointing up), left side for incident ray
    var a = deg * Math.PI / 180;
    return { x: Math.sin(a) * len, y: -Math.cos(a) * len };
  }
  /** SVG path for an arc between two angles, used to show angles i and r. */
  function arc(fromDeg, toDeg, r) {
    var p1 = polar(fromDeg, r), p2 = polar(toDeg, r);
    var large = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
    var sweep = toDeg > fromDeg ? 1 : 0;
    return 'M' + (O.x + p1.x) + ' ' + (O.y + p1.y) + ' A' + r + ' ' + r + ' 0 ' + large + ' ' + sweep + ' ' + (O.x + p2.x) + ' ' + (O.y + p2.y);
  }
  /** Redraws the home-page reflection demo for the current slider angle. */
  function render() {
    var i = Number(input.value);
    var r = i; // law of reflection for a plane mirror
    var s = polar(-i, L), e = polar(r, L);
    [inc, incGlow].forEach(function (n) { n.setAttribute('x1', O.x + s.x); n.setAttribute('y1', O.y + s.y); n.setAttribute('x2', O.x); n.setAttribute('y2', O.y); });
    [ref, refGlow].forEach(function (n) { n.setAttribute('x1', O.x); n.setAttribute('y1', O.y); n.setAttribute('x2', O.x + e.x); n.setAttribute('y2', O.y + e.y); });
    var bp = polar(-i, L + 14);
    box.setAttribute('transform', 'translate(' + (O.x + bp.x) + ' ' + (O.y + bp.y) + ') rotate(' + (90 - i) + ')');
    arcI.setAttribute('d', arc(-i, 0, 44));
    arcR.setAttribute('d', arc(0, r, 54));
    var li = polar(-i / 2, 62), lr = polar(r / 2, 74);
    lblI.setAttribute('x', O.x + li.x - 16); lblI.setAttribute('y', O.y + li.y); lblI.textContent = 'i';
    lblR.setAttribute('x', O.x + lr.x - 2); lblR.setAttribute('y', O.y + lr.y); lblR.textContent = 'r';
    out.textContent = 'i = ' + i + '°, r = ' + r + '°';
  }
  input.addEventListener('input', render);
  render();
})();
