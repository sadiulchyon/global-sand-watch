import {FILTER_KEYS, CSV_COLUMNS, UNEP, UNEP_REPORT, IMPACT_NAMES, WORLD_REGIONS, worldRegion, csv, dateLabel, facetCounts, filterRecords, riverKey, ris, safeUrl, sortRecords} from './core.js';
import {countryMap, SHADES, VIEWS, VIEW_NAMES} from './map.js';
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
  Object.assign(state, {registry, archive, records: archive.records, benefits: archive.benefits?.categories || []});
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
  const stale = state.archive.watches.filter(w => w.stale).map(w => state.watchById[w.id]?.name).filter(Boolean);
  const updated = dateLabel({date: state.archive.updated});
  const ways = [
    ['/archive', 'Archive', `Explore ${fmt(r.length)} records on the map, search and sort them, and export them as CSV or references.`],
    ['/insights', 'Insights', 'What the evidence shows, read through two published frameworks.'],
    ['/policies', 'Policies', 'Laws, rules, guidelines, court judgments and audits on sand extraction, collected country by country from primary sources.']
  ];
  view.innerHTML = `
    <section class="hero">
      <div class="hero-in wrap">
        <p class="kicker"><span class="live-dot"></span>Live archive · updated ${esc(updated)}</p>
        <h1>Follow the sand.<span>Find the evidence.</span></h1>
        <p class="lede">A public archive of press reports, official records and research on sand and gravel mining, searchable by river basin and country. Every record links to its source.</p>
        <form class="search" role="search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
          <input name="q" type="search" placeholder="Search a river, place, publisher or topic" aria-label="Search the archive"><button>Search</button></form>
        <p class="try">Try ${suggestions(3).map(v => `<a href="${href('/archive', {q: v})}">${esc(v)}</a>`).join('')}</p>
      </div>
    </section>
    <section class="field" aria-label="Photos and videos from the field" hidden>
      <div class="wrap field-head"><h2 class="h-sub">From the field</h2>
        <div class="field-nav"><button type="button" class="fbtn" data-dir="-1" aria-label="Previous">←</button><button type="button" class="fbtn" data-dir="1" aria-label="Next">→</button></div></div>
      <ul class="field-track" tabindex="0"></ul>
    </section>
    <div class="hero-foot wrap">
      <dl class="ticker">${figures.map(([n, t]) => `<div><dt>${t}</dt><dd data-count="${n}">${fmt(n)}</dd></div>`).join('')}</dl>
      ${stale.length ? `<p class="synced">${esc(stale.join(', '))} could not be read at the last build; earlier records are shown.</p>` : ''}
    </div>
    <nav class="ways wrap" aria-label="Ways into the evidence">
      <ul class="ways-list">${ways.map(([path, name, text]) => `<li data-reveal><a href="#${path}"><span class="w-name">${name}<span class="w-go" aria-hidden="true">→</span></span><span class="w-text">${esc(text)}</span></a></li>`).join('')}</ul>
    </nav>
    <section class="latest wrap">
      <div class="sec-head" data-reveal><h2 class="h-sub">Latest from the rivers</h2><a class="text-link" href="#/archive">All records →</a></div>
      <ol class="latest-list" data-reveal>${latest(4).map(x => `<li><button type="button" data-gid="${esc(x.gid)}">
        <time datetime="${esc(x.date)}">${esc(dateLabel(x))}</time><span class="t">${esc(x.titleEn || x.title)}</span><span class="where">${esc(place(x))}</span></button></li>`).join('')}</ol>
    </section>`;
  countUp(view.querySelectorAll('.ticker [data-count]'), 900);
  $('.hero form', view).addEventListener('submit', e => { e.preventDefault(); location.hash = href('/archive', {q: e.target.q.value.trim()}); });
  fieldStrip($('.field', view));
}

// A sideways strip of openly licensed photos and videos from the field (public/media.json), each with its credit.
async function fieldStrip(section) {
  let items = [];
  try { items = await (await fetch('media.json', {cache: 'no-cache'})).json(); } catch { return; }
  if (!Array.isArray(items) || !items.length || !section.isConnected) return;
  const track = $('.field-track', section);
  track.innerHTML = items.map(m => {
    const media = m.type === 'video'
      ? `<video controls preload="none" playsinline${m.poster ? ` poster="${esc(m.poster)}"` : ''} src="${esc(m.src)}" aria-label="${esc(m.caption)}"></video>`
      : `<img src="${esc(m.src)}" alt="${esc(m.caption)}" loading="lazy" decoding="async"${m.width ? ` width="${+m.width}" height="${+m.height}"` : ''}>`;
    const credit = [m.credit ? `${m.type === 'video' ? 'Video' : 'Photo'}: ${esc(m.credit)}` : '', m.license ? (m.licenseUrl ? `<a href="${esc(m.licenseUrl)}" rel="noopener noreferrer license" target="_blank">${esc(m.license)}</a>` : esc(m.license)) : '',
      m.pageUrl ? `<a href="${esc(m.pageUrl)}" rel="noopener noreferrer" target="_blank">source</a>` : ''].filter(Boolean).join(' · ');
    return `<li class="fcard"><figure>${media}<figcaption><span class="fc-place">${esc([m.place, m.date?.slice(0, 4)].filter(Boolean).join(' · '))}</span><span class="fc-cap">${esc(m.caption)}</span><span class="fc-credit">${credit}</span></figcaption></figure></li>`;
  }).join('');
  section.hidden = false;
  section.addEventListener('click', e => {
    const b = e.target.closest('.fbtn');
    if (b) track.scrollBy({left: +b.dataset.dir * Math.max(track.clientWidth * .8, 280), behavior: REDUCED ? 'auto' : 'smooth'});
  });
}

/* ---------- basins ---------- */
function themeShares(records) {
  const counts = new Map();
  for (const r of records) for (const t of r.themes) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}
const planLabel = w => w.collectionPlan ? 'collection plan' : 'data';

function basinCard(b, recs, studies, hidden) {
  const live = recs.length > 0;
  const top = themeShares(recs).slice(0, 3).map(([t]) => `<li>${esc(t)}</li>`).join('');
  const years = recs.map(r => r.date?.slice(0, 4)).filter(Boolean).sort();
  const missing = b.countries.filter(c => !b.covered.includes(c));
  return `<article class="basin${live ? '' : ' planned'}"${hidden ? ' hidden' : ''}>
    <header><span class="chip">${live ? 'Live' : 'In preparation'}</span><span class="region">${esc(b.region)}</span></header>
    <h4>${esc(b.name)}</h4>
    ${live ? `<p class="big"><strong>${fmt(recs.length)}</strong> records <span>${years.length ? `${years[0]}–${years.at(-1)}` : ''}</span></p>` : '<p class="big muted">No records collected yet</p>'}
    <p class="cover">${b.countries.map(c => `<span class="${b.covered.includes(c) ? 'on' : 'off'}">${esc(c)}</span>`).join(' ')}</p>
    ${top ? `<ul class="themes">${top}</ul>` : ''}
    <p class="note">${esc(b.note)}${missing.length && live ? ` Not yet covered: ${esc(missing.join(', '))}.` : ''}</p>
    ${studies ? `<p class="studies"><a href="${href('/archive', {basin: b.id, layer: RESEARCH})}">${fmt(studies)} research ${studies === 1 ? 'study' : 'studies'} on this basin →</a></p>` : ''}
    ${live ? `<footer><a class="open" href="${href('/archive', {basin: b.id})}">Open records →</a></footer>` : ''}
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
    <div class="sec-head" data-reveal><div><p class="eyebrow">Basins</p><h2>Basins and countries</h2>
      <p class="sec-note">Every country and basin is collected and published here by Global Sand Watch, starting from the countries that the research literature and UNEP's reports point to. Basins are grouped by world region, busiest first.</p></div></div>
    <div id="basin-grid">${regions}</div>
    <div class="sec-head sub" data-reveal><div><h3 class="h-sub">Research coverage beyond the watches</h3>
      <p class="sec-note">Basins and countries where the research literature documents river sand and gravel mining. Most have no watch following the press and official record yet. Numbers count studies.</p></div></div>
    <div class="lit-regions" id="lit-regions" data-reveal>${litHtml}</div>
  </section>`;
}

const SHORT_VIEW = {asia: 'S & SE Asia'};   // phone labels
// A zoomed map view also filters the records: those filed under a basin whose registry region the view covers.
const VIEW_REGIONS = {asia: ['South Asia', 'Southeast Asia'], africa: ['East Africa'], europe: ['Europe']};
const REGION_VIEW = {'South Asia': 'asia', 'Southeast Asia': 'asia', Europe: 'europe'};   // world regions the map can zoom to
function inView(records, mview) {
  const regions = VIEW_REGIONS[mview];
  if (!regions) return records;
  return records.filter(r => r.basins.some(id => regions.includes(state.basinById[id]?.region)));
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
  impact: {label: 'Reported impact', all: 'Any reported impact', values: r => r.impacts || [], order: IMPACT_NAMES},
  benefit: {label: 'Reported benefit', all: 'Any reported benefit', values: r => r.benefits || []},
  unep: {label: 'UNEP 2026 front', all: 'Any front', values: r => (r.unep || []).map(String), order: UNEP.map(u => String(u.n)), name: v => `${v}. ${UNEP[v - 1]?.label || ''}`},
  list: {label: 'Research source list', all: 'Any source list', values: r => r.lists || []},
  language: {label: 'Language', all: 'All languages', values: r => [r.language]},
  river: {label: 'River', all: 'All rivers', values: r => r.rivers, limit: 150},
  review: {label: 'Review', all: 'Any review status', values: r => [r.review]}
};
const MAIN = ['basin', 'country', 'region', 'category'], EXTRA = ['watch', 'theme', 'stage', 'domain', 'impact', 'benefit', 'unep', 'list', 'language', 'river', 'review', 'from', 'to'];
const LAYERS = [['', 'All'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];
let current = [];   // the records in view, for export

function archivePage(params) {
  const f = Object.fromEntries(FILTER_KEYS.map(k => [k, params[k] || '']));
  let sort = ['oldest', 'title', 'river'].includes(params.sort) ? params.sort : 'newest', shown = PAGE;
  let mview = VIEWS[params.view] ? params.view : 'world', showPlaces = params.places !== 'off', showNoPlace = params.noplace !== 'off', showBasins = params.basins !== 'off', mbox = null;   // mbox: a frame zoomed to by selecting stacked basins
  const open = EXTRA.some(k => f[k]);
  const years = [...new Set(state.records.map(r => r.date?.slice(0, 4)).filter(Boolean))].sort();
  view.innerHTML = `<section class="archive wrap">
    <header class="page-head"><p class="eyebrow">Archive</p><h1>Explore the evidence</h1></header>
    <figure class="map-frame"><div class="the-map"></div><div class="tip" hidden></div>
      <div class="zoomer" role="group" aria-label="Zoom the map"><button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button><button type="button" data-zoom="reset" aria-label="Reset the map view" title="Reset the map view" hidden>⟲</button></div></figure>
    <div class="map-controls below">
        <div class="seg" role="group" aria-label="Evidence">${LAYERS.map(([v, t]) => `<button type="button" data-layer="${esc(v)}">${t === 'All' ? 'All evidence' : t}</button>`).join('')}</div>
        <div class="seg" role="group" aria-label="Map view">${VIEW_NAMES.map(([v, t]) => `<button type="button" data-view="${v}"${SHORT_VIEW[v] ? ` aria-label="${esc(t)}"><span class="wide">${esc(t)}</span><span class="narrow">${esc(SHORT_VIEW[v])}</span>` : `>${esc(t)}`}</button>`).join('')}</div>
      </div>
    <p class="swipe" hidden>Swipe the map sideways to see the rest of the world.</p>
    <div class="map-key" role="group" aria-label="Map key: what each marker shows. Select one to show or hide it.">
      <button type="button" class="key" data-key="places" aria-pressed="true"><svg viewBox="0 0 28 28" aria-hidden="true"><circle class="k-site" cx="9" cy="17" r="3"/><circle class="k-site" cx="17" cy="10" r="5"/><circle class="k-site" cx="21" cy="20" r="2"/></svg>
        <span><b>Named places</b><em data-count="places"></em><small>A dot on each village, town or district that records name. It marks the named unit, not the exact pit; a larger dot holds more records.</small></span></button>
      <button type="button" class="key" data-key="noplace" aria-pressed="true"><svg viewBox="0 0 28 28" aria-hidden="true"><circle class="k-ring" cx="14" cy="14" r="9"/></svg>
        <span><b>No place named</b><em data-count="noplace"></em><small>One dashed ring per country for its records that give only the country or a river. Three sizes: 1–9, 10–99, 100 or more; zoomed in, the count is written inside.</small></span></button>
      <button type="button" class="key" data-key="basins" aria-pressed="true"><svg viewBox="0 0 28 28" aria-hidden="true"><path class="k-pin" d="M14,5L23,14L14,23L5,14Z"/></svg>
        <span><b>River basins</b><em data-count="basins"></em><small>A diamond near the middle of each basin. Selecting it lists every record filed under that basin, with or without a place. Stacked diamonds are basins close together: select to zoom in.</small></span></button>
    </div>
    <p class="legend"></p>
    <p class="map-note">Select a country, a marker or a region view to filter the records below; select it again to clear. To zoom, use the + and − buttons, pinch, hold Ctrl or ⌘ while scrolling, or double-click; drag to move the map. Zooming changes what the map shows, not the records listed. The same record can appear in all three counts: once in its country's shading, once at its place or in its country's ring, and once under its basin. On the whole world only rings of 10 records or more are drawn, and a ring that would cover a larger one is left out until you zoom in<span class="ring-note"></span>. Places are matched by name to geoBoundaries (CC BY 4.0) and Natural Earth places; where the location field is vague, the place was read from the record's own title and summary. In a selected country, dashed brown lines are rivers that records name without any place along them. Boundaries: Natural Earth 1:110m; rivers: Natural Earth 1:50m (both public domain). Shading counts sources, not mining events.</p>
    <form class="filters" id="filters" role="search">
      <p class="arch-count" id="result-count" aria-live="polite"></p>
      <div class="search arch-search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input name="q" type="search" placeholder="Rivers, places, publishers, topics" aria-label="Search the archive" value="${esc(f.q)}">
        <label class="sort-in"><span class="sr">Sort</span><select id="sort" aria-label="Sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="river">River A–Z</option></select></label>
        <button type="submit">Search</button></div>
      <div class="arch-bar">
        ${MAIN.map(k => `<label class="pick"><span class="sr">${FACETS[k].label}</span><select name="${k}"></select></label>`).join('')}
        <button type="button" class="toggle" aria-expanded="${open}" aria-controls="more-filters">More filters <b></b></button>
        <button type="reset" class="clear">Clear all</button>
      </div>
      <div class="more-filters" id="more-filters"${open ? '' : ' hidden'}>
        ${EXTRA.map(k => `<label${k === 'from' || k === 'to' ? ' class="yr-pick"' : ''}><span>${FACETS[k]?.label || (k === 'from' ? 'From year' : 'To year')}</span><select name="${k}"></select></label>`).join('')}
      </div>
    </form>
    <div class="arch-tools">
      <span class="grow"></span>
      <button type="button" class="btn-line" id="export" aria-label="Download CSV"><span class="wide">Download </span>CSV</button>
      <button type="button" class="btn-line" id="export-ris" title="Reference-manager file (RIS) of the records in view" aria-label="References (RIS)"><span class="wide">References (</span>RIS<span class="wide">)</span></button>
    </div>
    <ol class="results" id="results"></ol>
    <p class="center"><button type="button" class="more" id="more" hidden>Show more</button></p>
  </section>
  ${basinsHtml()}`;
  const form = $('#filters', view);
  $('#sort', view).value = sort;

  const drawFilters = () => {
    for (const [key, cfg] of Object.entries(FACETS)) {
      let opts = facetCounts(inView(state.records, mview), f, key, cfg.values);
      if (cfg.limit) opts = opts.slice(0, cfg.limit);
      if (cfg.order) opts.sort((a, b) => cfg.order.indexOf(a[0]) - cfg.order.indexOf(b[0]));
      if (f[key] && !opts.some(([v]) => v === f[key])) opts.unshift([f[key], 0]);
      const sel = form.elements[key];
      sel.innerHTML = `<option value="">${cfg.all}</option>` + opts.map(([v, n]) => `<option value="${esc(v)}">${esc(cfg.name ? cfg.name(v) : v)} (${fmt(n)})</option>`).join('');
      sel.value = f[key];
      // A zoomed map view also shows in the region menu, as its own entry, unless a single region is chosen.
      if (key === 'region' && VIEW_REGIONS[mview] && !f.region) {
        sel.insertAdjacentHTML('afterbegin', `<option value="view:${mview}">${esc(VIEW_NAMES.find(([v]) => v === mview)[1])} (${fmt(current.length)})</option>`);
        sel.value = `view:${mview}`;
      }
      sel.closest('label').classList.toggle('on', Boolean(f[key]) || sel.value.startsWith('view:'));
    }
    for (const key of ['from', 'to']) {
      const sel = form.elements[key];
      sel.innerHTML = '<option value="">Any</option>' + years.map(y => `<option>${y}</option>`).join('');
      sel.value = f[key];
      sel.closest('label').classList.toggle('on', Boolean(f[key]));
    }
    view.querySelectorAll('.archive [data-layer]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layer === f.layer)));
    view.querySelectorAll('.archive [data-view]').forEach(b => b.setAttribute('aria-pressed', String(!mbox && b.dataset.view === mview)));
    const extra = EXTRA.filter(k => f[k]).length;
    $('.toggle b', view).textContent = extra ? `(${extra})` : '';
  };
  const drawResults = (from = 0) => {
    const list = current;
    const active = FILTER_KEYS.filter(k => f[k]).length, where = VIEW_REGIONS[mview] ? ` in ${VIEW_NAMES.find(([v]) => v === mview)[1]}` : '';
    $('#result-count', view).textContent = `${fmt(list.length)} of ${fmt(state.records.length)} records${where}${active ? ' match the filters' : ''}.`;
    $('#results', view).innerHTML = list.slice(0, shown).map((r, i) => {
      const w = state.watchById[r.watch];
      const rk = sort === 'river' ? riverKey(r) : '', rv = rk ? [rk, ...r.rivers.filter(v => v !== rk)] : r.rivers;
      const where = [r.publisher, rv.slice(0, 3).join(', '), (r.counties || []).join(', '), r.countries.join(', ')].filter(Boolean).join(' · ');
      return `<li class="rec${i >= from ? ' new' : ''}" style="--i:${Math.min(12, Math.max(0, i - from))}"><button type="button" data-gid="${esc(r.gid)}">
        <span class="rec-meta"><i class="dot" style="--c:${colorOf(r)}"></i>${esc(w?.name || r.watch)} · ${esc(r.category)} · ${esc(dateLabel(r))}</span>
        <span class="rec-title">${esc(r.titleEn || r.title)}</span>
        ${r.titleEn && r.titleEn !== r.title ? `<span class="orig">${esc(r.title)}</span>` : ''}
        <span class="rec-place">${esc(where)}</span>
        ${r.layer === RESEARCH && r.stages?.length ? `<span class="tags">${r.stages.map(t => `<i>${esc(t)}</i>`).join('')}${(r.domains || []).map(t => `<i class="dom">${esc(t)}</i>`).join('')}</span>` : ''}
        <span class="rec-sum">${esc(clip(r.summary, 240))}</span>
        ${r.review !== 'Accepted' ? `<span class="flag">${esc(r.review)}</span>` : ''}
      </button></li>`;
    }).join('') || '<li class="empty">No records match. Try clearing a filter.</li>';
    $('#more', view).hidden = list.length <= shown;
    $('#more', view).textContent = `Show more (${fmt(list.length - shown)} remaining)`;
    $('#export', view).disabled = $('#export-ris', view).disabled = !list.length;
  };
  // The map shades what the other filters leave; a country or basin filter shows as the selection.
  let intro = true, theMap = null;
  const drawMap = () => {
    const sel = f.site === 'none' && f.country ? {kind: 'noplace', id: f.country} : f.site ? {kind: 'site', id: f.site} : f.river && showPlaces && f.country ? {kind: 'river', id: f.river} : f.basin ? {kind: 'basin', id: f.basin} : f.country ? {kind: 'country', id: f.country} : null;
    const map = theMap = countryMap($('.the-map', view), {records: filterRecords(state.records, {...f, basin: '', country: '', layer: '', site: ''}), basins: state.registry.basins},
      {layer: f.layer, view: mview, intro, tip: $('.map-frame .tip', view), selected: sel, filtered: FILTER_KEYS.some(k => f[k] && !['basin', 'country', 'layer', 'site'].includes(k)), places: showPlaces, country: f.country, showBasins, showNoPlace, box: mbox, onFrame: b => { if (!b && mview !== 'world') { mbox = null; mview = 'world'; update(); return; } mbox = b; drawMap(); },
        onPick: s => { if (s?.kind === 'stack') { mbox = s.box; update(); return; } if (s?.kind === 'noplace') { f.country = s.id; f.site = 'none'; f.basin = ''; f.river = ''; mbox = null; update(); return; } if (s?.kind === 'country') mbox = null; if (s?.kind === 'site') { f.site = s.id; update(); return; } if (s?.kind === 'river') { f.river = s.id; update(); return; } if (!s && f.river && showPlaces && f.country) { f.river = ''; update(); return; } if (!s && f.site) { f.site = ''; update(); return; } f.site = ''; f.basin = s?.kind === 'basin' ? s.id : ''; f.country = s?.kind === 'country' ? s.id : ''; update(); }});
    intro = false;
    $('.zoomer [data-zoom="reset"]', view).hidden = !mbox;
    view.querySelectorAll('.archive [data-view]').forEach(b => b.setAttribute('aria-pressed', String(!mbox && b.dataset.view === mview)));
    $('.swipe', view).hidden = mview !== 'world' || Boolean(mbox);   /* shown on phones only, where the world map scrolls sideways */
    $('.legend', view).innerHTML = map.steps.map((s, i) => `<span><i style="background:${SHADES[i]}"></i>${fmt(s)}${i === map.steps.length - 1 ? '+' : s === map.steps[i + 1] - 1 ? '' : '–' + fmt(map.steps[i + 1] - 1)}</span>`).join('') +
      '<span class="l-what">records naming the country</span>' + (showBasins && f.layer !== WATCHED ? '<span><i class="dia lit"></i>basin with research only</span>' : '') + (showPlaces && f.country ? '<span><i class="rline"></i>river named, no place</span>' : '');
    const st = map.stats, on = {places: showPlaces, noplace: showNoPlace, basins: showBasins};
    const counts = {places: `${fmt(st.placed)} records at ${fmt(st.places)} places`, noplace: `${fmt(st.noPlace)} records`, basins: `${fmt(st.basins)} basins with records`};
    view.querySelectorAll('.map-key .key').forEach(b => { b.setAttribute('aria-pressed', String(on[b.dataset.key])); $('em', b).textContent = counts[b.dataset.key]; });
    $('.ring-note', view).textContent = st.hiddenRings ? ` (${fmt(st.hiddenRings)} in this view)` : '';
  };
  const update = () => {
    shown = PAGE;
    current = sortRecords(filterRecords(inView(state.records, mview), f), sort);
    drawMap();
    drawFilters();
    drawResults();
    history.replaceState(null, '', href('/archive', {...f, sort: sort === 'newest' ? '' : sort, view: mview === 'world' ? '' : mview, places: showPlaces ? '' : 'off', noplace: showNoPlace ? '' : 'off', basins: showBasins ? '' : 'off'}));
  };

  let timer;
  form.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'sort') return;
    if (!el.name || !(el.name in f)) return;
    clearTimeout(timer);
    if (el.name === 'region') {   // keep the map view and the region menu in step
      if (el.value.startsWith('view:')) return;
      f.region = el.value;
      mview = REGION_VIEW[el.value] || (el.value ? 'world' : (VIEW_REGIONS[mview] ? 'world' : mview));
      update();
      return;
    }
    timer = setTimeout(() => { f[el.name] = el.value.trim(); update(); }, el.name === 'q' ? 220 : 0);
  });
  form.addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); f.q = form.elements.q.value.trim(); update(); });
  form.addEventListener('reset', e => { e.preventDefault(); for (const k of FILTER_KEYS) f[k] = ''; form.elements.q.value = ''; mview = 'world'; mbox = null; update(); });
  $('.zoomer', view).addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]')?.dataset.zoom;
    if (z === 'reset') { mbox = null; drawMap(); } else if (z) theMap?.zoom(z === 'in' ? .5 : 2);
  });
  $('.map-key', view).addEventListener('click', e => {
    const k = e.target.closest('.key')?.dataset.key;
    if (k === 'places') { showPlaces = !showPlaces; if (!showPlaces && f.site !== 'none') f.site = ''; }
    else if (k === 'noplace') { showNoPlace = !showNoPlace; if (!showNoPlace && f.site === 'none') f.site = ''; }
    else if (k === 'basins') { showBasins = !showBasins; if (!showBasins) mbox = null; }
    else return;
    update();
  });
  $('.map-controls', view).addEventListener('click', e => {
    const l = e.target.closest('[data-layer]'), v = e.target.closest('[data-view]');
    if (l) { f.layer = l.dataset.layer; update(); }
    if (v) {
      mview = v.dataset.view; mbox = null;
      f.region = '';   // the view stands in for the region menu
      const regions = VIEW_REGIONS[mview];   // drop a basin or country selection the new view leaves out
      if (regions && f.basin && !regions.includes(state.basinById[f.basin]?.region)) f.basin = '';
      if (regions && f.country && !inView(state.records, mview).some(r => r.countries.includes(f.country))) f.country = '';
      update();
    }
  });
  $('#basins', view).addEventListener('click', e => {
    const more = e.target.closest('[data-more-basins]');
    if (more) { more.closest('.basin-region').querySelectorAll('.basin[hidden]').forEach(el => { el.hidden = false; }); more.parentElement.remove(); }
  });
  form.addEventListener('click', e => {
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
const SECTIONS = [['framework', 'Drivers to management'], ['impacts', 'Reported impacts'], ['benefits', 'Reported benefits'], ['enforcement', 'Enforcement and conflict'], ['rivers', 'River hotspots'], ['unep', 'UNEP fronts for action'], ['volumes', 'Extraction volumes'], ['gaps', 'Not yet watched'], ['compare', 'Themes by region'], ['timeline', 'Records by year']];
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

  const unep = `<div class="unep-grid">${UNEP.map(u => {
    const list = state.records.filter(r => (r.unep || []).includes(u.n));
    const studies = list.filter(r => r.layer === RESEARCH).length;
    return `<a class="unep-card" href="${href('/archive', {unep: u.n})}"><span class="num">${u.n}</span><span class="lab">${esc(u.label)}</span><q class="quote">${esc(u.quote)}</q><span class="cnt">${fmt(list.length - studies)} watch records · ${fmt(studies)} studies</span></a>`;
  }).join('')}</div>`;

  // Reported impacts: share of each group's records naming each kind of damage.
  const impactCell = (g, v) => {
    const n = g.records.filter(r => (r.impacts || []).includes(v)).length, p = g.records.length ? n / g.records.length : 0;
    const tip = `${g.name}: ${fmt(n)} of ${fmt(g.records.length)} records mention ${v.toLowerCase()}`;
    return `<td>${n ? `<a href="${href('/archive', {...g.filter, impact: v})}" style="--p:${Math.min(1, p * 2.5).toFixed(3)}"${p > .17 ? ' class="hi"' : ''} title="${esc(tip)}" aria-label="${esc(tip)}">${(p * 100).toFixed(0)}%</a>` : '<span title="No records">0%</span>'}</td>`;
  };
  const impactsHtml = `<div class="table-wrap"><table class="matrix plain">
    <thead><tr><th scope="col">Records from</th>${IMPACT_NAMES.map(v => `<th scope="col">${esc(v)}</th>`).join('')}</tr></thead>
    <tbody>${groups.map(g => `<tr><th scope="row"><i class="dot" style="--c:${g.color}"></i>${esc(g.name)} <span>${fmt(g.records.length)}</span></th>${IMPACT_NAMES.map(v => impactCell(g, v)).join('')}</tr>`).join('')}</tbody></table></div>`;

  // Reported benefits: a reviewed list, shown by kind of source.
  const withBenefit = state.records.filter(r => r.benefits?.length);
  const KINDS = [['news', 'news', r => r.category === 'News', {category: 'News'}], ['official', 'government', r => r.category === 'Official', {category: 'Official'}], ['research', 'research', r => r.layer === RESEARCH, {layer: RESEARCH}]];
  const benefitsHtml = `<div class="ben-grid">${state.benefits.map(b => {
    const list = withBenefit.filter(r => r.benefits.includes(b.name));
    const parts = KINDS.map(([, label, test, f]) => { const n = list.filter(test).length; return n ? `<a href="${href('/archive', {benefit: b.name, ...f})}">${fmt(n)} ${label}</a>` : ''; }).filter(Boolean);
    const other = list.filter(r => r.layer === WATCHED && !['News', 'Official'].includes(r.category)).length;
    if (other) parts.push(`${fmt(other)} other`);
    return `<article class="ben-card"><h3><a href="${href('/archive', {benefit: b.name})}">${esc(b.name)}</a> <span>${fmt(list.length)}</span></h3><p>${esc(b.description)}</p><p class="cnt">${parts.join(' · ')}</p></article>`;
  }).join('')}</div>`;

  // Enforcement and conflict over time: share of each year's watch records carrying a theme. Shares, not counts,
  // so that years with more collected records do not look busier for that reason alone.
  const watchRecs = state.records.filter(r => r.layer === WATCHED && r.date);
  const byYear = new Map();
  for (const r of watchRecs) { const y = r.date.slice(0, 4); if (y >= '2010') (byYear.get(y) || byYear.set(y, []).get(y)).push(r); }
  const eYears = [...byYear.keys()].filter(y => byYear.get(y).length >= 25).sort();
  const E_THEMES = [['Illegal extraction', '#e76624'], ['Enforcement & penalties', '#338ced'], ['Livelihoods & community conflict', '#d28e05'], ['Violence & intimidation', '#d1495b']];
  const enforcement = `<div class="trend-grid">${E_THEMES.map(([t, c]) => {
    const pts = eYears.map(y => { const list = byYear.get(y), n = list.filter(r => r.themes.includes(t)).length; return {y, n, total: list.length, p: n / list.length}; });
    const top = Math.max(.05, ...pts.map(d => d.p));
    const all = watchRecs.filter(r => r.themes.includes(t)).length;
    return `<figure class="trend"><figcaption><a href="${href('/archive', {theme: t, layer: WATCHED})}">${esc(t)}</a> <span>${fmt(all)} watch records</span></figcaption>
      <div class="trend-bars" role="group" aria-label="${esc(t)}: share of each year's watch records">${pts.map(d => {
        const tip = `${d.y}: ${fmt(d.n)} of ${fmt(d.total)} watch records (${(d.p * 100).toFixed(0)}%)`;
        return `<a href="${href('/archive', {theme: t, layer: WATCHED, from: d.y, to: d.y})}" title="${esc(tip)}" aria-label="${esc(tip)}"><i style="height:${(d.p / top * 100).toFixed(1)}%;--c:${c}"></i></a>`;
      }).join('')}</div>
      <div class="trend-axis"><span>${eYears[0]}</span><span>peak ${(top * 100).toFixed(0)}%</span><span>${eYears.at(-1)}</span></div></figure>`;
  }).join('')}</div>`;

  // River hotspots: rivers named in the most watch records. Seas, coasts and lakes are left out.
  const NOT_RIVER = /coast|ocean|\bsea\b|marine|lake|gulf|bay\b|beach|island|not named|unspecified|various/i;
  const rivers = new Map();
  for (const r of state.records) if (r.layer === WATCHED) for (const v of r.rivers) if (v && !NOT_RIVER.test(v)) (rivers.get(v) || rivers.set(v, []).get(v)).push(r);
  const topRivers = [...rivers.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, 20);
  const rMax = topRivers[0]?.[1].length || 1;
  const riversHtml = `<ol class="hot">${topRivers.map(([name, list]) => {
    const countries = [...new Set(list.flatMap(r => r.countries))].slice(0, 3).join(', ');
    const themes = themeShares(list).slice(0, 2).map(([t]) => t).join(' · ');
    const color = GROUP_COLORS[groupOf(list[0])] || 'var(--sand)';
    const years = list.map(r => r.date?.slice(0, 4)).filter(Boolean).sort();
    const span = years.length ? (years[0] === years.at(-1) ? years[0] : `${years[0]}–${years.at(-1)}`) : '';
    return `<li><a href="${href('/archive', {river: name, layer: WATCHED})}"><span class="hot-name">${esc(name)}<small>${esc(countries)}</small></span>
      <span class="hot-bar"><i style="width:${(Math.sqrt(list.length / rMax) * 100).toFixed(1)}%;--c:${color}"></i></span>
      <span class="hot-n">${fmt(list.length)}</span><span class="hot-meta">${esc(themes)}${span ? ` · ${span}` : ''}</span></a></li>`;
  }).join('')}</ol>`;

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
      <p class="lede">Two published frameworks are used to read the archive: the drivers–extent–impacts–management sequence of the 2026 <a href="https://doi.org/10.1029/2024RG000868"><cite>Reviews of Geophysics</cite> review of river sand and gravel mining</a>, and the six fronts for action of UNEP's ${UNEP_REPORT.year} report <a href="${UNEP_REPORT.url}"><cite>${esc(UNEP_REPORT.title)}</cite></a>, which estimates that "around 50 billion tonnes of sand are extracted every year" (p. 2). Select any figure to open the records behind it.</p></header>
    <nav class="subnav" aria-label="On this page">${SECTIONS.map(([id, t]) => `<a href="#/insights/${id}" data-jump="${id}">${t}</a>`).join('')}</nav>
    <section class="block" id="framework" data-reveal><h2>From drivers to management</h2>
      <p class="sec-note">Share of each region's watch records, and of the research layer, that touch a stage of the mining system and each kind of impact. Research studies carry the review's own coding, or an AI agent's coding of the abstract for studies published after the review. Watch records are indexed by rule from their topics and titles, so their shares are indicative.</p>
      <p class="swipe">Swipe the table sideways to see every column.</p>
      <div id="lens-framework">${matrix}</div></section>
    <section class="block" id="impacts" data-reveal><h2>What extraction is reported to damage</h2>
      <p class="sec-note">Share of each region's watch records, and of the research layer, that mention each kind of damage in their topics or titles. Indexed by rule, so a record can name several and the shares are indicative. They show what sources report, not how often damage occurs.</p>
      <p class="swipe">Swipe the table sideways to see every column.</p>
      <div id="lens-impacts">${impactsHtml}</div></section>
    <section class="block" id="benefits" data-reveal><h2>What extraction is reported to provide</h2>
      <p class="sec-note">${fmt(withBenefit.length)} records report a benefit of sand or gravel extraction, as the source states it: a worker's earnings, an official's revenue figure, a study's finding. Candidates were found by keyword and each was read and kept or set aside by hand (reviewed ${esc(state.archive.benefits?.reviewed || '')}), so records added since then are not yet tagged. Many of the same records also report harm. Select a count for the records.</p>
      <div id="lens-benefits">${benefitsHtml}</div></section>
    <section class="block" id="enforcement" data-reveal><h2>Illegal mining, enforcement and conflict over time</h2>
      <p class="sec-note">Share of each year's watch records that carry each theme, from 2010 (years with at least 25 dated records). Shares rather than counts, because collection effort differs between years. Each bar is scaled to that theme's peak year. Select a bar for that year's records.</p>
      <div id="lens-enforcement">${enforcement}</div></section>
    <section class="block" id="rivers" data-reveal><h2>River hotspots</h2>
      <p class="sec-note">The 20 rivers named in the most watch records, with the countries, the two leading themes and the years covered. Counts follow where watches collect and how much the press reports, so they are not a ranking of extraction. Bars use a square-root scale so that smaller rivers stay visible.</p>
      <div id="lens-rivers">${riversHtml}</div></section>
    <section class="block" id="unep" data-reveal><h2>UNEP's six fronts for action (2026)</h2>
      <p class="sec-note">The report finds "two fundamental fault lines in global sand governance", strategic recognition and biodiversity mainstreaming, which "give rise to five persistent gaps"; "Closing them requires coordinated action across six fronts" (pp. XIII–XIV). Each card quotes the report's opening line for that front and counts the records whose topics or titles bear on it. This is a keyword index of relevant evidence. It does not assess whether any country acts on a front.</p>
      <div class="unep" id="lens-unep">${unep}</div></section>
    <section class="block" id="volumes" data-reveal><h2>Reported extraction volumes</h2>
      <p class="sec-note">Extraction figures as reported by individual studies, with the method each used. Periods, units, materials and methods differ, so the figures should not be added up or ranked. Select a study for its summary and source.</p>
      <div id="lens-volumes"></div></section>
    <section class="block" id="gaps" data-reveal><h2>Researched, but not yet watched</h2>
      <p class="sec-note">Countries with the most research studies and no watch collecting press and official records. These are candidates for the next watches.</p>
      <div class="gaps" id="lens-gaps">${gapHtml}</div></section>
    <section class="block" id="compare" data-reveal><h2>Compare what each region records</h2>
      <p class="sec-note">Share of each region's watch records, and of the research layer, touching a theme. Themes are derived by rule from record topics and English titles, so a record can carry several. Differences partly reflect each collection's sources and history: watches follow the press and official record, while the research layer holds studies.</p>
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

/* ---------- policies ---------- */
// The list of collected policy documents. The comparative analysis built on them is not published for now.
function policiesPage(params) { drawPolicies(params); }   // render() expects a cleanup function or nothing
async function drawPolicies(params) {
  view.innerHTML = '<section class="policies wrap"><p class="loading">Loading the policy documents…</p></section>';
  if (!state.policy) {
    try { state.policy = await fetch('data/policy.json', {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error('policy'); return r.json(); }); }
    catch { view.innerHTML = '<div class="load-error wrap" role="alert"><strong>The policy documents could not be loaded.</strong> Reload the page; if it persists, check <code>data/policy.json</code>.</div>'; return; }
  }
  if (route().page !== 'policies') return;   // the visitor moved on while it loaded
  const {countries, updated} = state.policy;
  const total = countries.reduce((n, c) => n + c.documents.length, 0);
  const types = [...new Set(countries.flatMap(c => c.documents.map(d => d.docType)))].sort();
  view.innerHTML = `<section class="policies wrap">
    <header class="page-head"><p class="eyebrow">Policies</p><h1>Sand extraction laws and policies</h1>
      <p class="lede">${fmt(total)} primary documents from ${fmt(countries.length)} countries on how river, coastal and marine sand and gravel extraction is governed: statutes, rules, guidelines, court judgments and audits. Each links to the text it was read from.</p></header>
    <form class="pfilter" role="search" onsubmit="return false">
      <label><span>Country</span><select name="country"><option value="">All countries (${fmt(countries.length)})</option>${countries.map(c => `<option value="${esc(c.id)}">${esc(c.country)} (${c.documents.length})</option>`).join('')}</select></label>
      <label><span>Type</span><select name="type"><option value="">All types</option>${types.map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="grow"><span>Search</span><input name="q" type="search" placeholder="Title, issuer or number"></label>
    </form>
    <p id="pcount" class="sec-note"></p>
    <div id="plist"></div>
    <p class="sec-note">Data updated ${esc(dateLabel({date: updated}))}. Each document's address was opened and its date checked against the page when it was collected; a status of Unknown means whether it is still in force was not established.</p>
  </section>`;
  const form = $('.pfilter', view);
  form.country.value = countries.some(c => c.id === params.country) ? params.country : '';
  form.type.value = types.includes(params.type) ? params.type : '';
  form.q.value = params.q || '';
  const docHtml = d => { const url = safeUrl(d.url), rec = d.recordId && state.byGid.get(d.recordId);
    return `<li class="pdoc"><p class="pt">${url ? `<a href="${esc(url)}">${esc(d.title)}</a>` : esc(d.title)}</p>
      ${d.originalTitle && d.originalTitle !== d.title ? `<p class="po">${esc(d.originalTitle)}</p>` : ''}
      <p class="pm">${[d.issuer, d.number, d.docType, d.jurisdiction && d.jurisdiction !== 'National' ? d.jurisdiction : '', d.date ? dateLabel({date: d.date}) : '', d.status, d.language].filter(Boolean).map(esc).join(' · ')}</p>
      ${d.host ? `<p class="ph">${esc(d.host)}</p>` : ''}
      ${rec ? `<p class="pr">In the archive: <button type="button" class="link" data-gid="${esc(rec.gid)}">${esc(clip(rec.titleEn || rec.title, 90))}</button></p>` : ''}</li>`; };
  const draw = () => {
    const c0 = form.country.value, t0 = form.type.value, q = form.q.value.trim().toLowerCase();
    const match = d => (!t0 || d.docType === t0) && (!q || [d.title, d.originalTitle, d.issuer, d.number].some(x => (x || '').toLowerCase().includes(q)));
    const groups = countries.filter(c => !c0 || c.id === c0).map(c => [c, c.documents.filter(match)]).filter(([, ds]) => ds.length);
    const n = groups.reduce((k, [, ds]) => k + ds.length, 0);
    $('#pcount', view).textContent = `${fmt(n)} of ${fmt(total)} documents.`;
    $('#plist', view).innerHTML = groups.map(([c, ds]) => `<section class="pgroup"><h2>${esc(c.country)} <span>${ds.length}</span></h2><ul>${ds.map(docHtml).join('')}</ul></section>`).join('') || '<p class="empty">No documents match.</p>';
    history.replaceState(null, '', href('/policies', {country: c0, type: t0, q: form.q.value.trim()}));
  };
  form.addEventListener('input', draw);
  draw();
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
    ['Collected by', w ? `Global Sand Watch (${esc(w.name)}) · record ${esc(r.sourceId)}` : esc(r.watch)],
    ['Listed in', esc((r.evidenceBase || []).join('; '))],
    ['Counties / districts', esc((r.counties || []).join(', '))],
    [r.category === 'Research' ? 'Journal / publisher' : 'Publisher', esc([r.publisher, r.authors].filter(Boolean).join(' — '))],
    ['Date', `${esc(dateLabel(r))}${r.dateKind ? ` (${esc(r.dateKind)})` : ''}`],
    ['Date evidence', esc(r.dateEvidence)],
    ['Basin', r.basins.map(b => `<a href="${href('/archive', {basin: b})}">${esc(state.basinById[b]?.name || b)}</a>`).join(', ')],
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
    ['Reported benefits', r.benefits?.length ? `${esc(r.benefits.join(', '))} <span class="how">(reviewed list)</span>` : ''],
    ['Reported impacts', r.impacts?.length ? `${esc(r.impacts.join(', '))} <span class="how">(indexed by rule)</span>` : ''],
    ['UNEP 2026 fronts', r.unep?.length ? `${r.unep.map(n => `${n}. ${esc(UNEP[n - 1]?.label || '')}`).join('; ')} <span class="how">(indexed by rule)</span>` : ''],
    ['Themes (derived)', esc(r.themes.join(', '))],
    ['Topics', esc(r.topics.join(', '))],
    ['Review', esc([r.review, r.reviewDetail].filter(Boolean).join(' — '))],
    ['DOI', r.doi ? `<a href="https://doi.org/${esc(encodeURI(r.doi))}">${esc(r.doi)}</a>` : '']
  ].filter(([, v]) => v);
  const also = (r.alsoIn || []).map(g => state.byGid.get(g)).filter(Boolean);
  const more = related(r);
  $('#d-body').innerHTML = `<p class="d-meta"><i class="dot" style="--c:${colorOf(r)}"></i>${esc(r.category)} · ${esc(r.gid)}</p>
    <h2 id="d-title">${esc(r.titleEn || r.title)}</h2>
    ${r.titleEn && r.titleEn !== r.title ? `<p class="orig">${esc(r.title)}</p>` : ''}
    <p class="summary">${esc(r.summary)}</p>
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
const PAGES = {'': [home, ''], archive: [archivePage, 'Archive'], insights: [insightsPage, 'Insights'], policies: [policiesPage, 'Policies']};
// Addresses of the earlier one-page site: its section anchors, and filters or a record in the query string.
const OLD_ANCHORS = {top: '/', map: '/archive', basins: '/archive/basins', lenses: '/insights', compare: '/insights/compare', archive: '/archive', method: '/'};
function upgradeAddress() {
  const q = new URLSearchParams(location.search);
  if ([...q.keys()].some(k => FILTER_KEYS.includes(k) || k === 'record' || k === 'sort')) {
    history.replaceState(null, '', `${location.pathname}#/archive?${q}`);
  } else if (/^#\/map(\/|\?|$)/.test(location.hash)) {
    // The map now heads the archive page; its filters (basin, country, layer, view) carry over.
    history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/^#\/map(\/basins)?/, (m, b) => b ? '#/archive/basins' : '#/archive'));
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
