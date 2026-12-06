import {FILTER_KEYS, CSV_COLUMNS, UNEP, WORLD_REGIONS, worldRegion, csv, dateLabel, facetCounts, filterRecords, ris, safeUrl, sortRecords} from './core.js';
import {countryMap, SHADES, VIEWS, VIEW_NAMES} from './map.js';
import {riverStory, STEPS} from './story.js';
import {esc, fmt, clip, href, route, RESEARCH, WATCHED, REDUCED} from './util.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view'), dialog = $('#detail');
const PAGE = 30;
const STAGES = ['Drivers', 'Extent', 'Impacts', 'Management'], DOMAINS = ['Hydrogeomorphic', 'Ecological', 'Socio-economic'];
const REPO = 'https://github.com/sadiulchyon/global-sand-watch';

// Watch records are compared by world region, and the research layer is its own group. The colours are a
// colour-blind-checked palette for the dark surface, in a fixed order: a group keeps its colour whatever its rank.
const GROUP_COLORS = {'South Asia': '#338ced', 'Southeast Asia': '#e76624', [RESEARCH]: '#00a888', 'Africa': '#d28e05',
  'Americas': '#e24d8b', 'Europe': '#0aac23', 'East Asia': '#9887ef', 'West & Central Asia': '#eb6263', 'Oceania': '#8d9c98'};
const groupOf = r => r.layer === RESEARCH ? RESEARCH : r.regions?.[0] || '';
const colorOf = r => GROUP_COLORS[groupOf(r)] || '#8d9c98';

const state = {};

async function load() {
  const [registry, archive] = await Promise.all(['watches.json', 'data/archive.json'].map(u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  Object.assign(state, {registry, archive, records: archive.records});
  state.watchById = Object.fromEntries(registry.watches.map(w => [w.id, w]));
  state.basinById = Object.fromEntries(registry.basins.map(b => [b.id, b]));
  state.byGid = new Map(archive.records.map(r => [r.gid, r]));
  state.collections = registry.watches.filter(w => archive.records.some(r => r.watch === w.id));
  state.groups = Object.keys(GROUP_COLORS).map(name => ({id: name === RESEARCH ? 'research' : name, name, color: GROUP_COLORS[name],
    filter: name === RESEARCH ? {layer: RESEARCH} : {region: name, layer: WATCHED}, records: archive.records.filter(r => groupOf(r) === name)})).filter(g => g.records.length);
}

/* ---------- quiet motion: reveal on scroll, figures that count up ---------- */
function reveal(root) {
  if (REDUCED) return;
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, {rootMargin: '0px 0px -8% 0px'});
  for (const el of root.querySelectorAll('[data-reveal]')) {
    el.classList.add('rv');
    el.style.setProperty('--d', [...el.parentElement.children].filter(c => c.hasAttribute('data-reveal')).indexOf(el));
    io.observe(el);
  }
  return () => io.disconnect();
}
function countUp(els, delay = 0) {
  for (const el of els) {
    const n = +el.dataset.count;
    if (REDUCED) continue;
    el.textContent = '0';
    const t0 = performance.now() + delay;
    const tick = now => {
      const k = Math.min(1, Math.max(0, (now - t0) / 1400));
      el.textContent = fmt(Math.round(n * (1 - (1 - k) ** 4)));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

/* ---------- home ---------- */
// Newest dated press and official records, one per country, so the list shows the spread of the archive.
function latest(n = 4) {
  const seen = new Set(), out = [];
  for (const r of sortRecords(state.records.filter(x => x.date && !['year', 'month'].includes(x.datePrecision) && x.layer === WATCHED), 'newest')) {
    const key = r.countries[0] || r.watch;
    if (seen.has(key)) continue;
    seen.add(key); out.push(r);
    if (out.length === n) break;
  }
  return out;
}
// Search suggestions: the most-reported rivers, one per basin.
function suggestions(n = 5) {
  const count = new Map(), basin = new Map();
  for (const r of state.records) for (const v of r.rivers) { count.set(v, (count.get(v) || 0) + 1); if (!basin.has(v)) basin.set(v, r.basins[0]); }
  const used = new Set(), out = [];
  for (const [v] of [...count].sort((a, b) => b[1] - a[1])) {
    if (/[\/]|coast|ocean|sea\b|lake/i.test(v) || v.split(' ').length > 2 || used.has(basin.get(v))) continue;
    used.add(basin.get(v)); out.push(v);
    if (out.length === n) break;
  }
  return out;
}
const place = r => [r.rivers.slice(0, 2).join(', '), r.countries.slice(0, 2).join(', ')].filter(Boolean).join(' · ');

function home() {
  const r = state.records, size = f => new Set(r.flatMap(f)).size;
  const figures = [[r.length, 'records with sources'], [size(x => x.countries), 'countries'], [size(x => x.basins), 'basins and regions'], [size(x => x.language ? [x.language] : []), 'source languages']];
  const members = state.collections.filter(w => !w.hosted).length, hosted = state.collections.filter(w => w.hosted && w.kind !== 'literature').length;
  const stale = state.archive.watches.filter(w => w.stale).map(w => state.watchById[w.id]?.name);
  const shared = state.archive.crossWatchDuplicates, updated = dateLabel({date: state.archive.updated});
  const try3 = suggestions(5);
  view.innerHTML = `
    <section class="hero">
      <div class="hero-map"></div><div class="tip" hidden></div>
      <div class="hero-in wrap">
        <p class="kicker"><span class="pulse-dot"></span>Live archive · updated ${esc(updated)}</p>
        <h1>Sand moves across borders.<span>So should the evidence.</span></h1>
        <p class="lede">A public archive of press reports, official records and research on sand and gravel mining, searchable by river basin and country. Every record links to its source.</p>
        <form class="search" role="search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input name="q" type="search" placeholder="Search a river, place, publisher or topic" aria-label="Search the archive"><button>Search</button></form>
        <p class="try">Try ${try3.map(v => `<a href="${href('/archive', {q: v})}">${esc(v)}</a>`).join('')}</p>
      </div>
      <div class="hero-foot wrap">
        <dl class="ticker">${figures.map(([n, t]) => `<div><dt>${t}</dt><dd data-count="${n}">${fmt(n)}</dd></div>`).join('')}</dl>
        <p class="synced">${fmt(r.filter(x => x.category === 'Research').length)} of the records are research studies. ${members} member watches, ${hosted} hosted countries and the research literature, updated ${esc(updated)}.${shared ? ` ${fmt(shared)} sources are filed by more than one collection and counted in each.` : ''}${stale.length ? ` Stale: ${esc(stale.join(', '))}.` : ''}</p>
      </div>
    </section>
    <section class="story wrap">
      <div class="sec-head" data-reveal><div><p class="eyebrow">Why it matters</p><h2>How a river loses its sand</h2></div><button type="button" class="replay" hidden>↻ Replay</button></div>
      <div class="story-stage" data-reveal></div>
      <ol class="story-steps" data-reveal>${STEPS.map((st, i) => `<li><button type="button" data-step="${i}"><span class="n">0${i + 1}</span><strong>${st.title}</strong><span class="txt">${esc(st.text)}</span></button></li>`).join('')}</ol>
    </section>
    <section class="ways wrap">
      <div class="sec-head" data-reveal><div><p class="eyebrow">Explore</p><h2>Ways into the evidence</h2></div></div>
      <div class="bento">
        <a class="tile t-map" href="#/map" data-reveal><span class="tile-k">Map</span><h3>Where the evidence comes from</h3>
          <p>Countries shaded by the records that name them, and a dot for every river basin. Select one to see what the archive holds.</p><span class="go">Open the map →</span>
          <span class="ripples" aria-hidden="true"><i></i><i></i><i></i><b></b></span></a>
        <a class="tile t-arch" href="#/archive" data-reveal><span class="tile-k">Archive</span><h3>Search ${fmt(r.length)} records</h3>
          <p>Press, official documents and research, with filters for basin, country, river, stage, impact, language, review status and years, and CSV or reference export.</p><span class="go">Search the archive →</span>
          <span class="mini" aria-hidden="true">${try3.slice(0, 3).map(v => `<i>${esc(v)}</i>`).join('')}</span></a>
        <a class="tile t-ins" href="#/insights" data-reveal><span class="tile-k">Insights</span><h3>What the evidence shows</h3>
          <span class="flow" aria-hidden="true"><span>Drivers</span>→<span>Extent</span>→<span>Impacts</span>→<span>Management</span></span><span class="go">See insights →</span></a>
        <a class="tile t-meth" href="#/method" data-reveal><span class="tile-k">Method</span><h3>How the archive is built</h3><p>Sources, review status and limits.</p><span class="go">Read the method →</span></a>
      </div>
    </section>
    <section class="latest wrap">
      <div class="sec-head" data-reveal><div><p class="eyebrow">Latest</p><h2>Latest from the rivers</h2></div><a class="text-link" href="#/archive">All records →</a></div>
      <ol class="cards">${latest(4).map(x => `<li data-reveal><button type="button" data-gid="${esc(x.gid)}">
        <span class="where">${esc(place(x))}</span><span class="t">${esc(x.titleEn || x.title)}</span>
        <span class="foot-row"><time datetime="${esc(x.date)}">${esc(dateLabel(x))}</time><span class="pill">${esc(x.category)}</span></span></button></li>`).join('')}</ol>
    </section>`;
  countryMap($('.hero-map', view), {records: r, basins: state.registry.basins}, {intro: true, keys: false, tip: $('.hero > .tip', view),
    onPick: sel => { if (sel) location.hash = href('/map', {[sel.kind]: sel.id}); }});
  countUp(view.querySelectorAll('.ticker [data-count]'), 900);
  $('.hero form', view).addEventListener('submit', e => { e.preventDefault(); location.hash = href('/archive', {q: e.target.q.value.trim()}); });
  view.querySelectorAll('.tile').forEach(t => t.addEventListener('pointermove', e => {
    const b = t.getBoundingClientRect();
    t.style.setProperty('--mx', `${e.clientX - b.left}px`); t.style.setProperty('--my', `${e.clientY - b.top}px`);
  }));

  // The river animation plays once when it comes into view; its steps can be selected to jump.
  const stage = $('.story-stage', view), stepButtons = [...view.querySelectorAll('[data-step]')], replay = $('.replay', view);
  const story = riverStory(stage, {onStep(active, progress, end) {
    stepButtons.forEach((b, i) => { b.classList.toggle('on', i === active); b.style.setProperty('--p', progress[i].toFixed(3)); });
    replay.hidden = !end;
  }});
  let io;
  if (REDUCED) story.seek(16);
  else { io = new IntersectionObserver(([e]) => e.isIntersecting ? story.play() : story.pause(), {threshold: .45}); io.observe(stage); }
  stepButtons.forEach((b, i) => b.addEventListener('click', () => { story.seek(STEPS[i].at + .01); if (!REDUCED) story.play(); }));
  replay.addEventListener('click', () => story.replay());
  return () => { story.pause(); io?.disconnect(); };
}

/* ---------- map ---------- */
function themeShares(records) {
  const counts = new Map();
  for (const r of records) for (const t of r.themes) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}
const planUrl = w => `${REPO}/blob/main/${w.collectionPlan}`;

// What the archive holds for a selected country or basin.
function selection(sel, layer) {
  const recs = state.records.filter(r => (!layer || r.layer === layer) && (sel.kind === 'country' ? r.countries.includes(sel.id) : r.basins.includes(sel.id)));
  const studies = recs.filter(r => r.layer === RESEARCH).length;
  const rivers = new Map();
  for (const r of recs) for (const v of r.rivers) if (!/[\/]|coast|ocean|sea\b|lake|delta/i.test(v)) rivers.set(v, (rivers.get(v) || 0) + 1);
  const top = [...rivers].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([v]) => v);
  const years = recs.map(r => r.date?.slice(0, 4)).filter(Boolean).sort();
  const b = sel.kind === 'basin' ? state.basinById[sel.id] : null;
  return `<div class="sc-name"><p class="k">${b ? `${esc(b.region)} · river basin` : 'Country'}</p><h2>${esc(sel.name)}</h2></div>
    <p class="nums">${layer !== RESEARCH ? `<span><b>${fmt(recs.length - studies)}</b> press &amp; official</span>` : ''}${layer !== WATCHED ? `<span><b>${fmt(studies)}</b> research</span>` : ''}</p>
    <div class="sc-more">${top.length ? `<p>Rivers most named: ${top.map(esc).join(', ')}</p>` : ''}${years.length ? `<p>Sources from ${years[0]} to ${years.at(-1)}</p>` : ''}</div>
    <a class="btn-glow" href="${href('/archive', {[sel.kind]: sel.id, layer})}">Open ${fmt(recs.length)} records →</a>
    <button type="button" class="x" aria-label="Clear the selection">×</button>`;
}
const HINT = '<p class="sc-hint">Select a country or a river basin on the map to see what the archive holds for it.</p>';
// On a small screen the card under the map can be out of sight when something is selected.
function bringIntoView(el) {
  const b = el.getBoundingClientRect();
  if (b.bottom > innerHeight - 8) el.scrollIntoView({behavior: REDUCED ? 'auto' : 'smooth', block: 'end'});
}

function basinCard(b, recs, studies, hidden) {
  const watches = state.registry.watches.filter(w => w.basins.includes(b.id) && w.kind !== 'literature');
  const live = recs.length > 0;
  const top = themeShares(recs).slice(0, 3).map(([t]) => `<li>${esc(t)}</li>`).join('');
  const years = recs.map(r => r.date?.slice(0, 4)).filter(Boolean).sort();
  const missing = b.countries.filter(c => !b.covered.includes(c));
  const members = watches.filter(w => !w.hosted), hosted = watches.filter(w => w.hosted);
  const links = [...members.map(w => w.siteUrl ? `<a href="${esc(w.siteUrl)}">${esc(w.name)}</a>` : `<a href="${esc(planUrl(w))}">${esc(w.name)} plan</a>`),
    ...(hosted.length ? [`<span class="hosted">Hosted here</span> · ${hosted.map(w => `<a href="${esc(planUrl(w))}">${esc(hosted.length > 1 ? w.name + ' plan' : 'collection plan')}</a>`).join(' · ')}`] : [])].join(' · ');
  return `<article class="basin${live ? '' : ' planned'}"${hidden ? ' hidden' : ''}>
    <header><span class="chip">${live ? 'Live' : 'In preparation'}</span><span class="region">${esc(b.region)}</span></header>
    <h4>${esc(b.name)}</h4>
    ${live ? `<p class="big"><strong>${fmt(recs.length)}</strong> records <span>${years.length ? `${years[0]}–${years.at(-1)}` : ''}</span></p>` : '<p class="big muted">No records collected yet</p>'}
    <p class="cover">${b.countries.map(c => `<span class="${b.covered.includes(c) ? 'on' : 'off'}">${esc(c)}</span>`).join(' ')}</p>
    ${top ? `<ul class="themes">${top}</ul>` : ''}
    <p class="note">${esc(b.note)}${missing.length && live ? ` Not yet covered: ${esc(missing.join(', '))}.` : ''}</p>
    ${studies ? `<p class="studies"><a href="${href('/archive', {basin: b.id, layer: RESEARCH})}">${fmt(studies)} research ${studies === 1 ? 'study' : 'studies'} on this basin →</a></p>` : ''}
    <footer><span>${links}</span>${live ? `<a class="open" href="${href('/archive', {basin: b.id})}">Open records →</a>` : ''}</footer>
  </article>`;
}

function basinsHtml() {
  const SHOWN = 6;
  const byRegion = new Map();
  for (const b of state.registry.basins.filter(b => !b.layer)) {
    const all = state.records.filter(r => r.basins.includes(b.id));
    const recs = all.filter(r => r.layer !== RESEARCH);
    const key = worldRegion(b.region) || b.region;
    if (!byRegion.has(key)) byRegion.set(key, []);
    byRegion.get(key).push({b, recs, studies: all.length - recs.length});
  }
  const sum = list => new Set(list.flatMap(x => x.recs.map(r => r.gid))).size;   // a record filed under two basins counts once
  const regions = [...byRegion.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([region, list]) => {
    list.sort((a, b) => b.recs.length - a.recs.length);
    const countries = new Set(list.flatMap(x => x.b.covered));
    return `<section class="basin-region" data-reveal>
      <h3><i class="dot" style="--c:${GROUP_COLORS[region] || '#8d9c98'}"></i>${esc(region)} <span>${fmt(sum(list))} records · ${countries.size} ${countries.size === 1 ? 'country' : 'countries'} · ${list.length} basins and regions</span></h3>
      <div class="basin-grid">${list.map((x, i) => basinCard(x.b, x.recs, x.studies, i >= SHOWN)).join('')}</div>
      ${list.length > SHOWN ? `<p class="center"><button type="button" class="more" data-more-basins>Show ${list.length - SHOWN} more in ${esc(region)}</button></p>` : ''}
    </section>`;
  }).join('');
  // Basins that appear only in the research literature, grouped by region.
  const lit = new Map();
  for (const b of state.registry.basins.filter(b => b.layer === 'literature')) {
    const n = state.records.filter(r => r.basins.includes(b.id)).length;
    if (!n) continue;
    if (!lit.has(b.region)) lit.set(b.region, []);
    lit.get(b.region).push([b, n]);
  }
  const total = list => list.reduce((a, [, n]) => a + n, 0);
  const litHtml = [...lit.entries()].sort((a, b) => (a[0] === 'Global') - (b[0] === 'Global') || total(b[1]) - total(a[1])).map(([region, list]) => `<section class="lit-region">
      <h4>${esc(region)} <span>${fmt(total(list))}</span></h4>
      <ul>${list.sort((a, b) => b[1] - a[1]).map(([b, n]) => `<li><a href="${href('/archive', {basin: b.id})}" title="${esc(b.note)}">${esc(b.name)}</a><span>${fmt(n)}</span></li>`).join('')}</ul>
    </section>`).join('');
  return `<section class="basins wrap" id="basins">
    <div class="sec-head" data-reveal><div><p class="eyebrow">Basins</p><h2>Basins, member watches and hosted countries</h2>
      <p class="sec-note">Bangladesh and the Mekong come from independent member watches. Every other country is collected and published here by Global Sand Watch itself, starting from the countries that the research literature and UNEP's reports point to. Basins are grouped by world region, busiest first.</p></div></div>
    <div id="basin-grid">${regions}</div>
    <div class="sec-head sub" data-reveal><div><h3 class="h-sub">Research coverage beyond the watches</h3>
      <p class="sec-note">Basins and countries where the research literature documents river sand and gravel mining. Most have no watch following the press and official record yet. Numbers count studies.</p></div></div>
    <div class="lit-regions" id="lit-regions" data-reveal>${litHtml}</div>
  </section>`;
}

const SHORT_VIEW = {asia: 'S & SE Asia'};   // phone labels
function mapPage(params) {
  let layer = [WATCHED, RESEARCH].includes(params.layer) ? params.layer : '';
  let mview = VIEWS[params.view] ? params.view : 'world';
  const named = (kind, id) => kind === 'basin' ? state.basinById[id]?.name : id;
  let sel = params.basin && state.basinById[params.basin] ? {kind: 'basin', id: params.basin} : params.country ? {kind: 'country', id: params.country} : null;
  if (sel) sel.name = named(sel.kind, sel.id);
  view.innerHTML = `<section class="mapv wrap">
    <header class="page-head split"><div><p class="eyebrow">Map</p><h1>Where the evidence comes from</h1></div>
      <div class="map-controls">
        <div class="seg" role="group" aria-label="Evidence shown on the map">${[['', 'All evidence'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']].map(([v, t]) => `<button type="button" data-layer="${v}">${t}</button>`).join('')}</div>
        <div class="seg" role="group" aria-label="Map view">${VIEW_NAMES.map(([v, t]) => `<button type="button" data-view="${v}"${SHORT_VIEW[v] ? ` aria-label="${esc(t)}"><span class="wide">${esc(t)}</span><span class="narrow">${esc(SHORT_VIEW[v])}</span>` : `>${esc(t)}`}</button>`).join('')}</div>
      </div></header>
    <figure class="map-frame"><div class="the-map"></div><div class="tip" hidden></div></figure>
    <p class="swipe" hidden>Swipe the map sideways to see the rest of the world.</p>
    <p class="legend"></p>
    <p class="map-note">Boundaries: Natural Earth 1:110m (public domain). Dots are approximate basin positions, not extraction sites. Shading counts sources, not mining events.</p>
    <aside class="sel-card" aria-live="polite"></aside>
  </section>
  ${basinsHtml()}`;
  const card = $('.sel-card', view);
  let map;
  const remember = () => history.replaceState(null, '', href('/map', {layer, view: mview === 'world' ? '' : mview, ...(sel ? {[sel.kind]: sel.id} : {})}));
  const draw = (intro = false) => {
    view.querySelectorAll('[data-layer]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layer === layer)));
    view.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === mview)));
    map = countryMap($('.the-map', view), {records: state.records, basins: state.registry.basins}, {layer, view: mview, intro, tip: $('.map-frame .tip', view), selected: sel,
      onPick: s => { sel = s; card.innerHTML = s ? selection(s, layer) : HINT; remember(); if (s) bringIntoView(card); }});
    card.innerHTML = sel ? selection(sel, layer) : HINT;
    $('.swipe', view).hidden = mview !== 'world';   /* shown on phones only, where the world map scrolls sideways */
    $('.legend', view).innerHTML = map.steps.map((s, i) => `<span><i style="background:${SHADES[i]}"></i>${fmt(s)}${i === map.steps.length - 1 ? '+' : s === map.steps[i + 1] - 1 ? '' : '–' + fmt(map.steps[i + 1] - 1)}</span>`).join('') +
      (layer === RESEARCH ? '' : '<span><i class="dot watched"></i>watched basin</span>') + (layer === WATCHED ? '' : '<span><i class="dot lit"></i>research only</span>');
    remember();
  };
  draw(true);
  // Listeners go on this page's own sections: the #view element outlives them.
  $('.mapv', view).addEventListener('click', e => {
    const l = e.target.closest('[data-layer]'), v = e.target.closest('[data-view]');
    if (l) { layer = l.dataset.layer; draw(); }
    if (v) { mview = v.dataset.view; draw(); }
    if (e.target.closest('.sel-card .x')) map.clear();
  });
  $('#basins', view).addEventListener('click', e => {
    const more = e.target.closest('[data-more-basins]');
    if (more) { more.closest('.basin-region').querySelectorAll('.basin[hidden]').forEach(el => { el.hidden = false; }); more.parentElement.remove(); }
  });
}

/* ---------- archive ---------- */
const FACETS = {
  basin: {label: 'Basin', all: 'All basins', values: r => r.basins, name: v => state.basinById[v]?.name || v},
  country: {label: 'Country', all: 'All countries', values: r => r.countries},
  region: {label: 'World region', all: 'All world regions', values: r => r.regions || [], order: WORLD_REGIONS},
  category: {label: 'Type', all: 'All types', values: r => [r.category]},
  watch: {label: 'Collection', all: 'All collections', values: r => [r.watch], name: v => state.watchById[v]?.name || v},
  theme: {label: 'Theme', all: 'All themes', values: r => r.themes},
  stage: {label: 'Stage', all: 'Any stage', values: r => r.stages || [], order: STAGES},
  domain: {label: 'Impact domain', all: 'Any impact domain', values: r => r.domains || [], order: DOMAINS},
  unep: {label: 'UNEP recommendation', all: 'Any recommendation', values: r => (r.unep || []).map(String), order: UNEP.map(u => String(u.n)), name: v => `${v}. ${UNEP[v - 1]?.label || ''}`},
  list: {label: 'Research source list', all: 'Any source list', values: r => r.lists || []},
  language: {label: 'Language', all: 'All languages', values: r => [r.language]},
  river: {label: 'River', all: 'All rivers', values: r => r.rivers, limit: 150},
  review: {label: 'Review', all: 'Any review status', values: r => [r.review]}
};
const MAIN = ['basin', 'country', 'region', 'category'], EXTRA = ['watch', 'theme', 'stage', 'domain', 'unep', 'list', 'language', 'river', 'review', 'from', 'to'];
const LAYERS = [['', 'All'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];
let current = [];   // the records in view, for export

function archivePage(params) {
  const f = Object.fromEntries(FILTER_KEYS.map(k => [k, params[k] || '']));
  let sort = ['oldest', 'title'].includes(params.sort) ? params.sort : 'newest', shown = PAGE;
  const open = EXTRA.some(k => f[k]);
  const years = [...new Set(state.records.map(r => r.date?.slice(0, 4)).filter(Boolean))].sort();
  view.innerHTML = `<section class="archive wrap">
    <header class="page-head"><p class="eyebrow">Archive</p><h1>Search the evidence</h1><p class="arch-count" id="result-count" aria-live="polite"></p></header>
    <form class="filters" id="filters" role="search">
      <div class="search arch-search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input name="q" type="search" placeholder="Rivers, places, publishers, topics" aria-label="Search the archive" value="${esc(f.q)}"><button type="submit">Search</button></div>
      <div class="arch-bar">
        <div class="seg" role="group" aria-label="Evidence">${LAYERS.map(([v, t]) => `<button type="button" data-layer="${esc(v)}">${t}</button>`).join('')}</div>
        ${MAIN.map(k => `<label class="pick"><span class="sr">${FACETS[k].label}</span><select name="${k}"></select></label>`).join('')}
        <button type="button" class="toggle" aria-expanded="${open}" aria-controls="more-filters">More filters <b></b></button>
        <button type="reset" class="clear">Clear all</button>
      </div>
      <div class="more-filters" id="more-filters"${open ? '' : ' hidden'}>
        ${EXTRA.map(k => `<label${k === 'from' || k === 'to' ? ' class="yr-pick"' : ''}><span>${FACETS[k]?.label || (k === 'from' ? 'From year' : 'To year')}</span><select name="${k}"></select></label>`).join('')}
      </div>
    </form>
    <div class="arch-tools">
      <label class="sort"><span class="wide">Sort</span> <select id="sort" aria-label="Sort"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="title">Title</option></select></label>
      <span class="grow"></span>
      <button type="button" class="btn-line" id="export" aria-label="Download CSV"><span class="wide">Download </span>CSV</button>
      <button type="button" class="btn-line" id="export-ris" title="Reference-manager file (RIS) of the records in view" aria-label="References (RIS)"><span class="wide">References (</span>RIS<span class="wide">)</span></button>
    </div>
    <ol class="results" id="results"></ol>
    <p class="center"><button type="button" class="more" id="more" hidden>Show more</button></p>
  </section>`;
  const form = $('#filters', view);
  $('#sort', view).value = sort;

  const drawFilters = () => {
    for (const [key, cfg] of Object.entries(FACETS)) {
      let opts = facetCounts(state.records, f, key, cfg.values);
      if (cfg.limit) opts = opts.slice(0, cfg.limit);
      if (cfg.order) opts.sort((a, b) => cfg.order.indexOf(a[0]) - cfg.order.indexOf(b[0]));
      if (f[key] && !opts.some(([v]) => v === f[key])) opts.unshift([f[key], 0]);
      const sel = form.elements[key];
      sel.innerHTML = `<option value="">${cfg.all}</option>` + opts.map(([v, n]) => `<option value="${esc(v)}">${esc(cfg.name ? cfg.name(v) : v)} (${fmt(n)})</option>`).join('');
      sel.value = f[key];
      sel.closest('label').classList.toggle('on', Boolean(f[key]));
    }
    for (const key of ['from', 'to']) {
      const sel = form.elements[key];
      sel.innerHTML = '<option value="">Any</option>' + years.map(y => `<option>${y}</option>`).join('');
      sel.value = f[key];
      sel.closest('label').classList.toggle('on', Boolean(f[key]));
    }
    view.querySelectorAll('.archive [data-layer]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layer === f.layer)));
    const extra = EXTRA.filter(k => f[k]).length;
    $('.toggle b', view).textContent = extra ? `(${extra})` : '';
  };
  const drawResults = (from = 0) => {
    const list = current;
    const active = FILTER_KEYS.filter(k => f[k]).length;
    $('#result-count', view).textContent = `${fmt(list.length)} of ${fmt(state.records.length)} records${active ? ' match the filters' : ''}.`;
    $('#results', view).innerHTML = list.slice(0, shown).map((r, i) => {
      const w = state.watchById[r.watch];
      const where = [r.publisher, r.rivers.slice(0, 3).join(', '), (r.counties || []).join(', '), r.countries.join(', ')].filter(Boolean).join(' · ');
      return `<li class="rec${i >= from ? ' new' : ''}" style="--i:${Math.min(12, Math.max(0, i - from))}"><button type="button" data-gid="${esc(r.gid)}">
        <span class="rec-meta"><i class="dot" style="--c:${colorOf(r)}"></i>${esc(w?.name || r.watch)} · ${esc(r.category)} · ${esc(dateLabel(r))}</span>
        <span class="rec-title">${esc(r.titleEn || r.title)}</span>
        ${r.titleEn && r.titleEn !== r.title ? `<span class="orig">${esc(r.title)}</span>` : ''}
        <span class="rec-place">${esc(where)}</span>
        ${r.layer === RESEARCH && r.stages?.length ? `<span class="tags">${r.stages.map(t => `<i>${esc(t)}</i>`).join('')}${(r.domains || []).map(t => `<i class="dom">${esc(t)}</i>`).join('')}</span>` : ''}
        <span class="rec-sum">${esc(clip(r.summary, 240))}</span>
        ${r.review !== 'Accepted by member watch' ? `<span class="flag">${esc(r.review)}</span>` : ''}
      </button></li>`;
    }).join('') || '<li class="empty">No records match. Try clearing a filter.</li>';
    $('#more', view).hidden = list.length <= shown;
    $('#more', view).textContent = `Show more (${fmt(list.length - shown)} remaining)`;
    $('#export', view).disabled = $('#export-ris', view).disabled = !list.length;
  };
  const update = () => {
    shown = PAGE;
    current = sortRecords(filterRecords(state.records, f), sort);
    drawFilters();
    drawResults();
    history.replaceState(null, '', href('/archive', {...f, sort: sort === 'newest' ? '' : sort}));
  };

  let timer;
  form.addEventListener('input', e => {
    const el = e.target;
    if (!el.name || !(el.name in f)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { f[el.name] = el.value.trim(); update(); }, el.name === 'q' ? 220 : 0);
  });
  form.addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); f.q = form.elements.q.value.trim(); update(); });
  form.addEventListener('reset', e => { e.preventDefault(); for (const k of FILTER_KEYS) f[k] = ''; form.elements.q.value = ''; update(); });
  form.addEventListener('click', e => {
    const b = e.target.closest('[data-layer]');
    if (b) { f.layer = b.dataset.layer; update(); }
    const t = e.target.closest('.toggle');
    if (t) { const more = $('#more-filters', view); more.hidden = !more.hidden; t.setAttribute('aria-expanded', String(!more.hidden)); }
  });
  $('#sort', view).addEventListener('change', e => { sort = e.target.value; update(); });
  $('#more', view).addEventListener('click', () => { const before = shown; shown += PAGE; drawResults(before); });
  $('#export', view).addEventListener('click', () => {
    const rows = [CSV_COLUMNS.map(([h]) => h), ...current.map(r => CSV_COLUMNS.map(([, fn]) => fn(r)))];
    download(csv(rows), 'text/csv;charset=utf-8', `global-sand-watch-${state.archive.updated}.csv`);
  });
  $('#export-ris', view).addEventListener('click', () => download(ris(current), 'application/x-research-info-systems;charset=utf-8', `global-sand-watch-${state.archive.updated}.ris`));
  update();
}

function download(text, type, name) {
  const blob = new Blob([text], {type});
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- insights ---------- */
const SECTIONS = [['framework', 'Drivers to management'], ['unep', 'UNEP recommendations'], ['volumes', 'Extraction volumes'], ['gaps', 'Not yet watched'], ['compare', 'Themes by region'], ['timeline', 'Records by year']];
const legend = groups => `<p class="g-legend">${groups.map(g => `<span><i style="--c:${g.color}"></i>${esc(g.name)} <b>${fmt(g.records.length)}</b></span>`).join('')}</p>`;

function insightsPage() {
  const groups = state.groups;
  const cell = (g, key, value) => {
    const n = g.records.filter(r => (r[key === 'stage' ? 'stages' : 'domains'] || []).includes(value)).length;
    const p = g.records.length ? n / g.records.length : 0;
    const tip = `${g.name}: ${fmt(n)} of ${fmt(g.records.length)} records`;
    return `<td>${n ? `<a href="${href('/archive', {...g.filter, [key]: value})}" style="--p:${p.toFixed(3)}"${p > .42 ? ' class="hi"' : ''} title="${esc(tip)}" aria-label="${esc(tip)}">${(p * 100).toFixed(0)}%</a>` : '<span title="No records">0%</span>'}</td>`;
  };
  const matrix = `<div class="table-wrap"><table class="matrix">
    <thead><tr><th scope="col" rowspan="2">Records from</th><th scope="colgroup" colspan="${STAGES.length}">Stage of the mining system</th><th scope="colgroup" colspan="${DOMAINS.length}" class="gap">Kind of impact</th></tr>
    <tr>${STAGES.map(v => `<th scope="col">${v}</th>`).join('')}${DOMAINS.map((v, i) => `<th scope="col"${i ? '' : ' class="gap"'}>${v}</th>`).join('')}</tr></thead>
    <tbody>${groups.map(g => `<tr><th scope="row"><i class="dot" style="--c:${g.color}"></i>${esc(g.name)} <span>${fmt(g.records.length)}</span></th>${STAGES.map(v => cell(g, 'stage', v)).join('')}${DOMAINS.map(v => cell(g, 'domain', v)).join('')}</tr>`).join('')}</tbody></table></div>`;

  const levels = [...new Set(UNEP.map(u => u.level))];
  const unep = levels.map(level => `<section><h3 class="h-mini">${esc(level)}</h3><div class="unep-grid">${UNEP.filter(u => u.level === level).map(u => {
    const list = state.records.filter(r => (r.unep || []).includes(u.n));
    const studies = list.filter(r => r.layer === RESEARCH).length;
    return `<a class="unep-card" href="${href('/archive', {unep: u.n})}"><span class="num">${u.n}</span><span class="lab">${esc(u.label)}</span><span class="cnt">${fmt(list.length - studies)} watch records · ${fmt(studies)} studies</span></a>`;
  }).join('')}</div></section>`).join('');

  const watched = new Set(state.records.filter(r => r.layer !== RESEARCH).flatMap(r => r.countries));
  const gaps = new Map();
  for (const r of state.records) if (r.layer === RESEARCH) for (const c of r.countries) if (!watched.has(c)) gaps.set(c, (gaps.get(c) || 0) + 1);
  const gapHtml = [...gaps.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 18)
    .map(([c, n]) => `<a class="gap-chip" href="${href('/archive', {country: c, layer: RESEARCH})}">${esc(c)} <span>${fmt(n)}</span></a>`).join('');

  const per = Object.fromEntries(groups.map(g => [g.id, new Map(themeShares(g.records))]));
  const compare = legend(groups) + themeShares(state.records).map(([t]) => `<div class="cmp-row"><a class="cmp-label" href="${href('/archive', {theme: t})}">${esc(t)}</a><div class="cmp-bars">${groups.map(g => {
    const v = per[g.id].get(t) || 0, pct = v / g.records.length * 100;
    return `<div class="bar" title="${esc(g.name)}: ${fmt(v)} of ${fmt(g.records.length)} records"><i style="width:${pct.toFixed(1)}%;--c:${g.color}"></i><span>${pct.toFixed(0)}%</span></div>`;
  }).join('')}</div></div>`).join('');

  // Years before 2000 hold a handful of early studies; they share one bar.
  const years = new Map();
  for (const r of state.records) {
    const y = r.date?.slice(0, 4);
    if (!y) continue;
    const key = y < '2000' ? 'early' : y;
    if (!years.has(key)) years.set(key, {});
    const g = groupOf(r), part = years.get(key);
    part[g] = (part[g] || 0) + 1;
  }
  const ys = [...years.keys()].sort((a, b) => (b === 'early') - (a === 'early') || a.localeCompare(b));
  const sumOf = y => Object.values(years.get(y)).reduce((a, b) => a + b, 0);
  const max = Math.max(...ys.map(sumOf));
  const timeline = legend(groups) + `<div class="timeline" role="group" aria-label="Records per publication year, by world region and research layer">${ys.map(y => {
    const parts = years.get(y), total = sumOf(y), name = y === 'early' ? 'Before 2000' : y;
    const detail = groups.filter(g => parts[g.name]).map(g => `${g.name} ${fmt(parts[g.name])}`).join(', ');
    return `<a class="yr" href="${href('/archive', y === 'early' ? {to: '1999'} : {from: y, to: y})}" title="${esc(`${name}: ${fmt(total)} records. ${detail}`)}" aria-label="${esc(`${name}: ${fmt(total)} records`)}">
      <span class="stack" style="height:${(total / max * 100).toFixed(1)}%">${groups.map(g => parts[g.name] ? `<i style="flex:${parts[g.name]};--c:${g.color}"></i>` : '').join('')}</span>
      <span class="yl${y === 'early' || (y % 5 === 0 && y !== '2000') ? ' k' : ''}">${y === 'early' ? '&lt;00' : y.slice(2)}</span></a>`;
  }).join('')}</div>`;

  view.innerHTML = `<section class="insights wrap">
    <header class="page-head"><p class="eyebrow">Insights</p><h1>What the evidence shows</h1>
      <p class="lede">Two published frameworks are used to read the archive: the drivers–extent–impacts–management sequence of the 2026 <a href="https://doi.org/10.1029/2024RG000868"><cite>Reviews of Geophysics</cite> review of river sand and gravel mining</a>, and the ten recommendations of UNEP's 2022 report <a href="https://unepgrid.ch/en/resource/2022SAND"><cite>Sand and Sustainability</cite></a>. Select any figure to open the records behind it.</p></header>
    <nav class="subnav" aria-label="On this page">${SECTIONS.map(([id, t]) => `<a href="#/insights/${id}" data-jump="${id}">${t}</a>`).join('')}</nav>
    <section class="block" id="framework" data-reveal><h2>From drivers to management</h2>
      <p class="sec-note">Share of each region's watch records, and of the research layer, that touch a stage of the mining system and each kind of impact. Research studies carry the review's own coding, or an AI agent's coding of the abstract for studies published after the review. Watch records are indexed by rule from their topics and titles, so their shares are indicative.</p>
      <p class="swipe">Swipe the table sideways to see every column.</p>
      <div id="lens-framework">${matrix}</div></section>
    <section class="block" id="unep" data-reveal><h2>UNEP's ten recommendations</h2>
      <p class="sec-note">Records whose topics or titles bear on each recommendation. This is a keyword index of relevant evidence. It does not assess whether any country follows a recommendation.</p>
      <div class="unep" id="lens-unep">${unep}</div></section>
    <section class="block" id="volumes" data-reveal><h2>Reported extraction volumes</h2>
      <p class="sec-note">Extraction figures as reported by individual studies, with the method each used. Periods, units, materials and methods differ, so the figures should not be added up or ranked. Select a study for its summary and source.</p>
      <div id="lens-volumes"></div></section>
    <section class="block" id="gaps" data-reveal><h2>Researched, but not yet watched</h2>
      <p class="sec-note">Countries with the most research studies and no watch collecting press and official records. These are candidates for the next watches.</p>
      <div class="gaps" id="lens-gaps">${gapHtml}</div></section>
    <section class="block" id="compare" data-reveal><h2>Compare what each region records</h2>
      <p class="sec-note">Share of each region's watch records, and of the research layer, touching a theme. Themes are derived by rule from member topics and English titles, so a record can carry several. Differences partly reflect each collection's sources and history: watches follow the press and official record, while the research layer holds studies.</p>
      <div class="compare" id="compare-themes">${compare}</div></section>
    <section class="block" id="timeline" data-reveal><h2>Records by source year</h2>
      <p class="sec-note">Every record with a known date, by the year its source was published. Select a year to open its records.</p>
      ${timeline}</section>
  </section>`;
  volumes();
  view.querySelector('.subnav').addEventListener('click', e => {
    const a = e.target.closest('[data-jump]');
    if (!a) return;
    e.preventDefault();
    document.getElementById(a.dataset.jump)?.scrollIntoView({behavior: REDUCED ? 'auto' : 'smooth'});
    history.replaceState(null, '', a.getAttribute('href'));
  });
}

function volumes(country = '', all = false) {
  const host = $('#lens-volumes', view);
  const rows = state.records.filter(r => r.reported?.amount);
  const countries = [...new Set(rows.flatMap(r => r.countries))].sort();
  const list = rows.filter(r => !country || r.countries.includes(country))
    .sort((a, b) => (a.countries[0] || 'zz').localeCompare(b.countries[0] || 'zz') || (b.date || '').localeCompare(a.date || ''));
  const shown = all || country ? list : list.slice(0, 10);
  const who = r => `${esc((r.authors || '').split(',')[0].replace(/ et al\.?$/, '') || r.publisher)}${r.authors?.includes(',') || /et al/.test(r.authors || '') ? ' et al.' : ''} ${esc(r.date ? r.date.slice(0, 4) : '')}`;
  host.innerHTML = `<label class="vol-bar">Country <select id="vol-country"><option value="">All (${fmt(rows.length)} studies)</option>${countries.map(c => `<option${c === country ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <div class="table-wrap"><table class="volumes"><thead><tr><th scope="col">Where</th><th scope="col">Reported extraction</th><th scope="col">How it was estimated</th><th scope="col">Study</th></tr></thead>
    <tbody>${shown.map(r => `<tr><td>${esc(r.countries.join(', ') || 'Several regions')}${r.rivers.length ? `<span>${esc(r.rivers.slice(0, 3).join(', '))}</span>` : ''}</td>
      <td data-label="Reported extraction">${esc(clip(r.reported.amount, 230))}</td><td data-label="How it was estimated">${esc(clip(r.reported.method || 'Not recorded', 150))}</td>
      <td data-label="Study"><button type="button" class="link" data-gid="${esc(r.gid)}">${who(r)}</button></td></tr>`).join('')}</tbody></table></div>
    ${shown.length < list.length ? `<p class="center"><button type="button" class="more" id="vol-all">Show all ${fmt(list.length)}</button></p>` : ''}`;
  $('#vol-country', host).addEventListener('change', e => volumes(e.target.value));
  $('#vol-all', host)?.addEventListener('click', () => volumes(country, true));
}

/* ---------- method ---------- */
function methodPage() {
  view.replaceChildren($('#tpl-method').content.cloneNode(true));
  const members = state.registry.watches.filter(w => !w.hosted), hosted = state.registry.watches.filter(w => w.hosted && w.kind !== 'literature');
  const lit = state.registry.watches.find(w => w.kind === 'literature');
  $('#member-links', view).innerHTML = 'Member watches: ' + members.map(w => `<a href="${esc(w.siteUrl)}">${esc(w.name)}</a> (<a href="${esc(w.repositoryUrl)}">repository</a>)`).join(' · ') +
    '<br>Hosted here: ' + hosted.map(w => `${esc(w.name)} (<a href="${esc(planUrl(w))}">collection plan</a>, <a href="${REPO}/blob/main/${esc(w.archivePath)}">data</a>)`).join(' · ') +
    (lit ? ` · ${esc(lit.name)} (<a href="${REPO}/blob/main/${esc(lit.archivePath)}">data</a>, <a href="${REPO}/tree/main/tools/literature">tools</a>)` : '') +
    '<br>Open data: <a href="data/archive.json">archive.json</a> holds every record shown here.';
}

/* ---------- record dialog ---------- */
const recordItem = r => `<li><button type="button" class="link" data-gid="${esc(r.gid)}">${esc(clip(r.titleEn || r.title, 110))}</button><span>${esc(state.watchById[r.watch]?.name || r.watch)} · ${esc(r.category)} · ${esc(dateLabel(r))}</span></li>`;

// Other records on the same named river, the other evidence layer first.
function related(r) {
  if (!r.rivers.length) return [];
  const rivers = new Set(r.rivers);
  return state.records.filter(o => o !== r && !(r.alsoIn || []).includes(o.gid) && o.rivers.some(x => rivers.has(x)))
    .sort((a, b) => (b.layer !== r.layer) - (a.layer !== r.layer) || (b.date || '').localeCompare(a.date || '')).slice(0, 6);
}
const recordUrl = gid => `${location.origin}${location.pathname}${href('/archive', {record: gid})}`;

// Keeps one value of the current page's address in step without reloading the page.
function setParam(key, value) {
  const {page, anchor, params} = route();
  if ((params[key] || '') === (value || '')) return;
  history.replaceState(null, '', href('/' + [page, anchor].filter(Boolean).join('/'), {...params, [key]: value}));
}

function detail(gid) {
  const r = state.byGid.get(gid);
  if (!r) return;
  const w = state.watchById[r.watch];
  const url = safeUrl(r.url);
  const coding = r.frameworkSource === 'derived' ? 'indexed by rule' : r.frameworkSource === 'review table' ? 'coded in the review table' : r.frameworkSource;
  const rows = [
    ['Collected by', w?.hosted ? `Global Sand Watch (${esc(w.name)}) · record ${esc(r.sourceId)}` : w?.siteUrl ? `<a href="${esc(w.siteUrl)}">${esc(w.name)}</a> · record ${esc(r.sourceId)}` : esc(r.watch)],
    ['Listed in', esc((r.evidenceBase || []).join('; '))],
    ['Counties / districts', esc((r.counties || []).join(', '))],
    [r.category === 'Research' ? 'Journal / publisher' : 'Publisher', esc([r.publisher, r.authors].filter(Boolean).join(' — '))],
    ['Date', `${esc(dateLabel(r))}${r.dateKind ? ` (${esc(r.dateKind)})` : ''}`],
    ['Date evidence', esc(r.dateEvidence)],
    ['Basin', r.basins.map(b => `<a href="${href('/map', {basin: b})}">${esc(state.basinById[b]?.name || b)}</a>`).join(', ')],
    ['Countries', esc(r.countries.join(', '))],
    ['Location', esc(r.location)],
    ['Site type', esc(r.siteType || '')],
    ['Rivers', esc(r.rivers.join(', '))],
    ['Materials', esc(r.materials.join(', '))],
    ['Reported extraction', esc(r.reported?.amount || '')],
    ['Estimation method', esc(r.reported?.method || '')],
    ['Mined area', esc(r.reported?.area || '')],
    ['Other pressures noted', esc(r.compoundDrivers || '')],
    ['Language', esc(r.language)],
    ['Stage', r.stages?.length ? `${esc(r.stages.join(', '))} <span class="how">(${esc(coding)})</span>` : ''],
    ['Impact domain', r.domains?.length ? `${esc(r.domains.join(', '))} <span class="how">(${esc(coding)})</span>` : ''],
    ['UNEP recommendations', r.unep?.length ? `${r.unep.map(n => `${n}. ${esc(UNEP[n - 1].label)}`).join('; ')} <span class="how">(indexed by rule)</span>` : ''],
    ['Themes (derived)', esc(r.themes.join(', '))],
    [r.layer === RESEARCH ? 'Topics' : 'Member topics', esc(r.topics.join(', '))],
    ['Review', esc([r.review, r.reviewDetail].filter(Boolean).join(' — '))],
    ['DOI', r.doi ? `<a href="https://doi.org/${esc(encodeURI(r.doi))}">${esc(r.doi)}</a>` : '']
  ].filter(([, v]) => v);
  const also = (r.alsoIn || []).map(g => state.byGid.get(g)).filter(Boolean);
  const more = related(r);
  $('#d-body').innerHTML = `<p class="d-meta"><i class="dot" style="--c:${colorOf(r)}"></i>${esc(r.category)} · ${esc(r.gid)}</p>
    <h2 id="d-title">${esc(r.titleEn || r.title)}</h2>
    ${r.titleEn && r.titleEn !== r.title ? `<p class="orig">${esc(r.title)}</p>` : ''}
    <p class="summary">${esc(r.summary)}</p>
    ${r.hasLocalSummary ? `<p class="hint">A ${esc(r.language === 'English' ? 'Bangla' : r.language)} summary is available on the member watch.</p>` : ''}
    ${r.limitations ? `<div class="limits"><strong>Limitations</strong><p>${esc(r.limitations)}</p></div>` : ''}
    <p class="d-actions">${url ? `<a class="btn-glow" href="${esc(url)}" rel="noopener noreferrer" target="_blank">Read the original source ↗</a>` : '<span class="hint">No original link recorded.</span>'}
      <button type="button" class="btn-line" id="copy-link">Copy link to this record</button></p>
    <dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    ${also.length ? `<div class="rel"><strong>Also filed by another collection</strong><ul>${also.map(recordItem).join('')}</ul></div>` : ''}
    ${more.length ? `<div class="rel"><strong>More on ${esc(r.rivers.slice(0, 2).join(' and '))}</strong><ul>${more.map(recordItem).join('')}</ul>
      <a class="text-link" href="${href('/archive', {river: r.rivers[0]})}">All records on ${esc(r.rivers[0])} →</a></div>` : ''}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.dataset.gid = gid;
  setParam('record', gid);
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------- pages and addresses ---------- */
const PAGES = {'': [home, ''], map: [mapPage, 'Map'], archive: [archivePage, 'Archive'], insights: [insightsPage, 'Insights'], method: [methodPage, 'Method and limits']};
// Addresses of the earlier one-page site: its section anchors, and filters or a record in the query string.
const OLD_ANCHORS = {top: '/', map: '/map', basins: '/map/basins', lenses: '/insights', compare: '/insights/compare', archive: '/archive', method: '/method'};
function upgradeAddress() {
  const q = new URLSearchParams(location.search);
  if ([...q.keys()].some(k => FILTER_KEYS.includes(k) || k === 'record' || k === 'sort')) {
    history.replaceState(null, '', `${location.pathname}#/archive?${q}`);
  } else if (OLD_ANCHORS[location.hash.slice(1)]) {
    history.replaceState(null, '', `${location.pathname}${location.search}#${OLD_ANCHORS[location.hash.slice(1)]}`);
  }
}

let cleanup = () => {}, first = true;
function render() {
  upgradeAddress();
  const {page, anchor, params} = route();
  const [show, title] = PAGES[page] || PAGES[''];
  cleanup();
  if (dialog.open) dialog.close();
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.title = title ? `${title} · Global Sand Watch` : 'Global Sand Watch';
  const stop = show(params);
  const unreveal = reveal(view);
  cleanup = () => { stop?.(); unreveal?.(); };
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
  const target = anchor && document.getElementById(anchor);
  if (target) { target.classList.add('in'); target.scrollIntoView(); } else window.scrollTo(0, 0);
  if (!first) view.focus({preventScroll: true});
  first = false;
  if (params.record) detail(params.record);
}

function bind() {
  document.addEventListener('click', e => {
    const rec = e.target.closest('#view [data-gid], #detail [data-gid]');
    if (rec) detail(rec.dataset.gid);
  });
  dialog.addEventListener('click', async e => {
    if (e.target === dialog) return dialog.close();
    if (e.target.id === 'copy-link') {
      const link = recordUrl(dialog.dataset.gid);
      try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast(link); }
    }
  });
  // Closing a record takes it out of the address again.
  dialog.addEventListener('close', () => { if (!dialog.open) setParam('record', ''); });
  addEventListener('hashchange', render);
  const top = $('.top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 24), {passive: true});
}

try {
  await load();
  bind();
  render();
} catch (error) {
  console.error(error);
  view.innerHTML = '<div class="load-error wrap" role="alert"><strong>The archive could not be loaded.</strong> Reload the page; if it persists, check <code>data/archive.json</code>.</div>';
}
