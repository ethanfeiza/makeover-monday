(function () {
'use strict';
var NS = 'http://www.w3.org/2000/svg';
var PAL = { // read from CSS variables, the only color source
  delay: css('--delay'), canc: css('--canc'), sel: css('--sel'), ink: css('--ink'), ink2: css('--ink2'),
  frame: css('--frame'), frameHi: css('--frame-hi'), sand: css('--sand'), sandLt: css('--sand-lt'), sandDk: css('--sand-dk')
};
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function el(tag, attrs, parent, text) {
  var e = document.createElementNS(NS, tag);
  for (var k in (attrs || {})) e.setAttribute(k, attrs[k]);
  if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
function h(tag, cls, parent, text) {
  var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text;
  if (parent) parent.appendChild(e); return e;
}
function $(id) { return document.getElementById(id); }
var pct = function (v, d) { return (v * 100).toFixed(d === undefined ? 0 : d) + '%'; };
var num = function (v) { return Math.round(v).toLocaleString('en-US'); };
var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function dlabel(s) { return MON[+s.slice(5, 7) - 1] + ' ' + (+s.slice(8, 10)); }
var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// render hook: ?frame=1000x617 pins the page to the frame size (headless Chrome reports a shorter viewport than it paints)
(function () { var m = location.search.match(/[?&]frame=(\d+)x(\d+)/); if (m) { var a = document.getElementById('app'); a.style.width = m[1] + 'px'; a.style.height = m[2] + 'px'; } })();
var D, airlines, byName = {}, selected, TOPN = 10, anim = null;
var hg = null; // hourglass nodes

fetch('../data/data.json').then(function (r) { return r.json(); }).then(function (d) {
  D = d; airlines = d.airlines;
  airlines.forEach(function (a) { byName[a.name] = a; });
  // default: highest raw delay %
  var def = airlines.slice().sort(function (a, b) { return b.pctDelayed - a.pctDelayed; })[0].name;
  var hn = decodeURIComponent((location.hash.match(/airline=([^&]+)/) || [])[1] || '');
  selected = byName[hn] ? hn : def;
  buildSelect();
  renderAll(false); renderAll(true); // first pass settles layout so charts measure their final boxes
  var t, sig = sizes();
  function sizes() { return ['hg-chart', 'bar-chart', 'map-chart', 'bub-chart', 'sp-delays'].map(function (i) { return $(i).clientWidth + 'x' + $(i).clientHeight; }).join(); }
  function again() { clearTimeout(t); t = setTimeout(function () { var n = sizes(); if (n === sig) return; sig = n; var a = !!anim; renderAll(false); renderAll(a); }, 100); }
  addEventListener('resize', again);
  if (window.ResizeObserver) { var ro = new ResizeObserver(again); ['hg-chart', 'bar-chart', 'map-chart', 'bub-chart'].forEach(function (i) { ro.observe($(i)); }); }
  bindTips();
}).catch(function (e) { console.error(e); });

function renderAll(animate) {
  renderComment();
  renderSpark($('sp-delays'), 'delays', 'Delays', PAL.delay);
  renderSpark($('sp-canc'), 'cancellations', 'Cancellations', PAL.canc);
  renderBars();
  renderBubbles();
  renderMap();
  buildHourglass();
  setSelection(selected, animate);
}

/* ---------- selection ---------- */
function select(name, animate) {
  if (!byName[name]) return;
  selected = name;
  history.replaceState(null, '', '#airline=' + encodeURIComponent(name));
  $('hg-select').value = name;
  renderBars(); renderBubbles();
  setSelection(name, animate !== false);
}
function buildSelect() {
  var s = $('hg-select');
  airlines.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (a) {
    var o = document.createElement('option'); o.value = a.name; o.textContent = a.name; s.appendChild(o);
  });
  s.addEventListener('change', function () { select(s.value, true); });
}

/* ---------- commentary ---------- */
function renderComment() {
  var p = $('subtitle'); p.textContent = '';
  p.appendChild(document.createTextNode('Across 4 days in November 2026, the airline industry across the United States saw a heavy disruption.'));
  p.appendChild(document.createElement('br'));
  h('span', 'dl', p, 'Delays'); p.appendChild(document.createTextNode(' more than tripled, and '));
  h('span', 'dc', p, 'cancellations'); p.appendChild(document.createTextNode(' exceeded 93x normal behavior in two days.'));
}

/* ---------- sparklines ---------- */
function renderSpark(host, key, label, color) {
  host.textContent = '';
  h('div', 'ttl', host, label);
  var box = h('div', 'chart', host);
  var W = box.clientWidth, H = box.clientHeight;
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img',
    'aria-label': label + ' per day, ' + D.daily.map(function (d) { return dlabel(d.date) + ' ' + d[key]; }).join(', ') }, box);
  var vals = D.daily.map(function (d) { return d[key]; });
  var mx = 11200, padL = 20, padR = 46, top = 16, bot = H - 16;
  var x = function (i) { return padL + i * (W - padL - padR) / (vals.length - 1); };
  var y = function (v) { return bot - (v / mx) * (bot - top); };
  el('line', { x1: padL - 12, x2: W - padR + 12, y1: bot + 4, y2: bot + 4, class: 'axis' }, svg);
  el('polyline', { points: vals.map(function (v, i) { return x(i) + ',' + y(v); }).join(' '), fill: 'none', stroke: color,
    'stroke-width': 1.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
  vals.forEach(function (v, i) {
    var last = i === vals.length - 1;
    var g = el('g', { class: 'pt', 'data-tip': 'day:' + key + ':' + i }, svg);
    el('circle', { cx: x(i), cy: y(v), r: 2.8, fill: color }, g);
    el('circle', { cx: x(i), cy: y(v), r: 11, fill: 'transparent' }, g);
    el('text', { class: 'num', x: last ? x(i) + 8 : x(i), y: last ? y(v) + 3 : y(v) - 8, 'text-anchor': last ? 'start' : 'middle' }, g, num(v));
    el('text', { class: 'dt', x: x(i), y: H - 1, 'text-anchor': 'middle' }, svg, dlabel(D.daily[i].date));
  });
}

/* ---------- middle bars ---------- */
function renderBars() {
  var host = $('bar-chart'); host.textContent = '';
  var W = host.clientWidth, H = host.clientHeight;
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img',
    'aria-label': 'Top ' + TOPN + ' US airlines by share of departures cancelled, Nov 11-14. ' +
      airlines.slice(0, TOPN).map(function (a) { return a.name + ' ' + pct(a.pctCancelled); }).join(', ') }, host);
  var list = airlines.slice(0, TOPN), rh = Math.min(34, H / list.length);
  var x0 = 102, x1 = W - 36, MAXV = 0.42;
  var sx = function (v) { return x0 + (x1 - x0) * Math.min(v, MAXV) / MAXV; };
  list.forEach(function (a, i) {
    var y = i * rh, cy = y + rh / 2, isSel = a.name === selected;
    var g = el('g', { class: 'row' + (isSel ? ' sel' : ''), tabindex: 0, role: 'button',
      'aria-label': a.name + ', ' + pct(a.pctCancelled) + ' cancelled. Select airline.', 'aria-pressed': isSel, 'data-tip': 'air:' + a.name }, svg);
    el('rect', { class: 'bg', x: 0, y: y + 1, width: W, height: rh - 2, rx: 2 }, g);
    if (isSel) el('circle', { class: 'mk', cx: 8, cy: cy, r: 3 }, g);
    el('text', { class: 'nm', x: 17, y: cy + 4 }, g, a.name);
    var xe = Math.max(x0 + 4, sx(a.pctCancelled));
    el('rect', { class: 'bar', x: x0, y: cy - 4.5, width: xe - x0, height: 9 }, g);
    el('text', { class: 'val', x: xe + 6, y: cy + 4 }, g, pct(a.pctCancelled));
    g.addEventListener('click', function () { select(a.name, true); });
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(a.name, true); } });
  });
}

/* ---------- bubbles (delayed flights by airline) ---------- */
function renderBubbles() {
  var host = $('bub-chart'); host.textContent = '';
  var W = host.clientWidth, H = host.clientHeight;
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img',
    'aria-label': 'Bubble chart, area proportional to flights delayed over 4 days, by US airline. Largest: ' +
      airlines.slice().sort(function (a, b) { return b.delayed - a.delayed; }).slice(0, 3).map(function (a) { return a.name + ' ' + num(a.delayed); }).join(', ') }, host);
  var list = airlines.slice().sort(function (a, b) { return b.delayed - a.delayed; });
  var tot = list.reduce(function (s, a) { return s + a.delayed; }, 0);
  var maxD = list[0].delayed, k = Math.min(Math.sqrt(0.7 * W * H / (Math.PI * tot)), (H / 2 - 6) / Math.sqrt(maxD)), placed = [];
  list.forEach(function (a) {
    var r = Math.max(2.8, k * Math.sqrt(a.delayed)), pos = null;
    for (var rad = 0; rad < W && !pos; rad += 1.5) {
      var n = Math.max(1, Math.round(2 * Math.PI * rad / 4));
      for (var j = 0; j < n && !pos; j++) {
        var ang = j / n * 2 * Math.PI, x = W / 2 + rad * 3.4 * Math.cos(ang), y = H / 2 + rad * Math.sin(ang);
        if (x - r < 6 || x + r > W - 6 || y - r < 6 || y + r > H - 6) continue;
        if (placed.every(function (q) { return Math.hypot(q.x - x, q.y - y) >= q.r + r + 3; })) pos = { x: x, y: y };
      }
    }
    if (!pos) return;
    placed.push({ a: a, r: r, x: pos.x, y: pos.y });
  });
  placed.forEach(function (q) {
    var a = q.a, isSel = a.name === selected;
    var g = el('g', { class: 'bub' + (isSel ? ' sel' : ''), tabindex: 0, role: 'button', 'data-tip': 'bub:' + a.name,
      'aria-label': a.name + ', ' + num(a.delayed) + ' delayed flights. Select airline.', 'aria-pressed': isSel }, svg);
    el('circle', { cx: q.x.toFixed(1), cy: q.y.toFixed(1), r: q.r.toFixed(1) }, g);
    var inside = q.r > 4 && 4.9 * a.name.length + 4 <= 2 * Math.sqrt(q.r * q.r - 16);
    if (inside) {
      var ty = inside ? q.y + 3 : (q.y - q.r - 4 > 9 ? q.y - q.r - 4 : q.y + q.r + 10);
      var tx = inside ? q.x : Math.min(Math.max(q.x, 24), W - 24);
      el('text', { x: tx.toFixed(1), y: ty.toFixed(1) }, g, a.name);
    }
    g.addEventListener('click', function () { select(a.name, true); });
    g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(a.name, true); } });
  });
}

/* ---------- hourglass ---------- */
// Scale: 0% at the bottom of the glass, 100% at the top. Sand fills from the bottom; the surface sits at pct * full glass height.
function bez(p0, p1, p2, p3, t) { var u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; }
function buildHourglass() {
  var host = $('hg-chart'); host.textContent = '';
  var W = host.clientWidth, H = host.clientHeight;
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Hourglass showing the selected airline delay share' }, host);
  var gTop = 16, gBot = H - 5, HH = gBot - gTop, mid = gTop + HH / 2, ht = HH / 2;
  var cx = W / 2, R = Math.min(HH * .27, (W / 2 - 60) / 1.1), nw = 5, R0 = R * 0.82, RB = R * 1.1;
  var x0 = cx - RB - 16;
  el('path', { d: 'M' + (x0 + 5) + ',' + gTop + 'H' + x0 + 'V' + gBot + 'H' + (x0 + 5), fill: 'none', class: 'axis', 'stroke-width': 1.2 }, svg);
  [0, .25, .5, .75, 1].forEach(function (p) {
    var y = gBot - p * HH;
    if (p > 0 && p < 1) el('line', { x1: x0, x2: x0 + 4, y1: y, y2: y, class: 'axis' }, svg);
    el('text', { x: x0 - 4, y: y + 3, 'text-anchor': 'end', 'font-size': 10, class: 'tx2' }, svg, Math.round(p * 100) + '%');
  });
  var d = 'M' + (cx - R0) + ',' + gTop + 'H' + (cx + R0) +
    'C' + (cx + RB) + ',' + (gTop + ht * .1) + ' ' + (cx + RB) + ',' + (gTop + ht * .62) + ' ' + (cx + nw) + ',' + mid +
    'C' + (cx + RB) + ',' + (mid + ht * .38) + ' ' + (cx + RB) + ',' + (mid + ht * .9) + ' ' + (cx + R0) + ',' + gBot +
    'H' + (cx - R0) +
    'C' + (cx - RB) + ',' + (mid + ht * .9) + ' ' + (cx - RB) + ',' + (mid + ht * .38) + ' ' + (cx - nw) + ',' + mid +
    'C' + (cx - RB) + ',' + (gTop + ht * .62) + ' ' + (cx - RB) + ',' + (gTop + ht * .1) + ' ' + (cx - R0) + ',' + gTop + 'Z';
  // half-width lookup (right wall) for the particle collisions
  var wy = [], wx = [], n = 40, k;
  for (k = 0; k <= n; k++) { var t = k / n; wy.push(bez(gTop, gTop + ht * .1, gTop + ht * .62, mid, t)); wx.push(bez(R0, RB, RB, nw, t)); }
  for (k = 1; k <= n; k++) { var t2 = k / n; wy.push(bez(mid, mid + ht * .38, mid + ht * .9, gBot, t2)); wx.push(bez(nw, RB, RB, R0, t2)); }
  var defs = el('defs', {}, svg), cp = el('clipPath', { id: 'hgclip' }, defs); el('path', { d: d }, cp);
  var pat = el('pattern', { id: 'grain', width: 7, height: 7, patternUnits: 'userSpaceOnUse' }, defs);
  el('circle', { cx: 1.5, cy: 1.8, r: .7, class: 'g1' }, pat); el('circle', { cx: 4.8, cy: 4.4, r: .6, class: 'g2' }, pat); el('circle', { cx: 5.5, cy: 1, r: .5, class: 'g1' }, pat);
  el('path', { d: d, class: 'glass', stroke: 'none', 'data-tip': 'hg' }, svg);
  var sand = el('g', { 'clip-path': 'url(#hgclip)' }, svg);
  var X = cx - RB - 4, WW = 2 * RB + 8;
  var pile = el('path', { class: 'sand' }, sand), pileGrain = el('path', { fill: 'url(#grain)' }, sand);
  el('path', { d: d, class: 'glass glass-up', fill: 'none' }, svg);
  var lowClip = el('clipPath', { id: 'lowclip' }, defs), lowRect = el('rect', { x: 0, width: W }, lowClip);
  el('path', { d: d, class: 'glass', fill: 'none', 'clip-path': 'url(#lowclip)' }, svg);
  var cv = document.createElement('canvas'); cv.className = 'canvas-pour'; cv.setAttribute('aria-hidden', 'true');
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  host.appendChild(cv);
  var lline = el('line', { x1: x0 + 5, x2: cx + RB + 5, class: 'lvl' }, svg);
  var ltxt = el('text', { x: cx + RB + 8, class: 'lvlt' }, svg);
  hg = { lowRect: lowRect, gTop: gTop, gBot: gBot, HH: HH, mid: mid, cx: cx, R: R, X: X, WW: WW, pile: pile, pileGrain: pileGrain,
    lline: lline, ltxt: ltxt, svg: svg, sand: sand, cv: cv, ctx: cv.getContext('2d'), dpr: dpr, W: W, H: H, wy: wy, wx: wx, L: gBot, pk: 0 };
  svg.setAttribute('data-level', '');
}
function halfW(y) { // right-wall distance from the axis at height y
  var wy = hg.wy, wx = hg.wx;
  if (y <= wy[0]) return wx[0];
  for (var i = 1; i < wy.length; i++) if (y <= wy[i]) { var f = (y - wy[i - 1]) / ((wy[i] - wy[i - 1]) || 1); return wx[i - 1] + f * (wx[i] - wx[i - 1]); }
  return wx[wx.length - 1];
}
function surfY(x) { return hg.L - Math.max(0, (hg.pk * 1.6 - Math.abs(x - hg.cx)) / 1.6); } // cone, angle of repose ~32 deg

function setLevel(frac, p, live) { // frac: eased fill progress 0..1; p: final delay share
  var q = p * frac, L = hg.gBot - q * hg.HH, pk = 0, amp = 0;
  if (live && frac > 0 && frac < 1) { pk = 16 * Math.min(1, frac * 8) * Math.pow(1 - frac, 1.1); amp = .5 * (1 - frac); }
  hg.L = L; hg.pk = pk;
  var xl = hg.X, xr = hg.X + hg.WW, cx = hg.cx, dd;
  if (pk < .3 && amp < .02) dd = 'M' + xl + ',' + (hg.gBot + 3) + 'V' + L + 'H' + xr + 'V' + (hg.gBot + 3) + 'Z';
  else {
    var xs = [cx], x;
    for (x = xl + 5; x < xr; x += 5) xs.push(x);
    xs.sort(function (a, b) { return a - b; });
    dd = 'M' + xl + ',' + (hg.gBot + 3) + 'V' + L;
    xs.forEach(function (px) { dd += 'L' + px.toFixed(1) + ',' + (surfY(px) + (px === cx ? 0 : (Math.random() - .5) * 2 * amp)).toFixed(2); });
    dd += 'L' + xr + ',' + L + 'V' + (hg.gBot + 3) + 'Z';
  }
  hg.pile.setAttribute('d', dd); hg.pileGrain.setAttribute('d', dd);
  hg.lowRect.setAttribute('y', L); hg.lowRect.setAttribute('height', Math.max(0, hg.gBot + 10 - L));
  hg.sand.setAttribute('data-level-y', L.toFixed(3));
  hg.svg.setAttribute('data-level', q.toFixed(4));
}

function clearGrains() { hg.ctx.setTransform(1, 0, 0, 1, 0, 0); hg.ctx.clearRect(0, 0, hg.cv.width, hg.cv.height); }
function emit(list, n) {
  for (var i = 0; i < n; i++) {
    var big = Math.random() < .12;
    list.push({ x: hg.cx + (Math.random() + Math.random() - 1) * 3.2, y: hg.gTop - 14 - Math.random() * 6, vx: (Math.random() - .5) * 14, vy: 50 + Math.random() * 70,
      r: big ? 1.5 + Math.random() * .5 : .7 + Math.random() * .7, a: .7 + Math.random() * .3, b: 0 });
  }
}
function stepGrains(list, dt) {
  var G = 950, mid = hg.mid;
  for (var i = list.length - 1; i >= 0; i--) {
    var g = list[i];
    g.vy += G * dt; g.x += g.vx * dt; g.y += g.vy * dt;
    if (g.y > hg.gTop) { // wall collisions: bounce and slide
      var lim = halfW(g.y) - 1.3, rel = g.x - hg.cx;
      if (Math.abs(rel) > lim) { var sg = rel > 0 ? 1 : -1; g.x = hg.cx + sg * lim; g.vx = -g.vx * .45 - sg * 6; g.vy *= .9; }
    }
    var sy = surfY(g.x);
    if (g.y >= sy - .3 && g.y > hg.gTop) {
      if (g.b < 1 && Math.random() < .3 && g.vy > 60) { g.y = sy - .6; g.vy = -g.vy * .22; g.vx += (Math.random() < .5 ? -1 : 1) * (18 + Math.random() * 25); g.b++; }
      else list.splice(i, 1);
    } else if (g.y > hg.gBot) list.splice(i, 1);
  }
}
function drawGrains(list) {
  var c = hg.ctx; c.setTransform(hg.dpr, 0, 0, hg.dpr, 0, 0); c.clearRect(0, 0, hg.W, hg.H);
  c.fillStyle = PAL.delay;
  for (var i = 0; i < list.length; i++) { var g = list[i]; c.globalAlpha = g.a; c.beginPath(); c.arc(g.x, g.y, g.r, 0, 6.2832); c.fill(); }
  c.globalAlpha = 1;
}

function setSelection(name, animate) {
  var a = byName[name], p = a.pctDelayed;
  $('hg-name').textContent = name; $('hg-select').value = name;
  var ly = hg.gBot - p * hg.HH;
  hg.lline.setAttribute('y1', ly); hg.lline.setAttribute('y2', ly);
  hg.ltxt.setAttribute('y', Math.max(hg.gTop + 10, ly + 4)); hg.ltxt.textContent = pct(p, 1);
  var rank = 1 + airlines.filter(function (o) { return o.pctDelayed > p; }).length;
  el('tspan', { x: hg.ltxt.getAttribute('x'), dy: 12, class: 'lvlr' }, hg.ltxt, '#' + rank + ' of ' + airlines.length);
  hg.svg.setAttribute('aria-label', name + ' delayed ' + pct(p, 1) + ' of US departures across the 4-day outage, rank ' + rank + ' of ' + airlines.length);
  if (anim) { cancelAnimationFrame(anim.raf); anim = null; }
  clearGrains();
  if (reduce || animate === false || /[?&]still/.test(location.search)) { setLevel(1, p, false); return; }
  setLevel(0, p, false);
  var DUR = 3000, t0 = null, last = null, acc = 0, grains = [], my = {};
  anim = my;
  function frame(ts) {
    if (anim !== my) return;
    if (t0 === null) { t0 = ts; last = ts; }
    var dt = Math.min(.05, (ts - last) / 1000); last = ts;
    var t = Math.min(1, (ts - t0) / DUR), e = 1 - Math.pow(1 - t, 3); // ease-out rise
    setLevel(e, p, true);
    var rate = t < .7 ? 210 : t < .8 ? 210 * (.8 - t) / .1 : t < .93 ? 14 : 0; // taper, then a few stragglers
    acc += rate * dt; var nn = Math.floor(acc); acc -= nn;
    if (grains.length < 280) emit(grains, nn);
    stepGrains(grains, dt); drawGrains(grains);
    if (t < 1) my.raf = requestAnimationFrame(frame);
    else { clearGrains(); setLevel(1, p, false); anim = null; }
  }
  my.raf = requestAnimationFrame(frame);
}

/* ---------- map ---------- */
var OUTLINE = [
[-124.73,48.38],[-124.6,47.9],[-124.1,46.9],[-123.95,46.25],[-124.0,45.5],[-124.06,44.6],[-124.35,43.3],[-124.56,42.84],[-124.2,41.99],[-124.4,40.44],
[-123.8,39.4],[-123.7,38.95],[-123.02,38.0],[-122.5,37.78],[-122.4,37.2],[-121.95,36.6],[-121.3,35.7],[-120.65,34.55],[-120.47,34.45],[-119.5,34.4],
[-118.5,34.0],[-118.4,33.75],[-117.9,33.6],[-117.25,32.9],[-117.12,32.53],[-114.72,32.72],[-114.8,32.5],[-113.0,32.05],[-111.07,31.33],[-108.2,31.33],
[-108.2,31.78],[-106.53,31.78],[-105.0,30.65],[-104.5,29.65],[-103.15,28.97],[-102.4,29.77],[-101.4,29.77],[-100.9,29.3],[-100.3,28.3],[-99.5,27.5],
[-99.1,26.4],[-98.2,26.05],[-97.15,25.95],[-97.4,27.3],[-97.2,27.8],[-96.4,28.4],[-95.3,28.9],[-94.7,29.35],[-93.85,29.7],[-93.2,29.77],[-92.0,29.55],
[-91.3,29.25],[-90.2,29.1],[-89.4,28.95],[-89.25,29.3],[-89.6,30.1],[-88.4,30.35],[-87.5,30.3],[-86.5,30.4],[-85.7,30.1],[-85.35,29.65],[-84.0,30.1],
[-83.0,29.1],[-82.8,27.8],[-82.6,27.0],[-82.2,26.5],[-81.8,26.0],[-81.2,25.3],[-81.1,25.15],[-80.4,25.2],[-80.15,25.75],[-80.05,26.7],[-80.55,28.45],
[-81.0,29.3],[-81.3,30.2],[-81.45,30.7],[-81.3,31.5],[-80.9,32.0],[-79.9,32.7],[-79.2,33.2],[-77.95,33.85],[-77.3,34.5],[-76.5,34.65],[-75.55,35.25],
[-75.75,36.0],[-75.95,36.9],[-76.3,37.0],[-75.98,37.1],[-75.6,37.9],[-75.2,38.4],[-75.1,38.78],[-74.95,38.93],[-74.4,39.35],[-74.0,40.1],[-74.0,40.45],
[-74.05,40.6],[-73.95,40.58],[-73.0,40.7],[-71.9,41.07],[-72.6,40.98],[-73.4,40.92],[-73.75,40.85],[-73.65,41.0],[-72.9,41.25],[-72.0,41.3],[-71.5,41.4],
[-71.2,41.5],[-70.65,41.55],[-70.0,41.65],[-69.95,41.9],[-70.2,42.07],[-70.55,41.82],[-70.65,41.95],[-70.95,42.3],[-70.6,42.65],[-70.8,42.9],
[-70.2,43.65],[-69.0,44.05],[-68.0,44.35],[-66.95,44.8],[-67.45,45.6],[-67.8,45.7],[-67.8,47.07],[-68.3,47.35],[-69.05,47.45],[-70.0,46.7],[-70.3,45.9],
[-70.85,45.25],[-71.5,45.0],[-74.7,45.0],[-75.3,44.85],[-76.3,44.2],[-76.2,43.55],[-77.0,43.3],[-78.7,43.35],[-79.05,43.25],[-78.9,42.85],[-80.0,42.3],
[-80.5,41.95],[-81.7,41.5],[-82.7,41.45],[-83.45,41.7],[-83.15,42.05],[-82.9,42.3],[-82.5,42.65],[-82.43,43.0],[-82.65,43.9],[-83.0,44.05],[-83.9,43.65],
[-83.4,44.3],[-83.3,45.0],[-83.4,45.3],[-84.1,45.5],[-84.65,45.72],[-85.0,45.3],[-85.5,44.8],[-86.25,44.7],[-86.5,43.7],[-86.2,42.8],[-86.5,42.1],
[-86.9,41.8],[-87.35,41.65],[-87.6,41.85],[-87.8,42.5],[-87.9,43.0],[-87.7,43.8],[-87.2,44.85],[-87.0,45.25],[-87.6,45.1],[-87.0,45.75],[-86.3,45.9],
[-85.0,46.0],[-84.75,45.97],[-84.35,46.5],[-84.95,46.77],[-86.0,46.65],[-87.4,46.5],[-88.0,47.4],[-88.5,47.2],[-89.5,46.85],[-90.4,46.6],[-91.0,46.9],
[-92.1,46.75],[-90.8,47.6],[-89.6,48.0],[-91.5,48.07],[-92.5,48.5],[-93.4,48.6],[-94.7,48.7],[-95.15,49.0],[-122.75,49.0],[-122.5,48.4],[-122.8,48.1],
[-123.2,48.15],[-124.0,48.3]];

function albers(lon, lat) {
  var r = Math.PI / 180, p1 = 29.5 * r, p2 = 45.5 * r, p0 = 37.5 * r, l0 = -96 * r;
  var n = (Math.sin(p1) + Math.sin(p2)) / 2, C = Math.cos(p1) * Math.cos(p1) + 2 * n * Math.sin(p1);
  var r0 = Math.sqrt(C - 2 * n * Math.sin(p0)) / n, rho = Math.sqrt(C - 2 * n * Math.sin(lat * r)) / n, th = n * (lon * r - l0);
  return [rho * Math.sin(th), -(r0 - rho * Math.cos(th))];
}
function renderMap() {
  var host = $('map-chart'); host.textContent = '';
  var W = host.clientWidth, H = host.clientHeight, pad = 8;
  var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img',
    'aria-label': 'Map of US mainland airports with arcs for share of departures delayed and cancelled' }, host);
  var pts = OUTLINE.map(function (c) { return albers(c[0], c[1]); });
  var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
  var minx = Math.min.apply(null, xs), maxx = Math.max.apply(null, xs), miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
  var s = Math.min((W - 2 * pad) / (maxx - minx), (H - 40 - pad) / (maxy - miny)) * 1.01; // outline ~6.5% smaller than v16 (glyph sizes unchanged)
  var hr = host.getBoundingClientRect(), lr = $('legend').getBoundingClientRect();
  var areaTop = Math.max(0, lr.bottom - hr.top) + 6, areaBot = H - 4; // blank space under the title/legend row
  var ox = (W - s * (maxx - minx)) / 2 - s * minx, oy = areaTop + 14 - s * miny;
  svg.style.overflow = 'visible';
  var mg = el('g', {}, svg);
  var P = function (lon, lat) { var q = albers(lon, lat); return [ox + s * q[0], oy + s * q[1]]; };
  el('path', { class: 'land', d: pts.map(function (q, i) { return (i ? 'L' : 'M') + (ox + s * q[0]).toFixed(1) + ',' + (oy + s * q[1]).toFixed(1); }).join('') + 'Z', 'stroke-linejoin': 'round' }, mg);
  // glyph geometry (about 18% smaller than v16b) and label placement
  var RO = 11.5, RI = 6.5, GAP = 4, RR = RO + 1;       // RR: outer edge incl. half the track stroke
  var MIND = 2 * RR + GAP;                              // >= 4px clear between any two circles
  var meas = {};
  function textW(txt, cls) { // measured width of a label in the map's font
    var key = cls + txt; if (meas[key]) return meas[key];
    var t = el('text', { class: 'code', visibility: 'hidden' }, svg, txt); var w = t.getBBox().width; svg.removeChild(t); return (meas[key] = w);
  }
  function labelW(k) { return textW(k.a.code, 'x'); }
  function rectFor(k, side, w) { // label rect in map coords for a side of the circle
    var px = k.p[0], py = k.p[1], hgt = 10, m = 3;
    if (side === 'right') return { x0: px + RR + m, x1: px + RR + m + w, y0: py - hgt / 2, y1: py + hgt / 2, anchor: 'start', x: px + RR + m, y: py + 3 };
    if (side === 'left') return { x0: px - RR - m - w, x1: px - RR - m, y0: py - hgt / 2, y1: py + hgt / 2, anchor: 'end', x: px - RR - m, y: py + 3 };
    if (side === 'below') return { x0: px - w / 2, x1: px + w / 2, y0: py + RR + m, y1: py + RR + m + hgt, anchor: 'middle', x: px, y: py + RR + m + 8 };
    return { x0: px - w / 2, x1: px + w / 2, y0: py - RR - m - hgt, y1: py - RR - m, anchor: 'middle', x: px, y: py - RR - m - 2 };
  }
  var hitsCircle = function (r, c) { // rect vs circle (radius RR + 2 margin)
    var cx = Math.max(r.x0, Math.min(c[0], r.x1)), cy = Math.max(r.y0, Math.min(c[1], r.y1));
    return Math.hypot(c[0] - cx, c[1] - cy) < RR + 2;
  };
  var hitsRect = function (r, q) { return !(r.x1 + 2 < q.x0 || q.x1 + 2 < r.x0 || r.y1 + 2 < q.y0 || q.y1 + 2 < r.y0); };
  function layout(list) { // greedy: for each airport the free side with most room (first valid of the ordered sides); null if any fails
    var placed = [];
    for (var i = 0; i < list.length; i++) {
      var k = list[i], w = labelW(k), ok = null;
      var sides = ['right', 'left', 'below', 'above'];
      for (var j = 0; j < sides.length && !ok; j++) {
        var r = rectFor(k, sides[j], w);
        if (r.x0 < 0 || r.x1 > W) continue;
        if (list.some(function (o) { return hitsCircle(r, o.p); })) continue;
        if (placed.some(function (q) { return hitsRect(r, q); })) continue;
        ok = r;
      }
      if (!ok) return null;
      placed.push(ok);
    }
    return placed;
  }
  // choose airports: candidates by estimated flights, but each step takes the valid candidate with the best mix of flights and
  // geographic coverage (distance to the nearest airport already shown), so empty regions fill before one region gets crowded
  var SHOW = ['ORD', 'ATL', 'LAX', 'DEN', 'JFK', 'SEA', 'MIA', 'IAH', 'PHX', 'SMF', 'MSY', 'MSP', 'MEM', 'CVG', 'SLC']; // curated: hubs, extremes, regional spread
  var cand = D.airports.filter(function (a) { return SHOW.indexOf(a.code) >= 0; }).map(function (a) { return { a: a, p: P(a.lon, a.lat), w: a.flights * a.nDays }; }).filter(function (c) {
    return c.p[0] >= RR + 2 && c.p[0] <= W - RR - 2 && c.p[1] >= areaTop + RR + 4 && c.p[1] <= H - RR - 4;
  });
  var wmax = Math.max.apply(null, cand.map(function (c) { return c.w; })), kept = [];
  while (kept.length < 40) {
    var best = null;
    cand.forEach(function (c) {
      if (kept.indexOf(c) >= 0) return;
      var md = 1e9;
      for (var i = 0; i < kept.length; i++) md = Math.min(md, Math.hypot(kept[i].p[0] - c.p[0], kept[i].p[1] - c.p[1]));
      if (md < MIND) return;
      var score = .5 * Math.sqrt(c.w / wmax) + .5 * Math.min(1, md / 70);
      if (best && score <= best.score) return;
      if (!layout(kept.concat([c]))) return;
      best = { c: c, score: score };
    });
    if (!best) break;
    kept.push(best.c);
  }
  var place = layout(kept);
  renderMap.count = kept.length; renderMap.codes = kept.map(function (k) { return k.a.code; });
  svg.setAttribute('aria-label', 'Map of US mainland airports, grey arc = share delayed, red arc = share cancelled. ' + kept.map(function (k) {
    return k.a.code + ' ' + pct(k.a.pctDelayed) + ' delayed ' + pct(k.a.pctCancelled) + ' cancelled'; }).join('; '));
  kept.forEach(function (k, i) {
    var a = k.a, r = place[i], g = el('g', { class: 'ap', transform: 'translate(' + k.p[0].toFixed(1) + ',' + k.p[1].toFixed(1) + ')', 'data-tip': 'ap:' + a.code, 'data-code': a.code }, mg);
    var gl = el('g', { class: 'gl' }, g);
    ring(gl, RO, a.pctDelayed, 'd'); ring(gl, RI, a.pctCancelled, 'c');
    el('line', { class: 'tick', x1: 0, x2: 0, y1: -RO - 2, y2: -RI + 1.5 }, gl);
    el('circle', { class: 'hit', r: RO + 3 }, g);
    var tc = el('text', { class: 'code', x: (r.x - k.p[0]).toFixed(1), y: (r.y - k.p[1]).toFixed(1), 'text-anchor': r.anchor }, g, a.code);
  });
  // centre outline + glyphs + labels in the blank area (equal side margins, balanced top/bottom)
  var u = { x0: ox + s * minx, x1: ox + s * maxx, y0: oy + s * miny, y1: oy + s * maxy };
  Array.prototype.forEach.call(mg.querySelectorAll('g.ap'), function (g) {
    var m = /translate\(([-\d.]+),([-\d.]+)\)/.exec(g.getAttribute('transform')), px = +m[1], py = +m[2];
    var tb = g.querySelector('text').getBBox();
    u.x0 = Math.min(u.x0, px - RO, px + tb.x); u.x1 = Math.max(u.x1, px + RO, px + tb.x + tb.width);
    u.y0 = Math.min(u.y0, py - RO); u.y1 = Math.max(u.y1, py + RO);
  });
  var ddx = W / 2 - (u.x0 + u.x1) / 2, ddy = (areaTop + areaBot) / 2 - (u.y0 + u.y1) / 2;
  mg.setAttribute('transform', 'translate(' + ddx.toFixed(1) + ',' + ddy.toFixed(1) + ')');
  renderMap.box = { cx: W / 2, cy: (areaTop + areaBot) / 2, w: u.x1 - u.x0, h: u.y1 - u.y0 };
}
function ring(g, r, p, cls) {
  el('circle', { class: 'track ' + cls, r: r }, g);
  var a = Math.min(p, 1) * 2 * Math.PI;
  if (p >= 0.999) el('circle', { class: 'arc ' + cls, r: r }, g);
  else if (p > 0.0004) el('path', { class: 'arc ' + cls, d: 'M0,' + (-r) + 'A' + r + ',' + r + ' 0 ' + (a > Math.PI ? 1 : 0) + ' 1 ' + (r * Math.sin(a)).toFixed(2) + ',' + (-r * Math.cos(a)).toFixed(2) }, g);
  var ex = r * Math.sin(a), ey = -r * Math.cos(a);
  el('circle', { class: 'dot ' + cls, cx: ex.toFixed(2), cy: ey.toFixed(2), r: cls === 'c' ? 1.4 : 1.7 }, g);
}
// legend (static)
(function () {
  var lg = $('legend');
  var svg = el('svg', { viewBox: '-15 -15 30 30', 'aria-hidden': 'true' }, lg);
  [[12, .66, 'd'], [7, .3, 'c']].forEach(function (t) {
    var r = t[0], a = t[1] * 2 * Math.PI;
    el('circle', { r: r, class: 'track ' + t[2], fill: 'none', 'stroke-width': 2.4 }, svg);
    el('path', { d: 'M0,' + (-r) + 'A' + r + ',' + r + ' 0 ' + (a > Math.PI ? 1 : 0) + ' 1 ' + (r * Math.sin(a)) + ',' + (-r * Math.cos(a)), class: 'arc ' + t[2] }, svg);
    el('circle', { cx: r * Math.sin(a), cy: -r * Math.cos(a), r: t[2] === 'c' ? 1.4 : 2.1, class: 'dot ' + t[2] }, svg);
  });
  el('line', { x1: 0, x2: 0, y1: -14.5, y2: -4, class: 'tick' }, svg);
  var d = h('div', '', lg);
  h('div', 'ld', d, 'Delayed').style.fontWeight = '700';
  h('div', 'lc', d, 'Cancelled').style.fontWeight = '700';
  h('div', '', d, 'From 12 o\u2019clock; full = 100%');
})();

/* ---------- tooltips (compact; flight-estimate method is documented in the README) ---------- */
function bindTips() {
  Tip.bind(document.body, {
    hit: function (ev) { var n = ev.target.closest && ev.target.closest('[data-tip]'); return n ? n.getAttribute('data-tip') : null; },
    render: function (key, t) {
      var p = key.split(':'), l;
      function line(parts) { var d = h('div', 'l', t); parts.forEach(function (x) { if (typeof x === 'string') d.appendChild(document.createTextNode(x)); else h('span', x.c, d, x.t); }); }
      if (p[0] === 'day') {
        var k = p[1], i = +p[2], tot = D.daily.reduce(function (s, d) { return s + d[k]; }, 0), d = D.daily[i];
        h('div', 'n', t, dlabel(d.date));
        line([{ c: k === 'delays' ? 'rd' : 'rc', t: num(d[k]) + (k === 'delays' ? ' delays' : ' cancellations') }, ' \u00b7 ' + pct(d[k] / tot) + ' of total']);
      } else if (p[0] === 'air') {
        var a = byName[p[1]]; h('div', 'n', t, a.name);
        line([{ c: 'rc', t: pct(a.pctCancelled, 1) + ' cancelled' }, ' \u00b7 ' + num(a.cancelled) + ' flights']);
      } else if (p[0] === 'bub') {
        var b = byName[p[1]]; h('div', 'n', t, b.name);
        line([{ c: 'rd', t: pct(b.pctDelayed, 1) + ' delayed' }, ' \u00b7 ' + num(b.delayed) + ' flights']);
      } else if (p[0] === 'hg') {
        var c = byName[selected], rk = 1 + airlines.filter(function (o) { return o.pctDelayed > c.pctDelayed; }).length;
        h('div', 'n', t, c.name);
        line([{ c: 'rd', t: pct(c.pctDelayed, 1) + ' delayed' }, ' \u00b7 #' + rk + ' of ' + airlines.length]);
      } else if (p[0] === 'ap') {
        var ap = D.airports.filter(function (x) { return x.code === p[1]; })[0];
        h('div', 'n', t, ap.name + ' (' + ap.code + ')');
        line([{ c: 'rd', t: 'Delayed ' + pct(ap.pctDelayed) }, ' \u00b7 ', { c: 'rc', t: 'Cancelled ' + pct(ap.pctCancelled) }]);
      }
    }
  });
}
window.__dash = { count: function () { return renderMap.count; }, topn: TOPN };
})();
