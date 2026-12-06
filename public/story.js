// "How a river loses its sand": a short, quiet animation drawn from a river outline.
// Plan view: the river draws itself, sand and gravel drift downstream, a dredger lifts them out to a stockpile
// and trucks take them away; then the bed deepens, banks give way and less sand reaches the reach downstream.
const RIVER = 'M-40 175 C70 50 190 55 280 165 S430 345 545 265 S690 85 805 170 S950 345 1065 270 S1185 205 1245 225';
const BANK_W = 58, WATER_W = 54, HALF = WATER_W / 2;
const END = 16;
export const STEPS = [
  {at: 0, title: 'Flow', text: 'A river carries sand and gravel downstream. The grains build its bed, its banks and its delta.'},
  {at: 5.6, title: 'Extraction', text: 'Dredgers and diggers lift them out faster than the river can bring more, and trucks take them to building sites.'},
  {at: 10.2, title: 'Impact', text: 'The bed deepens, banks give way and the river downstream is starved of sediment.'}
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const prog = (t, a, b) => ease(clamp((t - a) / (b - a)));
function rng(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

export function riverStory(host, {onStep = () => {}} = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  host.innerHTML = `<svg viewBox="0 0 1200 420" role="img" aria-label="Animation: a river carries sand and gravel downstream; a dredger lifts them out to a stockpile and trucks take them away; the riverbed deepens, banks collapse and less sand reaches downstream.">
    <defs><pattern id="s-dots" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r=".9" fill="#78b2a6" opacity=".2"/></pattern></defs>
    <rect width="1200" height="420" fill="url(#s-dots)"/>
    <path class="s-road" fill="none"/>
    <path class="s-bank" d="${RIVER}"/>
    <g class="s-bites"></g>
    <path class="s-water" d="${RIVER}"/>
    <g class="s-pit"><ellipse/></g>
    <g class="s-bars"></g>
    <line class="s-pipe"/>
    <g class="s-grains"></g>
    <g class="s-pile"><circle class="ring"/><circle class="mound"/></g>
    <g class="s-dredger"><rect x="-21" y="-9" width="42" height="18" rx="4"/><rect class="cab" x="-15" y="-5" width="11" height="10" rx="2"/><path d="M21 0h14"/><circle cx="37" cy="0" r="3.2"/></g>
    <g class="s-truck"><rect x="-13" y="-6.5" width="19" height="13" rx="2"/><rect class="cab" x="7" y="-6.5" width="7" height="13" rx="2"/></g>
    <g class="s-labels"></g>
  </svg>`;
  const svg = host.querySelector('svg'), $ = s => svg.querySelector(s);
  // On a phone the scene is framed closer, around the mine, so the grains stay visible.
  const narrow = matchMedia('(max-width: 620px)');
  const frameView = () => svg.setAttribute('viewBox', narrow.matches ? '250 30 720 390' : '0 0 1200 420');
  frameView(); narrow.addEventListener('change', frameView);
  const bank = $('.s-bank'), water = $('.s-water');
  const L = bank.getTotalLength();
  const pts = [];
  for (let s = 0; s <= L; s += 2) { const p = bank.getPointAtLength(s); pts.push([p.x, p.y]); }
  const at = (s, u = 0) => {
    const i = clamp(Math.round(s / 2), 1, pts.length - 2);
    const [x, y] = pts[i], tx = pts[i + 1][0] - pts[i - 1][0], ty = pts[i + 1][1] - pts[i - 1][1], m = Math.hypot(tx, ty) || 1;
    return {x: x - ty / m * u, y: y + tx / m * u, a: Math.atan2(ty, tx) * 180 / Math.PI, nx: -ty / m, ny: tx / m};
  };
  for (const p of [bank, water]) { p.style.strokeDasharray = L; }
  const el = (parent, tag, attrs = {}) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };

  // The mine sits where the river turns north; its stockpile and road lie on the open floodplain to the south-east.
  const SM = L * .455, SIDE = 1;
  const mine = at(SM), pileAt = at(SM, SIDE * (HALF + 64));
  const roadEnd = {x: pileAt.x + mine.nx * SIDE * 420 + 160, y: pileAt.y + mine.ny * SIDE * 420};
  $('.s-road').setAttribute('d', `M${pileAt.x} ${pileAt.y} Q${pileAt.x + 90} ${pileAt.y + 40} ${roadEnd.x} ${roadEnd.y}`);
  const road = $('.s-road'), roadL = road.getTotalLength();
  const pipe = $('.s-pipe');
  pipe.setAttribute('x1', mine.x); pipe.setAttribute('y1', mine.y); pipe.setAttribute('x2', pileAt.x); pipe.setAttribute('y2', pileAt.y);
  $('.s-pile').setAttribute('transform', `translate(${pileAt.x} ${pileAt.y})`);
  $('.s-pit').setAttribute('transform', `translate(${mine.x} ${mine.y}) rotate(${mine.a})`);

  const bars = [.13, .3, .64, .82].map((f, i) => {
    const p = at(L * f, i % 2 ? -9 : 9);
    const g = el($('.s-bars'), 'g', {transform: `translate(${p.x} ${p.y}) rotate(${p.a})`});
    return {s: L * f, g, e: el(g, 'ellipse', {rx: 30, ry: 7.5}), i};
  });
  const bites = [[SM + 95, -SIDE, 10.6, 15], [SM + 205, SIDE, 11.5, 12], [SM - 80, -SIDE, 12.2, 10]].map(([s, side, t0, r]) => {
    const c = at(s, side * (HALF + 1));
    const inward = at(s, side * (HALF - 14));
    return {t0, r, c, inward, circle: el($('.s-bites'), 'ellipse', {cx: c.x, cy: c.y, rx: 0, ry: 0, transform: `rotate(${c.a.toFixed(1)} ${c.x.toFixed(1)} ${c.y.toFixed(1)})`}),
      bits: [0, 1, 2].map(k => ({k, e: el($('.s-grains'), 'circle', {r: 1.6, class: 'bit'})}))};
  });
  const down = bars.filter(b => b.s > SM);
  const labels = [
    ['sand bars', at(L * .3, -36), 3.4], ['dredger', at(SM - 10, -58), 6.1], ['stockpile', {x: pileAt.x + 26, y: pileAt.y + 5}, 6.9],
    ['to building sites', {x: roadEnd.x - 250, y: Math.min(408, roadEnd.y - 14)}, 7.9],
    ['bank collapse', at(SM + 95, -SIDE * 58), 11.1], ['less sand downstream', at(L * .8, 52), 12.3]
  ].map(([text, p, t]) => { const e = el($('.s-labels'), 'text', {x: p.x, y: p.y}); e.textContent = text; return {e, t}; });

  const pool = Array.from({length: 130}, () => ({e: el($('.s-grains'), 'circle')}));
  let random, t, started, captured, playing = false, done = false, last = 0, raf = 0;

  function reset() {
    random = rng(7); t = 0; started = false; captured = 0; done = false;
    for (const g of pool) { g.state = 'off'; g.e.setAttribute('opacity', 0); }
  }
  function launch(g, s) {
    const gravel = random() < .28;
    Object.assign(g, {state: 'flow', s, u: (random() * 2 - 1) * (HALF - 7), v: gravel ? 55 + random() * 20 : 95 + random() * 40, r: gravel ? 2.9 : 1.6, ph: random() * 6.3, checked: false});
    g.e.setAttribute('r', g.r);
    g.e.setAttribute('class', gravel ? 'gravel' : 'sand');
  }
  const capture = () => t < 6.3 ? 0 : t < 10.2 ? .62 : .97;

  function step(dt) {
    t += dt;
    if (!started && t >= 2.2) { started = true; for (const g of pool) launch(g, random() * L); }
    if (!started) return;
    for (const g of pool) {
      if (g.state === 'flow') {
        g.s += g.v * dt;
        if (!g.checked && g.s > SM - 30 && g.s < SM + 8) {
          g.checked = true;
          if (random() < capture()) { const p = at(g.s, g.u); Object.assign(g, {state: 'lift', t0: t, x0: p.x, y0: p.y}); }
        }
        if (g.s > L) launch(g, random() * 30);
      } else if (g.state === 'lift' && t - g.t0 > 1.15) { captured++; launch(g, random() * 30); }
    }
  }

  function render() {
    const e = prog(t, 0, 2.4);
    bank.style.strokeDashoffset = water.style.strokeDashoffset = L * (1 - e);
    $('.s-grains').style.opacity = prog(t, 2.2, 3.1);
    for (const g of pool) {
      if (g.state === 'flow') {
        const p = at(g.s, g.u + Math.sin(t * 2.2 + g.ph) * 1.4);
        g.e.setAttribute('cx', p.x.toFixed(1)); g.e.setAttribute('cy', p.y.toFixed(1)); g.e.setAttribute('opacity', 1);
      } else if (g.state === 'lift') {
        const k = clamp((t - g.t0) / 1.15);
        const a = clamp(k / .35), b = clamp((k - .35) / .65);
        const x = k < .35 ? g.x0 + (mine.x - g.x0) * a : mine.x + (pileAt.x - mine.x) * b;
        const y = k < .35 ? g.y0 + (mine.y - g.y0) * a : mine.y + (pileAt.y - mine.y) * b;
        g.e.setAttribute('cx', x.toFixed(1)); g.e.setAttribute('cy', y.toFixed(1)); g.e.setAttribute('opacity', 1 - b * .6);
      }
    }
    for (const b of bars) {
      let k = prog(t, 2.6 + b.i * .4, 3.8 + b.i * .4);
      const j = down.indexOf(b);
      if (j >= 0) k *= 1 - .72 * prog(t, 10.8 + j * .6, 13.6 + j * .6);
      b.e.setAttribute('transform', `scale(${(.35 + .65 * k).toFixed(3)})`);
      b.e.setAttribute('opacity', (.62 * k).toFixed(3));
    }
    const d = prog(t, 5.6, 6.5);
    const dredger = $('.s-dredger');
    dredger.setAttribute('transform', `translate(${mine.x + mine.nx * SIDE * 60 * (1 - d)} ${mine.y + mine.ny * SIDE * 60 * (1 - d)}) rotate(${mine.a + 180})`);
    dredger.style.opacity = d;
    pipe.style.opacity = prog(t, 6.1, 6.6) * .9;
    road.style.opacity = prog(t, 7.0, 7.6);
    const pile = $('.s-pile');
    pile.style.opacity = prog(t, 6.2, 6.8);
    const r = 4 + Math.min(15, Math.sqrt(captured) * 1.5);
    pile.querySelector('.mound').setAttribute('r', r.toFixed(2));
    pile.querySelector('.ring').setAttribute('r', (r + 5).toFixed(2));
    const pit = $('.s-pit ellipse'), q = prog(t, 6.4, 14);
    pit.setAttribute('rx', (5 + 21 * q).toFixed(2)); pit.setAttribute('ry', (2 + 10 * q).toFixed(2));
    pit.style.opacity = .3 + .6 * prog(t, 10.2, 13.5);
    for (const b of bites) {
      const cut = b.r * prog(t, b.t0, b.t0 + 1.8);   // a scallop cut into the bank, longer than it is deep
      b.circle.setAttribute('rx', (cut * 1.7).toFixed(2)); b.circle.setAttribute('ry', (cut * .8).toFixed(2));
      for (const bit of b.bits) {
        const k = clamp((t - b.t0 - .3 - bit.k * .25) / 1.3);
        bit.e.setAttribute('cx', (b.c.x + (b.inward.x - b.c.x) * k + (bit.k - 1) * 4).toFixed(1));
        bit.e.setAttribute('cy', (b.c.y + (b.inward.y - b.c.y) * k).toFixed(1));
        bit.e.setAttribute('opacity', (Math.sin(Math.PI * k) * .9).toFixed(2));
      }
    }
    const truck = $('.s-truck');
    const trip = [7.5, 9.9, 12.3].map(s => (t - s) / 2.2).find(k => k >= 0 && k <= 1);
    if (trip === undefined) truck.style.opacity = 0;
    else {
      const s = ease(trip) * roadL, p = road.getPointAtLength(s), p2 = road.getPointAtLength(Math.min(roadL, s + 1));
      truck.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${Math.atan2(p2.y - p.y, p2.x - p.x) * 180 / Math.PI})`);
      truck.style.opacity = Math.min(1, Math.sin(Math.PI * trip) * 3);
    }
    for (const l of labels) l.e.style.opacity = prog(t, l.t, l.t + .7);
    const active = STEPS.reduce((a, s, i) => t >= s.at ? i : a, 0);
    onStep(active, STEPS.map((s, i) => clamp((t - s.at) / ((STEPS[i + 1]?.at ?? END) - s.at))), t >= END);
  }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    step(dt); render();
    if (t >= END) { playing = false; done = true; return; }
    raf = requestAnimationFrame(frame);
  }
  const api = {
    play() { if (playing || done) return; playing = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    pause() { playing = false; cancelAnimationFrame(raf); },
    seek(target) { api.pause(); reset(); while (t < target) step(1 / 30); render(); },
    replay() { api.seek(0); api.play(); },
    get done() { return done; }
  };
  reset(); render();
  return api;
}
