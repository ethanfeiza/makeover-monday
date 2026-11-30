(function () {
'use strict';
var NS = 'http://www.w3.org/2000/svg';
var $ = function (id) { return document.getElementById(id); };
function el(tag, attrs, parent, text) {
  var e = document.createElementNS(NS, tag);
  for (var k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
function h(tag, cls, parent, text) {
  var e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
}
var barTop, rows, PK, BASE, S = { o: null, h: null }, sky = [], model, hover = null, ban = {}, lin = {};
var NB = '\u00a0';
// skyline geometry (svg 968x372)
var AX = 70, X0 = 76, STEP = 73, BW = 67, HMAX = 165, BL = 229, BARTOP = 267, BARMAX = 44, BARW = 22, SC = 184 / 10000;
function cx(i) { return X0 + STEP / 2 + STEP * i; }
function mh(i) { return PK[i].height * SC; }
// one template: summit + one shoulder, rounded joins
function mtnPath(i) {
  // bullet: flat base, straight tapered sides (top width 60% of base), semicircular top
  var c = cx(i), H = mh(i), W = BW / 2, w = W * 0.6, r = w, yb = BL - H + r;
  return 'M' + (c - W).toFixed(1) + ' ' + BL + 'L' + (c - w).toFixed(1) + ' ' + yb.toFixed(1) + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 0 1 ' + (c + w).toFixed(1) + ' ' + yb.toFixed(1) + 'L' + (c + W).toFixed(1) + ' ' + BL + 'Z';
}
var NAMES = { 'Kangchenjunga': ['Kangchen-', 'junga'], 'Dhaulagiri I': ['Dhaul.' + NB + 'I'], 'Annapurna I': ['Annap.' + NB + 'I'], 'Himlung Himal': ['Himlung', 'Himal'], 'Ama Dablam': ['Ama', 'Dablam'], 'Cho Oyu': ['Cho', 'Oyu'] };
function pct(v, d) { return (v * 100).toFixed(d == null ? 0 : d) + '%'; }
function fmtN(n) { return n.toLocaleString('en-US'); }
function rate(x, k) { return x.n ? x[k] / x.n : 0; }
function baseNow() { return S.h === 1 ? BASE.hired : S.h === 0 ? BASE.clients : BASE.all; }
function whoNow() { return S.h === 1 ? 'hired staff' : S.h === 0 ? 'clients' : 'climbers'; }

function buildSnow() {
  var d = $('snow'), seed = 5;
  function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
  for (var i = 0; i < 48; i++) {
    var c = el('circle', { cx: (rnd() * 1000).toFixed(0), cy: (rnd() * 600).toFixed(0), r: (.8 + rnd() * 1.2).toFixed(1), fill: '#fff', opacity: (.18 + rnd() * .22).toFixed(2), 'class': 'flake' }, d);
    c.style.animationDuration = (28 + rnd() * 30).toFixed(0) + 's'; c.style.animationDelay = '-' + (rnd() * 50).toFixed(0) + 's';
  }
}
function buildControls() {
  $('selH').addEventListener('change', function (e) { S.h = e.target.value === 'all' ? null : +e.target.value; update(); });
  $('selO').addEventListener('change', function (e) { S.o = e.target.value === 'all' ? null : +e.target.value; update(); });
  var bs = $('bans');
  [['all', null, 'All Climbers', ''], ['o2', 1, 'Used Bottled O2', ''], ['no', 0, 'No Bottled O2', 'no']].forEach(function (a) {
    var b = h('div', 'ban', bs), l = h('div', 'l', b);
    b.t = h('span', 'card-title', l, a[2]);
    var v = h('div', 'v', b); b.val = h('span', null, v); h('span', 's', v, 'Summited'); b.n = h('div', 'n', b);
    ban[a[1]] = b;
  });
}

function buildSky() {
  var svg = $('skySvg'), defs = el('defs', {}, svg);
  [0, 2000, 4000, 6000, 8000].forEach(function (t) {
    var y = BL - t * SC;
    el('line', { x1: AX - 4, x2: X0 + STEP * 12, y1: y, y2: y, stroke: 'rgba(200,220,245,.28)', 'stroke-dasharray': t ? '2 4' : null }, svg);
    el('text', { x: AX - 8, y: y + 4, 'text-anchor': 'end', fill: 'var(--sec)', 'font-size': 11 }, svg, fmtN(t));
  });
  el('text', { transform: 'rotate(-90)', x: -(BL - 4000 * SC), y: 22, 'text-anchor': 'middle', fill: 'var(--sec)', 'font-size': 11 }, svg, 'Height (m)');
  el('line', { x1: X0, x2: X0 + STEP * 12, y1: BARTOP, y2: BARTOP, stroke: 'var(--grid)' }, svg);
  el('rect', { x: 16, y: 16, width: 11, height: 11, rx: 2, fill: 'var(--summit)' }, svg);
  el('text', { x: 33, y: 26, fill: 'var(--sec)', 'font-size': 12 }, svg, 'Summit Rate (% of climbers who reached the summit)');
  el('rect', { x: 16, y: 335, width: 11, height: 11, rx: 2, fill: 'var(--die)' }, svg);
  el('text', { x: 33, y: 344, fill: 'var(--ink)', 'font-size': 12 }, svg, 'Death Rate (% of climbers who died)');
  PK.forEach(function (p, i) {
    var o = {}, c = cx(i), H = mh(i);
    o.g = el('g', { 'class': 'pk', 'data-peak': i, tabindex: 0, role: 'img' }, svg);
    var m = el('g', { 'class': 'mtn', style: 'transform-origin:' + c + 'px ' + BL + 'px;animation-delay:' + (i * 40) + 'ms' }, o.g);
    var cid = 'clip' + i;
    el('path', { d: mtnPath(i) }, el('clipPath', { id: cid }, defs));
    el('path', { d: mtnPath(i), fill: '#345580', 'class': 'body', 'pointer-events': 'all' }, m);
    var gl = el('g', { 'clip-path': 'url(#' + cid + ')', 'pointer-events': 'none' }, m);
    [2000, 4000, 6000, 8000].forEach(function (t) { el('line', { x1: c - BW / 2, x2: c + BW / 2, y1: BL - t * SC, y2: BL - t * SC, stroke: '#ffffff', 'stroke-opacity': .22, 'stroke-width': 1 }, gl); });
    var fg = el('g', { 'clip-path': 'url(#' + cid + ')' }, m);
    o.fill = el('rect', { 'class': 'fillr', x: c - BW / 2 - 2, y: BL - H - 2, width: BW + 4, height: H + 2, fill: 'var(--summit)', style: 'transform-origin:' + c + 'px ' + BL + 'px;transform:scaleY(0);transition-delay:' + (i * 20) + 'ms' }, fg);
    el('path', { d: mtnPath(i), fill: 'none', stroke: '#c8dcf2', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'pointer-events': 'none' }, m);
    o.lab = el('text', { x: c, y: BL - H - 8, 'text-anchor': 'middle', fill: 'var(--summit)', 'font-size': 14, 'font-weight': 800 }, o.g);
    var nm = el('text', { x: c, y: BL + 17, 'text-anchor': 'middle', fill: 'var(--ink)', 'font-size': 11 }, o.g);
    (NAMES[p.name] || [p.name]).forEach(function (t, k) { el('tspan', { x: c, dy: k ? 13 : 0 }, nm, t); });
    o.bar = el('rect', { 'class': 'bar-r', x: c - BARW / 2, y: BARTOP, width: BARW, height: BARMAX, rx: 2, fill: 'var(--die)', style: 'transform-origin:' + c + 'px ' + BARTOP + 'px;transform:scaleY(.01);transition-delay:' + (i * 20) + 'ms' }, o.g);
    o.bl = el('text', { x: c, y: BARTOP + 14, 'text-anchor': 'middle', fill: 'var(--die-text)', 'font-size': 12, 'font-weight': 700 }, o.g);
    o.hit = el('rect', { x: c - STEP / 2, y: BL - HMAX - 24, width: STEP, height: BARTOP + BARMAX + 30 - (BL - HMAX - 24), fill: 'transparent' }, o.g);
    o.g.addEventListener('pointerenter', function () { hover = i; dim(); });
    o.g.addEventListener('pointerleave', function () { hover = null; dim(); });
    sky[i] = o;
  });
}
function dim() { sky.forEach(function (o, i) { o.g.style.opacity = hover == null || hover === i ? 1 : .6; }); }

// ---- divergence chart (svg 370x138): climbers per year by oxygen + 5-year death rate ----
var LX0 = 46, LX1 = 424, LY0 = 57, LY1 = 119;
var XA = 1950;
function lx(y) { return LX0 + (Math.max(y, XA) - XA) / (2018 - XA) * (LX1 - LX0); }
function mono(pts) {
  var n = pts.length, dx = [], m = [], t = [], i;
  for (i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  for (i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = t[i + 1] = 0; continue; }
    var a = t[i] / m[i], b = t[i + 1] / m[i], s = a * a + b * b;
    if (s > 9) { var k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
  for (i = 0; i < n - 1; i++) { var w = dx[i] / 3; d += 'C' + (pts[i][0] + w).toFixed(1) + ' ' + (pts[i][1] + t[i] * w).toFixed(1) + ' ' + (pts[i + 1][0] - w).toFixed(1) + ' ' + (pts[i + 1][1] - t[i + 1] * w).toFixed(1) + ' ' + pts[i + 1][0].toFixed(1) + ' ' + pts[i + 1][1].toFixed(1); }
  return d;
}
function buildLin() {
  var s = $('linSvg');
  lin.title = el('text', { x: 16, y: 22, fill: 'var(--ink)', 'class': 'card-title' }, s, 'Annual Climbers and Deaths');
  var defs = el('defs', {}, s);
  [['gO', 'var(--o2)'], ['gN', 'var(--no-o2)']].forEach(function (a) {
    var g = el('linearGradient', { id: a[0], x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
    el('stop', { offset: 0, style: 'stop-color:' + a[1] + ';stop-opacity:1' }, g); el('stop', { offset: 1, style: 'stop-color:' + a[1] + ';stop-opacity:.7' }, g);
  });
  lin.gl = el('line', { x1: LX0, x2: LX1, y1: LY0, y2: LY0, stroke: 'var(--grid)', 'stroke-dasharray': '2 4' }, s);
  lin.tl = el('text', { x: LX0 - 5, y: LY0 + 4, 'text-anchor': 'end', fill: 'var(--sec)', 'font-size': 11 }, s);
  el('text', { x: LX0 - 5, y: LY1 + 4, 'text-anchor': 'end', fill: 'var(--sec)', 'font-size': 11 }, s, '0');
  lin.tr = el('text', { x: LX1 + 5, y: LY0 + 4, fill: 'var(--die-text)', 'font-size': 11 }, s);
  el('text', { x: LX1 + 5, y: LY1 + 4, fill: 'var(--die-text)', 'font-size': 11 }, s, '0%');
  lin.an = el('path', { fill: 'url(#gN)' }, s); lin.ao = el('path', { fill: 'url(#gO)' }, s);
  lin.lnn = el('path', { fill: 'none', stroke: '#c5d1e0', 'stroke-width': 1, 'stroke-opacity': .7 }, s);
  lin.lno = el('path', { fill: 'none', stroke: 'var(--o2)', 'stroke-width': 1.2 }, s);
  lin.pd = el('path', { fill: 'none', stroke: 'var(--die)', 'stroke-width': 1, 'stroke-linejoin': 'round' }, s);
  lin.ticks = [0, 1, 2, 3, 4, 5, 6].map(function () { return el('text', { y: LY1 + 14, 'text-anchor': 'middle', fill: 'var(--sec)', 'font-size': 11 }, s); });
  var lgx = 16;
  [['lo', 'var(--o2)', 'Used Bottled O2', 0, 'var(--o2)'], ['ln', '#b7c4d8', 'No Bottled O2', 0, 'var(--no-o2)'], ['ld', 'var(--die-text)', 'Death Rate', 1, 'var(--die)']].forEach(function (a) {
    el('line', { x1: lgx, x2: lgx + 12, y1: 36, y2: 36, stroke: a[4], 'stroke-width': a[3] ? 1 : 2.4 }, s);
    var t = el('text', { x: lgx + 17, y: 39.5, fill: a[1], 'font-size': 10, 'font-weight': 700 }, s, a[2]);
    lgx += 17 + t.getComputedTextLength() + 14; lin[a[0]] = t;
  });
  lin.cur = el('line', { y1: LY0 - 4, y2: LY1, stroke: '#fff', 'stroke-opacity': .45, opacity: 0, 'pointer-events': 'none' }, s);
  lin.hit = el('rect', { x: LX0, y: LY0 - 6, width: LX1 - LX0, height: LY1 - LY0 + 6, fill: 'transparent', 'data-line': 1 }, s);
}

function compute() {
  var m = { po: [], ox: [{ n: 0, s: 0, d: 0 }, { n: 0, s: 0, d: 0 }], bk: [] };
  for (var i = 0; i < 13; i++) m.po[i] = [{ n: 0, s: 0, d: 0 }, { n: 0, s: 0, d: 0 }];
  for (i = 0; i < 14; i++) m.bk[i] = { n: 0, o: 0, d: 0 };
  m.yr = []; m.yd = []; for (i = 1950; i <= 2018; i++) { m.yr[i] = [0, 0]; m.yd[i] = 0; }
  rows.forEach(function (r) {
    if (S.h != null && r[2] !== S.h) return;
    var x = m.po[r[0]][r[1]]; x.n += r[4]; x.s += r[5]; x.d += r[6];
    var y = m.ox[r[1]]; y.n += r[4]; y.s += r[5]; y.d += r[6];
    if (r[3] >= 1950 && r[3] <= 2018) { m.yr[Math.max(r[3], 1950)][r[1]] += r[4]; m.yd[Math.max(r[3], 1950)] += r[6]; var b = m.bk[Math.floor((r[3] - 1950) / 5)]; b.n += r[4]; b.d += r[6]; if (r[1]) b.o += r[4]; }
  });
  m.ps = m.po.map(function (a) {
    if (S.o === 0) return a[0]; if (S.o === 1) return a[1];
    return { n: a[0].n + a[1].n, s: a[0].s + a[1].s, d: a[0].d + a[1].d };
  });
  return m;
}
function bkRange(i) { var a = 1950 + i * 5, b = Math.min(a + 4, 2018); return [a, b]; }
function bkMid(i) { var r = bkRange(i); return (r[0] + r[1]) / 2; }

function render() {
  var m = model, b = baseNow(), who = whoNow();
  [[null, { n: m.ox[0].n + m.ox[1].n, s: m.ox[0].s + m.ox[1].s }], [1, m.ox[1]], [0, m.ox[0]]].forEach(function (a) {
    var bt = ban[a[0]], x = a[1];
    if (a[0] == null) bt.t.textContent = S.h === 1 ? 'All Hired Staff' : S.h === 0 ? 'All Clients' : 'All Climbers';
    bt.val.textContent = x.n < 100 ? '<100' : pct(x.s / x.n, 1);
    bt.n.textContent = 'Across ' + fmtN(x.n) + ' ' + (S.h === 1 ? 'hired staff' : S.h === 0 ? 'clients' : 'climbers');
  });
    var rU = m.ox[1].n >= 100 && m.ox[0].n >= 100 ? (m.ox[1].s / m.ox[1].n) / (m.ox[0].s / m.ox[0].n) : 0, tA = 'Oxygen lifts your ', tB = ' odds, but the peak sets your ';
  if (rU >= 2.75 && rU < 3.5) tA = 'Oxygen triples your '; else if (rU >= 1.75 && rU < 2.25) tA = 'Oxygen doubles your '; else if (rU > 0) tB = ' odds ' + rU.toFixed(1) + 'x, but the peak sets your '; else tA = 'Oxygen and your ';
  $('tA').textContent = tA; $('tB').textContent = tB; fitTitle();
  $('sub').textContent = 'Bottled O2 use and outcomes for ' + fmtN(b.n) + ' ' + (S.h === 1 ? 'hired staff' : S.h === 0 ? 'client climbers' : 'climbers') + ', Himalayan Database, 1905-2019. 12 busiest peaks, tallest first.';
  $('selH').value = S.h == null ? 'all' : String(S.h); $('selO').value = S.o == null ? 'all' : String(S.o);
  var tbl = $('sr'); tbl.textContent = ''; var tb = h('table', null, tbl), best = -1, bestR = -1, maxDr = 0;
  PK.forEach(function (p, i) { var st = m.ps[i]; if (st.n >= 100) maxDr = Math.max(maxDr, rate(st, 'd')); });
  var STEPS = [.01, .02, .03, .04, .05, .06, .08, .1, .12, .15, .2, .25], topB = .08;
  PK.forEach(function (p, i) {
    var o = sky[i], st = m.ps[i], sup = st.n < 100, sr = rate(st, 's'), dr = rate(st, 'd');
    o.fill.style.transform = 'scaleY(' + (sup ? .0001 : Math.max(sr, .004)) + ')';
    var len = sup ? 0 : Math.min(BARMAX, Math.max(dr / topB * BARMAX, 2));
    o.bar.style.transform = 'scaleY(' + (len / BARMAX || .0001) + ')';
    o.bl.textContent = sup ? '<100' : pct(dr, 1);
    o.bl.setAttribute('y', BARTOP + len + 14);
    o.bl.setAttribute('fill', sup ? 'var(--ink)' : 'var(--die-text)');
    o.lab.textContent = sup ? '<100' : pct(sr);
    o.lab.setAttribute('fill', sup ? 'var(--ink)' : 'var(--summit)');
    o.g.setAttribute('aria-label', p.name + ', ' + fmtN(p.height) + ' m: ' + (sup ? 'fewer than 100 climbers' : 'summit rate ' + pct(sr, 1) + ', death rate ' + pct(dr, 1)));
    if (!sup && sr > bestR) { bestR = sr; best = i; }
    var tr = h('tr', null, tb); [p.name, p.height, st.n, sup ? '<100' : pct(sr, 1), sup ? '<100' : pct(dr, 1)].forEach(function (v) { h('td', null, tr, String(v)); });
  });
  $('skySvg').setAttribute('role', 'group');
  $('skySvg').setAttribute('aria-label', 'Twelve Himalayan peaks ordered by altitude, drawn to height, with summit rate (blue fill) and death rate (rose bar) for ' + who + (S.o == null ? '' : S.o ? ' who used bottled O2' : ' who used no bottled O2') + (best >= 0 ? '. Highest summit rate: ' + PK[best].name + ' ' + pct(bestR, 1) + '.' : '.'));
  // divergence chart
  XA = 1950; for (var q = 1950; q <= 2018; q++) { if (m.yr[q][0] + m.yr[q][1] >= 20) { XA = q; break; } }
  if (XA > 2008) XA = 2008;
  var s0 = [], s1 = [], mx = 0, y;
  for (y = XA; y <= 2018; y++) { s0.push(m.yr[y][0]); s1.push(m.yr[y][1]); mx = Math.max(mx, m.yr[y][0] + m.yr[y][1]); }
  var CST = [100, 200, 500, 1000, 1500, 2000, 3000, 4000], topC = CST.filter(function (v) { return v >= mx; })[0] || 5000, yc = function (q) { return LY1 - q / topC * (LY1 - LY0); };
  lin.tl.textContent = topC >= 1000 ? (topC / 1000) + 'k' : String(topC);
  lin.ticks.forEach(function (t) { t.textContent = ''; });
  var tk = [XA]; for (y = Math.ceil((XA + 1) / 10) * 10; y <= 2018; y += 10) if (y - XA >= 8) tk.push(y);
  tk.slice(0, 7).forEach(function (yy, k) { lin.ticks[k].textContent = String(yy); lin.ticks[k].setAttribute('x', lx(yy)); });
  var pN = [], pT = [];
  for (var i = 0; i < s0.length; i++) { pN.push([lx(XA + i), yc(s0[i])]); pT.push([lx(XA + i), yc(s0[i] + s1[i])]); }
  var dN = mono(pN), dT = mono(pT), rev = '';
  for (i = pN.length - 1; i >= 0; i--) rev += ' L' + pN[i][0].toFixed(1) + ' ' + pN[i][1].toFixed(1);
  lin.an.setAttribute('d', dN + ' L' + LX1 + ' ' + LY1 + ' L' + LX0 + ' ' + LY1 + 'Z'); lin.lnn.setAttribute('d', dN);
  lin.ao.setAttribute('d', dT + rev + 'Z'); lin.lno.setAttribute('d', dT);
  var y0 = 0, md = 0, pd = [];
  for (y = XA; y <= 2018; y++) { var ny = m.yr[y][0] + m.yr[y][1]; if (!y0 && ny >= 100) y0 = y; }
  for (y = y0; y <= 2018; y++) { var ny2 = m.yr[y][0] + m.yr[y][1]; if (ny2 >= 100) md = Math.max(md, m.yd[y] / ny2); }
  var topD = STEPS.filter(function (v) { return v >= md * 1.08; })[0] || .3; lin.tr.textContent = pct(topD);
  for (y = y0; y <= 2018; y++) { var n3 = m.yr[y][0] + m.yr[y][1]; if (n3 >= 100) pd.push([lx(y), LY1 - m.yd[y] / n3 / topD * (LY1 - LY0), y]); }
  var dd = '', prev = -9;
  pd.forEach(function (p) { dd += (Math.abs(p[2] - prev) > 1 ? ' M' : ' L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); prev = p[2]; });
  lin.pd.setAttribute('d', dd);
  lin.y0 = y0;

  var f = m.bk[0], l = m.bk[13];
  lin.title.textContent = S.h === 1 ? 'Annual Hired Staff and Deaths' : S.h === 0 ? 'Annual Client Climbers and Deaths' : 'Annual Climbers and Deaths';
  $('linSvg').setAttribute('role', 'img');
  $('linSvg').setAttribute('aria-label', 'Climbers per year ' + XA + '-2018 split into Used Bottled O2 and No Bottled O2, with the yearly death rate, for ' + who + '. Bottled O2 use grew from ' + pct(f.n ? f.o / f.n : 0) + ' to ' + pct(l.n ? l.o / l.n : 0) + ' of climbers while the death rate went from ' + pct(f.n ? f.d / f.n : 0, 1) + ' to ' + pct(l.n ? l.d / l.n : 0, 1) + '. A time pattern only, not a cause.');
}

function toHash() { var p = []; if (S.o != null) p.push('o=' + S.o); if (S.h != null) p.push('h=' + S.h); return p.join('&'); }
function fromHash() { S = { o: null, h: null }; location.hash.replace(/^#/, '').split('&').forEach(function (kv) { var a = kv.split('='); if (a[0] === 'o' && a[1] !== '') S.o = +a[1]; else if (a[0] === 'h' && a[1] !== '') S.h = +a[1]; }); }
function update(skip) { model = compute(); render(); if (!skip) history.replaceState(null, '', location.pathname + location.search + (toHash() ? '#' + toHash() : '')); }

function bindTip() {
  Tip.bind($('stage'), {
    hit: function (ev) {
      var t = ev.target.closest ? ev.target.closest('[data-peak],[data-line]') : null;
      if (!t) { lin.cur.setAttribute('opacity', 0); return null; }
      if (t.hasAttribute('data-peak')) { lin.cur.setAttribute('opacity', 0); return 'p' + t.getAttribute('data-peak'); }
      var r = $('linSvg').getBoundingClientRect(), sc = r.width / 470, yr = Math.max(XA, Math.min(2018, Math.round(XA + ((ev.clientX - r.left) / sc - LX0) / (LX1 - LX0) * (2018 - XA))));
      lin.cur.setAttribute('x1', lx(yr)); lin.cur.setAttribute('x2', lx(yr)); lin.cur.setAttribute('opacity', 1);
      return 'b' + yr;
    },
    render: function (key, tip) {
      function line(parts) { var d = h('div', null, tip); parts.forEach(function (q) { if (typeof q === 'string') d.appendChild(document.createTextNode(q)); else h('span', q[0], d, q[1]); }); }
      var id = +key.slice(1), b = baseNow();
      if (key[0] === 'b') {
        var yy = model.yr[id], ny = yy[0] + yy[1];
        h('div', 'n', tip, String(id));
        line([['o', 'Used Bottled O2: ' + fmtN(yy[1]) + ' climbers']]); line(['No Bottled O2: ' + fmtN(yy[0]) + ' climbers']);
        if (ny >= 100) line([['d', 'Death Rate ' + pct(model.yd[id] / ny, 1)]]); else if (ny) line(['Death rate not shown (under 100 climbers)']);
        h('div', 'm', tip, 'Death rate = deaths / climbers that year; shown for years with 100+ climbers (from ' + lin.y0 + '). ' + XA + '-2018 only; 2019 is partial.');
        return;
      }
      var p = PK[id], st = model.ps[id], a = model.po[id];
      h('div', 'n', tip, p.name + ', ' + fmtN(p.height) + ' m');
      if (st.n < 100) { line(['Fewer than 100 climbers; rates hidden']); return; }
      line(['Summit Rate ', ['s', pct(rate(st, 's'), 1)], ' (' + fmtN(st.n) + ' climbers)']);
      line(['Death Rate ', ['d', pct(rate(st, 'd'), 1)]]);
      line(['All Peaks: Summit ', ['s', pct(b.summit, 1)], ', Died ', ['d', pct(b.die, 1)]]);
      if (a[0].n >= 100 && a[1].n >= 100) line([['o', 'Used Bottled O2 ' + pct(rate(a[1], 's'))], ' / No Bottled O2 ' + pct(rate(a[0], 's'))]);
    },
    frame: document.documentElement
  });
}
function fitTitle() { var t = $('title'); t.style.fontSize = ''; var w = t.scrollWidth, max = 968; if (w > max) t.style.fontSize = Math.floor(28 * max / w * 10) / 10 + 'px'; }
function fit() { var sc = innerWidth / 1000; $('stage').style.transform = sc === 1 ? '' : 'scale(' + sc + ')'; }

fetch('../data/himalaya.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
  rows = d.data; BASE = d.baseline;
  // explicit order: true height descending, ties by name (cube peak index is remapped to match)
  var ord = d.peaks.map(function (p, i) { return i; }).sort(function (a, b) { return d.peaks[b].height - d.peaks[a].height || d.peaks[a].name.localeCompare(d.peaks[b].name); });
  var inv = []; ord.forEach(function (o, n) { inv[o] = n; });
  rows.forEach(function (r) { if (r[0] < 12) r[0] = inv[r[0]]; });
  PK = ord.map(function (o) { return d.peaks[o]; });
  buildSnow(); buildControls(); buildSky(); buildLin(); bindTip(); fromHash(); update(true); fit();
  window.addEventListener('resize', function () { clearTimeout(fit.t); fit.t = setTimeout(fit, 100); });
  window.addEventListener('hashchange', function () { fromHash(); update(true); });
  requestAnimationFrame(function () { update(true); });
}).catch(function () { $('msg').hidden = false; });
})();
