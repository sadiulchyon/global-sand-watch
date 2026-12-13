// Sand Budget: a short game about one river reach and five years of sand dredging.
// The river model lives in game-river.js; this file draws the reach, runs the years and holds the page around it.
import {River, CFG} from './game-river.js';
import {esc, fmt, REDUCED} from './util.js';

const UNEP_DOI = 'https://doi.org/10.59117/20.500.11822/49463';
const UNEP_PR = 'https://www.unep.org/en/news-and-stories/press-release/sand-wanted-dead-and-alive-use-it-wisely-warns-un';
const KONDOLF = 'https://doi.org/10.1007/s002679900048';

// Places along the reach (0 = upstream end, 1 = the mouth).
const ZONES = {
  bar: [0.04, 0.2], riffle: [0.27, 0.36], village: [0.42, 0.55], nodig: [0.6, 0.68],
  wells: [0.77, 0.88], wharf: [0.895, 0.945]
};
const PIER = 0.64, HOUSES = [0.44, 0.475, 0.51, 0.545], WELLS = [0.79, 0.83, 0.87];
const YEARS = [
  {demand: 1000, quota: 800, supply: 1},
  {demand: 1150, quota: 800, supply: 1},
  {demand: 1320, quota: 800, supply: 1},
  {demand: 1520, quota: 400, supply: 0.5},
  {demand: 1750, quota: 400, supply: 0.5}
];
const DRY = 35, FLOOD = 5, CAP = 300, DIG = 60, UNLOAD = 300, PLAIN = 16;
const LIMITS = {house: 4, bridgeWarn: 2.5, bridge: 5, wells: [2.5, 3.5, 4.5], riffle: 3};
const IMPACT = {
  bank: 'Bank and coastal erosion', bridge: 'Bridges, roads and embankments', water: 'Water supply and groundwater',
  homes: 'Farmland and homes', fish: 'Fish and wildlife'
};

let BASE = '';   // site address for links, when the game runs outside the site (a preview)
const archiveLink = (impact, counts, text) => counts?.[impact]
  ? ` <a href="${BASE}#/archive?impact=${encodeURIComponent(impact)}" target="_blank" rel="noopener">${fmt(counts[impact])} archive records${text ? ' ' + text : ''} →</a>`
  : '';

export function gamePage(view, state) {
  BASE = state.base || '';
  const counts = state.impactCounts || {};
  if (!state.impactCounts) for (const r of state.records || []) for (const i of r.impacts || []) counts[i] = (counts[i] || 0) + 1;
  view.innerHTML = `<section class="sb wrap" aria-labelledby="sb-title">
    <header class="sb-head">
      <p class="sb-kicker">A five-year river game</p>
      <h1 id="sb-title">Sand Budget</h1>
      <p class="sb-lede">Run a licensed sand dredger on one river reach. The city wants more sand every year, but each flood brings only so much. Dig too fast and the riverbed drops, taking banks, bridges and wells with it.</p>
    </header>
    <div class="sb-game">
      <div class="sb-hud" aria-label="Game status">
        <div class="sb-stat sb-year"><span>Year</span><b id="sb-year">1 of 5</b><i class="sb-clock"><i id="sb-clock"></i></i></div>
        <div class="sb-stat"><span>Barge</span><b id="sb-load">0 t</b><i class="sb-bar"><i id="sb-load-bar"></i></i></div>
        <div class="sb-stat"><span>Permit this year</span><b id="sb-permit">0 of 800 t</b><i class="sb-bar sb-bar--permit"><i id="sb-permit-bar"></i></i></div>
        <div class="sb-stat"><span>City demand</span><b id="sb-city">0 of 1,000 t</b><i class="sb-bar sb-bar--city"><i id="sb-city-bar"></i></i></div>
        <div class="sb-stat"><span>Sand price</span><b id="sb-price">$12/t</b><small id="sb-cash">Earned $0</small></div>
        <div class="sb-stat"><span>River and people</span><b id="sb-health">100</b><i class="sb-bar sb-bar--health"><i id="sb-health-bar"></i></i></div>
      </div>
      <div class="sb-stage">
        <canvas id="sb-canvas" aria-label="Side view of a river reach from upstream (left) to the delta (right), with the dredger on the water." role="img"></canvas>
        <div class="sb-card" id="sb-card" role="dialog" aria-modal="false" aria-labelledby="sb-card-title" hidden></div>
        <button type="button" class="sb-pause" id="sb-pause" aria-label="Pause" title="Pause (P)" hidden>❚❚</button>
      </div>
      <p class="sb-ticker" id="sb-ticker" aria-live="polite"></p>
      <div class="sb-pad" aria-label="Touch controls">
        <button type="button" data-move="-1" aria-label="Sail upstream">◀</button>
        <button type="button" data-move="1" aria-label="Sail downstream">▶</button>
        <button type="button" class="sb-dig" data-dig aria-label="Hold to dredge">Hold to dredge</button>
      </div>
      <p class="sb-keys"><kbd>←</kbd> <kbd>→</kbd> sail · hold <kbd>Space</kbd> to dredge · sail into the wharf to unload · <kbd>P</kbd> pause. On a touch screen, drag on the river to steer.</p>
    </div>
    ${science(counts)}
  </section>`;
  const game = new Game(view.querySelector('.sb-game'), counts);
  return () => game.destroy();
}

function science(counts) {
  const rows = Object.values(IMPACT).concat('Deaths and injuries', 'Flooding')
    .filter(k => counts[k]).map(k => `<li><a href="${BASE}#/archive?impact=${encodeURIComponent(k)}"><b>${fmt(counts[k])}</b> ${esc(k.toLowerCase())}</a></li>`).join('');
  return `<div class="sb-science">
    <h2>The science in the game</h2>
    <div class="sb-cards">
      <article><h3>A river's sand budget</h3><p>A river carries a limited amount of sand into each reach, most of it in floods. Take sand out faster than it arrives and the bed has to make up the difference. Worldwide, people use about 50 billion tonnes of sand a year, and UNEP reports that extraction is faster than natural replenishment, a shortfall it calls the “sand gap” (<a href="${UNEP_PR}">UNEP 2026</a>).</p></article>
      <article><h3>Hungry water</h3><p>A pit dug in the channel does not stay put. Kondolf (<a href="${KONDOLF}">1997</a>) writes that in-channel mining “commonly causes incision, which may propagate up- and downstream of the mine,” “undermining bridges, inducing channel instability, and lowering alluvial water tables.” Water leaving a pit or a dam is sediment-starved, “hungry water,” and erodes the bed and banks below.</p></article>
      <article><h3>Dams cut the supply</h3><p>Reservoirs trap the sand a river would carry downstream, so the reaches below get less each year. In year 4 of the game a dam closes upstream, the flood supply halves, and the permit is cut to match.</p></article>
      <article><h3>Alive and dead sand</h3><p>UNEP calls sand in rivers, deltas and coasts “alive”: it filters water, regulates river flows, protects shorelines from erosion and storm surges, and keeps salt out of coastal aquifers. Sand built into concrete, asphalt and glass is “dead,” effectively lost to nature (<a href="${UNEP_DOI}">UNEP 2026</a>).</p></article>
    </div>
    ${rows ? `<div class="sb-archive"><h3>The same harms in the archive</h3><p>Records in this archive that report each kind of impact. Select one to read them.</p><ul>${rows}</ul></div>` : ''}
    <p class="sb-note">The game is a teaching sketch, not a model of any real river. One reach, a simple diffusion rule for the bed, and round numbers in tons and feet. Real permits, quotas and no-dig rules differ by country: see the <a href="${BASE}#/policies">Policies</a> page. For a faster game, try <a href="${BASE}#/play/patrol">River Patrol</a>.</p>
    <p class="sb-sources">Sources: UNEP (2026), <a href="${UNEP_DOI}"><cite>Sand and Sustainability: An Essential Resource for Nature and Development</cite></a>, and its <a href="${UNEP_PR}">press release</a> of 12 May 2026. Kondolf, G. M. (1997), Hungry water: effects of dams and gravel mining on river channels, <a href="${KONDOLF}"><cite>Environmental Management</cite> 21(4), 533–551</a>.</p>
  </div>`;
}

/* ---------- the game ---------- */
class Game {
  constructor(root, counts) {
    this.root = root; this.counts = counts;
    this.canvas = root.querySelector('#sb-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.card = root.querySelector('#sb-card');
    this.ticker = root.querySelector('#sb-ticker');
    this.$ = id => root.querySelector('#' + id);
    this.keys = {left: false, right: false, dig: false};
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
    this.c = {
      ink: v('--ink', '#372b26'), copy: v('--copy', '#665148'), paper: v('--paper', '#fbf5ec'), page: v('--page', '#f1e7da'),
      accent: v('--accent', '#91452e'), river: v('--river', '#2b6f6a'), sand: v('--sandbar', '#b97a2a'), rule: v('--rule', '#cdb7a4'),
      strata: ['#e6cfa3', '#d9b985', '#c9a26c', '#b58b5a', '#9c754c', '#86643f'], bank: '#cdb08c', bankDark: '#b39371', grass: '#8a9a5b'
    };
  }

  reset() {
    this.river = new River();
    this.natural = new River();   // the same river with no dredging, to judge what reaches the delta
    this.year = 0; this.phase = 'intro'; this.t = 0; this.paused = false;
    this.boat = {x: 0.9, v: 0, load: 0, pipe: 0, target: null, unloading: false};
    this.price = 12; this.cash = 0; this.fines = 0;
    this.delivered = 0; this.totalDelivered = 0; this.taken = 0; this.illegal = 0; this.zoneTons = 0;
    this.totalIllegal = 0; this.fish = 100; this.wellYears = 0; this.dryWells = 0;
    this.houses = HOUSES.map(x => ({x, fallen: false, fall: 0}));
    this.bridge = {warned: false, down: false, fall: 0};
    this.warned = {};
    this.log = [];
    this.history = [];
    this.particles = [];
    this.plume = [];
    this.bankLoss = new Float64Array(240);
  }

  bind() {
    const key = (e, on) => {
      if (e.target.closest('input, textarea, select, a, button') && e.key !== ' ') return;
      const k = e.key;
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') this.keys.left = on;
      else if (k === 'ArrowRight' || k === 'd' || k === 'D') this.keys.right = on;
      else if (k === ' ' || k === 'ArrowDown' || k === 's' || k === 'S') this.keys.dig = on;
      else if ((k === 'p' || k === 'P' || k === 'Escape') && on) { this.togglePause(); return; }
      else return;
      if (this.inGame()) { e.preventDefault(); this.boat.target = null; }
    };
    this.onDown = e => key(e, true);
    this.onUp = e => key(e, false);
    addEventListener('keydown', this.onDown);
    addEventListener('keyup', this.onUp);
    this.onResize = () => this.resize();
    addEventListener('resize', this.onResize);
    this.onHide = () => { if (document.hidden && this.phase === 'dry' && !this.paused) this.togglePause(); };
    document.addEventListener('visibilitychange', this.onHide);

    // Steering by pointer: press and drag on the canvas.
    const steer = e => {
      const r = this.canvas.getBoundingClientRect();
      this.boat.target = this.wx(((e.clientX - r.left) / r.width) * this.w);
    };
    this.canvas.addEventListener('pointerdown', e => { if (!this.inGame()) return; this.dragging = true; this.canvas.setPointerCapture(e.pointerId); steer(e); });
    this.canvas.addEventListener('pointermove', e => { if (this.dragging) steer(e); });
    const stop = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);

    const pad = this.root.querySelector('.sb-pad');
    const hold = (el, on) => {
      if (el.dataset.move) { this.keys[el.dataset.move < 0 ? 'left' : 'right'] = on; this.boat.target = null; }
      if ('dig' in el.dataset) this.keys.dig = on;
      el.classList.toggle('on', on);
    };
    pad.querySelectorAll('button').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); hold(b, true); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => b.addEventListener(t, () => hold(b, false)));
      b.addEventListener('contextmenu', e => e.preventDefault());
    });
    this.$('sb-pause').addEventListener('click', () => this.togglePause());
    this.card.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (!go) return;
      const act = go.dataset.go;
      if (act === 'start') this.startYear(0);
      else if (act === 'next') this.startYear(this.year + 1);
      else if (act === 'resume') this.togglePause();
      else if (act === 'again') { this.reset(); this.startYear(0); }
    });
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    removeEventListener('keydown', this.onDown);
    removeEventListener('keyup', this.onUp);
    removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onHide);
  }

  inGame() { return (this.phase === 'dry' || this.phase === 'flood') && !this.paused; }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(300, box.width), h = Math.round(w < 640 ? w * 0.82 : Math.min(540, Math.max(340, w * 0.46)));
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h; this.narrow = w < 640;
    // World window: a little beyond each end of the reach, and from below the deepest cut to above the bridge deck.
    this.x0 = -0.01; this.x1 = 1.07;
    this.y0 = -15; this.y1 = this.narrow ? 54 : 56;
    if (!this.running) this.draw();
  }
  px(x) { return (x - this.x0) / (this.x1 - this.x0) * this.w; }
  wx(p) { return this.x0 + p / this.w * (this.x1 - this.x0); }
  py(z) { return this.h - (z - this.y0) / (this.y1 - this.y0) * this.h; }

  /* ---------- years ---------- */
  startYear(y) {
    const cfg = YEARS[y];
    this.year = y; this.phase = 'dry'; this.t = DRY; this.paused = false;
    this.river.supply = this.natural.supply = cfg.supply;
    this.delivered = 0; this.taken = 0; this.illegal = 0; this.zoneTons = 0; this.warned = {};
    this.yearLog = [];
    this.hideCard();
    this.$('sb-pause').hidden = false;
    this.say(y === 0 ? 'Dry season. Dredge, then sail into the wharf on the right to sell the load.'
      : y === 3 ? 'A dam upstream now traps half the sand. Your permit is cut to 400 tons.'
      : `Year ${y + 1}. The city wants ${fmt(cfg.demand)} tons.`);
    if (y === 0 && this.narrow) this.root.scrollIntoView({behavior: REDUCED ? 'auto' : 'smooth', block: 'start'});
  }

  endDry() {
    this.phase = 'flood'; this.t = FLOOD;
    this.keys.dig = false;
    // Wells are judged at the end of the dry season, when farms need them most.
    const drop = this.waterDrop(0.83);
    this.dryWells = LIMITS.wells.filter(l => drop > l).length;
    this.wellYears += this.dryWells;
    if (this.dryWells) this.event('water', `${this.dryWells === 1 ? 'A farm well' : this.dryWells + ' farm wells'} ran dry: the river, and the water table beside it, fell ${drop.toFixed(1)} feet.`);
    this.say('Monsoon flood: new sand arrives from upstream and spreads along the bed.');
  }

  endYear() {
    const cfg = YEARS[this.year];
    this.fish = Math.min(100, this.fish + 6);
    let fine = 0, audited = false;
    const illegal = this.illegal + this.zoneTons;
    if (illegal > 0) {
      audited = Math.random() < Math.min(0.85, 0.3 + illegal / cfg.quota);
      if (audited) { fine = Math.round(illegal * this.price * 1.5); this.fines += fine; this.cash -= fine; }
    }
    const unmet = Math.max(0, cfg.demand - this.delivered) / cfg.demand;
    this.history.push({year: this.year + 1, delivered: this.delivered, demand: cfg.demand, taken: this.taken, quota: cfg.quota, illegal, audited, fine, price: this.price});
    this.price = Math.round(this.price * (1 + 0.8 * unmet));
    if (this.year === YEARS.length - 1) return this.finish();
    this.phase = 'card';
    this.lesson(this.year, {cfg, illegal, audited, fine, unmet});
  }

  /* ---------- the loop ---------- */
  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.inGame()) this.update(dt);
    else if (this.phase === 'intro' || this.phase === 'card' || this.phase === 'end') this.idle(dt);
    this.draw();
    this.hud();
    this.frame = requestAnimationFrame(t => this.loop(t));
  }

  idle(dt) {
    // The river keeps flowing behind the cards, slowly.
    this.anim = (this.anim || 0) + dt;
  }

  update(dt) {
    this.anim = (this.anim || 0) + dt;
    const b = this.boat, cfg = YEARS[this.year];
    const flooding = this.phase === 'flood';
    // Sail.
    const speed = 0.17 - 0.06 * (b.load / CAP);
    let dir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (!dir && b.target != null && Math.abs(b.target - b.x) > 0.004) dir = Math.sign(b.target - b.x);
    const digging = this.keys.dig && !flooding && b.load < CAP && !this.atWharf();
    if (digging) dir = 0;
    if (this.atWharf() && b.load > 0) { dir = 0; b.v *= 0.8; }   // the boat holds at the wharf until it is empty
    b.v += (dir * speed - b.v) * Math.min(1, dt * 6);
    if (flooding) b.v += 0.05 * dt;   // the flood pushes the boat downstream
    b.x = Math.max(0.02, Math.min(0.94, b.x + b.v * dt));
    // Dredge.
    b.pipe += ((digging ? 1 : 0) - b.pipe) * Math.min(1, dt * 5);
    if (digging && b.pipe > 0.6) {
      const got = this.river.dredge(b.x, Math.min(DIG * dt, CAP - b.load));
      b.load += got;
      this.taken += got;
      if (this.taken > cfg.quota) {
        const over = Math.min(got, this.taken - cfg.quota);
        this.illegal += over; this.totalIllegal += over;
        this.once('quota', `Over your permit: the last ${fmt(Math.round(this.illegal))} tons are illegal. Inspectors may check the logs at year end.`);
      }
      if (this.inZone('nodig', b.x)) {
        this.zoneTons += got; this.totalIllegal += got;
        this.once('nodig', 'You are dredging inside the no-dig zone around the bridge.');
      }
      if (this.inZone('riffle', b.x)) {
        this.fish = Math.max(0, this.fish - 7 * dt);
        this.once('riffle', 'Dredging the gravel riffle where fish spawn. The plume and the lost gravel hit the fishery.' + archiveLink(IMPACT.fish, this.counts, 'on fish and wildlife'));
      }
      if (got < DIG * dt * 0.3 && b.load < CAP - 1) this.once('floor', 'The pipe has reached the hard bottom here. Move on.');
      if (!REDUCED && Math.random() < 0.6) this.plume.push({x: b.x + (Math.random() - 0.5) * 0.01, z: this.river.z[this.cell(b.x)] + 1, life: 1});
      if (b.load >= CAP - 0.5) this.once('full' + this.taken, 'Barge full. Sail into the wharf on the right to sell it.');
    }
    // Unload at the wharf.
    if (this.atWharf() && b.load > 0) {
      const n = Math.min(b.load, UNLOAD * dt);
      b.load -= n; this.delivered += n; this.totalDelivered += n; this.cash += n * this.price;
      b.unloading = true;
    } else b.unloading = false;

    // Fish suffer where the riffle bed has been lowered.
    if (this.river.incision((ZONES.riffle[0] + ZONES.riffle[1]) / 2, 8) > LIMITS.riffle) this.fish = Math.max(0, this.fish - 1.5 * dt);

    // The rivers move.
    this.river.step(dt, flooding);
    this.natural.step(dt, flooding);
    if (flooding && !REDUCED) for (let k = 0; k < 2; k++) this.particles.push({x: Math.random() * 0.2, s: 0.12 + Math.random() * 0.18, life: 1});

    this.damage();

    this.t -= dt;
    if (this.t <= 0) flooding ? this.endYear() : this.endDry();
  }

  damage() {
    for (const h of this.houses) {
      if (h.fallen) { h.fall = Math.min(1, h.fall + 0.02); continue; }
      if (this.river.incision(h.x, 3) > LIMITS.house) {
        h.fallen = true;
        const c = Math.floor((h.x - this.x0) / (this.x1 - this.x0) * 240);
        for (let i = c - 5; i <= c + 5; i++) if (i >= 0 && i < 240) this.bankLoss[i] = Math.max(this.bankLoss[i], 6 * Math.cos((i - c) / 5 * Math.PI / 2));
        const left = this.houses.filter(x => !x.fallen).length;
        this.event('homes', `The bank gave way under the village: a house fell into the river (${left} left).` + archiveLink(IMPACT.bank, this.counts, 'on bank and coastal erosion'));
      }
    }
    const inc = this.river.incision(PIER, 2);
    if (!this.bridge.down) {
      if (inc > LIMITS.bridge) {
        this.bridge.down = true;
        this.event('bridge', 'The bridge collapsed: the bed dropped below its pier footing.' + archiveLink(IMPACT.bridge, this.counts, 'on bridges, roads and embankments'));
      } else if (inc > LIMITS.bridgeWarn && !this.bridge.warned) {
        this.bridge.warned = true;
        this.say('The bridge pier footing is exposed. The bed has dropped ' + inc.toFixed(1) + ' feet there.');
      }
    } else this.bridge.fall = Math.min(1, this.bridge.fall + 0.015);
  }

  event(kind, html) {
    this.log.push({kind, year: this.year + 1, text: html.replace(/<a[\s\S]*<\/a>/, '').trim()});
    this.yearLog?.push(kind);
    this.say(html, true);
  }
  once(key, html) { if (this.warned[key]) return; this.warned[key] = true; this.say(html); }
  say(html, alert) {
    this.ticker.innerHTML = html;
    this.ticker.classList.toggle('alert', Boolean(alert));
    this.ticker.classList.remove('flash'); void this.ticker.offsetWidth; this.ticker.classList.add('flash');
  }

  cell(x) { return Math.max(0, Math.min(199, Math.floor(x * 200))); }
  inZone(z, x) { return x >= ZONES[z][0] && x <= ZONES[z][1]; }
  atWharf() { return this.inZone('wharf', this.boat.x) && this.phase !== 'intro'; }
  waterDrop(x) { const s = this.river.smooth(10), c = this.cell(x); return this.river.z0[c] - s[c]; }

  score() {
    const fallen = this.houses.filter(h => h.fallen).length;
    const delta = this.natural.outflow > 0 ? this.river.outflow / this.natural.outflow : 1;
    const parts = {
      homes: fallen * 8,
      bridge: this.bridge.down ? 22 : 0,
      water: Math.min(20, this.wellYears * 1.4),
      fish: (100 - this.fish) * 0.15,
      delta: Math.max(0, Math.min(1, (0.95 - delta) / 0.5)) * 17
    };
    const health = Math.max(0, Math.round(100 - Object.values(parts).reduce((a, b) => a + b, 0)));
    return {parts, health, delta, fallen};
  }

  /* ---------- cards ---------- */
  showCard(html) {
    this.card.innerHTML = html;
    this.card.hidden = false;
    this.$('sb-pause').hidden = true;
    requestAnimationFrame(() => this.card.querySelector('[data-go]')?.focus({preventScroll: true}));
  }
  hideCard() { this.card.hidden = true; }

  intro() {
    this.showCard(`<p class="sb-card-kicker">Five dry seasons · five floods · about four minutes</p>
      <h2 id="sb-card-title">Your permit, your river</h2>
      <p>You hold a permit to dredge sand from this reach. The city downstream will buy all you bring, and its demand grows every year.</p>
      <ul class="sb-how">
        <li><b>Sail</b> with <kbd>←</kbd> <kbd>→</kbd>, or drag on the river.</li>
        <li><b>Dredge</b> by holding <kbd>Space</kbd> or the dredge button. A barge holds ${CAP} tons.</li>
        <li><b>Sell</b> by sailing into the wharf on the right.</li>
        <li><b>Watch the bed.</b> The dashed line is where it was in year 1. Banks, the bridge and the wells depend on it.</li>
      </ul>
      <button type="button" class="sb-go" data-go="start">Start year 1</button>`);
  }

  lesson(i, {cfg, illegal, audited, fine, unmet}) {
    const h = this.history[this.history.length - 1];
    const report = `<dl class="sb-report">
      <div><dt>Sold</dt><dd>${fmt(Math.round(h.delivered))} of ${fmt(h.demand)} t</dd></div>
      <div><dt>Dredged</dt><dd>${fmt(Math.round(h.taken))} t, permit ${fmt(h.quota)} t</dd></div>
      <div><dt>Inspection</dt><dd>${illegal > 0 ? (audited ? `Fined $${fmt(fine)}` : 'Not audited this time') : 'Nothing to find'}</dd></div>
      <div><dt>Next year's price</dt><dd>$${this.price}/t${unmet > 0.05 ? ' (shortage)' : ''}</dd></div>
    </dl>`;
    const supply = Math.round(this.river.inflow / (this.year + 1) * CFG.tonsPerUnit / 100) * 100;
    const L = [
      ['The sand budget', `<p>Floods carried about <b>${fmt(supply)} tons</b> of sand into this reach this year. Your permit allows ${fmt(cfg.quota)}, about half, so some sand still reaches the delta. The city wants more than the river can give.</p>
        <p class="sb-fact">Worldwide, people use about 50 billion tonnes of sand a year, and extraction outpaces natural replenishment: the “sand gap.” <a href="${UNEP_PR}" target="_blank" rel="noopener">UNEP 2026</a></p>`],
      ['Hungry water', `<p>A pit does not stay where you dug it. The bed around it slumps in: the drop travels upstream as a headcut and downstream as the water picks up sand to replace what it lost.</p>
        <p class="sb-fact">In-channel mining “commonly causes incision, which may propagate up- and downstream of the mine,” “undermining bridges … and lowering alluvial water tables.” <a href="${KONDOLF}" target="_blank" rel="noopener">Kondolf 1997</a></p>`],
      ['A dam upstream', `<p>A new dam has closed upstream. Its reservoir traps sand, so floods now bring about half as much. The regulator cuts your permit from 800 to <b>400 tons</b>. The city's demand keeps growing.</p>
        <p class="sb-fact">Water released from a dam is sediment-starved and erodes the bed and banks below it. <a href="${KONDOLF}" target="_blank" rel="noopener">Kondolf 1997</a></p>`],
      ['Alive and dead sand', `<p>The sand on this riverbed is doing work: holding the banks, feeding the delta, keeping the water table up. Once it is in concrete, it does not come back.</p>
        <p class="sb-fact">Sand in rivers, deltas and coasts filters water, regulates flows, protects shorelines and prevents coastal aquifer salinization; sand in concrete, asphalt and glass is effectively lost from natural systems. <a href="${UNEP_DOI}" target="_blank" rel="noopener">UNEP 2026</a></p>`]
    ][i];
    this.showCard(`<p class="sb-card-kicker">End of year ${i + 1} of 5</p>
      <h2 id="sb-card-title">${L[0]}</h2>${L[1]}${report}
      <button type="button" class="sb-go" data-go="next">Start year ${i + 2}</button>`);
  }

  finish() {
    this.phase = 'end';
    const s = this.score();
    const demand = YEARS.reduce((a, y) => a + y.demand, 0), supplied = this.totalDelivered / demand;
    const verdict = s.health >= 90
      ? (supplied >= 0.75 ? ['A rare balance', 'You kept the river standing and the city mostly supplied. On most real rivers, the gap is wider.'] : ['Steward of the reach', 'The river, its banks and its people came through. The city went short. That shortfall is the sand gap: a river cannot supply more than it receives.'])
      : (supplied >= 0.75 ? ['You built the city and sold the river', 'The city got its sand. The river paid for it with its bed, and the people beside it paid with their homes, bridge, wells or fish.'] : ['A hungry river', 'The bed dropped and the city still went short. Digging past what floods deliver does not close the gap. It moves the cost onto the river.']);
    const lost = [];
    if (s.fallen) lost.push(`${s.fallen} of ${HOUSES.length} riverside houses lost${archiveLink(IMPACT.homes, this.counts, 'on farmland and homes')}`);
    if (this.bridge.down) lost.push(`the bridge collapsed${archiveLink(IMPACT.bridge, this.counts, 'on bridges')}`);
    if (this.wellYears) lost.push(`farm wells ran dry ${this.wellYears} times${archiveLink(IMPACT.water, this.counts, 'on water supply and groundwater')}`);
    if (this.fish < 85) lost.push(`fish stock down to ${Math.round(this.fish)}%${archiveLink(IMPACT.fish, this.counts, 'on fish and wildlife')}`);
    if (s.delta < 0.9) lost.push(`the delta got ${Math.round(s.delta * 100)}% of the sand it would have had${archiveLink(IMPACT.bank, this.counts, 'on bank and coastal erosion')}`);
    let best = 0;
    try { best = Number(localStorage.getItem('gsw-sand-budget-best') || 0); if (s.health + Math.round(supplied * 100) > best) localStorage.setItem('gsw-sand-budget-best', String(s.health + Math.round(supplied * 100))); } catch {}
    this.showCard(`<p class="sb-card-kicker">Five years on the river</p>
      <h2 id="sb-card-title">${verdict[0]}</h2>
      <p>${verdict[1]}</p>
      <div class="sb-final">
        <div><span>City supplied</span><b>${Math.round(supplied * 100)}%</b><i class="sb-bar sb-bar--city"><i style="width:${Math.min(100, supplied * 100)}%"></i></i><small>${fmt(Math.round(this.totalDelivered))} of ${fmt(demand)} t</small></div>
        <div><span>River and people</span><b>${s.health}</b><i class="sb-bar sb-bar--health"><i style="width:${s.health}%"></i></i><small>out of 100</small></div>
        <div><span>Earnings</span><b>${money(this.cash)}</b><small>${this.fines ? `after $${fmt(this.fines)} in fines` : 'no fines'}${this.totalIllegal > 1 ? `, ${fmt(Math.round(this.totalIllegal))} t dredged illegally` : ''}</small></div>
      </div>
      ${lost.length ? `<h3>What the river lost</h3><ul class="sb-lost">${lost.map(l => `<li>${l}</li>`).join('')}</ul>` : '<p>No homes, bridge, wells or fishery were lost.</p>'}
      <div class="sb-end-actions"><button type="button" class="sb-go" data-go="again">Play again</button><a class="sb-link" href="${BASE}#/archive">Read the real records →</a></div>`);
    this.$('sb-pause').hidden = true;
    this.say('Game over. The science behind it is below.');
  }

  togglePause() {
    if (this.phase !== 'dry' && this.phase !== 'flood') return;
    this.paused = !this.paused;
    this.keys = {left: false, right: false, dig: false};
    if (this.paused) this.showCard(`<h2 id="sb-card-title">Paused</h2><p>Year ${this.year + 1} of 5.</p><button type="button" class="sb-go" data-go="resume">Resume</button>`);
    else { this.hideCard(); this.$('sb-pause').hidden = false; }
  }

  /* ---------- status bar ---------- */
  hud() {
    const cfg = YEARS[this.year], b = this.boat, s = this.score();
    const set = (id, t) => { const el = this.$(id); if (el.textContent !== t) el.textContent = t; };
    const bar = (id, f) => { this.$(id).style.width = Math.max(0, Math.min(100, f * 100)) + '%'; };
    set('sb-year', `${this.year + 1} of 5${this.phase === 'flood' ? ' · flood' : ''}`);
    bar('sb-clock', this.phase === 'dry' ? this.t / DRY : this.phase === 'flood' ? 0 : 1);
    set('sb-load', `${fmt(Math.round(b.load))} of ${CAP} t`); bar('sb-load-bar', b.load / CAP);
    set('sb-permit', `${fmt(Math.round(this.taken))} of ${fmt(cfg.quota)} t`); bar('sb-permit-bar', this.taken / cfg.quota);
    this.$('sb-permit-bar').parentElement.classList.toggle('over', this.taken > cfg.quota);
    set('sb-city', `${fmt(Math.round(this.delivered))} of ${fmt(cfg.demand)} t`); bar('sb-city-bar', this.delivered / cfg.demand);
    set('sb-price', `$${this.price}/t`);
    set('sb-cash', `Earned ${money(this.cash)}`);
    set('sb-health', String(s.health)); bar('sb-health-bar', s.health / 100);
    this.$('sb-health-bar').parentElement.classList.toggle('low', s.health < 60);
  }

  /* ---------- drawing ---------- */
  draw() {
    const {ctx, c, river} = this, W = this.w, H = this.h;
    const t = this.anim || 0, flooding = this.phase === 'flood';
    const fl = flooding ? Math.min(1, (FLOOD - this.t) / 1.2, this.t / 1.2 + 0.2) : 0;
    ctx.clearRect(0, 0, W, H);
    // Sky.
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    sky.addColorStop(0, flooding ? mix(c.paper, '#8f9aa0', 0.35 * fl) : c.paper);
    sky.addColorStop(1, c.page);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const N = river.z.length, xs = i => this.px((i + 0.5) / N);
    const depth = 7 + 4 * fl;
    const sm = river.smooth(12);
    const water = i => sm[i] + depth;
    const plainTop = i => river.z0[i] + PLAIN - this.bankAt((i + 0.5) / N);

    // Far bank (behind the water).
    ctx.beginPath();
    ctx.moveTo(0, this.py(river.z0[0] + PLAIN));
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(plainTop(i)));
    ctx.lineTo(this.px(1.035), this.py(8));
    ctx.lineTo(this.px(1), H); ctx.lineTo(0, H); ctx.closePath();
    const bank = ctx.createLinearGradient(0, this.py(40), 0, this.py(-10));
    bank.addColorStop(0, c.bank); bank.addColorStop(1, c.bankDark);
    ctx.fillStyle = bank; ctx.fill();
    // Grass edge.
    ctx.beginPath();
    ctx.moveTo(0, this.py(plainTop(0)));
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(plainTop(i)));
    ctx.strokeStyle = c.grass; ctx.lineWidth = 3; ctx.stroke();

    // Sea and delta.
    this.drawSea(fl);

    // Groundwater table under the farms.
    this.drawWells(water);
    this.drawCity();
    this.drawHouses();

    // Bridge piers sit behind the water.
    this.drawBridge(false);

    // Water.
    ctx.beginPath();
    ctx.moveTo(0, this.py(water(0)));
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(water(i) + (REDUCED ? 0 : Math.sin(i * 0.5 - t * (flooding ? 9 : 3)) * (0.25 + fl * 0.5))));
    ctx.lineTo(this.px(1.07), this.py(7 + fl * 2));
    ctx.lineTo(this.px(1.07), H);
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(xs(i), this.py(river.z[i]));
    ctx.lineTo(0, this.py(river.z[0]));
    ctx.closePath();
    ctx.fillStyle = flooding ? mix(c.river, '#8a6a43', 0.45 * fl) : c.river;
    ctx.globalAlpha = 0.62; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(water(i)));
    ctx.strokeStyle = mix(c.river, '#ffffff', 0.45); ctx.lineWidth = 1.5; ctx.stroke();

    this.drawFish(water);

    // Riverbed in strata, cut by the present bed surface.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, this.py(river.z[0]));
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(river.z[i]));
    ctx.lineTo(this.px(1), this.py(river.z[N - 1]));
    ctx.lineTo(this.px(1.07), this.py(-12 + 6 * this.deltaSize()));
    ctx.lineTo(this.px(1.07), H);
    ctx.closePath();
    ctx.clip();
    const band = 4;
    for (let k = 0; k < 12; k++) {
      ctx.beginPath();
      ctx.moveTo(0, this.py(river.z0[0] + 2 - k * band));
      for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(river.z0[i] + 2 - k * band));
      ctx.lineTo(W, this.py(river.z0[N - 1] + 2 - k * band));
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.fillStyle = c.strata[Math.min(c.strata.length - 1, k)];
      ctx.fill();
    }
    // Grain speckle.
    ctx.fillStyle = 'rgba(55,43,38,.16)';
    for (let k = 0; k < 260; k++) {
      const x = (k * 0.6180339 % 1), i = Math.floor(x * N), d = (k * 0.371 % 1) * 24;
      ctx.fillRect(this.px(x), this.py(river.z0[i] - d), 1.4, 1.4);
    }
    ctx.restore();
    // Bed surface line.
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(river.z[i]));
    ctx.strokeStyle = mix(c.ink, c.sand, 0.4); ctx.lineWidth = 1.5; ctx.stroke();
    // Year-1 bed, dashed.
    ctx.beginPath();
    for (let i = 0; i < N; i++) ctx.lineTo(xs(i), this.py(river.z0[i]));
    ctx.setLineDash([5, 4]); ctx.strokeStyle = c.ink; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // Pier footings show through the bed, and the deck sits in front.
    this.drawBridge(true);
    this.drawZones();
    this.drawPlume();
    this.drawBoat(water);
    this.drawParticles(water);
    this.drawLabels(water);
    if (flooding && !REDUCED) this.drawRain(fl);
  }

  bankAt(x) {
    const i = Math.floor((x - this.x0) / (this.x1 - this.x0) * 240);
    return this.bankLoss[Math.max(0, Math.min(239, i))] || 0;
  }

  deltaSize() {
    const r = this.natural.outflow > 0.01 ? this.river.outflow / this.natural.outflow : 1;
    return Math.max(0, Math.min(1.1, r));
  }

  drawSea(fl) {
    const {ctx, c} = this, k = this.deltaSize();
    // Delta lobe: sand deposited at the mouth, shrinking when less sand arrives.
    ctx.beginPath();
    ctx.moveTo(this.px(0.985), this.py(10));
    ctx.quadraticCurveTo(this.px(1.0 + 0.03 * k), this.py(9.5), this.px(1.0 + 0.055 * k), this.py(6.2));
    ctx.lineTo(this.px(1.07), this.py(4)); ctx.lineTo(this.px(1.07), this.py(-30)); ctx.lineTo(this.px(0.985), this.py(-30)); ctx.closePath();
    ctx.fillStyle = mix(c.strata[0], c.paper, 0.2); ctx.fill();
    ctx.strokeStyle = c.grass; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(this.px(0.985), this.py(10)); ctx.quadraticCurveTo(this.px(1.0 + 0.03 * k), this.py(9.5), this.px(1.0 + 0.04 * k), this.py(8)); ctx.stroke();
  }

  drawHouses() {
    const {ctx, c, river} = this;
    for (const h of this.houses) {
      const i = Math.floor(h.x * 200), base = river.z0[i] + PLAIN;
      const x = this.px(h.x), y = this.py(base - (h.fallen ? 10 * h.fall * h.fall : 0));
      const s = this.narrow ? 7 : 10;
      ctx.save(); ctx.translate(x, y); ctx.rotate(h.fallen ? h.fall * 1.1 : 0);
      ctx.globalAlpha = h.fallen ? 1 - h.fall * 0.85 : 1;
      ctx.fillStyle = '#efe2cf'; ctx.strokeStyle = c.ink; ctx.lineWidth = 1;
      ctx.fillRect(-s, -s * 1.3, s * 2, s * 1.3); ctx.strokeRect(-s, -s * 1.3, s * 2, s * 1.3);
      ctx.beginPath(); ctx.moveTo(-s * 1.25, -s * 1.3); ctx.lineTo(0, -s * 2.3); ctx.lineTo(s * 1.25, -s * 1.3); ctx.closePath();
      ctx.fillStyle = c.accent; ctx.fill(); ctx.stroke();
      ctx.fillStyle = c.ink; ctx.fillRect(-s * 0.25, -s * 0.75, s * 0.5, s * 0.75);
      ctx.restore();
    }
  }

  drawWells(water) {
    const {ctx, c, river} = this;
    const drop = this.waterDrop(0.83);
    WELLS.forEach((wx, k) => {
      const i = Math.floor(wx * 200), top = river.z0[i] + PLAIN, bottom = river.z0[i] + 7 - LIMITS.wells[k];
      const x = this.px(wx), dry = drop > LIMITS.wells[k];
      ctx.strokeStyle = c.ink; ctx.lineWidth = 1;
      ctx.fillStyle = 'rgba(251,245,236,.5)';
      ctx.fillRect(x - 3, this.py(top), 6, this.py(bottom) - this.py(top));
      ctx.strokeRect(x - 3, this.py(top), 6, this.py(bottom) - this.py(top));
      const wl = water(i);
      if (wl > bottom) { ctx.fillStyle = c.river; ctx.fillRect(x - 2.5, this.py(wl), 5, this.py(bottom) - this.py(wl)); }
      // Well head and crop.
      ctx.fillStyle = dry ? c.accent : c.ink;
      ctx.fillRect(x - 6, this.py(top) - 6, 12, 4);
      ctx.fillStyle = dry ? '#b9a06a' : c.grass;
      for (let j = -2; j <= 2; j++) if (j) { ctx.beginPath(); ctx.ellipse(x + j * 7, this.py(top) - 3, 2.2, 4.5, 0, 0, Math.PI * 2); ctx.fill(); }
    });
    // Water table line through the farm reach.
    ctx.setLineDash([2, 3]); ctx.strokeStyle = c.river; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let x = ZONES.wells[0] - 0.02; x <= ZONES.wells[1] + 0.02; x += 0.005) { const i = Math.floor(x * 200); ctx.lineTo(this.px(x), this.py(water(i))); }
    ctx.stroke(); ctx.setLineDash([]);
  }

  drawCity() {
    const {ctx, c, river} = this;
    const base = river.z0[190] + PLAIN, s = this.narrow ? 0.75 : 1;
    const blocks = [[0.905, 9, 0], [0.916, 14, 1], [0.929, 11, 0], [0.94, 18, 1], [0.953, 12, 0], [0.964, 15, 1], [0.976, 8, 0]];
    for (const [x, hgt, tone] of blocks) {
      const x0 = this.px(x), w = this.px(x + 0.0105) - x0, top = this.py(base + hgt * s), y0 = this.py(base);
      ctx.fillStyle = tone ? mix(c.ink, c.page, 0.45) : mix(c.ink, c.page, 0.6);
      ctx.fillRect(x0, top, w, y0 - top);
      ctx.fillStyle = mix(c.paper, c.sand, 0.3);
      for (let wy = top + 4; wy < y0 - 4; wy += 6) for (let wx = x0 + 3; wx < x0 + w - 4; wx += 5) ctx.fillRect(wx, wy, 2, 2.5);
    }
    // Wharf crane.
    const wx = this.px(0.905), wy = this.py(base);
    ctx.strokeStyle = c.accent; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(wx - 10, wy); ctx.lineTo(wx - 10, wy - 34 * s); ctx.lineTo(wx - 34, wy - 34 * s); ctx.moveTo(wx - 10, wy - 24 * s); ctx.lineTo(wx - 22, wy - 34 * s);
    ctx.moveTo(wx - 30, wy - 34 * s); ctx.lineTo(wx - 30, wy - 20 * s); ctx.stroke();
    // Sand pile at the wharf grows with what has been sold.
    const pile = Math.min(1, this.totalDelivered / 6000);
    ctx.fillStyle = c.sand;
    ctx.beginPath(); ctx.moveTo(this.px(0.982), wy); ctx.quadraticCurveTo(this.px(0.997), wy - (3 + pile * 26) * s, this.px(1.012), wy); ctx.fill();
  }

  drawBridge(front) {
    const {ctx, c, river} = this, b = this.bridge;
    const i = Math.floor(PIER * 200), deck = river.z0[i] + PLAIN + 4;
    const x = this.px(PIER), footTop = river.z0[i] - LIMITS.bridge, pw = this.narrow ? 6 : 9;
    if (!front) {
      ctx.save();
      if (b.down) { ctx.translate(x, this.py(river.z[i])); ctx.rotate(b.fall * 0.5); ctx.translate(-x, -this.py(river.z[i])); }
      ctx.fillStyle = '#9b9086'; ctx.strokeStyle = c.ink; ctx.lineWidth = 1;
      ctx.fillRect(x - pw / 2, this.py(deck), pw, this.py(footTop) - this.py(deck));
      ctx.strokeRect(x - pw / 2, this.py(deck), pw, this.py(footTop) - this.py(deck));
      ctx.restore();
      return;
    }
    // Buried footing outline.
    ctx.save();
    if (b.down) { ctx.translate(x, this.py(river.z[i])); ctx.rotate(b.fall * 0.5); ctx.translate(-x, -this.py(river.z[i])); }
    ctx.strokeStyle = c.ink; ctx.setLineDash([3, 2]); ctx.lineWidth = 1;
    ctx.strokeRect(x - pw * 1.4, this.py(footTop), pw * 2.8, this.py(footTop - 3) - this.py(footTop));
    ctx.setLineDash([]);
    const exposed = Math.max(0, river.z0[i] - river.z[i]);
    if (exposed > LIMITS.bridgeWarn && !b.down) {
      ctx.fillStyle = c.accent; ctx.globalAlpha = 0.5 + 0.3 * Math.sin((this.anim || 0) * 6);
      ctx.fillRect(x - pw / 2, this.py(river.z0[i]), pw, this.py(river.z[i]) - this.py(river.z0[i]));
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // Deck: two spans meeting at the pier.
    const span = 0.035, y = this.py(deck);
    ctx.fillStyle = '#7d736b';
    const fall = b.down ? b.fall : 0;
    ctx.save(); ctx.translate(this.px(PIER - span), y); ctx.rotate(fall * 0.35);
    ctx.fillRect(0, -4, this.px(PIER) - this.px(PIER - span), 5); ctx.restore();
    ctx.save(); ctx.translate(this.px(PIER + span), y); ctx.rotate(-fall * 0.42);
    ctx.fillRect(-(this.px(PIER + span) - this.px(PIER)), -4, this.px(PIER + span) - this.px(PIER), 5); ctx.restore();
  }

  drawFish(water) {
    if (this.fish <= 0) return;
    const {ctx, c, river} = this, t = this.anim || 0;
    const n = Math.round(this.fish / 100 * 7);
    ctx.fillStyle = mix(c.paper, c.river, 0.25);
    for (let k = 0; k < n; k++) {
      const x = ZONES.riffle[0] + ((k * 0.37 + (REDUCED ? 0 : t * 0.02 * (k % 2 ? 1 : -1))) % 1 + 1) % 1 * (ZONES.riffle[1] - ZONES.riffle[0]);
      const i = Math.floor(x * 200), z = river.z[i] + 1.5 + (k % 3) * 1.4;
      if (z > water(i) - 0.8) continue;
      const px = this.px(x), py = this.py(z), d = k % 2 ? 1 : -1;
      ctx.beginPath(); ctx.ellipse(px, py, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(px - 5 * d, py); ctx.lineTo(px - 8 * d, py - 2.5); ctx.lineTo(px - 8 * d, py + 2.5); ctx.fill();
    }
  }

  drawZones() {
    const {ctx, c, river} = this;
    // The no-dig zone around the bridge, hatched on the water surface band.
    const [a, b] = ZONES.nodig;
    ctx.save();
    ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
    const top = this.py(river.z0[Math.floor(a * 200)] + 12), bot = this.py(river.z0[Math.floor(b * 200)] - 2);
    ctx.beginPath(); ctx.rect(this.px(a), top, this.px(b) - this.px(a), bot - top); ctx.clip();
    for (let x = this.px(a) - 200; x < this.px(b) + 200; x += 9) { ctx.moveTo(x, bot); ctx.lineTo(x + (bot - top), top); }
    ctx.globalAlpha = 0.16; ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = c.accent; ctx.globalAlpha = 0.7; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(this.px(a), top); ctx.lineTo(this.px(a), bot); ctx.moveTo(this.px(b), top); ctx.lineTo(this.px(b), bot); ctx.stroke();
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  }

  drawBoat(water) {
    const {ctx, c, river} = this, b = this.boat, t = this.anim || 0;
    const i = Math.floor(b.x * 200), wl = water(i);
    const x = this.px(b.x), y = this.py(wl) + (REDUCED ? 0 : Math.sin(t * 2.2) * 1.2);
    const s = this.narrow ? 0.85 : 1.25;
    // Pipe down to the bed.
    if (b.pipe > 0.02) {
      const bed = this.py(river.z[i]);
      ctx.strokeStyle = c.ink; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(x + 10 * s, y); ctx.lineTo(x + 10 * s, y + (bed - y) * b.pipe); ctx.stroke();
      ctx.fillStyle = c.accent; ctx.fillRect(x + 6 * s, y + (bed - y) * b.pipe - 3, 8 * s, 4);
    }
    // Hull.
    ctx.fillStyle = c.ink;
    ctx.beginPath();
    ctx.moveTo(x - 26 * s, y - 2); ctx.lineTo(x + 26 * s, y - 2); ctx.lineTo(x + 20 * s, y + 6 * s); ctx.lineTo(x - 22 * s, y + 6 * s); ctx.closePath(); ctx.fill();
    // Sand load.
    const f = b.load / CAP;
    if (f > 0.01) {
      ctx.fillStyle = c.sand;
      ctx.beginPath(); ctx.moveTo(x - 22 * s, y - 2); ctx.quadraticCurveTo(x - 8 * s, y - 2 - 16 * f * s, x + 4 * s, y - 2); ctx.closePath(); ctx.fill();
    }
    // Cabin and boom.
    ctx.fillStyle = c.accent; ctx.fillRect(x + 8 * s, y - 14 * s, 12 * s, 12 * s);
    ctx.fillStyle = c.paper; ctx.fillRect(x + 11 * s, y - 11 * s, 6 * s, 4 * s);
    ctx.strokeStyle = c.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 14 * s, y - 14 * s); ctx.lineTo(x + 10 * s, y - 24 * s); ctx.stroke();
    if (b.unloading) {
      ctx.fillStyle = c.sand;
      for (let k = 0; k < 6; k++) ctx.fillRect(x - 12 * s + Math.random() * 8, y - 8 - Math.random() * 18, 2, 2);
    }
  }

  drawPlume() {
    const {ctx} = this;
    for (const p of this.plume) {
      p.life -= 0.012; p.z += 0.05; p.x += 0.0004;
      ctx.fillStyle = `rgba(150,110,70,${Math.max(0, p.life) * 0.35})`;
      ctx.beginPath(); ctx.arc(this.px(p.x), this.py(p.z), 3 + (1 - p.life) * 9, 0, Math.PI * 2); ctx.fill();
    }
    this.plume = this.plume.filter(p => p.life > 0);
  }

  drawParticles(water) {
    const {ctx, c, river} = this;
    ctx.fillStyle = c.sand; ctx.globalAlpha = 0.7;
    for (const p of this.particles) {
      p.x += p.s * 0.016; p.life -= 0.006;
      const i = Math.min(199, Math.floor(p.x * 200));
      const z = river.z[i] + 0.6 + (1 - p.life) * 0.4 + ((p.s * 97) % 1) * (water(i) - river.z[i]) * 0.5;
      ctx.fillRect(this.px(p.x), this.py(z), 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter(p => p.life > 0 && p.x < 1);
  }

  drawRain(fl) {
    const {ctx} = this, t = this.anim || 0;
    ctx.strokeStyle = `rgba(80,95,105,${0.25 * fl})`; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 90; k++) {
      const x = ((k * 0.61803 + t * 0.3) % 1) * this.w, y = ((k * 0.3719 + t * 1.7) % 1) * this.h * 0.7;
      ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12);
    }
    ctx.stroke();
  }

  drawLabels(water) {
    const {ctx, c, river} = this;
    const fs = this.narrow ? 10 : 11.5;
    ctx.font = `500 ${fs}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const label = (x, text, sub, warn) => {
      const i = Math.min(199, Math.floor(x * 200));
      const y = x > 0.9 ? this.py(river.z0[190] + PLAIN + 19 * (this.narrow ? 0.75 : 1)) - (sub && !this.narrow ? 20 : 8) : this.py(river.z0[i] + PLAIN) - (this.narrow ? 36 : 56);
      ctx.fillStyle = warn ? c.accent : c.ink;
      ctx.fillText(text, this.px(x), y);
      if (sub && !this.narrow) { ctx.fillStyle = c.copy; ctx.font = `400 ${fs - 1.5}px Inter, system-ui, sans-serif`; ctx.fillText(sub, this.px(x), y + fs + 1); ctx.font = `500 ${fs}px Inter, system-ui, sans-serif`; }
    };
    const mid = z => (ZONES[z][0] + ZONES[z][1]) / 2;
    label(mid('bar'), 'Sand bar', 'new sand settles here');
    label(mid('riffle'), 'Fish riffle', 'spawning gravel');
    label(mid('village'), 'Village', `${this.houses.filter(h => !h.fallen).length} houses on the bank`);
    label(PIER, this.bridge.down ? 'Bridge down' : 'Bridge', 'no-dig zone', this.bridge.down);
    label(mid('wells'), 'Farm wells', null, this.dryWells > 0);
    label(0.94, 'Wharf and city', 'sell sand here');
    // Upstream and delta tags along the bottom.
    ctx.textAlign = 'left'; ctx.fillStyle = c.paper; ctx.font = `400 ${fs - 1}px Inter, system-ui, sans-serif`;
    ctx.fillText('← upstream', 8, this.h - 10);
    ctx.textAlign = 'right';
    ctx.fillText('delta and sea →', this.w - 8, this.h - 10);
    if (!this.narrow) {
      ctx.textAlign = 'left';
      const lx = 0.08, li = Math.floor(lx * 200);
      ctx.fillStyle = c.ink; ctx.globalAlpha = 0.75;
      ctx.fillText('- - year 1 bed', this.px(lx), this.py(river.z0[li] - 5));
      ctx.globalAlpha = 1;
    }
  }
}

const money = n => (n < 0 ? '−$' : '$') + fmt(Math.abs(Math.round(n)));

function mix(a, b, t) {
  const p = h => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, x => x + x); return [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)); };
  try {
    const A = p(a), B = p(b);
    return `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * t)).join(',')})`;
  } catch { return a; }
}
