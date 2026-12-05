import {FILTER_KEYS, CSV_COLUMNS, UNEP, WORLD_REGIONS, worldRegion, csv, dateLabel, facetCounts, filterRecords, ris, safeUrl, sortRecords} from './core.js';
import {WORLD, countryShapes} from './world-shapes.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const fmt = n => new Intl.NumberFormat('en').format(n);
const PAGE = 40;
// Collections are too many to colour one by one, so watch records take the colour of their world region
// and the research layer has its own.
const REGION_COLORS = {'South Asia': 'var(--c-bd)', 'Southeast Asia': 'var(--c-mk)', 'East Asia': 'var(--c-rw)', 'West & Central Asia': 'var(--c-wa)',
  'Africa': 'var(--c-ke)', 'Europe': 'var(--c-eu)', 'Americas': 'var(--c-am)', 'Oceania': 'var(--c-oc)'};
const LIT_COLOR = 'var(--c-lit)';
const groupOf = r => r.layer === 'Research literature' ? 'research' : r.regions?.[0] || '';
const colorOf = r => REGION_COLORS[groupOf(r)] || LIT_COLOR;
const VIEWS = {world: [0, 0, WORLD.width, WORLD.height], asia: [], africa: [], europe: []};
const RESEARCH = 'Research literature', WATCHED = 'Watch records';
const STAGES = ['Drivers', 'Extent', 'Impacts', 'Management'], DOMAINS = ['Hydrogeomorphic', 'Ecological', 'Socio-economic'];

const state = {records: [], registry: null, archive: null, filters: {}, sort: 'newest', shown: PAGE, mapLayer: ''};

function project([lon, lat]) { return [(lon + 180) * WORLD.k, (WORLD.lat0 - lat) * WORLD.k]; }
function box(lon0, lat1, lon1, lat0) { const [x0, y0] = project([lon0, lat1]); const [x1, y1] = project([lon1, lat0]); return [x0, y0, x1 - x0, y1 - y0]; }
VIEWS.asia = box(62, 40, 122, 2);
VIEWS.africa = box(22, 9, 48, -10);
VIEWS.europe = box(-12, 60, 32, 35);

async function load() {
  const [registry, archive] = await Promise.all(['watches.json', 'data/archive.json'].map(u => fetch(u, {cache: 'no-cache'}).then(r => { if (!r.ok) throw new Error(u); return r.json(); })));
  state.registry = registry;
  state.archive = archive;
  state.records = archive.records;
  state.watchById = Object.fromEntries(registry.watches.map(w => [w.id, w]));
  state.basinById = Object.fromEntries(registry.basins.map(b => [b.id, b]));
  state.byGid = new Map(archive.records.map(r => [r.gid, r]));
  state.collections = registry.watches.filter(w => archive.records.some(r => r.watch === w.id));
  // Groups used wherever collections are compared: watch records by world region, then the research layer.
  state.groups = WORLD_REGIONS.map(name => ({id: name, name, color: REGION_COLORS[name], filter: {region: name, layer: WATCHED}, records: archive.records.filter(r => groupOf(r) === name)}))
    .filter(g => g.records.length).sort((a, b) => b.records.length - a.records.length);
  const research = archive.records.filter(r => r.layer === RESEARCH);
  if (research.length) state.groups.push({id: 'research', name: 'Research literature', color: LIT_COLOR, filter: {layer: RESEARCH}, records: research});
}
const inLayer = (r, layer) => !layer || r.layer === layer;
const withLayer = f => state.mapLayer ? {...f, layer: state.mapLayer} : f;

/* ---------- hero ---------- */
function renderStats() {
  const r = state.records;
  const basins = new Set(r.flatMap(x => x.basins));
  const countries = new Set(r.flatMap(x => x.countries));
  const languages = new Set(r.map(x => x.language).filter(Boolean));
  $('#s-records').textContent = fmt(r.length);
  $('#s-research').textContent = fmt(r.filter(x => x.category === 'Research').length);
  $('#s-basins').textContent = basins.size;
  $('#s-countries').textContent = countries.size;
  $('#s-languages').textContent = languages.size;
  const stale = state.archive.watches.filter(w => w.stale).map(w => state.watchById[w.id]?.name);
  const members = state.collections.filter(w => !w.hosted).length, hosted = state.collections.filter(w => w.hosted && w.kind !== 'literature').length;
  const shared = state.archive.crossWatchDuplicates;
  $('#synced').textContent = `${members} member watches, ${hosted} hosted countries and the research literature, updated ${dateLabel({date: state.archive.updated})}.` +
    (shared ? ` ${fmt(shared)} sources are filed by more than one collection and counted in each.` : '') + (stale.length ? ` Stale: ${stale.join(', ')}.` : '');
}

/* ---------- map ---------- */
function renderMap() {
  const svg = $('#world');
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  for (const [name, d] of Object.entries(countryShapes)) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    p.dataset.name = name;
    g.append(p);
  }
  svg.append(g);
  // Research-only pins are drawn first so the watched basins sit on top of them.
  const pins = document.createElementNS(ns, 'g');
  for (const b of [...state.registry.basins].sort((a, c) => (c.layer ? 1 : 0) - (a.layer ? 1 : 0))) {
    if (!b.pin) continue;
    const [x, y] = project(b.pin);
    const a = document.createElementNS(ns, 'g');
    a.setAttribute('transform', `translate(${x} ${y})`);
    a.setAttribute('role', 'button');
    a.dataset.basin = b.id;
    a.innerHTML = '<circle/>';
    pins.append(a);
  }
  svg.append(pins);
  paintMap();
  setView('world');

  const tip = $('#map-tip');
  const show = (e, html) => {
    tip.innerHTML = html; tip.hidden = false;
    const rect = $('.map-figure').getBoundingClientRect();
    const t = e.target.getBoundingClientRect();
    tip.style.left = `${Math.min(rect.width - 220, Math.max(0, t.left - rect.left + t.width / 2 - 100))}px`;
    tip.style.top = `${t.top - rect.top - 8}px`;
  };
  const split = (n, research) => !n ? '' : state.mapLayer ? `${fmt(n)} ${state.mapLayer === RESEARCH ? 'studies' : 'records'}` : `${fmt(n)} records${research ? ` · ${fmt(research)} research` : ''}`;
  const describe = el => {
    const pin = el.closest('.pin');
    if (pin) {
      const b = state.basinById[pin.dataset.basin];
      return `<strong>${esc(b.name)}</strong><span>${split(+pin.dataset.count, +pin.dataset.research) || 'Watch in preparation'}</span>`;
    }
    if (el.classList?.contains('land')) {
      return `<strong>${esc(el.dataset.name)}</strong><span>${split(+el.dataset.count, +el.dataset.research) || 'No records yet'}</span>`;
    }
    return '';
  };
  const act = el => {
    const pin = el.closest('.pin');
    if (pin) return openFilter(withLayer({basin: pin.dataset.basin}));
    if (el.classList?.contains('land') && +el.dataset.count) openFilter(withLayer({country: el.dataset.name}));
  };
  svg.addEventListener('pointerover', e => { const h = describe(e.target); if (h) show(e, h); else tip.hidden = true; });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; });
  svg.addEventListener('focusin', e => { const h = describe(e.target); if (h) show(e, h); });
  svg.addEventListener('focusout', () => { tip.hidden = true; });
  svg.addEventListener('click', e => act(e.target));
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(e.target); } });
  document.querySelectorAll('[data-map-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.mapView)));
  document.querySelectorAll('[data-map-layer]').forEach(b => b.addEventListener('click', () => {
    state.mapLayer = b.dataset.mapLayer;
    document.querySelectorAll('[data-map-layer]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
    paintMap();
    setView($('#world').dataset.view);
  }));
}

// Shade countries and size pins for the evidence layer in view.
function paintMap() {
  const layer = state.mapLayer;
  const counts = new Map(), research = new Map(), basinCounts = new Map(), basinResearch = new Map();
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const r of state.records) {
    if (!inLayer(r, layer)) continue;
    for (const c of r.countries) { bump(counts, c); if (r.layer === RESEARCH) bump(research, c); }
    for (const b of r.basins) { bump(basinCounts, b); if (r.layer === RESEARCH) bump(basinResearch, b); }
  }
  const steps = layer === RESEARCH ? [1, 5, 15, 30, 50] : [1, 25, 100, 300, 1000];
  const level = n => n ? steps.filter(s => n >= s).length : 0;
  for (const p of document.querySelectorAll('#world path')) {
    const n = counts.get(p.dataset.name) || 0;
    p.setAttribute('class', `land l${level(n)}`);
    p.dataset.count = n;
    p.dataset.research = research.get(p.dataset.name) || 0;
    if (n) { p.setAttribute('tabindex', '0'); p.setAttribute('role', 'button'); p.setAttribute('aria-label', `${p.dataset.name}: ${n} records`); }
    else { p.removeAttribute('tabindex'); p.removeAttribute('role'); p.removeAttribute('aria-label'); }
  }
  for (const a of document.querySelectorAll('#world [data-basin]')) {
    const b = state.basinById[a.dataset.basin];
    const n = basinCounts.get(b.id) || 0;
    const watched = !b.layer && layer !== RESEARCH;
    const hidden = watched ? false : !n;
    a.setAttribute('class', `pin ${watched ? (n ? 'live' : 'planned') : 'lit'}`);
    a.toggleAttribute('hidden', hidden);
    a.style.display = hidden ? 'none' : '';
    if (hidden) a.removeAttribute('tabindex'); else a.setAttribute('tabindex', '0');
    a.setAttribute('aria-label', `${b.name}: ${n ? `${n} records` : 'watch in preparation'}`);
    a.dataset.count = n;
    a.dataset.research = basinResearch.get(b.id) || 0;
    a.firstElementChild.dataset.r = watched ? (n ? 4 + Math.sqrt(n) / 6 : 3.2) : 1.8 + Math.sqrt(n) / 2.6;
  }
  const labels = steps.map((s, i) => i === steps.length - 1 ? `${fmt(s)}+` : s === steps[i + 1] - 1 ? `${s}` : `${fmt(s)}–${fmt(steps[i + 1] - 1)}`);
  $('#legend').innerHTML = labels.map((t, i) => `<i class="sw l${i + 1}"></i>${t}`).join('') +
    (layer === RESEARCH ? '' : '<i class="sw pin-live"></i>watched basin') + (layer === WATCHED ? '' : '<i class="sw pin-lit"></i>research only');
}

function setView(view) {
  $('#world').setAttribute('viewBox', VIEWS[view].join(' '));
  // Keep pins a similar on-screen size when zooming into a region.
  const factor = Math.pow(VIEWS[view][2] / WORLD.width, 0.7);
  document.querySelectorAll('#world [data-basin] circle').forEach(c => c.setAttribute('r', (c.dataset.r * factor).toFixed(2)));
  $('#world').dataset.view = view;
  document.querySelectorAll('[data-map-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mapView === view)));
}

/* ---------- basins ---------- */
function themeShares(records) {
  const counts = new Map();
  for (const r of records) for (const t of r.themes) counts.set(t, (counts.get(t) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

function renderBasins() {
  const SHOWN = 6;
  const card = (b, recs, studies, hidden) => {
    const watches = state.registry.watches.filter(w => w.basins.includes(b.id) && w.kind !== 'literature');
    const live = recs.length > 0;
    const top = themeShares(recs).slice(0, 3).map(([t]) => `<li>${esc(t)}</li>`).join('');
    const years = recs.map(r => r.date?.slice(0, 4)).filter(Boolean).sort();
    const span = years.length ? `${years[0]}–${years.at(-1)}` : '';
    const missing = b.countries.filter(c => !b.covered.includes(c));
    const members = watches.filter(w => !w.hosted), hosted = watches.filter(w => w.hosted);
    const watchLinks = [...members.map(w => w.siteUrl ? `<a href="${esc(w.siteUrl)}">${esc(w.name)}</a>` : `<a href="${esc(planUrl(w))}">${esc(w.name)} plan</a>`),
      ...(hosted.length ? [`<span class="hosted">Hosted here</span> · ${hosted.map(w => `<a href="${esc(planUrl(w))}">${esc(hosted.length > 1 ? w.name + ' plan' : 'collection plan')}</a>`).join(' · ')}`] : [])].join(' · ');
    return `<article class="basin ${live ? 'is-live' : 'is-planned'}"${hidden ? ' hidden' : ''}>
      <header><span class="chip">${live ? 'Live' : 'In preparation'}</span><span class="region">${esc(b.region)}</span></header>
      <h3>${esc(b.name)}</h3>
      ${live ? `<p class="big"><strong>${fmt(recs.length)}</strong> records <span>${esc(span)}</span></p>` : `<p class="big muted">No records collected yet</p>`}
      <p class="cover">Countries: ${b.countries.map(c => `<span class="${b.covered.includes(c) ? 'on' : 'off'}">${esc(c)}</span>`).join(' ')}</p>
      ${top ? `<ul class="themes">${top}</ul>` : ''}
      <p class="note">${esc(b.note)}${missing.length && live ? ` Not yet covered: ${esc(missing.join(', '))}.` : ''}</p>
      ${studies ? `<p class="studies"><button type="button" class="link" data-open-basin="${esc(b.id)}" data-layer="${RESEARCH}">${fmt(studies)} research ${studies === 1 ? 'study' : 'studies'} on this basin →</button></p>` : ''}
      <footer>${watchLinks}${live ? `<button type="button" class="link" data-open-basin="${esc(b.id)}">Open records →</button>` : ''}</footer>
    </article>`;
  };
  // Watched basins, grouped by world region; the busiest basins of each region are shown first.
  const byRegion = new Map();
  for (const b of state.registry.basins.filter(b => !b.layer)) {
    const all = state.records.filter(r => r.basins.includes(b.id));
    const recs = all.filter(r => r.layer !== RESEARCH);
    const key = worldRegion(b.region) || b.region;
    if (!byRegion.has(key)) byRegion.set(key, []);
    byRegion.get(key).push({b, recs, studies: all.length - recs.length});
  }
  const sum = list => new Set(list.flatMap(x => x.recs.map(r => r.gid))).size;   // a record filed under two basins counts once
  $('#basin-grid').innerHTML = [...byRegion.entries()].sort((a, b) => sum(b[1]) - sum(a[1])).map(([region, list]) => {
    list.sort((a, b) => b.recs.length - a.recs.length);
    const countries = new Set(list.flatMap(x => x.b.covered));
    return `<section class="basin-region">
      <h3 class="region-head"><i class="dot" style="background:${REGION_COLORS[region] || LIT_COLOR}"></i>${esc(region)} <span>${fmt(sum(list))} records · ${countries.size} ${countries.size === 1 ? 'country' : 'countries'} · ${list.length} basins and regions</span></h3>
      <div class="basin-grid">${list.map((x, i) => card(x.b, x.recs, x.studies, i >= SHOWN)).join('')}</div>
      ${list.length > SHOWN ? `<p class="more"><button type="button" class="btn ghost" data-more-basins>Show ${list.length - SHOWN} more in ${esc(region)}</button></p>` : ''}
    </section>`;
  }).join('');
  $('#basin-grid').addEventListener('click', e => {
    const more = e.target.closest('[data-more-basins]');
    if (!more) return;
    more.closest('.basin-region').querySelectorAll('.basin[hidden]').forEach(el => { el.hidden = false; });
    more.parentElement.remove();
  });

  // Basins that appear only in the research literature, grouped by region.
  const regions = new Map();
  for (const b of state.registry.basins.filter(b => b.layer === 'literature')) {
    const n = state.records.filter(r => r.basins.includes(b.id)).length;
    if (!n) continue;
    if (!regions.has(b.region)) regions.set(b.region, []);
    regions.get(b.region).push([b, n]);
  }
  const total = list => list.reduce((a, [, n]) => a + n, 0);
  const ordered = [...regions.entries()].sort((a, b) => (a[0] === 'Global') - (b[0] === 'Global') || total(b[1]) - total(a[1]));
  $('#lit-regions').innerHTML = ordered.map(([region, list]) => `<section class="lit-region">
      <h4>${esc(region)} <span>${fmt(total(list))}</span></h4>
      <ul>${list.sort((a, b) => b[1] - a[1]).map(([b, n]) => `<li><button type="button" class="link" data-open-basin="${esc(b.id)}" title="${esc(b.note)}">${esc(b.name)}</button><span>${fmt(n)}</span></li>`).join('')}</ul>
    </section>`).join('');
  $('#basins').addEventListener('click', e => {
    const b = e.target.closest('[data-open-basin]');
    if (b) openFilter({basin: b.dataset.openBasin, ...(b.dataset.layer ? {layer: b.dataset.layer} : {})});
  });
}

function planUrl(w) { return `https://github.com/sadiulchyon/global-sand-watch/blob/main/${w.collectionPlan}`; }

/* ---------- evidence lenses ---------- */
function renderLenses() {
  const cols = state.groups;
  const cell = (w, key, value) => {
    const list = w.records;
    const n = list.filter(r => (r[key === 'stage' ? 'stages' : 'domains'] || []).includes(value)).length;
    const pct = list.length ? n / list.length * 100 : 0;
    return `<td><button type="button" data-group="${esc(w.id)}" data-${key}="${esc(value)}" style="--p:${(pct / 100).toFixed(3)}" title="${esc(w.name)}: ${fmt(n)} of ${fmt(list.length)} records" ${n ? '' : 'disabled'}>${pct.toFixed(0)}%</button></td>`;
  };
  $('#lens-framework').innerHTML = `<table class="matrix">
    <thead><tr><th scope="col" rowspan="2">Records from</th><th scope="colgroup" colspan="${STAGES.length}">Stage of the mining system</th><th scope="colgroup" colspan="${DOMAINS.length}" class="gap">Kind of impact</th></tr>
    <tr>${STAGES.map(v => `<th scope="col">${v}</th>`).join('')}${DOMAINS.map((v, i) => `<th scope="col"${i ? '' : ' class="gap"'}>${v}</th>`).join('')}</tr></thead>
    <tbody>${cols.map(w => `<tr><th scope="row"><i class="dot" style="background:${w.color}"></i>${esc(w.name)} <span>${fmt(w.records.length)}</span></th>${STAGES.map(v => cell(w, 'stage', v)).join('')}${DOMAINS.map(v => cell(w, 'domain', v)).join('')}</tr>`).join('')}</tbody></table>`;
  $('#lens-framework').addEventListener('click', e => {
    const b = e.target.closest('button[data-group]');
    if (b) openFilter({...state.groups.find(g => g.id === b.dataset.group).filter, ...(b.dataset.stage ? {stage: b.dataset.stage} : {domain: b.dataset.domain})});
  });

  const levels = [...new Set(UNEP.map(u => u.level))];
  $('#lens-unep').innerHTML = levels.map(level => `<section><h4>${esc(level)}</h4><div class="unep-grid">${UNEP.filter(u => u.level === level).map(u => {
    const list = state.records.filter(r => (r.unep || []).includes(u.n));
    const studies = list.filter(r => r.layer === RESEARCH).length;
    return `<button type="button" class="unep-card" data-unep="${u.n}"><span class="num">${u.n}</span><span class="lab">${esc(u.label)}</span><span class="cnt">${fmt(list.length - studies)} watch records · ${fmt(studies)} studies</span></button>`;
  }).join('')}</div></section>`).join('');
  $('#lens-unep').addEventListener('click', e => { const b = e.target.closest('[data-unep]'); if (b) openFilter({unep: b.dataset.unep}); });

  renderVolumes();

  const watchedCountries = new Set(state.records.filter(r => r.layer !== RESEARCH).flatMap(r => r.countries));
  const gaps = new Map();
  for (const r of state.records) if (r.layer === RESEARCH) for (const c of r.countries) if (!watchedCountries.has(c)) gaps.set(c, (gaps.get(c) || 0) + 1);
  $('#lens-gaps').innerHTML = [...gaps.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 18)
    .map(([c, n]) => `<button type="button" class="gap-chip" data-country="${esc(c)}">${esc(c)} <span>${fmt(n)}</span></button>`).join('');
  $('#lens-gaps').addEventListener('click', e => { const b = e.target.closest('[data-country]'); if (b) openFilter({country: b.dataset.country, layer: RESEARCH}); });
}

const clip = (text, n) => text.length > n ? text.slice(0, n).replace(/\s\S*$/, '') + '…' : text;
function renderVolumes(country = '', all = false) {
  const rows = state.records.filter(r => r.reported?.amount);
  const countries = [...new Set(rows.flatMap(r => r.countries))].sort();
  const list = rows.filter(r => !country || r.countries.includes(country))
    .sort((a, b) => (a.countries[0] || 'zz').localeCompare(b.countries[0] || 'zz') || (b.date || '').localeCompare(a.date || ''));
  const shown = all || country ? list : list.slice(0, 10);
  $('#lens-volumes').innerHTML = `<div class="vol-bar"><label>Country <select id="vol-country"><option value="">All (${fmt(rows.length)} studies)</option>${countries.map(c => `<option${c === country ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
    <div class="table-wrap"><table class="volumes"><thead><tr><th scope="col">Where</th><th scope="col">Reported extraction</th><th scope="col">How it was estimated</th><th scope="col">Study</th></tr></thead>
    <tbody>${shown.map(r => `<tr><td>${esc(r.countries.join(', ') || 'Several regions')}${r.rivers.length ? `<span>${esc(r.rivers.slice(0, 3).join(', '))}</span>` : ''}</td>
      <td>${esc(clip(r.reported.amount, 230))}</td><td>${esc(clip(r.reported.method || 'Not recorded', 150))}</td>
      <td><button type="button" class="link" data-gid="${esc(r.gid)}">${esc((r.authors || '').split(',')[0].replace(/ et al\.?$/, '') || r.publisher)}${r.authors?.includes(',') || /et al/.test(r.authors || '') ? ' et al.' : ''} ${esc(r.date ? r.date.slice(0, 4) : '')}</button></td></tr>`).join('')}</tbody></table></div>
    ${shown.length < list.length ? `<p class="more"><button type="button" class="btn ghost" id="vol-all">Show all ${fmt(list.length)}</button></p>` : ''}`;
  $('#vol-country').addEventListener('change', e => renderVolumes(e.target.value));
  $('#vol-all')?.addEventListener('click', () => renderVolumes(country, true));
}

/* ---------- compare ---------- */
function renderCompare() {
  const live = state.groups;
  const themes = themeShares(state.records).map(([t]) => t);
  const perWatch = Object.fromEntries(live.map(w => [w.id, {n: w.records.length, m: new Map(themeShares(w.records))}]));
  $('#compare-themes').innerHTML = `<div class="cmp-legend">${live.map(w => `<span><i style="background:${w.color}"></i>${esc(w.name)} (${fmt(perWatch[w.id].n)})</span>`).join('')}</div>` +
    themes.map(t => `<div class="cmp-row"><button type="button" class="cmp-label link" data-theme="${esc(t)}">${esc(t)}</button><div class="cmp-bars">${live.map(w => {
      const v = perWatch[w.id].m.get(t) || 0;
      const pct = v / perWatch[w.id].n * 100;
      return `<div class="bar" title="${esc(w.name)}: ${fmt(v)} of ${fmt(perWatch[w.id].n)} records"><i style="width:${pct.toFixed(1)}%;background:${w.color}"></i><span>${pct.toFixed(0)}%</span></div>`;
    }).join('')}</div></div>`).join('');
  $('#compare-themes').addEventListener('click', e => { const b = e.target.closest('[data-theme]'); if (b) openFilter({theme: b.dataset.theme}); });

  // Years before 2000 hold a handful of early studies; they share one bar.
  const years = new Map();
  for (const r of state.records) {
    const y = r.date?.slice(0, 4);
    if (!y) continue;
    const key = y < '2000' ? 'early' : y;
    if (!years.has(key)) years.set(key, {});
    years.get(key)[groupOf(r)] = (years.get(key)[groupOf(r)] || 0) + 1;
  }
  const ys = [...years.keys()].sort((a, b) => (b === 'early') - (a === 'early') || a.localeCompare(b));
  const max = Math.max(...ys.map(y => Object.values(years.get(y)).reduce((a, b) => a + b, 0)));
  $('#timeline').innerHTML = ys.map(y => {
    const parts = years.get(y);
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    const name = y === 'early' ? 'Before 2000' : y;
    return `<button type="button" class="yr" data-year="${y}" title="${name}: ${fmt(total)} records" aria-label="${name}: ${fmt(total)} records">
      <span class="stack" style="height:${(total / max * 100).toFixed(1)}%">${live.map(w => parts[w.id] ? `<i style="flex:${parts[w.id]};background:${w.color}"></i>` : '').join('')}</span>
      <span class="yl">${y === 'early' ? '<00' : y.slice(2)}</span></button>`;
  }).join('');
  $('#timeline').addEventListener('click', e => {
    const b = e.target.closest('[data-year]');
    if (b) openFilter(b.dataset.year === 'early' ? {to: '1999'} : {from: b.dataset.year, to: b.dataset.year});
  });
}

/* ---------- archive ---------- */
const FACETS = {
  basin: {all: 'All basins', values: r => r.basins, label: v => state.basinById[v]?.name || v},
  country: {all: 'All countries', values: r => r.countries},
  watch: {all: 'All collections', values: r => [r.watch], label: v => state.watchById[v]?.name || v},
  region: {all: 'All world regions', values: r => r.regions || [], order: WORLD_REGIONS},
  layer: {all: 'Watches and research', values: r => [r.layer]},
  theme: {all: 'All themes', values: r => r.themes},
  stage: {all: 'Any stage', values: r => r.stages || [], order: STAGES},
  domain: {all: 'Any impact domain', values: r => r.domains || [], order: DOMAINS},
  unep: {all: 'Any recommendation', values: r => (r.unep || []).map(String), order: UNEP.map(u => String(u.n)), label: v => `${v}. ${UNEP[v - 1]?.label || ''}`},
  list: {all: 'Any source list', values: r => r.lists || []},
  category: {all: 'All types', values: r => [r.category]},
  language: {all: 'All languages', values: r => [r.language]},
  river: {all: 'All rivers', values: r => r.rivers, limit: 150},
  review: {all: 'Any review status', values: r => [r.review]}
};

function renderFilters() {
  const form = $('#filters');
  const f = state.filters;
  for (const [key, cfg] of Object.entries(FACETS)) {
    const sel = form.elements[key];
    let opts = facetCounts(state.records, f, key, cfg.values);
    if (cfg.limit) opts = opts.slice(0, cfg.limit);
    if (cfg.order) opts.sort((a, b) => cfg.order.indexOf(a[0]) - cfg.order.indexOf(b[0]));
    if (f[key] && !opts.some(([v]) => v === f[key])) opts.unshift([f[key], 0]);
    sel.innerHTML = `<option value="">${cfg.all}</option>` + opts.map(([v, n]) => `<option value="${esc(v)}">${esc(cfg.label ? cfg.label(v) : v)} (${fmt(n)})</option>`).join('');
    sel.value = f[key] || '';
  }
  const years = [...new Set(state.records.map(r => r.date?.slice(0, 4)).filter(Boolean))].sort();
  for (const key of ['from', 'to']) {
    const sel = form.elements[key];
    sel.innerHTML = `<option value="">Any</option>` + years.map(y => `<option>${y}</option>`).join('');
    sel.value = f[key] || '';
  }
  form.elements.q.value = f.q || '';
}

function current() { return sortRecords(filterRecords(state.records, state.filters), state.sort); }

function renderResults() {
  const list = current();
  const active = FILTER_KEYS.filter(k => state.filters[k]).length;
  $('#result-count').textContent = `${fmt(list.length)} of ${fmt(state.records.length)} records${active ? ' match the filters' : ''}.`;
  $('#results').innerHTML = list.slice(0, state.shown).map(r => {
    const w = state.watchById[r.watch];
    const showOriginal = r.titleEn && r.titleEn !== r.title;
    const where = [r.publisher, r.rivers.slice(0, 3).join(', '), (r.counties || []).join(', '), r.countries.join(', ')].filter(Boolean).join(' · ');
    return `<li><button type="button" class="rec" data-gid="${esc(r.gid)}">
      <span class="meta"><i class="dot" style="background:${colorOf(r)}"></i>${esc(w?.name || r.watch)} · ${esc(r.category)} · ${esc(dateLabel(r))}</span>
      <span class="t">${esc(r.titleEn || r.title)}</span>
      ${showOriginal ? `<span class="orig" lang="">${esc(r.title)}</span>` : ''}
      <span class="where">${esc(where)}</span>
      ${r.layer === RESEARCH && r.stages.length ? `<span class="tags">${r.stages.map(t => `<i>${esc(t)}</i>`).join('')}${r.domains.map(t => `<i class="dom">${esc(t)}</i>`).join('')}</span>` : ''}
      <span class="s">${esc(r.summary.length > 240 ? r.summary.slice(0, 240).replace(/\s\S*$/, '') + '…' : r.summary)}</span>
      ${r.review !== 'Accepted by member watch' ? `<span class="flag">${esc(r.review)}</span>` : ''}
    </button></li>`;
  }).join('') || '<li class="empty">No records match. Try clearing a filter.</li>';
  $('#more').hidden = list.length <= state.shown;
  $('#more').textContent = `Show more (${fmt(list.length - state.shown)} remaining)`;
}

function update({keepPage = false} = {}) {
  if (!keepPage) state.shown = PAGE;
  renderFilters();
  renderResults();
  const params = new URLSearchParams();
  for (const k of FILTER_KEYS) if (state.filters[k]) params.set(k, state.filters[k]);
  if (state.sort !== 'newest') params.set('sort', state.sort);
  const qs = params.toString();
  history.replaceState(null, '', `${location.pathname}${qs ? '?' + qs : ''}${location.hash}`);
  $('#export-ris').disabled = !current().length;
}

function openFilter(f) {
  state.filters = {...f};
  update();
  $('#archive').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}

const recordButton = r => `<li><button type="button" class="link" data-gid="${esc(r.gid)}">${esc(clip(r.titleEn || r.title, 110))}</button><span>${esc(state.watchById[r.watch]?.name || r.watch)} · ${esc(r.category)} · ${esc(dateLabel(r))}</span></li>`;

// Other records on the same named river, the other evidence layer first.
function related(r) {
  if (!r.rivers.length) return [];
  const rivers = new Set(r.rivers);
  return state.records.filter(o => o !== r && !(r.alsoIn || []).includes(o.gid) && o.rivers.some(x => rivers.has(x)))
    .sort((a, b) => (b.layer !== r.layer) - (a.layer !== r.layer) || (b.date || '').localeCompare(a.date || '')).slice(0, 6);
}

function recordUrl(gid) {
  const u = new URL(location.href);
  u.search = ''; u.hash = '';
  u.searchParams.set('record', gid);
  return u.href;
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
    ['Basin', esc(r.basins.map(b => state.basinById[b]?.name || b).join(', '))],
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
  $('#d-body').innerHTML = `<p class="meta"><i class="dot" style="background:${colorOf(r)}"></i>${esc(r.category)} · ${esc(r.gid)}</p>
    <h2 id="d-title">${esc(r.titleEn || r.title)}</h2>
    ${r.titleEn && r.titleEn !== r.title ? `<p class="orig">${esc(r.title)}</p>` : ''}
    <p class="summary">${esc(r.summary)}</p>
    ${r.hasLocalSummary ? `<p class="hint">A ${esc(r.language === 'English' ? 'Bangla' : r.language)} summary is available on the member watch.</p>` : ''}
    ${r.limitations ? `<div class="limits"><strong>Limitations</strong><p>${esc(r.limitations)}</p></div>` : ''}
    <dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <p class="d-actions">${url ? `<a class="btn" href="${esc(url)}" rel="noopener noreferrer" target="_blank">Read the original source ↗</a>` : '<span class="hint">No original link recorded.</span>'}
      <button type="button" class="btn ghost" id="copy-link">Copy link to this record</button></p>
    ${also.length ? `<div class="rel"><strong>Also filed by another collection</strong><ul>${also.map(recordButton).join('')}</ul></div>` : ''}
    ${more.length ? `<div class="rel"><strong>More on ${esc(r.rivers.slice(0, 2).join(' and '))}</strong><ul>${more.map(recordButton).join('')}</ul>
      <button type="button" class="link" data-river="${esc(r.rivers[0])}">All records on ${esc(r.rivers[0])} →</button></div>` : ''}`;
  const dialog = $('#detail');
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  dialog.dataset.gid = gid;
  history.replaceState(null, '', recordUrl(gid));
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
}

function download(text, type, name) {
  const blob = new Blob([text], {type});
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function exportCsv() {
  const rows = [CSV_COLUMNS.map(([h]) => h), ...current().map(r => CSV_COLUMNS.map(([, fn]) => fn(r)))];
  download(csv(rows), 'text/csv;charset=utf-8', `global-sand-watch-${state.archive.updated}.csv`);
}

function bind() {
  const form = $('#filters');
  let t;
  form.addEventListener('input', e => {
    const el = e.target;
    if (!el.name) return;
    clearTimeout(t);
    t = setTimeout(() => { state.filters[el.name] = el.value.trim(); update(); }, el.name === 'q' ? 220 : 0);
  });
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('reset', e => { e.preventDefault(); state.filters = {}; update(); });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; update(); });
  $('#more').addEventListener('click', () => { state.shown += PAGE; renderResults(); });
  $('#results').addEventListener('click', e => { const b = e.target.closest('[data-gid]'); if (b) detail(b.dataset.gid); });
  $('#lens-volumes').addEventListener('click', e => { const b = e.target.closest('[data-gid]'); if (b) detail(b.dataset.gid); });
  $('#export').addEventListener('click', exportCsv);
  $('#export-ris').addEventListener('click', () => download(ris(current()), 'application/x-research-info-systems;charset=utf-8', `global-sand-watch-${state.archive.updated}.ris`));
  const dialog = $('#detail');
  dialog.addEventListener('click', async e => {
    const rec = e.target.closest('[data-gid]');
    if (rec) return detail(rec.dataset.gid);
    const river = e.target.closest('[data-river]');
    if (river) { dialog.close(); return openFilter({river: river.dataset.river}); }
    if (e.target.id === 'copy-link') {
      try { await navigator.clipboard.writeText(recordUrl(dialog.dataset.gid)); toast('Link copied'); }
      catch { toast(recordUrl(dialog.dataset.gid)); }
    }
  });
  // Closing a record puts the archive's own filter address back.
  dialog.addEventListener('close', () => update({keepPage: true}));
  $('#hero-form').addEventListener('submit', e => { e.preventDefault(); openFilter({q: $('#hero-q').value.trim()}); });
  $('#detail').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  const members = state.registry.watches.filter(w => !w.hosted), hosted = state.registry.watches.filter(w => w.hosted && w.kind !== 'literature');
  const lit = state.registry.watches.find(w => w.kind === 'literature');
  $('#member-links').innerHTML = 'Member watches: ' + members.map(w => `<a href="${esc(w.siteUrl)}">${esc(w.name)}</a> (<a href="${esc(w.repositoryUrl)}">repository</a>)`).join(' · ') +
    '<br>Hosted here: ' + hosted.map(w => `${esc(w.name)} (<a href="${esc(planUrl(w))}">collection plan</a>, <a href="https://github.com/sadiulchyon/global-sand-watch/blob/main/${esc(w.archivePath)}">data</a>)`).join(' · ') +
    (lit ? ` · ${esc(lit.name)} (<a href="https://github.com/sadiulchyon/global-sand-watch/blob/main/${esc(lit.archivePath)}">data</a>, <a href="https://github.com/sadiulchyon/global-sand-watch/tree/main/tools/literature">tools</a>)` : '') +
    '<br>Open data: <a href="data/archive.json">archive.json</a> holds every record shown here.';
}

function readUrl() {
  const params = new URLSearchParams(location.search);
  for (const k of FILTER_KEYS) if (params.get(k)) state.filters[k] = params.get(k);
  if (['oldest', 'title'].includes(params.get('sort'))) state.sort = params.get('sort');
  $('#sort').value = state.sort;
  return params.get('record');
}

try {
  await load();
  const opened = readUrl();
  renderStats();
  renderMap();
  renderBasins();
  renderLenses();
  renderCompare();
  bind();
  update();
  if (opened) detail(opened);
} catch (error) {
  console.error(error);
  $('#load-error').hidden = false;
  $('#result-count').textContent = 'The archive could not be loaded.';
}
