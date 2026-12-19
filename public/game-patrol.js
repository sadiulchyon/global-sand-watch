// River Patrol: a two-minute arcade game. Steer a patrol boat up a river and catch dredgers working without a
// permit before their pits eat into the banks. Leave licensed barges alone, dodge logs, and use drones at night.
import {fmt, REDUCED} from './util.js';

const UNEP_PR = 'https://www.unep.org/en/news-and-stories/press-release/sand-wanted-dead-and-alive-use-it-wisely-warns-un';
const KONDOLF = 'https://doi.org/10.1007/s002679900048';
const LENGTH = 120;
const PHASES = [
  {at: 0, name: 'Day', title: 'Day shift', sub: 'Catch dredgers with no permit before their pits are dug. Licensed barges fly green flags: leave them be.'},
  {at: 42, name: 'Night', title: 'Night falls', sub: null},
  {at: 84, name: 'Monsoon', title: 'Monsoon flood', sub: 'The flood brings new sand downstream, and logs with it. The current is faster.'}
];
let BASE = '', BUDGET = false;   // BUDGET: link to the Sand Budget game, where the site has it

export function patrolPage(view, state) {
  BASE = state.base || ''; BUDGET = Boolean(state.budget);
  const counts = state.patrolCounts || {};
  view.innerHTML = `<section class="sb rp wrap" aria-labelledby="rp-title">
    <header class="sb-head">
      <p class="sb-kicker">Arcade · about two minutes</p>
      <h1 id="rp-title">River Patrol</h1>
      <p class="sb-lede">You patrol a river for the sand regulator. Dredgers without a permit dig pits that eat into the banks. Reach them before the pit is done, from day through night to the monsoon.</p>
    </header>
    <div class="sb-game rp-game">
      <div class="sb-hud rp-hud" aria-label="Game status">
        <div class="sb-stat"><span>Score</span><b id="rp-score">0</b></div>
        <div class="sb-stat"><span>Combo</span><b id="rp-combo">×1</b></div>
        <div class="sb-stat"><span>Caught</span><b id="rp-caught">0</b><small id="rp-saved">0 t of sand saved</small></div>
        <div class="sb-stat"><span>Riverbanks</span><b id="rp-health">100</b><i class="sb-bar sb-bar--health"><i id="rp-health-bar"></i></i></div>
        <div class="sb-stat"><span id="rp-phase">Day</span><b id="rp-time">2:00</b><i class="sb-clock"><i id="rp-clock"></i></i></div>
        <div class="sb-stat rp-tools"><button type="button" id="rp-sound" aria-pressed="true" title="Sound (M)">Sound on</button><button type="button" id="rp-pause" title="Pause (P)" hidden>Pause</button></div>
      </div>
      <div class="sb-stage rp-stage">
        <canvas id="rp-canvas" role="img" aria-label="Top-down view of a river with the patrol boat, dredgers, barges and logs."></canvas>
        <div class="sb-card" id="rp-card" role="dialog" aria-modal="false" aria-labelledby="rp-card-title" hidden></div>
      </div>
      <p class="sb-keys"><kbd>←</kbd> <kbd>↑</kbd> <kbd>↓</kbd> <kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to steer, or move the mouse over the river (drag on touch screens) · touch a dredger to stop it · <kbd>P</kbd> pause · <kbd>M</kbd> sound</p>
    </div>
    <div class="sb-science">
      <h2>Why patrol a river</h2>
      <div class="sb-cards rp-cards">
        <article><h3>Illegal extraction</h3><p>${counts.illegal ? `<a href="${BASE}#/archive?q=illegal">${fmt(counts.illegal)} records</a> in this archive use the word “illegal”, about extraction from` : 'Records in this archive describe illegal extraction from'} riverbeds and coasts worldwide.</p></article>
        <article><h3>Digging after dark</h3><p>${counts.night ? `<a href="${BASE}#/archive?q=night">${fmt(counts.night)} records</a> use the word “night”,` : 'Many records mention night work,'} many of them about dredging after dark, when it is hardest to see.</p></article>
        <article><h3>Why the banks fall</h3><p>A pit in the channel lowers the bed up- and downstream of it, undermining banks and bridges (<a href="${KONDOLF}">Kondolf 1997</a>).</p></article>
        <article><h3>Watching the sand</h3><p>UNEP's 2026 report calls for better data, mapping and monitoring, and more open permits and approvals (<a href="${UNEP_PR}">UNEP 2026</a>).</p></article>
      </div>
      <p class="sb-note">A game, not a model of policing: real enforcement depends on permits, courts and the people who live by the river.${BUDGET ? ` For the slower game about a river's sand budget, try <a href="${BASE}#/play/budget">Sand Budget</a>.` : ` The evidence behind it is in the <a href="${BASE}#/archive">archive</a>.`}</p>
    </div>
  </section>`;
  const game = new Patrol(view.querySelector('.rp-game'), counts);
  return () => game.destroy();
}

class Patrol {
  constructor(root, counts) {
    this.root = root; this.counts = counts;
    this.canvas = root.querySelector('#rp-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.fog = document.createElement('canvas');
    this.card = root.querySelector('#rp-card');
    this.$ = id => root.querySelector('#' + id);
    this.keys = new Set();
    this.sound = true;
    try { this.sound = localStorage.getItem('gsw-patrol-sound') !== 'off'; } catch {}
    this.colors();
    this.reset();
    this.bind();
    this.resize();
    this.intro();
    this.last = performance.now();
    this.frame = requestAnimationFrame(t => this.loop(t));
  }

  colors() {
    const css = getComputedStyle(document.documentElement), v = (n, d) => css.getPropertyValue(n).trim() || d;
    this.c = {ink: v('--ink', '#372b26'), paper: v('--paper', '#fbf5ec'), accent: v('--accent', '#91452e'), river: v('--river', '#2b6f6a'),
      sand: v('--sandbar', '#b97a2a'), land: '#c8b48c', field: '#b9a679', field2: '#a9a06c', beach: '#e3cf9f'};
  }

  reset() {
    this.phase = 'intro'; this.t = 0; this.S = 0; this.paused = false;
    this.p = {x: 0, y: 0, vx: 0, vy: 0, stun: 0, tx: null, ty: null, ang: 0};
    this.things = []; this.texts = []; this.bits = []; this.wake = [];
    this.bites = []; this.fallen = new Set();
    this.score = 0; this.combo = 0; this.best = 0; this.caught = 0; this.saved = 0; this.missed = 0; this.collapsed = 0; this.wrong = 0; this.hits = 0;
    this.health = 100; this.drone = 0; this.shake = 0; this.banner = null; this.phaseIx = -1;
    this.timers = {illegal: 1.2, legal: 6, log: 3, bar: 4, drone: 18};
  }

  bind() {
    const map = {ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 's', S: 'd'};
    map.s = 'd';
    this.onDown = e => {
      if (e.target.closest('input, textarea, select')) return;
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { this.togglePause(); return; }
      if (e.key === 'm' || e.key === 'M') { this.toggleSound(); return; }
      const k = map[e.key];
      if (!k) return;
      if (this.phase === 'play' && !this.paused) { e.preventDefault(); this.keys.add(k); this.p.tx = null; }
    };
    this.onUp = e => { const k = map[e.key]; if (k) this.keys.delete(k); };
    addEventListener('keydown', this.onDown);
    addEventListener('keyup', this.onUp);
    this.onResize = () => this.resize();
    addEventListener('resize', this.onResize);
    this.onHide = () => { if (document.hidden && this.phase === 'play' && !this.paused) this.togglePause(); };
    document.addEventListener('visibilitychange', this.onHide);
    const aim = e => {
      const r = this.canvas.getBoundingClientRect();
      this.p.tx = e.clientX - r.left;
      this.p.ty = e.clientY - r.top - (e.pointerType === 'touch' ? 46 : 0);   // keep the boat above the finger
    };
    this.canvas.addEventListener('pointerdown', e => { if (this.phase !== 'play') return; this.drag = true; this.canvas.setPointerCapture(e.pointerId); aim(e); });
    // A mouse steers by hovering: the boat heads for the pointer, no button needed.
    this.canvas.addEventListener('pointermove', e => { if (this.phase === 'play' && !this.paused && (this.drag || e.pointerType === 'mouse')) aim(e); });
    const stop = () => { this.drag = false; };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
    this.$('rp-pause').addEventListener('click', () => this.togglePause());
    this.$('rp-sound').addEventListener('click', () => this.toggleSound());
    this.card.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (!go) return;
      if (go.dataset.go === 'start') this.start();
      else if (go.dataset.go === 'resume') this.togglePause();
      else if (go.dataset.go === 'again') { this.reset(); this.resize(); this.start(); }
    });
    this.soundLabel();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    removeEventListener('keydown', this.onDown);
    removeEventListener('keyup', this.onUp);
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onHide);
    this.audio?.close?.();
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, box.width);
    const h = Math.round(w < 640 ? Math.min(innerHeight * 0.68, w * 1.35) : Math.min(620, Math.max(420, innerHeight * 0.66)));
    const dpr = Math.min(2, devicePixelRatio || 1);
    for (const cv of [this.canvas, this.fog]) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dpr = dpr; this.w = w; this.h = h; this.narrow = w < 640;
    this.k = this.narrow ? 0.8 : 1;   // size of boats and things
    if (this.phase === 'intro') { this.p.x = this.center(this.h * 0.75 - this.S); this.p.y = this.h * 0.75; }
    this.draw();
  }

  // The river at world height w (screen y minus scroll).
  center(w) { return this.w / 2 + this.w * 0.11 * Math.sin(w * 0.0031) + this.w * 0.05 * Math.sin(w * 0.0105 + 1); }
  half(w) { return this.w * (this.narrow ? 0.37 : 0.235) + this.w * 0.03 * Math.sin(w * 0.0057 + 2); }

  /* ---------- sound ---------- */
  beep(kind) {
    if (!this.sound) return;
    try {
      this.audio ||= new (window.AudioContext || window.webkitAudioContext)();
      const a = this.audio, t = a.currentTime, o = a.createOscillator(), g = a.createGain();
      const tones = {catch: [520, 880, 'triangle', 0.16], hit: [140, 60, 'sawtooth', 0.22], fall: [90, 40, 'square', 0.35], wrong: [300, 200, 'square', 0.18], pick: [660, 1320, 'sine', 0.2], phase: [330, 495, 'triangle', 0.4]};
      const [f0, f1, type, len] = tones[kind];
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.02);
    } catch {}
  }
  toggleSound() {
    this.sound = !this.sound;
    try { localStorage.setItem('gsw-patrol-sound', this.sound ? 'on' : 'off'); } catch {}
    this.soundLabel();
  }
  soundLabel() { const b = this.$('rp-sound'); b.textContent = this.sound ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', String(this.sound)); }

  /* ---------- flow ---------- */
  intro() {
    this.showCard(`<p class="sb-card-kicker">Two minutes · day, night, monsoon</p>
      <h2 id="rp-card-title">Stop the pits before the banks go</h2>
      <ul class="sb-how rp-how">
        <li><span class="rp-ico rp-ico--bad"></span><span><b>No-permit dredgers</b> dig a pit. Touch one before its ring closes, or the bank caves in.</span></li>
        <li><span class="rp-ico rp-ico--ok"></span><span><b>Licensed barges</b> fly a green flag. Stopping one costs points.</span></li>
        <li><span class="rp-ico rp-ico--log"></span><span><b>Logs</b> stall your engine. Sandbars block the way.</span></li>
        <li><span class="rp-ico rp-ico--drone"></span><span><b>Drones</b> light up every dredger for a few seconds. You'll need them at night.</span></li>
      </ul>
      <p>Steer with the mouse (the boat follows the pointer), the arrow keys or WASD, or drag on a touch screen. Catch dredgers in a row to build a combo.</p>
      <button type="button" class="sb-go" data-go="start">Start patrol</button>`);
  }

  start() {
    this.hideCard();
    this.phase = 'play'; this.t = 0;
    this.p.x = this.center(this.h * 0.75 - this.S); this.p.y = this.h * 0.75;
    this.$('rp-pause').hidden = false;
    if (this.narrow) this.root.scrollIntoView({behavior: REDUCED ? 'auto' : 'smooth', block: 'start'});
    this.beep('phase');
  }

  togglePause() {
    if (this.phase !== 'play') return;
    this.paused = !this.paused;
    this.keys.clear();
    if (this.paused) this.showCard(`<h2 id="rp-card-title">Paused</h2><p>${Math.ceil(LENGTH - this.t)} seconds left on patrol.</p><button type="button" class="sb-go" data-go="resume">Resume</button>`);
    else this.hideCard();
  }

  showCard(html) {
    this.card.innerHTML = html; this.card.hidden = false;
    requestAnimationFrame(() => this.card.querySelector('[data-go]')?.focus({preventScroll: true}));
  }
  hideCard() { this.card.hidden = true; }

  finish(won) {
    this.phase = 'end';
    this.$('rp-pause').hidden = true;
    const verdict = !won ? ['The banks gave way', 'Too many pits were dug before you reached them. The river kept lowering until the banks could not hold.']
      : this.health >= 75 ? ['A river well kept', 'You reached most dredgers before their pits were done, and the banks held to dawn.']
      : this.health >= 40 ? ['Dawn, with scars', 'The patrol held to dawn, but some banks caved in where pits were finished.']
      : ['Barely holding', 'The river made it to dawn, with deep scars along both banks.'];
    let best = 0;
    try { best = Number(localStorage.getItem('gsw-patrol-best') || 0); if (this.score > best) localStorage.setItem('gsw-patrol-best', String(this.score)); } catch {}
    const record = this.score > best && best > 0;
    const c = this.counts;
    this.showCard(`<p class="sb-card-kicker">${won ? 'Dawn · patrol over' : `Patrol ended at ${clock(LENGTH - this.t)} left`}</p>
      <h2 id="rp-card-title">${verdict[0]}</h2>
      <p>${verdict[1]}</p>
      <div class="sb-final rp-final">
        <div><span>Score</span><b>${fmt(this.score)}</b><small>${record ? 'new best' : best ? `best ${fmt(Math.max(best, this.score))}` : 'first patrol'}</small></div>
        <div><span>Dredgers caught</span><b>${this.caught}</b><small>${fmt(this.saved)} t of sand left in the river</small></div>
        <div><span>Riverbanks</span><b>${Math.max(0, Math.round(this.health))}</b><small>${this.collapsed} bank collapses, ${this.missed} got away</small></div>
      </div>
      <ul class="sb-lost rp-facts">
        <li>A pit in the channel lowers the bed up- and downstream of it, “undermining bridges, inducing channel instability, and lowering alluvial water tables.” <a href="${KONDOLF}" target="_blank" rel="noopener">Kondolf 1997</a></li>
        <li>UNEP's 2026 report asks for better data, mapping and monitoring of sand, and more open permits. <a href="${UNEP_PR}" target="_blank" rel="noopener">UNEP 2026</a></li>
        ${c.illegal ? `<li><a href="${BASE}#/archive?q=illegal" target="_blank" rel="noopener">${fmt(c.illegal)} archive records use the word “illegal” →</a></li>` : ''}
      </ul>
      <div class="sb-end-actions"><button type="button" class="sb-go" data-go="again">Patrol again</button>${BUDGET ? `<a class="sb-link" href="${BASE}#/play/budget">Try Sand Budget, the slower game →</a>` : `<a class="sb-link" href="${BASE}#/archive?q=illegal" target="_blank" rel="noopener">Read the real records →</a>`}</div>`);
  }

  /* ---------- the loop ---------- */
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.phase === 'play' && !this.paused) this.update(dt);
    else if (this.phase !== 'play') { this.S += 30 * dt; this.anim = (this.anim || 0) + dt; }
    this.draw();
    this.hud();
    this.frame = requestAnimationFrame(t => this.loop(t));
  }

  get monsoon() { return this.t >= PHASES[2].at; }
  get night() { return this.t >= PHASES[1].at && this.t < PHASES[2].at + 6; }

  update(dt) {
    this.t += dt; this.anim = (this.anim || 0) + dt;
    const t = this.t, p = this.p, k = this.k;
    // Phases.
    const ix = PHASES.filter(ph => t >= ph.at).length - 1;
    if (ix !== this.phaseIx) {
      this.phaseIx = ix;
      const ph = PHASES[ix];
      const sub = ph.sub || `Dredgers work in the dark here, as many do in the archive's records. Watch for their work lights and grab drones to see them.`;
      this.banner = {title: ph.title, sub, life: 4.2};
      if (ix > 0) { this.beep('phase'); this.timers.drone = Math.min(this.timers.drone, 1.5); }
    }
    // The current carries everything down the screen; it speeds up through the patrol.
    const v = (70 + t * 0.55 + (this.monsoon ? 45 : 0)) * k;
    this.S += v * dt;

    // Spawns.
    const T = this.timers;
    for (const key in T) T[key] -= dt;
    if (T.illegal <= 0) { this.spawn('illegal'); T.illegal = Math.max(0.9, 2.3 - t * 0.014) * (this.night ? 1.1 : 1); }
    if (T.legal <= 0 && t > 6) { this.spawn('legal'); T.legal = 3.6 + Math.random() * 2; }
    if (T.log <= 0 && t > 10) { this.spawn('log'); T.log = (this.monsoon ? 0.7 : Math.max(1.3, 2.8 - t * 0.012)) + Math.random() * 0.6; }
    if (T.bar <= 0) { this.spawn('bar'); T.bar = 4.5 + Math.random() * 3; }
    if (T.drone <= 0 && t > 14) { this.spawn('drone'); T.drone = this.night ? 9 : 22; }

    // Steer.
    const max = (this.narrow ? 300 : 360) * (p.stun > 0 ? 0.3 : 1);
    let ax = 0, ay = 0;
    if (this.keys.has('l')) ax -= 1;
    if (this.keys.has('r')) ax += 1;
    if (this.keys.has('u')) ay -= 1;
    if (this.keys.has('d')) ay += 1;
    let tvx, tvy;
    if (ax || ay) { const n = Math.hypot(ax, ay); tvx = ax / n * max; tvy = ay / n * max; }
    else if (p.tx != null) {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      const s = Math.min(max, d * 6);
      tvx = d > 1 ? dx / d * s : 0; tvy = d > 1 ? dy / d * s : 0;
    } else { tvx = 0; tvy = 0; }
    const e = Math.min(1, dt * 9);
    p.vx += (tvx - p.vx) * e; p.vy += (tvy - p.vy) * e;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.y = Math.max(this.h * 0.18, Math.min(this.h - 30 * k, p.y));
    const w = p.y - this.S, cx = this.center(w), hw = this.half(w) - 14 * k;
    if (p.x < cx - hw) { p.x = cx - hw; p.vx = Math.abs(p.vx) * 0.3; }
    if (p.x > cx + hw) { p.x = cx + hw; p.vx = -Math.abs(p.vx) * 0.3; }
    p.stun = Math.max(0, p.stun - dt);
    if (Math.hypot(p.vx, p.vy) > 30) p.ang = Math.atan2(p.vy, p.vx) + Math.PI / 2;
    else p.ang *= 0.9;
    if (!REDUCED && Math.random() < 0.7) this.wake.push({x: p.x, w: p.y - this.S, life: 1});

    this.drone = Math.max(0, this.drone - dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);

    // Things.
    for (const o of this.things) {
      if (o.type === 'log') { o.w += 38 * k * dt; o.rot += o.spin * dt; o.x += Math.sin((this.anim + o.seed) * 1.3) * 12 * dt; }
      if (o.type === 'legal') { o.w += o.vy * dt; }
      const y = o.w + this.S, dx = p.x - o.x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (o.type === 'illegal' && !o.done) {
        o.dig += dt / (this.night ? 6.4 : 7.2);
        if (d < 34 * k) this.seize(o, y);
        else if (o.dig >= 1) this.collapse(o, y);
      } else if (o.type === 'legal' && d < 30 * k && !o.hit) {
        o.hit = true; this.wrong++;
        this.score = Math.max(0, this.score - 100); this.combo = 0; p.stun = 0.6;
        this.float(o.x, y, 'Licensed barge! −100', this.c.accent); this.beep('wrong'); this.shake = 0.4;
      } else if (o.type === 'log' && d < 24 * k && !o.done) {
        o.done = true; this.hits++; p.stun = 0.8; this.combo = 0; this.shake = 0.6;
        this.float(o.x, y, 'Log! Engine stalled', this.c.ink); this.beep('hit');
        this.burst(o.x, y, '#6b4a2b', 10);
      } else if (o.type === 'bar') {
        // Sandbars: push the boat out of the ellipse.
        const ex = dx / (o.rx + 12 * k), ey = dy / (o.ry + 12 * k), r = Math.hypot(ex, ey);
        if (r < 1 && r > 0) { p.x = o.x + ex / r * (o.rx + 12 * k); p.y = y + ey / r * (o.ry + 12 * k); p.vx *= 0.4; p.vy *= 0.4; }
      } else if (o.type === 'drone' && d < 30 * k && !o.done) {
        o.done = true; this.drone = 7; this.float(o.x, y, 'Drone up: every dredger in sight', this.c.river); this.beep('pick');
      }
    }
    // Things leaving the bottom of the screen.
    for (const o of this.things) {
      if (o.w + this.S > this.h + 60 && !o.gone) {
        o.gone = true;
        if (o.type === 'illegal' && !o.done) {
          this.missed++; this.combo = 0;
          this.health -= 3 + 7 * o.dig;
          this.float(o.x, this.h - 30, `Got away with ${fmt(Math.round(o.dig * 300))} t`, this.c.accent);
        }
      }
    }
    this.things = this.things.filter(o => !o.gone && !(o.done && o.type !== 'illegal' && o.type !== 'log') && !(o.type === 'log' && o.done && o.fade-- < 0));
    this.bites = this.bites.filter(b => b.w + this.S < this.h + 200);

    if (this.health <= 0) { this.health = 0; this.finish(false); }
    else if (this.t >= LENGTH) this.finish(true);
  }

  spawn(type) {
    const k = this.k, w = -50 - this.S;
    const cx = this.center(w), hw = this.half(w);
    const lane = (pad) => cx + (Math.random() * 2 - 1) * Math.max(10, hw - pad);
    const o = {type, w, x: 0, seed: Math.random() * 10};
    if (type === 'illegal') { o.x = lane(30 * k); o.dig = 0; o.side = o.x < cx ? -1 : 1; }
    else if (type === 'legal') { o.x = lane(34 * k); o.vy = (Math.random() * 2 - 1) * 18; }
    else if (type === 'log') { o.x = lane(20 * k); o.rot = Math.random() * 3; o.spin = (Math.random() - 0.5) * 1.2; o.fade = 20; }
    else if (type === 'bar') { o.rx = (24 + Math.random() * 30) * k; o.ry = (40 + Math.random() * 40) * k; o.x = lane(o.rx + 40 * k); o.w -= o.ry; }
    else if (type === 'drone') o.x = lane(30 * k);
    // Keep new things from landing on top of each other.
    if (this.things.some(t => Math.abs(t.w - o.w) < 46 * k && Math.abs(t.x - o.x) < 50 * k)) o.x = cx - (o.x - cx) * 0.6;
    this.things.push(o);
  }

  seize(o, y) {
    o.done = true; o.seized = true;
    this.combo++; this.best = Math.max(this.best, this.combo);
    const mult = 1 + Math.floor((this.combo - 1) / 3) * 0.5;
    const pts = Math.round((100 + (1 - o.dig) * 150) * mult);
    this.score += pts; this.caught++; this.saved += Math.round((1 - o.dig) * 300);
    this.float(o.x, y, `+${pts}${mult > 1 ? ` ×${mult}` : ''}`, this.c.river, true);
    this.burst(o.x, y, this.c.beach, 14);
    this.beep('catch');
  }

  collapse(o, y) {
    o.done = true; o.failed = true;
    this.collapsed++; this.combo = 0;
    this.health -= 10;
    this.shake = 0.8;
    this.bites.push({w: o.w, side: o.side, r: (34 + Math.random() * 14) * this.k});
    // The nearest house on that bank falls in.
    const id = Math.round(o.w / 120);
    for (const j of [id, id - 1, id + 1]) if (this.house(j, o.side)) { this.fallen.add(o.side + ':' + j); break; }
    this.float(o.x, y, 'Pit finished: the bank caved in', this.c.accent, true);
    this.burst(o.x, y, '#8a6a43', 18);
    this.beep('fall');
  }

  float(x, y, text, color, big) { this.texts.push({x, y, text, color, big, life: 1}); }
  burst(x, y, color, n) { if (REDUCED) return; for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 120; this.bits.push({x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, life: 1}); } }

  // Is there a house at slot j on a side? (A fixed pattern along the banks.)
  house(j, side) { const h = Math.sin(j * 12.9898 + side * 78.233) * 43758.5453; return (h - Math.floor(h)) < 0.55; }

  /* ---------- status bar ---------- */
  hud() {
    const set = (id, t) => { const el = this.$(id); if (el.textContent !== t) el.textContent = t; };
    set('rp-score', fmt(this.score));
    const mult = 1 + Math.floor(Math.max(0, this.combo - 1) / 3) * 0.5;
    set('rp-combo', this.combo ? `${this.combo} in a row · ×${mult}` : '×1');
    set('rp-caught', String(this.caught));
    set('rp-saved', `${fmt(this.saved)} t of sand saved`);
    set('rp-health', String(Math.max(0, Math.round(this.health))));
    this.$('rp-health-bar').style.width = Math.max(0, this.health) + '%';
    this.$('rp-health-bar').parentElement.classList.toggle('low', this.health < 40);
    set('rp-time', clock(Math.max(0, LENGTH - this.t)));
    set('rp-phase', this.phase === 'end' && this.health > 0 ? 'Dawn' : PHASES[Math.max(0, this.phaseIx)].name);
    this.$('rp-clock').style.width = (Math.max(0, LENGTH - this.t) / LENGTH * 100) + '%';
  }

  /* ---------- drawing ---------- */
  draw() {
    const {ctx, c} = this, W = this.w, H = this.h, S = this.S, k = this.k;
    const a = this.anim || 0;
    ctx.save();
    if (this.shake > 0 && !REDUCED) ctx.translate((Math.random() - 0.5) * 10 * this.shake, (Math.random() - 0.5) * 10 * this.shake);
    // Fields.
    ctx.fillStyle = c.land; ctx.fillRect(-10, -10, W + 20, H + 20);
    const band = 70;
    for (let y = -((S % (band * 2)) + band * 2); y < H + band; y += band) {
      ctx.fillStyle = Math.floor((y + S) / band) % 2 ? c.field : c.field2;
      ctx.globalAlpha = 0.35; ctx.fillRect(0, y, W, band * 0.55); ctx.globalAlpha = 1;
    }
    // River and its sandy edge.
    const step = 8, L = [], R = [];
    for (let y = -20; y <= H + 20; y += step) { const w = y - S, cx = this.center(w), hw = this.half(w); L.push([cx - hw, y]); R.push([cx + hw, y]); }
    const edge = (pad, color) => {
      ctx.beginPath();
      L.forEach(([x, y], i) => i ? ctx.lineTo(x - pad, y) : ctx.moveTo(x - pad, y));
      for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0] + pad, R[i][1]);
      ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    };
    edge(10 * k, c.beach);
    const water = this.monsoon ? mix(c.river, '#8a6a43', 0.45) : c.river;
    edge(0, water);
    // Ripples drift with the current.
    ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 46; i++) {
      const yy = ((i * 97.3 + S * 1.15) % (H + 40)) - 20, w = yy - S;
      const x = this.center(w) + ((i * 0.618 % 1) * 2 - 1) * (this.half(w) - 20);
      ctx.moveTo(x - 7, yy); ctx.quadraticCurveTo(x, yy - 3, x + 7, yy);
    }
    ctx.stroke();
    // Bank scars where pits were finished.
    for (const b of this.bites) {
      const y = b.w + S, cx = this.center(b.w), hw = this.half(b.w), x = cx + b.side * hw;
      ctx.fillStyle = water; ctx.beginPath(); ctx.ellipse(x + b.side * b.r * 0.35, y, b.r, b.r * 1.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7a5a36'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x + b.side * b.r * 0.35, y, b.r, b.r * 1.4, 0, b.side > 0 ? -1.2 : Math.PI - 1.2 + 0.0, b.side > 0 ? 1.2 : Math.PI + 1.2); ctx.stroke();
    }
    // Houses and trees along both banks.
    const j0 = Math.floor((-40 - S) / 120), j1 = Math.ceil((H + 40 - S) / 120);
    for (let j = j0; j <= j1; j++) for (const side of [-1, 1]) {
      const w = j * 120, y = w + S, hw = this.half(w), x = this.center(w) + side * (hw + 30 * k);
      if (this.house(j, side)) this.drawHouse(x, y, this.fallen.has(side + ':' + j), side);
      else { ctx.fillStyle = '#7f8c57'; ctx.beginPath(); ctx.arc(x + side * 8, y + 20, 9 * k, 0, Math.PI * 2); ctx.arc(x + side * 22, y + 8, 7 * k, 0, Math.PI * 2); ctx.fill(); }
    }
    // Wake.
    for (const wk of this.wake) {
      wk.life -= 0.03;
      const y = wk.w + S;
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0, wk.life) * 0.22})`;
      ctx.beginPath(); ctx.arc(wk.x, y, 2 + (1 - wk.life) * 7, 0, Math.PI * 2); ctx.fill();
    }
    this.wake = this.wake.filter(wk => wk.life > 0);
    // Things.
    for (const o of this.things) {
      const y = o.w + S;
      if (y < -80 || y > H + 80) continue;
      if (o.type === 'bar') this.drawBar(o, y);
      else if (o.type === 'log') this.drawLog(o, y);
      else if (o.type === 'legal') this.drawBarge(o, y);
      else if (o.type === 'drone' && !o.done) this.drawPickup(o, y);
    }
    for (const o of this.things) if (o.type === 'illegal') this.drawDredger(o, o.w + S);
    this.drawBoat();
    // Night: darkness with the boat's searchlight, the drone's view and the dredgers' work lights.
    if (this.night && this.phase === 'play') this.drawNight();
    // Drone-marked dredgers on top of the dark.
    if (this.drone > 0) for (const o of this.things) if (o.type === 'illegal' && !o.done) {
      const y = o.w + S;
      ctx.strokeStyle = c.paper; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.arc(o.x, y, 30 * k + Math.sin(a * 6) * 3, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
    if (this.monsoon && this.phase === 'play' && !REDUCED) this.drawRain();
    // Bits and floating text.
    for (const b of this.bits) { b.life -= 0.025; b.x += b.vx * 0.016; b.y += b.vy * 0.016; b.vx *= 0.94; b.vy *= 0.94; ctx.fillStyle = b.color; ctx.globalAlpha = Math.max(0, b.life); ctx.fillRect(b.x, b.y, 3, 3); }
    ctx.globalAlpha = 1;
    this.bits = this.bits.filter(b => b.life > 0);
    ctx.textAlign = 'center';
    for (const f of this.texts) {
      f.life -= 0.012; f.y -= 0.6;
      ctx.font = `600 ${f.big ? (this.narrow ? 15 : 18) : (this.narrow ? 12 : 14)}px Inter, system-ui, sans-serif`;
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2));
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(251,245,236,.9)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    this.texts = this.texts.filter(f => f.life > 0);
    ctx.restore();
    if (this.banner && this.phase === 'play') this.drawBanner();
  }

  drawHouse(x, y, fallen, side) {
    const {ctx, c} = this, s = 11 * this.k;
    if (fallen) {
      ctx.fillStyle = '#8e7a62';
      for (let i = 0; i < 6; i++) ctx.fillRect(x - s + (i * 7.3 % (2 * s)), y - s / 2 + (i * 5.1 % s), 5, 4);
      return;
    }
    ctx.fillStyle = 'rgba(55,43,38,.18)'; ctx.fillRect(x - s + 3, y - s * 0.7 + 3, s * 2, s * 1.4);
    ctx.fillStyle = c.accent; ctx.fillRect(x - s, y - s * 0.7, s * 2, s * 1.4);
    ctx.fillStyle = mix(c.accent, '#ffffff', 0.25); ctx.fillRect(x - s, y - s * 0.7, s * 2, s * 0.7);
    ctx.strokeStyle = 'rgba(55,43,38,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.stroke();
  }

  drawBar(o, y) {
    const {ctx, c} = this;
    ctx.fillStyle = c.beach; ctx.beginPath(); ctx.ellipse(o.x, y, o.rx, o.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = mix(c.beach, c.sand, 0.35); ctx.beginPath(); ctx.ellipse(o.x - o.rx * 0.15, y - o.ry * 0.1, o.rx * 0.55, o.ry * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  }

  drawLog(o, y) {
    const {ctx} = this, k = this.k;
    ctx.save(); ctx.translate(o.x, y); ctx.rotate(o.rot);
    ctx.globalAlpha = o.done ? Math.max(0, o.fade / 20) : 1;
    ctx.fillStyle = '#6b4a2b'; roundRect(ctx, -22 * k, -5 * k, 44 * k, 10 * k, 5 * k); ctx.fill();
    ctx.fillStyle = '#a07a4f'; ctx.beginPath(); ctx.ellipse(22 * k, 0, 3 * k, 5 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawBarge(o, y) {
    const {ctx, c} = this, k = this.k;
    ctx.save(); ctx.translate(o.x, y);
    ctx.fillStyle = '#4a4744'; roundRect(ctx, -12 * k, -30 * k, 24 * k, 60 * k, 6 * k); ctx.fill();
    ctx.fillStyle = c.sand; ctx.beginPath(); ctx.ellipse(0, 4 * k, 8 * k, 18 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9d2c5'; ctx.fillRect(-8 * k, -28 * k, 16 * k, 9 * k);
    // Permit flag.
    ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -24 * k); ctx.lineTo(0, -44 * k); ctx.stroke();
    ctx.fillStyle = '#3f9a4b'; ctx.beginPath(); ctx.moveTo(0, -44 * k); ctx.lineTo(15 * k + Math.sin((this.anim || 0) * 8) * 2, -40 * k); ctx.lineTo(0, -36 * k); ctx.fill();
    ctx.restore();
  }

  drawPickup(o, y) {
    const {ctx, c} = this, k = this.k, a = this.anim || 0, bob = Math.sin(a * 4 + o.seed) * 3;
    ctx.save(); ctx.translate(o.x, y + bob);
    ctx.fillStyle = 'rgba(251,245,236,.9)'; ctx.beginPath(); ctx.arc(0, 0, 17 * k, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.river; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8 * k, -8 * k); ctx.lineTo(8 * k, 8 * k); ctx.moveTo(8 * k, -8 * k); ctx.lineTo(-8 * k, 8 * k); ctx.stroke();
    for (const [dx, dy] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) { ctx.beginPath(); ctx.arc(dx * k, dy * k, 3.5 * k, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = c.river; ctx.fillRect(-3 * k, -3 * k, 6 * k, 6 * k);
    ctx.restore();
  }

  drawDredger(o, y) {
    if (y < -80 || y > this.h + 80) return;
    const {ctx, c} = this, k = this.k, a = this.anim || 0;
    if (o.seized) {
      // A seized dredger: tied up, a patrol flag on it, fading.
      o.fadeT = (o.fadeT || 0) + 0.016;
      ctx.globalAlpha = Math.max(0, 1 - o.fadeT / 1.6);
    } else if (o.failed) {
      o.fadeT = (o.fadeT || 0) + 0.016;
      ctx.globalAlpha = Math.max(0, 1 - o.fadeT / 1.2);
    }
    ctx.save(); ctx.translate(o.x, y);
    // Plume of stirred sediment.
    if (!o.done) {
      ctx.fillStyle = 'rgba(138,106,67,.35)';
      ctx.beginPath(); ctx.ellipse(0, 18 * k, (18 + o.dig * 18) * k, (14 + o.dig * 30) * k, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#7a3d27'; roundRect(ctx, -14 * k, -22 * k, 28 * k, 44 * k, 7 * k); ctx.fill();
    ctx.fillStyle = '#5a2c1c'; ctx.fillRect(-9 * k, -6 * k, 18 * k, 18 * k);
    ctx.fillStyle = '#e1cfa8'; ctx.fillRect(-6 * k, -18 * k, 12 * k, 8 * k);
    // Crane arm swinging over the side.
    const sw = o.done ? 0 : Math.sin(a * 3 + o.seed) * 0.5;
    ctx.strokeStyle = '#2d241f'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(0, 2 * k); ctx.lineTo(Math.sin(sw) * 24 * k, 2 * k + Math.cos(sw) * 20 * k); ctx.stroke();
    // Work light.
    if (!o.done && Math.sin(a * 7 + o.seed) > -0.2) { ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(0, -12 * k, 3 * k, 0, Math.PI * 2); ctx.fill(); }
    if (o.seized) { ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -20 * k); ctx.lineTo(0, -38 * k); ctx.stroke(); ctx.fillStyle = '#2d5d9b'; ctx.fillRect(0, -38 * k, 13 * k, 8 * k); }
    ctx.restore();
    // The pit timer: a ring that closes as the pit is dug.
    if (!o.done) {
      ctx.lineWidth = 4 * k; ctx.strokeStyle = 'rgba(251,245,236,.55)';
      ctx.beginPath(); ctx.arc(o.x, y, 30 * k, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = o.dig > 0.7 ? '#d8432c' : '#f0a640';
      ctx.beginPath(); ctx.arc(o.x, y, 30 * k, -Math.PI / 2, -Math.PI / 2 + o.dig * Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawBoat() {
    const {ctx, c} = this, p = this.p, k = this.k, a = this.anim || 0;
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
    if (p.stun > 0) ctx.rotate(Math.sin(a * 40) * 0.08);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(3, 4, 12 * k, 22 * k, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f6f1e6';
    ctx.beginPath(); ctx.moveTo(0, -26 * k); ctx.quadraticCurveTo(13 * k, -10 * k, 11 * k, 18 * k); ctx.lineTo(-11 * k, 18 * k); ctx.quadraticCurveTo(-13 * k, -10 * k, 0, -26 * k); ctx.fill();
    ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#2d5d9b'; ctx.fillRect(-11 * k, 4 * k, 22 * k, 4 * k);
    ctx.fillStyle = c.ink; roundRect(ctx, -6 * k, -6 * k, 12 * k, 12 * k, 3 * k); ctx.fill();
    // Light bar.
    const on = Math.floor(a * 6) % 2;
    ctx.fillStyle = on ? '#e2412f' : '#3d7be0'; ctx.fillRect(-6 * k, -9 * k, 6 * k, 3 * k);
    ctx.fillStyle = on ? '#3d7be0' : '#e2412f'; ctx.fillRect(0, -9 * k, 6 * k, 3 * k);
    ctx.restore();
    if (this.drone > 0) {
      const dx = p.x + Math.cos(a * 2) * 26, dy = p.y - 34 + Math.sin(a * 3) * 4;
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(dx - 7, dy - 7); ctx.lineTo(dx + 7, dy + 7); ctx.moveTo(dx + 7, dy - 7); ctx.lineTo(dx - 7, dy + 7); ctx.stroke();
      ctx.fillStyle = c.river; ctx.fillRect(dx - 3, dy - 3, 6, 6);
    }
  }

  drawNight() {
    const f = this.fog.getContext('2d'), d = this.dpr, W = this.w, H = this.h, p = this.p;
    const fade = Math.min(1, (this.t - PHASES[1].at) / 2.5, (PHASES[2].at + 6 - this.t) / 3);
    f.setTransform(d, 0, 0, d, 0, 0);
    f.globalCompositeOperation = 'source-over';
    f.clearRect(0, 0, W, H);
    f.fillStyle = `rgba(14,20,30,${0.86 * fade})`; f.fillRect(0, 0, W, H);
    f.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => { const g = f.createRadialGradient(x, y, r * 0.2, x, y, r); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); f.fillStyle = g; f.beginPath(); f.arc(x, y, r, 0, Math.PI * 2); f.fill(); };
    hole(p.x, p.y, 70 * this.k);
    // Searchlight ahead of the boat.
    const dir = p.ang - Math.PI / 2;
    hole(p.x + Math.cos(dir) * 110 * this.k, p.y + Math.sin(dir) * 110 * this.k, 105 * this.k);
    if (this.drone > 0) for (const o of this.things) if (o.type === 'illegal' && !o.done) hole(o.x, o.w + this.S, 48 * this.k);
    // Work lights blink through the dark.
    for (const o of this.things) if (o.type === 'illegal' && !o.done && Math.sin((this.anim || 0) * 7 + o.seed) > 0.4) hole(o.x, o.w + this.S - 12 * this.k, 14);
    this.ctx.drawImage(this.fog, 0, 0, W, H);
  }

  drawRain() {
    const {ctx} = this, a = this.anim || 0;
    ctx.strokeStyle = 'rgba(230,236,240,.28)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 110; i++) { const x = ((i * 0.618 + a * 0.25) % 1) * this.w, y = ((i * 0.377 + a * 1.9) % 1) * this.h; ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 14); }
    ctx.stroke();
  }

  drawBanner() {
    const b = this.banner, {ctx, c} = this;
    b.life -= 0.016;
    if (b.life <= 0) { this.banner = null; return; }
    const al = Math.min(1, b.life * 1.5, (4.2 - b.life) * 4);
    const W = Math.min(this.w - 24, 560), x = (this.w - W) / 2, y = 14;
    ctx.globalAlpha = al;
    ctx.font = `400 ${this.narrow ? 13 : 14.5}px Inter, system-ui, sans-serif`;
    const lines = wrap(ctx, b.sub, W - 32);
    const h = 46 + lines.length * 20;
    ctx.fillStyle = 'rgba(251,245,236,.94)'; roundRect(ctx, x, y, W, h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(55,43,38,.2)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = c.ink;
    ctx.font = `400 ${this.narrow ? 21 : 25}px Newsreader, Georgia, serif`; ctx.fillText(b.title, x + 16, y + 32);
    ctx.font = `400 ${this.narrow ? 13 : 14.5}px Inter, system-ui, sans-serif`; ctx.fillStyle = '#665148';
    lines.forEach((l, i) => ctx.fillText(l, x + 16, y + 56 + i * 20));
    ctx.globalAlpha = 1;
  }
}

function wrap(ctx, text, width) {
  const out = []; let line = '';
  for (const word of text.split(' ')) { const t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > width && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line);
  return out;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function mix(a, b, t) {
  const p = h => { h = h.replace('#', ''); return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)); };
  try { const A = p(a), B = p(b); return `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',')})`; } catch { return a; }
}
