import {FILTER_KEYS, CSV_COLUMNS, UNEP, UNEP_REPORT, IMPACT_NAMES, WORLD_REGIONS, worldRegion, csv, dateLabel, facetCounts, filterRecords, riverKey, ris, safeUrl, sortRecords} from './core.js';
// Load the geographic data only when the Archive is opened.
let countryMap, SHADES, VIEWS, VIEW_NAMES;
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

// The archive map can be drawn in teal or in sand. The visitor's choice is kept on their device.
let mapColors = 'teal';
try { if (localStorage.getItem('gsw-map-colors') === 'sand') mapColors = 'sand'; } catch { /* storage may be closed */ }
function applyMapColors(value = mapColors) {
  mapColors = value === 'sand' ? 'sand' : 'teal';
  document.documentElement.dataset.mapPalette = mapColors;
  const sand = document.getElementById('atlas-sand');
  if (sand) sand.disabled = mapColors !== 'sand';
  try { localStorage.setItem('gsw-map-colors', mapColors); } catch { /* the choice lasts for this visit */ }
}

// Studies per country in the authors' copy of Table S1 of Park et al. (2026), Reviews of Geophysics (336 of the 411 works).
const PARK = [['China', 69], ['Viet Nam', 51], ['India', 47], ['Cambodia', 24], ['United States', 24], ['Indonesia', 17], ['Malaysia', 14],
  ['Italy', 13], ['South Africa', 12], ['Bangladesh', 10], ['Myanmar', 9], ['Nigeria', 9], ['France', 9], ['Spain', 9]];

// Studies in the review (left) against records in this archive (right), one row per country.
function flyHtml() {
  const rows = PARK.map(([name, studies]) => [name, studies, state.records.filter(r => r.countries.includes(name)).length]);
  const rmax = Math.ceil(Math.max(...rows.map(x => x[2])) / 200) * 200;
  const rank = i => { const first = PARK.findIndex(p => p[1] === PARK[i][1]); return (first + 1) + (PARK.filter(p => p[1] === PARK[i][1]).length > 1 ? '=' : ''); };
  return `<figure class="panel fly" data-chart aria-labelledby="fly-h" style="--rmax:${rmax}">
    <h3 id="fly-h">Studies and records by country</h3>
    <p class="sub">The 14 most-studied countries in Park et al. (2026), in rank order</p>
    <div class="fly-head" aria-hidden="true"><span>Studies in the review</span><span></span><span>Records in this archive</span></div>
    <ol>${rows.map(([name, studies, n], i) => `<li style="--s:${studies};--r:${n};--i:${i}"><span class="f-rk">${rank(i)}</span><span class="f-sv">${studies}<span class="sr"> studies</span></span><span class="f-sb" aria-hidden="true"></span><a class="f-nm" href="${href('/archive', {country: name})}" title="Open the ${fmt(n)} records for ${esc(name)}">${esc(name)}</a><span class="f-rb" aria-hidden="true"></span><span class="f-rv">${fmt(n)}<span class="sr"> records</span></span></li>`).join('')}</ol>
    <div class="fly-axis" aria-hidden="true"><span>70</span><span>0</span><span>0</span><span>${fmt(rmax)}</span></div>
    <figcaption class="note">Studies: count per country in the authors' copy of Table S1 of Park et al. (2026), <a href="https://doi.org/10.1029/2024RG000868"><cite>Reviews of Geophysics</cite></a>, which lists 336 of the 411 works behind Fig. 3a; the published figure gives China 59, Viet Nam 47 and India 41. A study naming several countries counts for each. Records: press, official and research records in this archive naming the country. Select a country to open its records.</figcaption>
  </figure>`;
}

// Records by year, newest at the top, drawn like a core log.
function coreHtml() {
  const by = new Map();
  let undated = 0, early = 0, first = 9999;
  for (const r of state.records) {
    const y = +(r.date || '').slice(0, 4);
    if (!y) undated++;
    else if (y < 2000) { early++; first = Math.min(first, y); }
    else by.set(y, (by.get(y) || 0) + 1);
  }
  const top = Math.max(...by.keys());
  const max = Math.ceil(Math.max(...by.values()) / 500) * 500;
  const rows = [];
  for (let y = top; y >= 2000; y--) rows.push([String(y), by.get(y) || 0, y === top || y === top - 1 || y % 5 === 0, '']);
  if (early) rows.push([`${first}–99`, early, true, ' old']);
  return `<figure class="panel core" data-chart aria-labelledby="core-h" style="--max:${max}">
    <h3 id="core-h">Records by year of publication</h3>
    <p class="sub">Newest at the top, as in a sediment core</p>
    <ol>${rows.map(([label, n, major, extra], i) => `<li class="${major ? 'maj' : ''}${extra}" style="--n:${n};--i:${i}"><span class="c-yr">${label}</span><span class="c-bar"></span><span class="c-ct">${fmt(n)}<span class="sr"> records</span></span></li>`).join('')}</ol>
    <div class="axis" aria-hidden="true"><span>0</span><span>${fmt(max / 2)}</span><span>${fmt(max)}</span></div>
    <figcaption class="note">Bar length is the number of records. Year is the date the source gives, in most cases its publication date. ${top} runs to ${esc(dateLabel({date: state.archive.updated}))}. ${fmt(undated)} records without a confirmed date are left out.</figcaption>
  </figure>`;
}

// The sediment journey (drawn by sediment-journey.js): the natural path of a river's sand, then the four
// stages of the driver-to-management pathway in Park et al. (2026). Each stage opens its records.
const JOURNEY = [
  ['journey', 'The river’s load', 'A river carries sand and gravel down from the uplands, stores it in bars and floodplains, and delivers it to the delta and the coast.', null],
  ['drivers', 'Drivers', 'Demand comes first. Growing cities need concrete, and the sand and gravel for it are often taken from a river some distance away.', 'Drivers'],
  ['extent', 'Extent', 'Extraction spreads over many sites: gravel bars upstream, dredging in the channel, pits on the floodplain. Much of it goes unreported.', 'Extent'],
  ['impacts', 'Impacts', 'Where more is taken than the river supplies, the bed cuts down and banks fail. The effects travel upstream, and downstream to the delta and the coast.', 'Impacts'],
  ['management', 'Management', 'Monitoring, and limits tied to what the river replenishes, give bars and bed the chance to rebuild.', 'Management']
];
const JOURNEY_PINS = [   // step, anchor in the model, label, short label for narrow screens
  ['journey', 'source', 'Uplands: the source', 'Source'], ['journey', 'store', 'Bars and floodplain: storage', 'Storage'], ['journey', 'delta', 'Delta', 'Delta'], ['journey', 'coast', 'Coast', 'Coast'],
  ['drivers', 'city', 'Demand: a growing city', 'Demand'],
  ['extent', 'extent1', 'Extent 1: gravel bars', 'Extent 1'], ['extent', 'extent2', 'Extent 2: channel dredging', 'Extent 2'], ['extent', 'pit', 'Floodplain pit', 'Pit'],
  ['impacts', 'impact1', 'Impact 1: the bed cuts down upstream', 'Impact 1'], ['impacts', 'impact2', 'Impact 2: the delta erodes, salt water moves in', 'Impact 2'], ['impacts', 'impact3', 'Impact 3: banks and bridges near the city', 'Impact 3'],
  ['management', 'monitor', 'Survey and monitoring', 'Survey'], ['management', 'limit', 'Extraction limit', 'Limit'], ['management', 'recover', 'Bars rebuild', 'Bars rebuild']
];
function journeyHtml() {
  const count = stage => state.records.filter(r => (r.stages || []).includes(stage)).length;
  return `<figure class="river-model sj" aria-labelledby="sj-title" data-step="journey">
    <div class="river-stage">
      <canvas aria-hidden="true"></canvas>
      <div class="sj-pins" aria-hidden="true">${JOURNEY_PINS.map(([step, at, text, short]) => `<span class="sj-pin" data-for="${step}" data-at="${at}"><span>${text}</span><b>${short}</b></span>`).join('')}</div>
    </div>
    <figcaption>
      <div class="river-caption">
        <div>
          <strong id="sj-title">The sediment journey</strong>
          <span>A schematic river, not to scale, after the driver-to-management pathway of Park et al. (2026)</span>
        </div>
        <div class="river-controls" hidden>
          <button type="button" data-turn="-1" aria-label="Rotate left" title="Rotate left"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3 4 7l4 4 M4 7h9a6 6 0 0 1 0 12h-3"/></svg></button>
          <button type="button" data-turn="1" aria-label="Rotate right" title="Rotate right"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 3 4 4-4 4 M20 7h-9a6 6 0 0 0 0 12h3"/></svg></button>
          <button type="button" data-motion>Pause</button>
        </div>
      </div>
      <div class="sj-steps" role="group" aria-label="Steps of the journey">${JOURNEY.map(([, title], i) => `<button type="button" aria-pressed="${!i}">${i ? `<b>${i}</b> ` : ''}${i ? title : 'Journey'}</button>`).join('')}</div>
      <div class="sj-panels" aria-live="polite">${JOURNEY.map(([, title, text, stage], i) => `
        <div class="sj-panel"${i ? ' hidden' : ''}><p><strong>${title}.</strong> ${text}</p>
          <a class="dredging-link" href="${href('/archive', stage ? {stage} : {})}">${stage ? `Open ${fmt(count(stage))} records on ${title.toLowerCase()}` : 'Open the archive'} <span aria-hidden="true">→</span></a></div>`).join('')}</div>
    </figcaption>
  </figure>`;
}

function home() {
  const r = state.records, size = f => new Set(r.flatMap(f)).size;
  const stale = state.archive.watches.filter(w => w.stale).map(w => state.watchById[w.id]?.name).filter(Boolean);
  const updated = dateLabel({date: state.archive.updated});
  const tally = `<p class="tally"><b>${fmt(r.length)}</b> records with sources, from <b>${fmt(size(x => x.countries))}</b> countries, <b>${fmt(size(x => x.basins))}</b> basins and regions and <b>${fmt(size(x => x.language ? [x.language] : []))}</b> source languages. Updated ${esc(updated)}.</p>
    ${stale.length ? `<p class="synced">${esc(stale.join(', '))} could not be read at the last build; earlier records are shown.</p>` : ''}`;
  const lede = 'A public archive of press reports, official records and research studies on river and coastal sand and gravel extraction. Every record links to its original publisher.';
  const search = `<form class="search" role="search">
      <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5"/></svg>
      <input name="q" type="search" placeholder="Search a river, place or topic" aria-label="Search the archive"><button>Search</button>
    </form>
    <p class="try">Try ${suggestions(3).map(v => `<a href="${href('/archive', {q: v})}">${esc(v)}</a>`).join('')}</p>`;
  const intro = title => `<div class="home-intro">
      <h1 id="home-title">${title}</h1>
      <p class="lede">${lede}</p>
      ${search}
      ${tally}
    </div>`;
  const evidence = (title, text, panels, cls = '') => `<section class="evidence wrap ${cls}" aria-labelledby="evidence-title">
      <div class="evidence-head"><h2 id="evidence-title">${title}</h2><p>${text}</p></div>
      <div class="panels">${panels}</div>
    </section>`;
  const ways = [
    ['/archive', 'Archive', `Explore ${fmt(r.length)} records on the map, search and sort them, and export them as CSV or references.`, 'Open the archive'],
    ['/insights', 'Insights', 'What the evidence shows, read through two published frameworks.', 'Read the insights'],
    ['/policies', 'Policies', 'Laws, rules, guidelines, court judgments and audits on sand extraction, collected country by country from primary sources.', 'Browse the policies']
  ];
  const rest = `
      <nav class="routes wrap" aria-label="Explore Global Sand Watch">
        <ul>${ways.map(([path, name, text, go]) => `<li><a href="#${path}"><strong>${name}</strong><span>${esc(text)}</span><em>${go} <i aria-hidden="true">→</i></em></a></li>`).join('')}</ul>
      </nav>
      <section class="latest wrap">
        <div class="sec-head"><h2 class="h-sub">Latest from the rivers</h2><a class="text-link" href="#/archive">All records <span aria-hidden="true">→</span></a></div>
        <ol class="latest-list">${latest(4).map(x => `<li><button type="button" data-gid="${esc(x.gid)}">
          <time datetime="${esc(x.date)}">${esc(dateLabel(x))}</time><span class="t">${esc(x.titleEn || x.title)}</span><span class="where">${esc(place(x))}</span>
        </button></li>`).join('')}</ol>
      </section>
      <section class="field" aria-label="Photos and videos from the field" hidden>
        <div class="wrap field-head"><h2 class="h-sub">From the field</h2>
          <div class="field-nav"><button type="button" class="fbtn" data-dir="-1" aria-label="Previous">←</button><button type="button" class="fbtn" data-dir="1" aria-label="Next">→</button></div></div>
        <ul class="field-track" tabindex="0"></ul>
      </section>`;

  view.innerHTML = `<div class="home home--palette opt-b">
      <section class="home-hero wrap" aria-labelledby="home-title">
        ${intro('Sand and gravel mining, <span>country by country</span>')}
        ${flyHtml()}
      </section>
      ${evidence('A river\u2019s sand, from source to sea', 'How sand and gravel travel down a river, where demand and extraction enter, and how the reporting of it has built up year by year.', journeyHtml() + coreHtml(), 'evidence--river')}${rest}</div>`;

  $('.home-intro form', view).addEventListener('submit', e => {
    e.preventDefault();
    location.hash = href('/archive', {q: e.target.q.value.trim()});
  });
  fieldStrip($('.field', view));

  // Charts draw themselves once, when they come into view.
  const charts = [...view.querySelectorAll('[data-chart]')];
  let seen;
  if (REDUCED || !('IntersectionObserver' in window)) charts.forEach(c => c.classList.add('in'));
  else {
    seen = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('in'); seen.unobserve(entry.target); }
    }), {threshold: .25});
    charts.forEach(c => seen.observe(c));
  }

  const model = $('.river-model', view);
  let stop;
  import('./sediment-journey.js').then(({mountSedimentJourney}) => {
    if (model.isConnected) stop = mountSedimentJourney(model);
  }).catch(error => console.warn('The sediment journey could not start.', error));
  return () => { stop?.(); seen?.disconnect(); };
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

// The small chart uses the same filtered records as the result list. A record
// naming several countries or basins contributes once to each applicable row.
function coveragePanel(records, filters, regionView) {
  const {country, basin, site, river} = filters;
  const regionName = VIEW_NAMES.find(([id]) => id === regionView)?.[1];
  const heading = site === 'none' ? 'Unmapped records' :
    site ? [...new Set(records.map(r => r.place?.[3]))].join(' / ') || 'Selected location' :
    river ? river : basin ? state.basinById[basin]?.short || basin :
    country || (regionView === 'world' ? filters.region || 'Global coverage' : regionName);
  const comparison = country ? 'basin' : 'country';
  const counts = new Map();
  const countries = new Set();
  let studies = 0, located = 0;
  for (const record of records) {
    if (record.layer === RESEARCH) studies++;
    if (record.place) located++;
    for (const name of record.countries) countries.add(name);
    const values = comparison === 'country' ? record.countries : record.basins;
    for (const value of new Set(values)) counts.set(value, (counts.get(value) || 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const selected = country || basin || site || river;
  const sourceCounts = [[records.length - studies, 'Press & official'], [studies, 'Research']];
  const isPoint = site && site !== 'none';
  const context = isPoint ? [country || [...countries].join(', '), ...new Set(records.map(r => r.place?.[2]))].filter(Boolean).join(' · ') :
    country && (basin || site || river) ? country : '';
  const scope = !selected ? fmt(countries.size) + (countries.size === 1 ? ' country' : ' countries') :
    country && !filters.layer && !site && !basin ? fmt(records.length - studies) + ' press & official · ' + fmt(studies) + ' research' :
    fmt(located) + ' with a mapped place';
  const showRanks = ranked.length > 0 && !site && !(country && basin);
  const rows = ranked.map(([id, n]) => {
    const label = comparison === 'country' ? id : state.basinById[id]?.short || id;
    const full = comparison === 'country' ? id : state.basinById[id]?.name || id;
    return `<li><button type="button" data-rank="${comparison}" data-id="${esc(id)}" title="${esc(full)}" style="--share:${100 * n / ranked[0][1]}%">
      <span>${esc(label)}</span><b>${fmt(n)}</b></button></li>`;
  });
  return `<div class="coverage-head">
    <div class="coverage-name"><h2>${esc(heading)}</h2>${selected ? '<button type="button" class="map-back" aria-label="Clear map selection" title="Clear map selection">×</button>' : ''}</div>
    ${context ? `<span class="coverage-parent">${esc(context)}</span>` : ''}
    <p class="coverage-total">${fmt(records.length)} <span>${records.length === 1 ? 'record' : 'records'}</span></p>
    ${(country && !showRanks) || isPoint ? '' : `<p class="coverage-scope">${scope}</p>`}
  </div>
  ${showRanks ? `<div class="coverage-breakdown">
    <h3>${country ? 'Basins & regions' : 'Countries'} by record count</h3>
    <ol>${rows.join('')}</ol>
  </div>` : records.length ? `<div class="coverage-breakdown">
    <h3>Evidence types</h3>
    ${sourceCounts.map(([n, name]) => `<p>${name}<b>${fmt(n)}</b></p>`).join('')}
  </div>` : '<p class="coverage-empty">Try clearing a filter to widen the search.</p>'}
  <button type="button" class="see-results">View records <span aria-hidden="true">↓</span></button>`;
}

function archivePage(params) {
  const f = Object.fromEntries(FILTER_KEYS.map(k => [k, params[k] || '']));
  let sort = ['oldest', 'title', 'river'].includes(params.sort) ? params.sort : 'newest', shown = PAGE;
  let mview = Object.hasOwn(VIEWS, params.view) ? params.view : 'world', mbox = null;
  // A country opens with place detail. An explicit overlay choice wins at every zoom.
  let placeMode = params.places || '';
  let noPlaceMode = params.noplace || '', basinMode = params.basins || '';
  const showNoPlace = () => noPlaceMode ? noPlaceMode === 'on' : f.site === 'none';
  const showBasins = () => basinMode ? basinMode === 'on' : Boolean(f.basin);
  const open = EXTRA.some(k => f[k]);
  const years = [...new Set(state.records.map(r => r.date?.slice(0, 4)).filter(Boolean))].sort();
  view.innerHTML = `<section class="archive wrap">
    <header class="page-head">
      <div><p class="eyebrow">Archive</p><h1>Explore the evidence</h1></div>
      <div class="seg" role="group" aria-label="Evidence">${LAYERS.map(([v, t]) => `<button type="button" data-layer="${esc(v)}">${t === 'All' ? 'All evidence' : t}</button>`).join('')}</div>
    </header>
    <section class="atlas" aria-label="Geographic coverage">
      <div class="atlas-main">
        <figure class="map-frame">
          <div class="map-stage">
            <div class="the-map"></div><div class="tip" hidden></div>
            <label class="map-region"><span class="sr">Map region</span><select id="map-view">${VIEW_NAMES.map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
            <div class="zoomer" role="group" aria-label="Zoom the map">
              <button type="button" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
              <button type="button" data-zoom="out" aria-label="Zoom out" title="Zoom out">−</button>
              <button type="button" data-zoom="reset" aria-label="Reset the map view" title="Reset the map view" hidden>⟲</button>
            </div>
          </div>
          <figcaption class="legend"></figcaption>
        </figure>
        <aside class="coverage" aria-label="Record counts"></aside>
      </div>
      <div class="atlas-tools">
        <div class="map-key" role="group" aria-label="Map overlays">
          <button type="button" class="key" data-key="places" aria-pressed="false" title="Show a dot for each location identified in the sources"><i aria-hidden="true"></i>Mapped locations</button>
          <button type="button" class="key" data-key="basins" aria-pressed="false" title="Show reference points for river basins and regions"><i aria-hidden="true"></i>Basins &amp; regions</button>
          <button type="button" class="key" data-key="noplace" aria-pressed="false" title="Show country totals for records without a mapped location"><i aria-hidden="true"></i>Unmapped records</button>
        </div>
        <div class="map-colors" role="group" aria-label="Map colors"><span>Colors</span><button type="button" data-colors="teal">Teal</button><button type="button" data-colors="sand">Sand</button></div>
        <button type="button" class="read-map" aria-expanded="false" aria-controls="map-guide">Map guide <span aria-hidden="true">+</span></button>
      </div>
      <div class="map-guide" id="map-guide" hidden>
        <div><h3>Archive coverage</h3><p>Shading counts records that name each country. It reflects reporting and research coverage. Extraction volumes cannot be inferred from these counts. A record can appear under several countries or basins. Global records may name no country. Use the country filter to select small islands that are difficult to see at world scale.</p></div>
        <div><h3>Location detail</h3><p>Each dot marks a place named in a source, such as a town or district. Positions are approximate. Larger dots indicate more records at the same coordinates. Zoom in to separate nearby dots. Diamonds mark basins and regions. Dashed rings count records without mapped locations by country. At world scale, rings start at 10 records. Zoom in to see smaller totals.</p></div>
        <div><h3>Navigation and sources</h3><p>Select a country or region to filter the list. Zoom and pan to change the map extent. Use +/−, pinch, or Ctrl/⌘ with the scroll wheel. The Equal Earth map uses Natural Earth boundaries and rivers (1:50 million). Place matches use geoBoundaries (CC BY 4.0) and Natural Earth.</p></div>
      </div>
    </section>
    <p class="map-hint"></p>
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
    const menu = $('#map-view', view);
    menu.querySelector('[value="country"]')?.remove();
    if (f.country) menu.add(new Option(f.country, 'country', false, true), 0);
    else menu.value = mview;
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
  let theMap;
  const showPlaces = () => placeMode ? placeMode === 'on' : Boolean((f.country || f.site) && f.site !== 'none' && f.layer !== RESEARCH);
  const focusCountry = id => {
    f.country = id;
    f.site = '';
    mbox = null;
  };
  const clearSelection = () => {
    if (f.site) f.site = '';
    else if (f.river) f.river = '';
    else if (f.basin) f.basin = '';
    else focusCountry('');
  };
  const pick = selection => {
    if (selection?.kind === 'stack') {
      mbox = selection.box;
      drawMap();
      return;
    }
    if (!selection) {
      clearSelection();
    } else if (selection.kind === 'site') {
      f.site = selection.id;
    } else if (selection.kind === 'river') {
      f.site = '';
      f.river = selection.id;
    } else if (selection.kind === 'basin') {
      f.basin = selection.id;
      f.site = '';
    } else {
      focusCountry(selection.id);
      if (selection.kind === 'noplace') f.site = 'none';
    }
    update();
  };
  const drawMap = () => {
    const places = showPlaces();
    const sel = f.site === 'none' && f.country ? {kind: 'noplace', id: f.country} :
      f.site ? {kind: 'site', id: f.site} :
      f.river && places && f.country ? {kind: 'river', id: f.river} :
      f.basin ? {kind: 'basin', id: f.basin} :
      f.country ? {kind: 'country', id: f.country} : null;
    const matches = filterRecords(inView(state.records, mview), {...f, country: '', site: ''});
    const onFrame = box => {
      mbox = box;
      if (!box && (mview !== 'world' || f.country)) {
        mbox = VIEWS.world;
      }
      drawMap();
    };
    $('.coverage .linked', view)?.classList.remove('linked');
    const map = theMap = countryMap($('.the-map', view), {records: matches, basins: state.registry.basins}, {
      layer: f.layer, view: mview, tip: $('.map-frame .tip', view), selected: sel,
      places, country: f.country, showBasins: showBasins(), showNoPlace: showNoPlace(), box: mbox, onFrame, onPick: pick
    });
    $('.zoomer [data-zoom="reset"]', view).hidden = !mbox;
    const labels = map.steps.map((min, i) => {
      const next = map.steps[i + 1];
      const range = next ? fmt(min) + (next === min + 1 ? '' : '–' + fmt(next - 1)) : fmt(min) + '+';
      return `<span><i class="s${i + 1}" style="background:${SHADES[i]}"></i>${range}</span>`;
    });
    const legend = $('.legend', view);
    legend.classList.toggle('local-key', Boolean(f.country));
    if (f.country) {
      const placed = current.filter(r => r.place).length;
      const share = current.length ? 100 * placed / current.length : 0;
      legend.innerHTML = `<span><b>${fmt(placed)}</b> with a mapped place</span>
        <i class="location-share" aria-hidden="true" style="--share:${share}%"></i>
        <span><b>${fmt(current.length - placed)}</b> without</span>`;
    } else {
      legend.innerHTML = '<b>Records per country</b><span><i class="zero-fill"></i>0</span>' + labels.join('');
    }
    const on = {places, noplace: showNoPlace(), basins: showBasins()};
    view.querySelectorAll('.map-key .key').forEach(b => b.setAttribute('aria-pressed', String(on[b.dataset.key])));
    const notes = [], {stats} = map;
    if (places && !f.site) {
      if (stats.places) {
        const locations = fmt(stats.places) + (stats.places === 1 ? ' mapped location' : ' mapped locations');
        notes.push(`${locations}. Select a dot to see its records. Zoom in to separate nearby dots.`);
      } else notes.push('No mapped locations in this selection.');
    }
    if (f.site && f.site !== 'none') notes.push('The dot marks the approximate location named in the source. Use + to zoom in on it.');
    if (on.basins) notes.push(stats.basins ? 'Diamonds mark basins and regions.' : 'No basin markers for this selection.');
    if (on.noplace) notes.push(`${fmt(stats.noPlace)} ${stats.noPlace === 1 ? 'record has' : 'records have'} no mapped location. Rings show totals by country.`);
    if (places && f.country && $('.river-recs .rrec', view)) notes.push('Dashed lines mark rivers named without a specific location.');
    $('.map-hint', view).textContent = notes.join(' ') || (f.country ?
      'Select a basin or region to narrow the record list.' :
      'Select a country to explore its basins and mapped locations. Shading reflects reporting and research coverage.');
  };
  const update = () => {
    shown = PAGE;
    current = sortRecords(filterRecords(inView(state.records, mview), f), sort);
    drawMap();
    drawFilters();
    drawResults();
    $('.coverage', view).innerHTML = coveragePanel(current, f, mview);
    history.replaceState(null, '', href('/archive', {...f, sort: sort === 'newest' ? '' : sort,
      view: mview === 'world' ? '' : mview, places: placeMode, noplace: noPlaceMode, basins: basinMode}));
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
      mbox = null;
      mview = REGION_VIEW[el.value] || (el.value ? 'world' : (VIEW_REGIONS[mview] ? 'world' : mview));
      update();
      return;
    }
    timer = setTimeout(() => {
      if (el.name === 'country') focusCountry(el.value);
      else f[el.name] = el.value.trim();
      if (el.name === 'basin') basinMode = '';
      update();
    }, el.name === 'q' ? 220 : 0);
  });
  form.addEventListener('submit', e => { e.preventDefault(); clearTimeout(timer); f.q = form.elements.q.value.trim(); update(); });
  form.addEventListener('reset', e => {
    e.preventDefault();
    clearTimeout(timer);
    for (const k of FILTER_KEYS) f[k] = '';
    form.elements.q.value = '';
    placeMode = noPlaceMode = basinMode = '';
    mview = 'world';
    mbox = null;
    update();
  });
  $('.zoomer', view).addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]')?.dataset.zoom;
    if (z === 'reset') { mbox = null; drawMap(); } else if (z) theMap?.zoom(z === 'in' ? .5 : 2);
  });
  $('.map-key', view).addEventListener('click', e => {
    const k = e.target.closest('.key')?.dataset.key;
    if (k === 'places') placeMode = showPlaces() ? 'off' : 'on';
    else if (k === 'noplace') noPlaceMode = showNoPlace() ? 'off' : 'on';
    else if (k === 'basins') basinMode = showBasins() ? 'off' : 'on';
    else return;
    update();
  });
  const colors = $('.map-colors', view);
  const showColors = () => colors.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.colors === mapColors)));
  colors.addEventListener('click', e => {
    const value = e.target.closest('button')?.dataset.colors;
    if (value) { applyMapColors(value); showColors(); }
  });
  showColors();
  $('.read-map', view).addEventListener('click', e => {
    const guide = $('#map-guide', view);
    guide.hidden = !guide.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!guide.hidden));
    $('span', e.currentTarget).textContent = guide.hidden ? '+' : '−';
  });
  // Tie the comparison rows to their corresponding map features.
  const atlas = $('.atlas', view);
  const highlight = (event, active) => {
    const item = event.target.closest('[data-rank], .lands .has, .pin[data-kind="basin"]');
    if (!item || (event.relatedTarget instanceof Node && item.contains(event.relatedTarget))) return;
    const {rank, kind, id} = item.dataset;
    const match = rank ? `[data-kind="${rank}"]` : `[data-rank="${kind}"]`;
    atlas.querySelector(`${match}[data-id="${CSS.escape(id)}"]`)?.classList.toggle('linked', active);
  };
  for (const event of ['pointerover', 'pointerout', 'focusin', 'focusout']) {
    atlas.addEventListener(event, e => highlight(e, event === 'pointerover' || event === 'focusin'));
  }
  $('.coverage', view).addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('.see-results')) {
      form.scrollIntoView({behavior: REDUCED ? 'auto' : 'smooth', block: 'start'});
      form.elements.q.focus({preventScroll: true});
      return;
    }
    if (button.matches('.map-back')) {
      clearSelection();
    } else if (button.dataset.rank === 'country') focusCountry(button.dataset.id);
    else if (button.dataset.rank === 'basin') {
      f.basin = button.dataset.id;
      basinMode = '';
    }
    mbox = null;
    update();
  });
  $('.archive .seg', view).addEventListener('click', e => {
    const button = e.target.closest('[data-layer]');
    if (!button) return;
    f.layer = button.dataset.layer;
    f.site = '';
    update();
  });
  $('#map-view', view).addEventListener('change', event => {
    if (event.target.value === 'country') return;
    mview = event.target.value;
    f.region = '';
    f.basin = '';
    focusCountry('');
    update();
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
  const host = $('.the-map', view);
  const size = () => host.clientWidth + 'x' + host.clientHeight;
  let previous = size();
  const resize = new ResizeObserver(() => {
    if (host.clientWidth && size() !== previous) {
      previous = size();
      drawMap();
    }
  });
  resize.observe(host);
  return () => {
    clearTimeout(timer);
    resize.disconnect();
  };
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
let navigation = 0;
async function render() {
  upgradeAddress();
  const request = ++navigation;
  const {page, anchor, params} = route();
  if (page === 'archive' && !countryMap) {
    try {
      ({countryMap, SHADES, VIEWS, VIEW_NAMES} = await import('./map.js'));
    } catch (error) {
      if (request === navigation) toast('The map could not load. Please refresh to try again.');
      console.error(error);
      return;
    }
    if (request !== navigation) return;
  }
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
  applyMapColors();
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
