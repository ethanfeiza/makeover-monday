'use strict';
(function () {
  var NS = 'http://www.w3.org/2000/svg';
  var GROUPS = [
    { k: 'funniest', label: 'Funniest', tip: 'Funniest = Humor' },
    { k: 'driven', label: 'Most Driven', tip: 'Most Driven = Personal Growth, Career, Education/Training, Finance, Time Management/Organization, Philanthropic' },
    { k: 'fittest', label: 'Fittest', tip: 'Fittest = Health & Fitness' },
    { k: 'fun', label: 'Most Fun', tip: 'Most Fun = Recreation & Leisure' },
    { k: 'social', label: 'Most Social', tip: 'Most Social = Family/Friends/Relationships' }
  ];
  var REGNAME = { West: 'West', Midwest: 'Midwest', Northeast: 'Northeast', South: 'South' };
  var RAMP = ['var(--r0)', 'var(--r1)', 'var(--r2)', 'var(--r3)'];
  var st = { g: 'funniest', s: null };
  var DATA = [], prisms = {}, ready = false, firstDraw = true, prevH = {};
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, parent) { var e = document.createElementNS(NS, tag); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
  function h(tag, cls, text, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; }
  var fmt = function (n) { return n.toLocaleString('en-US'); };
  var gl = function () { return GROUPS.filter(function (g) { return g.k === st.g; })[0]; };

  // scale stage
  function fit() { var k = Math.min(innerWidth / 1000, innerHeight / 617), s = $('stage'); s.style.transform = 'scale(' + k + ')'; s.style.left = ((innerWidth - 1000 * k) / 2) + 'px'; s.style.top = ((innerHeight - 617 * k) / 2) + 'px'; }
  addEventListener('resize', fit); fit();

  // hash
  function readHash() {
    var p = new URLSearchParams(location.hash.slice(1));
    if (GROUPS.some(function (g) { return g.k === p.get('g'); })) st.g = p.get('g');
    if (p.get('s') && window.US_STATES[p.get('s')]) st.s = p.get('s');
  }
  function writeHash() { history.replaceState(null, '', '#g=' + st.g + '&s=' + (st.s || '')); }

  // geometry
  var TH = 22 * Math.PI / 180, SQ = 0.7, C = Math.cos(TH), S = Math.sin(TH);
  var raw = function (x, y) { return [x * C - y * S, (x * S + y * C) * SQ]; };
  var corners = [raw(0, 0), raw(975, 0), raw(0, 610), raw(975, 610)];
  var minX = Math.min.apply(0, corners.map(function (c) { return c[0]; })), maxX = Math.max.apply(0, corners.map(function (c) { return c[0]; }));
  var minY = Math.min.apply(0, corners.map(function (c) { return c[1]; })), maxY = Math.max.apply(0, corners.map(function (c) { return c[1]; }));
  // Layout (stage px). Plate content box is fitted exactly to L..R x ..B; phone column is placed from the same table.
  var LAY = { L: 16, R: 760, B: 558, px: 794, pw: 190, lt: 124 };
  var cx0 = 1e9, cx1 = -1e9, cy1 = -1e9;
  Object.keys(US_STATES).forEach(function (c) { (US_STATES[c].d.match(/-?\d+\.?\d*,-?\d+\.?\d*/g) || []).forEach(function (q) { var a = q.split(','), r = raw(+a[0], +a[1]); if (r[0] < cx0) cx0 = r[0]; if (r[0] > cx1) cx1 = r[0]; if (r[1] > cy1) cy1 = r[1]; }); });
  var SC = (LAY.R - LAY.L) / (cx1 - cx0), OX = LAY.L - cx0 * SC, OY = LAY.B - cy1 * SC;
  var P = function (x, y) { var r = raw(x, y); return [r[0] * SC + OX, r[1] * SC + OY]; };
  var MAT = 'matrix(' + [C * SC, S * SQ * SC, -S * SC, C * SQ * SC, OX, OY].join(' ') + ')';

  var HW = 6, HD = HW * 4 / 7;
  var regMask = null, rtTopState = null, svg = $('map'), plate, prG, lblG, labelEl, regLabels = {}, regTot = {}, selPath, link, dot, keyG;
  var A = {}; // anchors
  var OV = {};
  function placeKey() {
    var sr = $('stage').getBoundingClientRect(), k = sr.width / 1000, ak = svg.querySelector('path[data-st="AK"]').getBoundingClientRect(), hi = svg.querySelector('path[data-st="HI"]').getBoundingClientRect(), bot = Math.max(ak.bottom, hi.bottom);
    keyG.setAttribute('transform', 'translate(16 ' + Math.round((bot - sr.top) / k + 14) + ')');
  }
  function relax(keys) {
    for (var it = 0; it < 40; it++) keys.forEach(function (a) { keys.forEach(function (b) {
      if (a >= b) return; var dx = A[b][0] - A[a][0], dy = A[b][1] - A[a][1];
      if (Math.abs(dx) < 11 && Math.abs(dy) < 7) { var push = (11 - Math.abs(dx)) / 2 + .5, sg = dx >= 0 ? 1 : -1; A[a][0] -= sg * push; A[b][0] += sg * push; }
    }); });
    return keys;
  }
  function build() {
    var defs = el('defs', {}, svg);
    var f = el('filter', { id: 'blur', x: '-10%', y: '-10%', width: '120%', height: '130%' }, defs); el('feGaussianBlur', { stdDeviation: 6 }, f);
    var base = el('g', { id: 'baseplate' }, defs);
    for (var c in US_STATES) el('path', { d: US_STATES[c].d }, base);
    var sh = el('g', { transform: 'translate(0 9) ' + MAT, filter: 'url(#blur)', fill: 'var(--shadow)' }, svg);
    for (c in US_STATES) el('path', { d: US_STATES[c].d }, sh);
    plate = el('g', { transform: MAT }, svg);
    for (c in US_STATES) { var p = el('path', { d: US_STATES[c].d, class: 'reg', 'data-st': c, fill: 'var(--r3)', stroke: 'var(--stline)', 'stroke-width': 0.6, 'vector-effect': 'non-scaling-stroke' }, plate); p.setAttribute('data-r', US_STATES[c].r); }
    el('path', { d: REGION_LINES, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.6, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, plate);
    selPath = el('path', { d: '', fill: 'none', stroke: 'var(--sel)', 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, plate);
    link = el('path', { d: '', fill: 'none', stroke: 'var(--sel)', 'stroke-width': 2, 'stroke-dasharray': '6 5', 'pointer-events': 'none' }, svg);
    lblG = el('g', { 'pointer-events': 'none' }, svg);
    prG = el('g', { class: 'prs' }, svg);
    var order = relax(Object.keys(US_STATES).map(function (c) { var s = US_STATES[c], o = OV[c] || [0, 0]; A[c] = P(s.cx + o[0], s.cy + o[1]); return c; })).sort(function (a, b) { return A[a][1] - A[b][1]; });
    var a45 = Math.atan2(HD, HW) * 180 / Math.PI;
    order.forEach(function (c) {
      var g = el('g', { 'data-s': c, tabindex: 0, role: 'button', transform: 'translate(' + A[c][0].toFixed(1) + ' ' + A[c][1].toFixed(1) + ')' }, prG);
      var wl = el('rect', { x: 0, y: -1, width: HW, height: 1, fill: 'var(--wallL)', 'data-s': c }, g);
      var wr = el('rect', { x: 0, y: -1, width: HW, height: 1, fill: 'var(--wallR)', 'data-s': c }, g);
      var tp = el('polygon', { points: '0,' + (-HD) + ' ' + HW + ',0 0,' + HD + ' ' + (-HW) + ',0', class: 'top', fill: 'var(--blue)', 'data-s': c }, g);
      var dotz = el('circle', { r: 2, fill: 'var(--hair)', 'data-s': c, visibility: 'hidden' }, g);
      [wl, wr, tp].forEach(function (e) { e.style.transformOrigin = '0 0'; });
      prisms[c] = { g: g, wl: wl, wr: wr, tp: tp, dot: dotz, a: a45, y: A[c][1] };
    });
    for (var r in REGNAME) {
      var pts = Object.keys(US_STATES).filter(function (k) { return US_STATES[k].r === r && k !== 'AK' && k !== 'HI'; });
      var mx = 0, my = 0; pts.forEach(function (k) { mx += A[k][0]; my += A[k][1]; }); mx /= pts.length; my /= pts.length;
      var t = el('text', { x: mx, y: my, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700, fill: 'var(--ink)', stroke: 'var(--r3)', 'stroke-width': 3.5, 'paint-order': 'stroke', 'letter-spacing': '.06em' }, lblG);
      t.textContent = r.toUpperCase(); regLabels[r] = t;
      var tt = el('text', { x: mx, y: my + 12, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 500, fill: 'var(--ink)', stroke: 'var(--r3)', 'stroke-width': 3.5, 'paint-order': 'stroke' }, lblG); regTot[r] = tt;
    }
    // RT label
    labelEl = el('g', { 'pointer-events': 'none', style: 'transition:transform 520ms cubic-bezier(.2,.8,.2,1),opacity 200ms' }, svg);
    el('line', { x1: 0, y1: 0, x2: 0, y2: -22, stroke: 'var(--sel)', 'stroke-width': 1.5 }, labelEl);
    el('rect', { x: -32, y: -44, width: 64, height: 22, rx: 11, fill: 'var(--card)', stroke: 'var(--hair)' }, labelEl);
    el('text', { x: 0, y: -29, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700, fill: 'var(--ink)', id: 'rtTxt' }, labelEl);
    dot = el('circle', { r: 4, fill: 'var(--sel)', visibility: 'hidden', 'pointer-events': 'none' }, svg);
    // key
    keyG = el('g', { id: 'key' }, svg);
    placeKey();
    var t1 = el('text', { x: 0, y: 8, 'font-size': 11, fill: 'var(--mute)' }, keyG); t1.textContent = 'Fewer RTs';
    for (var i = 0; i < 4; i++) el('rect', { x: 62 + i * 14, y: 0, width: 14, height: 8, fill: RAMP[3 - i], stroke: 'var(--hair)', 'stroke-width': 0.5 }, keyG);
    var t2 = el('text', { x: 126, y: 8, 'font-size': 11, fill: 'var(--mute)' }, keyG); t2.textContent = 'More RTs';
  }

  function agg() {
    var sRT = {}, rRT = { West: 0, Midwest: 0, Northeast: 0, South: 0 }, list = [];
    for (var c in US_STATES) sRT[c] = 0;
    DATA.forEach(function (d) {
      if (d[2] !== st.g) return;
      sRT[d[0]] += d[3]; rRT[US_STATES[d[0]].r] += d[3]; list.push(d);
    });
    return { sRT: sRT, rRT: rRT, list: list };
  }

  var cur;
  function draw() {
    cur = agg();
    var max = 0, top = null; rtTopState = null;
    for (var c in cur.sRT) if (cur.sRT[c] > max) { max = cur.sRT[c]; top = c; }
    var rank = Object.keys(cur.rRT).sort(function (a, b) { return cur.rRT[b] - cur.rRT[a]; });
    svg.querySelectorAll('path.reg').forEach(function (p) { var r = p.getAttribute('data-r'); p.style.fill = cur.rRT[r] > 0 ? RAMP[rank.indexOf(r)] : RAMP[3]; });
    var order = Object.keys(prisms).sort(function (a, b) { return prisms[a].y - prisms[b].y; });
    order.forEach(function (c, i) {
      var p = prisms[c], v = cur.sRT[c], H = v > 0 ? Math.max(5, 150 * Math.sqrt(v / max)) : 0;
      var delay = reduced ? 0 : i * 6 + 'ms', dur = reduced ? '0ms' : (firstDraw ? '400ms' : '520ms');
      [p.wl, p.wr, p.tp].forEach(function (e) { e.style.transitionDelay = delay; e.style.transitionDuration = dur; });
      p.wl.style.transform = 'translate(' + (-HW) + 'px,0) skewY(' + p.a + 'deg) scaleY(' + Math.max(H, 0.001) + ')';
      p.wr.style.transform = 'translate(0,' + HD + 'px) skewY(' + (-p.a) + 'deg) scaleY(' + Math.max(H, 0.001) + ')';
      p.tp.style.transform = 'translate(0,' + (-H) + 'px)';
      p.tp.setAttribute('fill', st.s === c ? 'var(--sel)' : 'var(--blue)');
      p.dot.setAttribute('visibility', v > 0 ? 'hidden' : 'visible');
      [p.wl, p.wr, p.tp].forEach(function (e) { e.setAttribute('visibility', v > 0 ? 'visible' : 'hidden'); });
      p.g.setAttribute('aria-label', US_STATES[c].name + ', ' + fmt(v) + ' retweets');
      p.H = H;
    });
    firstDraw = false;
    placeLabels();
    // label on tallest
    rtTopState = top;
    if (top) { labelEl.style.opacity = 1; labelEl.style.transform = 'translate(' + A[top][0] + 'px,' + (A[top][1] - prisms[top].H - 4) + 'px)'; $('rtTxt').textContent = fmt(max) + ' RTs'; }
    else labelEl.style.opacity = 0;
    svg.setAttribute('aria-label', 'Isometric US map of ' + gl().label + ' retweets by state; ' + (top ? US_STATES[top].name + ' is tallest with ' + fmt(max) + ' retweets' : 'no retweets') + '. Regions shaded by total retweets.');
    // chips/title
    $('pillTxt').textContent = gl().label; $('pill').setAttribute('aria-label', 'Category: ' + gl().label + '. Change category');
    selPath.setAttribute('d', st.s ? US_STATES[st.s].d : '');
    writeHash();
  }

  function placeLabels() {
    var kt = (keyG.getAttribute('transform').match(/translate\(([-\d.]+) ([-\d.]+)\)/) || [0, 16, 476]), obst = [[+kt[1] - 4, +kt[2] - 4, +kt[1] + 176, +kt[2] + 16]];
    Object.keys(REGNAME).forEach(function (r) { regTot[r].textContent = fmt(cur.rRT[r]) + ' RTs'; });
    for (var k in prisms) { var a = A[k], H = prisms[k].H || 0; obst.push([a[0] - HW - 3, a[1] - H - HD - 3, a[0] + HW + 3, a[1] + HD + 3]); }
    if (rtTopState) { var t = A[rtTopState], ty = t[1] - prisms[rtTopState].H - 4; obst.push([t[0] - 36, ty - 48, t[0] + 36, ty - 18], [t[0] - 4, ty - 24, t[0] + 4, ty + 2]); }
    var used = [];
    if (!regMask) { regMask = {}; Object.keys(REGNAME).forEach(function (r) { var cv = document.createElement('canvas'); cv.width = 1000; cv.height = 617; var cx = cv.getContext('2d', { willReadFrequently: true }); cx.setTransform(C * SC, S * SQ * SC, -S * SC, C * SQ * SC, OX, OY); cx.fillStyle = '#000'; Object.keys(US_STATES).forEach(function (c) { if (US_STATES[c].r === r) cx.fill(new Path2D(US_STATES[c].d)); }); regMask[r] = cx.getImageData(0, 0, 1000, 617).data; }); }
    function inReg(r, x, y) { x = Math.round(x); y = Math.round(y); return x >= 0 && x < 1000 && y >= 0 && y < 617 && regMask[r][(y * 1000 + x) * 4 + 3] > 128; }
    function ov(a, b) { return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); }
    Object.keys(REGNAME).forEach(function (r) {
      var ks = Object.keys(US_STATES).filter(function (k) { return US_STATES[k].r === r && k !== 'AK' && k !== 'HI'; });
      var mx = 0, my = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; ks.forEach(function (k) { mx += A[k][0]; my += A[k][1]; x0 = Math.min(x0, A[k][0]); x1 = Math.max(x1, A[k][0]); y0 = Math.min(y0, A[k][1]); y1 = Math.max(y1, A[k][1]); }); mx /= ks.length; my /= ks.length;
      var w = Math.max(regLabels[r].getComputedTextLength(), regTot[r].getComputedTextLength()) / 2 + 5, best = null, bs = 1e12;
      for (var cx = x0 - 40; cx <= x1 + 40; cx += 5) for (var cy = y0 - 30; cy <= y1 + 40; cy += 5) {
        var bx = [cx - w, cy - 11, cx + w, cy + 16], sc = Math.hypot(cx - mx, cy - my) * 0.2;
        if (bx[0] < 6 || bx[2] > LAY.px - 20) sc += 1e6;
        obst.forEach(function (o) { sc += ov(bx, o) * 1000; });
        used.forEach(function (u) { sc += ov(bx, u) * 1000; });
        [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]], [cx, bx[1]], [cx, bx[3]], [bx[0], cy], [bx[2], cy]].forEach(function (q) { if (!inReg(r, q[0], q[1])) sc += 250; });
        if (sc < bs) { bs = sc; best = [cx, cy]; }
      }
      used.push([best[0] - w, best[1] - 11, best[0] + w, best[1] + 16]);
      regLabels[r].setAttribute('x', best[0]); regLabels[r].setAttribute('y', best[1]); regTot[r].setAttribute('x', best[0]); regTot[r].setAttribute('y', best[1] + 12);
    });
  }

  // ---------- phone
  function avatar(g) {
    var s = el('svg', { viewBox: '0 0 28 28', class: 'av', 'aria-hidden': 'true' });
    el('circle', { cx: 14, cy: 14, r: 14, fill: 'var(--av)' }, s);
    var f = el('g', { transform: 'translate(14 14) scale(1.15) translate(-14 -14)' }, s);
    el('circle', { cx: 14, cy: 7.2, r: 3, fill: '#fff' }, f);
    if (g === 'f') { // restroom-style woman: dress triangle + short legs
      el('path', { d: 'M14 11.2c-1.4 0-2.3.7-2.7 1.9l-2.8 7.1h11l-2.8-7.1c-.4-1.2-1.3-1.9-2.7-1.9z', fill: '#fff' }, f);
      el('rect', { x: 11.4, y: 19.6, width: 2.1, height: 5.2, rx: 1, fill: '#fff' }, f);
      el('rect', { x: 14.5, y: 19.6, width: 2.1, height: 5.2, rx: 1, fill: '#fff' }, f);
    } else { // restroom-style man: broad torso with arms + trousers
      el('path', { d: 'M9.6 11.2h8.8a1.6 1.6 0 0 1 1.6 1.6v5.4h-2.1v-4.6h-.7v10.6h-2.5v-5.6h-1.4v5.6h-2.5V14.6h-.7v4.6H8V12.8a1.6 1.6 0 0 1 1.6-1.6z', fill: '#fff' }, f);
    }
    return s;
  }
  function glyph(kind, color) {
    var s = el('svg', { viewBox: '0 0 12 12', width: 10, height: 10, fill: 'none', stroke: color, 'stroke-width': 1.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    var d = { reply: 'M2 2.5h8v5H6L4 10V7.5H2z', rt: 'M2 5.5V4.5a1 1 0 0 1 1-1h6M7.5 2 9 3.5 7.5 5M10 6.5v1a1 1 0 0 1-1 1H3M4.5 10 3 8.5 4.5 7', heart: 'M6 10 2.2 6.2a2.2 2.2 0 0 1 3.1-3.1L6 3.8l.7-.7a2.2 2.2 0 0 1 3.1 3.1z', share: 'M6 8V1.5M3.5 4 6 1.5 8.5 4M2.5 6.5v3h7v-3' }[kind];
    el('path', { d: d }, s); return s;
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var dlab = function (iso) { var p = iso.split('-'); return MON[+p[1] - 1] + ' ' + (+p[2]); };
  var feedTimer = 0;
  function countUp(node, n) {
    if (reduced) { node.textContent = fmt(n); return; }
    var t0 = performance.now(); node.textContent = '0';
    (function f(t) { var k = Math.min(1, (t - t0) / 420); node.textContent = fmt(Math.round(n * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(f); })(t0);
  }
  function renderFeed(animate) {
    var feed = $('feed'), items = cur.list.filter(function (d) { return !st.s || d[0] === st.s; })
      .sort(function (a, b) { return b[3] - a[3] || (a[4] < b[4] ? 1 : a[4] > b[4] ? -1 : 0); }).slice(0, 10);
    feed.textContent = ''; feed.scrollTop = 0;
    var scope = st.s ? US_STATES[st.s].name : 'All states';
    $('scopeName').textContent = scope;
    feed.setAttribute('aria-label', 'Top tweets for ' + (st.s ? US_STATES[st.s].name : 'all US') + ' in ' + gl().label + ', ranked by retweets.');
    $('plWord').textContent = gl().label;
    if (!items.length) { h('div', 'empty', 'No ' + gl().label + ' tweets here for this filter', feed); return; }
    items.forEach(function (d, i) {
      var row = h('article', 'tw' + (i === 0 ? ' r1' : '') + (animate && !reduced ? ' in' : ''));
      if (animate && !reduced) row.style.animationDelay = i * 45 + 'ms';
      var w = d[1] === 'f', text = d[5];
      row.setAttribute('aria-label', (w ? 'Woman' : 'Man') + ', ' + dlab(d[4]) + ', ' + fmt(d[3]) + ' retweets: ' + text);
      row.appendChild(avatar(d[1]));
      var tb = h('div', 'tb', null, row), l1 = h('div', 'l1', null, tb);
      h('b', null, w ? 'Resolution Girl' : 'Resolution Guy', l1);
      h('span', 'hd', (w ? '@woman_' : '@man_') + (i + 1) + ' \u00b7 ' + dlab(d[4]), l1);
      h('div', 'tx', text, tb);
      var act = h('div', 'act', null, tb);
      var a1 = h('span', null, null, act); a1.appendChild(glyph('reply', 'var(--mute)'));
      var a2 = h('span', 'rt', null, act); a2.appendChild(glyph('rt', 'var(--blue)')); var num = h('span', null, null, a2); countUp(num, d[3]);
      var a3 = h('span', null, null, act); a3.appendChild(glyph('heart', 'var(--mute)'));
      var a4 = h('span', null, null, act); a4.appendChild(glyph('share', 'var(--mute)'));
      feed.appendChild(row);
    });
  }
  function swapFeed() {
    var feed = $('feed'); clearTimeout(feedTimer);
    if (reduced) { renderFeed(false); return; }
    feed.classList.add('out');
    feedTimer = setTimeout(function () { renderFeed(true); feed.classList.remove('out'); }, 120);
  }

  function animateLink() {
    if (!st.s) { link.setAttribute('d', ''); dot.setAttribute('visibility', 'hidden'); return; }
    var p = prisms[st.s], x = A[st.s][0], y = A[st.s][1] - p.H, x2 = LAY.px, y2 = 230;
    var d = 'M' + x + ' ' + y + ' Q' + ((x + x2) / 2) + ' ' + (Math.min(y, y2) - 60) + ' ' + x2 + ' ' + y2;
    link.setAttribute('d', d); link.setAttribute('pathLength', 1);
    if (reduced) { link.style.strokeDasharray = '6 5'; return; }
    link.style.strokeDasharray = '1'; link.style.strokeDashoffset = '1'; link.style.transition = 'none';
    link.getBoundingClientRect();
    link.style.transition = 'stroke-dashoffset 450ms ease-out'; link.style.strokeDashoffset = '0';
    setTimeout(function () {
      link.style.transition = 'none'; link.style.strokeDasharray = '0.02 0.012';
      dot.setAttribute('visibility', 'visible'); dot.style.offsetPath = "path('" + d + "')";
      var an = dot.animate({ offsetDistance: ['0%', '100%'] }, { duration: 450, easing: 'ease-in-out' });
      an.onfinish = function () { dot.setAttribute('visibility', 'hidden'); var w = $('phoneWrap'); w.classList.remove('pulse'); void w.offsetWidth; w.classList.add('pulse'); };
    }, 450);
  }

  function fitSub() {} // subtitle is a fixed two-line block now
  function update(opts) { opts = opts || {}; draw(); fitSub(); swapFeed(); if (opts.pin) animateLink(); else if (!st.s) animateLink(); }
  function pin(c) { st.s = (c && c !== st.s) ? c : null; update({ pin: true }); }

  function chips() {
    var menu = $('menu'), pill = $('pill'), opts = [], idx = 0;
    GROUPS.forEach(function (g, i) { var li = h('li', null, g.label, menu); li.setAttribute('role', 'option'); li.dataset.k = g.k; li.id = 'opt' + i; opts.push(li);
      li.addEventListener('click', function () { choose(g.k); }); });
    function mark(i, kb) { if (kb) menu.classList.add('kb'); idx = i; opts.forEach(function (o, j) { o.classList.toggle('act', j === i); }); menu.setAttribute('aria-activedescendant', opts[i].id); }
    function isOpen() { return !menu.hidden; }
    function open() {
      menu.hidden = false; menu.classList.remove('kb'); pill.setAttribute('aria-expanded', 'true');
      opts.forEach(function (o) { o.setAttribute('aria-selected', o.dataset.k === st.g); });
      var sr = $('stage').getBoundingClientRect(), k = sr.width / 1000, pr = pill.getBoundingClientRect();
      var x = (pr.left - sr.left) / k, y = (pr.bottom - sr.top) / k + 6;
      x = Math.max(8, Math.min(x, 1000 - menu.offsetWidth - 8)); y = Math.min(y, 617 - menu.offsetHeight - 8);
      menu.style.left = x + 'px'; menu.style.top = y + 'px';
      mark(GROUPS.map(function (g) { return g.k; }).indexOf(st.g)); menu.tabIndex = -1; menu.focus();
    }
    function close(ret) { menu.hidden = true; pill.setAttribute('aria-expanded', 'false'); if (ret) pill.focus(); }
    function choose(k) {
      close(true);
      if (k === st.g) return;
      st.g = k; var p = $('pill'); p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap'); update();
    }
    pill.addEventListener('click', function (e) { e.stopPropagation(); isOpen() ? close(true) : open(); });
    pill.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!isOpen()) open(); } });
    menu.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); mark((idx + 1) % opts.length, true); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark((idx + opts.length - 1) % opts.length, true); }
      else if (e.key === 'Home') { e.preventDefault(); mark(0, true); } else if (e.key === 'End') { e.preventDefault(); mark(opts.length - 1, true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(opts[idx].dataset.k); }
      else if (e.key === 'Tab') close(false);
    });
    menu.addEventListener('pointermove', function () { if (menu.classList.contains('kb')) menu.classList.remove('kb'); }, { passive: true });
    document.addEventListener('pointerdown', function (e) { if (isOpen() && !menu.contains(e.target) && !pill.contains(e.target)) close(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) close(true); });
    $('allUS').onclick = function () { if (st.s) { st.s = null; update(); } };
  }
  function icons() {
    var s = el('svg', { width: 11, height: 7, viewBox: '0 0 15 10' }); [3, 5, 7, 9].forEach(function (hh, i) { el('rect', { x: i * 4, y: 10 - hh, width: 3, height: hh, rx: .8, fill: 'var(--ink)' }, s); });
    var w = el('svg', { width: 10, height: 7, viewBox: '0 0 14 10', fill: 'none', stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }); el('path', { d: 'M1.5 3.5a7.5 7.5 0 0 1 11 0M3.7 6a4.5 4.5 0 0 1 6.6 0' }, w); el('circle', { cx: 7, cy: 8.6, r: .8, fill: 'var(--ink)' }, w);
    var b = el('svg', { width: 17, height: 8, viewBox: '0 0 22 10' }); el('rect', { x: .5, y: .5, width: 18, height: 9, rx: 2.6, fill: 'none', stroke: 'var(--ink)', opacity: .5 }, b); el('rect', { x: 2, y: 2, width: 15, height: 6, rx: 1.4, fill: 'var(--ink)' }, b); el('rect', { x: 19.6, y: 3.3, width: 1.6, height: 3.4, rx: .8, fill: 'var(--ink)', opacity: .5 }, b);
    [s, w, b].forEach(function (e) { $('statusIcons').appendChild(e); });
    var bk = el('svg', { width: 12, height: 12, viewBox: '0 0 16 16', fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); el('path', { d: 'M10 3 5 8l5 5' }, bk); $('back').appendChild(bk);
  }

  // map interaction
  svg.addEventListener('click', function (e) { var t = e.target.closest('[data-s],[data-st]'); if (t) pin(t.getAttribute('data-s') || t.getAttribute('data-st')); else if (st.s) { st.s = null; update(); } });
  svg.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { var t = e.target.closest('[data-s]'); if (t) { e.preventDefault(); pin(t.getAttribute('data-s')); } } });
  Tip.bind(svg, {
    hit: function (ev) { var t = ev.target.closest && ev.target.closest('[data-s],[data-st]'); return t ? (t.getAttribute('data-s') || t.getAttribute('data-st')) : null; },
    render: function (c, tip) { h('b', null, US_STATES[c].name, tip); h('div', null, 'Retweets: ' + fmt(cur.sRT[c]), tip); }
  });

  (function () { var w = $('phoneWrap'), l = $('phoneLabel'); w.style.left = LAY.px + 'px'; w.style.width = LAY.pw + 'px'; w.style.top = (LAY.lt + 22) + 'px'; w.style.height = (564 - LAY.lt - 22) + 'px'; l.style.left = LAY.px + 'px'; l.style.width = LAY.pw + 'px'; l.style.top = LAY.lt + 'px'; })();
  readHash(); build(); chips(); icons();
  $('pillTxt').textContent = gl().label;
  fetch('../data/tweets.json').then(function (r) { return r.json(); }).then(function (d) {
    DATA = d; ready = true; draw(); fitSub(); renderFeed(true); if (st.s) animateLink();
  });
})();
