import {insightsPage as showInsights} from './insights.js';
import {showPolicies} from './policies.js';
import {showPapers} from './papers.js';
import {showCompare} from './compare.js';
import {joinArchive} from './archive-parts.js';
import {drawBands, bandTips} from './bands.js';
import {ABSTRACT_KINDS, LICENCES, FILTER_KEYS, setOutlets, CSV_COLUMNS, UNEP, IMPACT_NAMES, ENFORCEMENT_STEPS, WORLD_REGIONS, worldRegion, csv, dateLabel, facetCounts, filterRecords, normalize, riverKey, ris, safeUrl, sortRecords} from './core.js';
// Set data-home-atlas="off" in index.html to restore the original two layouts.
const atlasEnabled = document.documentElement.dataset.homeAtlas === 'on';
// The feed can be disabled separately, leaving Option A and its original sidebar intact.
const feedEnabled = document.documentElement.dataset.evidenceFeed === 'on';
let homeAtlas, createFeed;
let countryMap, SHADES, VIEWS, VIEW_NAMES, continentOf, REGION_CONTINENT, yearOf;
import {esc, fmt, clip, href, route, RESEARCH, WATCHED, REDUCED} from './util.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view'), dialog = $('#detail');
const PAGE = 30;
// CSV downloads, in the archive and in Insights: hidden for now (J. Best and owner, 24 December 2026) until it is decided
// what to offer. Set to true to show them again; the archive's appears once a search or filter narrows the archive.
const SHOW_CSV = false;
// Archive "References (RIS)" button: hidden for now (owner, 16 December 2026). Set to true to show it again.
const SHOW_RIS = false;
const SEARCH_EXAMPLE = 'death OR injury OR silicosis';
const ENVIRONMENTS = ['River', 'Estuary & delta', 'Coast & sea', 'Lake & wetland', 'Land pit', 'Not identified'], MATERIAL_KINDS = ['Sand', 'Gravel', 'Other or unspecified'];
const STAGES = ['Drivers', 'Extent', 'Impacts', 'Management'], DOMAINS = ['Hydrogeomorphic', 'Ecological', 'Socio-economic'];

// Watch records are compared by world region, and the research layer is its own group. The colours are a
// colour-blind-checked palette for the dark surface, in a fixed order: a group keeps its colour whatever its rank.
const GROUP_COLORS = {'South Asia': '#338ced', 'Southeast Asia': '#e76624', [RESEARCH]: '#00a888', 'Africa': '#d28e05',
  'Americas': '#e24d8b', 'Europe': '#0aac23', 'East Asia': '#9887ef', 'West & Central Asia': '#eb6263', 'Oceania': '#8d9c98'};
// The point of a record at a selected site: a research paper can name several study sites.
const atSite = (r, site) => (r.sites || [r.place]).find(p => p && `${p[0]},${p[1]}` === site) || r.place;
const groupOf = r => r.layer === RESEARCH ? RESEARCH : r.regions?.[0] || '';
const colorOf = r => GROUP_COLORS[groupOf(r)] || '#8d9c98';

const state = {};

async function load() {
  const get = (u, cache) => fetch(u, {cache}).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const [registry, index] = await Promise.all(['watches.json', 'data/archive-index.json'].map(u => get(u, 'no-cache')));
  // The hash in each address lets the browser reuse the parts that have not changed since the last visit.
  const archive = joinArchive(index, await Promise.all(index.parts.map(p => get(`data/${p.file}?v=${p.hash}`, 'default'))));
  Object.assign(state, {registry, archive, records: archive.records, benefits: archive.benefits?.categories || []});
  state.watchById = Object.fromEntries(registry.watches.map(w => [w.id, w]));
  state.basinById = Object.fromEntries(registry.basins.map(b => [b.id, b]));
  setOutlets(archive.records);
  state.byGid = new Map(archive.records.map(r => [r.gid, r]));
  state.collections = registry.watches.filter(w => archive.records.some(r => r.watch === w.id));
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

// Site colors: Alluvium (the default, in styles.css and redesign.css) or one of the palettes in palettes.css,
// shown so that the owner and advisors can compare them (16 December 2026). The archive page keeps its own
// map colors (Teal or Sand). A link may carry ?colors=quartz; the visitor's choice is kept on their device.
const SITE_COLORS = [['alluvium', 'Alluvium'], ['quartz', 'Quartz'], ['sounding', 'Sounding'], ['gravel', 'Gravel'], ['core', 'Core']];
let siteColors = 'alluvium';
try { siteColors = localStorage.getItem('gsw-site-colors') || siteColors; } catch { /* storage may be closed */ }
try { const asked = new URLSearchParams(location.search).get('colors'); if (asked) siteColors = asked.toLowerCase(); } catch { /* no address to read */ }
function applySiteColors(value = siteColors) {
  siteColors = SITE_COLORS.some(([id]) => id === value) ? value : 'alluvium';
  const root = document.documentElement;
  if (siteColors === 'alluvium') delete root.dataset.siteColors; else root.dataset.siteColors = siteColors;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = siteColors === 'core' ? 'dark' : 'light';
  for (const b of document.querySelectorAll('[data-site-colors-pick]')) b.setAttribute('aria-pressed', String(b.dataset.siteColorsPick === siteColors));
  try { localStorage.setItem('gsw-site-colors', siteColors); } catch { /* the choice lasts for this visit */ }
}
function siteColorsSwitch() {
  const host = document.getElementById('site-colors');
  if (!host) return;
  host.innerHTML = `<span>Site colors</span>${SITE_COLORS.map(([id, label]) => `<button type="button" data-site-colors-pick="${id}">${label}</button>`).join('')}`;
  host.addEventListener('click', e => { const b = e.target.closest('[data-site-colors-pick]'); if (b) applySiteColors(b.dataset.siteColorsPick); });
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
const JOURNEY_KEY = [   // the arrows drawn over the model, and the steps that show them
  ['river', 'journey drivers extent management', 'River flow: water and sand move downstream'],
  ['supply', 'drivers extent', 'Sand and gravel hauled to the city'],
  ['impact', 'impacts', 'Effects spread upstream and downstream']
];
function journeyHtml() {
  const count = stage => state.records.filter(r => (r.stages || []).includes(stage)).length;
  return `<figure class="river-model sj" aria-labelledby="sj-title" data-step="journey">
    <div class="river-stage">
      <canvas aria-hidden="true"></canvas>
      <svg class="sj-flows" aria-hidden="true"><defs>${['river', 'supply', 'impact'].map(n => `<marker id="sj-head-${n}" class="head-${n}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M1 1 9 5 1 9z"/></marker>`).join('')}</defs><g class="flow-lines"></g></svg>
      <ul class="sj-key" aria-hidden="true">${JOURNEY_KEY.map(([name, on, text]) => `<li class="key-${name}" data-on="${on}"><i></i>${text}</li>`).join('')}</ul>
      <div class="sj-pins" aria-hidden="true">${JOURNEY_PINS.map(([step, at, text, short]) => `<span class="sj-pin" data-for="${step}" data-at="${at}"><span>${text}</span><b>${short}</b></span>`).join('')}</div>
    </div>
    <figcaption>
      <div class="river-caption">
        <div>
          <strong id="sj-title">The sediment journey</strong>
          <span>A schematic river, not to scale, after the driver-to-management pathway of Park et al. (2026)</span>
        </div>
        <div class="river-controls" hidden>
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
  const lede = 'A public archive of press reports, official records and research studies on river and coastal sand and gravel extraction.';
  const search = `<form class="search" role="search">
      <svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5"/></svg>
      <input name="q" type="search" placeholder="Search a river, place or topic" aria-label="Search the archive"><button>Search</button>
    </form>`;
  const examples = `<p class="try">Try ${suggestions(3).map(v => `<a href="${href('/archive', {q: v})}">${esc(v)}</a>`).join('')}</p>`;
  const intro = title => `<div class="home-intro">
      <h1 id="home-title">${title}</h1>
      <p class="lede">${lede}</p>
      ${search}
      ${examples}
      ${tally}
    </div>`;
  const evidence = (title, text, panels, cls = '') => `<section class="evidence wrap ${cls}" aria-labelledby="evidence-title">
      <div class="evidence-head"><h2 id="evidence-title">${title}</h2><p>${text}</p></div>
      <div class="panels">${panels}</div>
    </section>`;
  // The menu links carry each section's one-line description as hover text; the archive one gives the live count.
  $('header [data-nav="archive"]')?.setAttribute('title', `Explore ${fmt(r.length)} records on the map, search and sort them${SHOW_CSV || SHOW_RIS ? ', and export what you find' : ''}.`);
  const rest = `
      <section class="field" aria-labelledby="field-title" hidden>
        <div class="wrap field-head"><h2 class="h-sub" id="field-title">From the field</h2>
          <p>Photos and drone footage from fieldwork on six rivers in northeast Bangladesh, 2023 and 2024.</p></div>
        <div class="wrap"><ul class="field-grid"></ul></div>
        <dialog class="field-view" aria-label="Photo viewer">
          <figure><div class="fv-media"></div><figcaption><span class="fc-place"></span><span class="fc-cap"></span><span class="fc-credit"></span></figcaption></figure>
          <button type="button" class="fv-close" aria-label="Close">×</button>
          <button type="button" class="fv-step" data-dir="-1" aria-label="Previous">←</button><button type="button" class="fv-step" data-dir="1" aria-label="Next">→</button>
        </dialog>
      </section>`;

  view.innerHTML = `<div class="home home--palette opt-b">
      ${homeAtlas ? homeAtlas.opening(r, search, flyHtml(), tally) : `<section class="home-hero wrap" aria-labelledby="home-title">
        ${intro('Follow the sand. <span>Find the evidence.</span>')}
        ${flyHtml()}
      </section>`}
      ${evidence('A river\u2019s sand, from source to sea', 'How sand and gravel travel down a river, where demand and extraction enter, and how the reporting of it has built up year by year.', journeyHtml() + coreHtml(), 'evidence--river')}${rest}</div>`;

  const stopMap = homeAtlas?.mountHome(state);
  if (!homeAtlas) $('.home-intro form', view).addEventListener('submit', e => {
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
  return () => { stopMap?.(); stop?.(); seen?.disconnect(); };
}

// Field photos and drone clips (public/media.json) in a mosaic; clips loop silently while in view, and any tile opens a large viewer with its caption and credit.
async function fieldStrip(section) {
  let items = [];
  try { items = await (await fetch('media.json', {cache: 'no-cache'})).json(); } catch { return; }
  if (!Array.isArray(items) || !items.length || !section.isConnected) return;
  const grid = $('.field-grid', section), dlg = $('.field-view', section);
  const label = m => [m.place, m.date?.slice(0, 4)].filter(Boolean).join(' · ');
  const credit = m => [m.credit ? `${m.type === 'video' ? 'Video' : 'Photo'}: ${esc(m.credit)}` : '', m.license ? (m.licenseUrl ? `<a href="${esc(m.licenseUrl)}" rel="noopener noreferrer license" target="_blank">${esc(m.license)}</a>` : esc(m.license)) : '',
    m.pageUrl ? `<a href="${esc(m.pageUrl)}" rel="noopener noreferrer" target="_blank">source</a>` : ''].filter(Boolean).join(' · ');
  grid.innerHTML = items.map((m, i) => {
    const media = m.type === 'video'
      ? `<video muted loop playsinline preload="none"${m.poster ? ` poster="${esc(m.poster)}"` : ''} src="${esc(m.src)}" aria-hidden="true"></video><span class="ft-play" aria-hidden="true"></span>`
      : `<img src="${esc(m.src)}"${m.srcset ? ` srcset="${esc(m.srcset)}" sizes="(max-width: 720px) 50vw, 600px"` : ''} alt="" loading="lazy" decoding="async"${m.width ? ` width="${+m.width}" height="${+m.height}"` : ''}>`;
    return `<li class="ftile${m.size ? ` ftile--${esc(m.size)}` : ''}"><button type="button" data-i="${i}" aria-label="${esc(m.caption)} ${esc(label(m))}">${media}<span class="ft-place">${esc(m.place?.split(',')[0] || '')}</span></button></li>`;
  }).join('');
  section.hidden = false;
  // Clips play only while on screen, and never for visitors who ask for reduced motion.
  const vids = [...grid.querySelectorAll('video')];
  if (!REDUCED && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), {threshold: .35});
    vids.forEach(v => io.observe(v));
  }
  let at = 0;
  const show = i => {
    at = (i + items.length) % items.length;
    const m = items[at];
    $('.fv-media', dlg).innerHTML = m.type === 'video'
      ? `<video controls controlslist="nodownload" autoplay muted loop playsinline${m.poster ? ` poster="${esc(m.poster)}"` : ''} src="${esc(m.src)}" aria-label="${esc(m.caption)}"></video>`
      : `<img src="${esc(m.src)}" alt="${esc(m.caption)}">`;
    $('.fc-place', dlg).textContent = label(m);
    $('.fc-cap', dlg).textContent = m.caption;
    $('.fc-credit', dlg).innerHTML = credit(m);
  };
  grid.addEventListener('click', e => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    show(+b.dataset.i);
    vids.forEach(v => v.pause());
    dlg.showModal();
  });
  dlg.addEventListener('click', e => {
    const s = e.target.closest('.fv-step');
    if (s) return show(at + +s.dataset.dir);
    if (e.target.closest('.fv-close') || e.target === dlg) dlg.close();
  });
  dlg.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); show(at + (e.key === 'ArrowLeft' ? -1 : 1)); } });
  dlg.addEventListener('close', () => {
    $('.fv-media', dlg).innerHTML = '';
    if (!REDUCED) vids.forEach(v => { const r = v.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) v.play().catch(() => {}); });
    grid.querySelector(`[data-i="${at}"]`)?.focus();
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
      <p class="sec-note">Every country and basin is collected and published here by Global Sand and Gravel Watch, starting from the countries that the research literature and UNEP's reports point to. Basins are grouped by world region, busiest first.</p></div></div>
    <div id="basin-grid">${regions}</div>
    <div class="sec-head sub" data-reveal><div><h3 class="h-sub">Research coverage beyond the watches</h3>
      <p class="sec-note">Basins and countries where the research literature documents river sand and gravel mining. Most have no watch following the press and official record yet. Numbers count studies.</p></div></div>
    <div class="lit-regions" id="lit-regions" data-reveal>${litHtml}</div>
  </section>`;
}

// A continent view also filters the records: those filed under a basin on that continent.
const isRegionView = v => v !== 'world' && Object.hasOwn(VIEWS, v);
function inView(records, mview) {
  if (!isRegionView(mview)) return records;
  return records.filter(r => r.basins.some(id => continentOf(state.basinById[id]) === mview));
}

/* ---------- archive ---------- */
// Phones get shorter placeholders so they are not cut off.
const phone = () => matchMedia('(max-width: 620px)').matches;
const FACETS = {
  basin: {label: 'Basin', all: 'All basins', values: r => r.basins, name: v => state.basinById[v]?.name || v},
  country: {label: 'Country', all: 'All countries', values: r => r.countries},
  region: {label: 'World region', all: 'All world regions', values: r => r.regions || [], order: WORLD_REGIONS},
  category: {label: 'Type', all: 'All types', values: r => [r.category]},
  env: {label: 'Environment', all: 'All environments', values: r => r.environments || [], order: ENVIRONMENTS},
  material: {label: 'Sand or gravel', all: 'All materials', values: r => r.materialKinds || [], order: MATERIAL_KINDS},
  watch: {label: 'Collection', all: 'All collections', values: r => [r.watch], name: v => state.watchById[v]?.name || v},
  theme: {label: 'Theme', all: 'All themes', values: r => r.themes},
  stage: {label: 'Stage', all: 'Any stage', values: r => r.stages || [], order: STAGES},
  domain: {label: 'Impact domain', all: 'Any impact domain', values: r => r.domains || [], order: DOMAINS},
  impact: {label: 'Reported impact', all: 'Any reported impact', values: r => r.impacts || [], order: IMPACT_NAMES},
  benefit: {label: 'Reported benefit', all: 'Any reported benefit', values: r => r.benefits || []},
  step: {label: 'Enforcement step', all: 'Any enforcement step', values: r => r.steps || [], order: ENFORCEMENT_STEPS},
  unep: {label: 'UNEP 2026 front', all: 'Any front', values: r => (r.unep || []).map(String), order: UNEP.map(u => String(u.n)), name: v => `${v}. ${UNEP[v - 1]?.label || ''}`},
  list: {label: 'Research source list', all: 'Any source list', values: r => r.lists || []},
  source: {label: 'Source', all: 'All sources', values: r => [r.outlet], limit: 300},
  language: {label: 'Language', all: 'All languages', values: r => [r.language]},
  river: {label: 'River', all: 'All rivers', values: r => r.rivers, limit: 150},
  review: {label: 'Review', all: 'Any review status', values: r => [r.review]}
};
const MAIN = ['basin', 'country', 'region', 'category', 'env', 'material'], EXTRA = ['watch', 'theme', 'stage', 'domain', 'impact', 'benefit', 'step', 'unep', 'list', 'source', 'language', 'river', 'review', 'from', 'to'];
const LAYERS = [['', 'All'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];
let current = [];   // the records in view, for export

// The small chart uses the same filtered records as the result list. A record
// naming several countries or basins contributes once to each applicable row.
function coveragePanel(records, filters, regionView) {
  const {country, basin, site, river} = filters;
  const regionName = VIEW_NAMES.find(([id]) => id === regionView)?.[1];
  const heading = site === 'none' ? 'Unmapped records' :
    site ? [...new Set(records.map(r => atSite(r, site)?.[3]))].join(' / ') || 'Selected location' :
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
  const context = isPoint ? [country || [...countries].join(', '), ...new Set(records.map(r => atSite(r, site)?.[2]))].filter(Boolean).join(' · ') :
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
  ${createFeed ? '' : homeAtlas?.matchingRecords(records, showRanks ? (country ? 'Basins' : 'Countries') : 'Evidence types') || ''}
  ${showRanks ? `<div class="coverage-breakdown" tabindex="-1">
    <h3>${country ? 'Basins & regions' : 'Countries'} by record count</h3>
    <ol>${rows.join('')}</ol>
  </div>` : records.length ? `<div class="coverage-breakdown" tabindex="-1">
    <h3>Evidence types</h3>
    ${sourceCounts.map(([n, name]) => `<p>${name}<b>${fmt(n)}</b></p>`).join('')}
  </div>` : '<p class="coverage-empty">Try clearing a filter to widen the search.</p>'}
  <button type="button" class="see-results">View records <span aria-hidden="true">↓</span></button>`;
}

function archivePage(params) {
  const f = Object.fromEntries(FILTER_KEYS.map(k => [k, params[k] || '']));
  let sort = ['oldest', 'title', 'river'].includes(params.sort) ? params.sort : 'newest', shown = PAGE;
  let mview = Object.hasOwn(VIEWS, params.view) ? params.view : 'world', mbox = null;
  // A named river can span several countries. Zoom without adding a country filter.
  const searchFrame = () => homeAtlas && f.q && !f.country && !f.site && !f.basin && mview === 'world'
    ? homeAtlas.riverFrame(state.records, f.q) : null;
  let riverBox = searchFrame();
  mbox = riverBox;
  const refreshRiverBox = () => {
    // Preserve a manually panned or zoomed view when refining a search.
    const follow = !mbox || mbox === riverBox;
    riverBox = searchFrame();
    if (follow) mbox = riverBox;
  };
  // Mapped locations are shown from the start; basins and unmapped records wait for their switch. An explicit choice wins at every zoom.
  let placeMode = params.places || '', studyMode = params.studies || '';
  let noPlaceMode = params.noplace || '', basinMode = params.basins || '', baseMode = params.base || (params.streets === 'off' ? 'off' : '');
  let bandMode = ['number', 'percent'].includes(params.bands) ? params.bands : '';   // latitude and longitude chart: closed, number or percent
  // Under the Research filter the country rings are on too: papers naming only a country show there (owner, 15 December 2026).
  const showNoPlace = () => noPlaceMode ? noPlaceMode === 'on' : f.site === 'none' || f.layer === RESEARCH;
  const showBasins = () => basinMode ? basinMode === 'on' : Boolean(f.basin);
  // Basemap under the outlines once zoomed in: street map unless the visitor picks terrain or satellite, or switches it off.
  const basemap = () => ['hillshade', 'terrain', 'satellite', 'off'].includes(baseMode) ? (baseMode === 'off' ? '' : baseMode) : 'street';
  const open = EXTRA.some(k => f[k]);
  const years = [...new Set(state.records.map(r => r.date?.slice(0, 4)).filter(Boolean))].sort();
  view.innerHTML = `<section class="archive wrap">
    <header class="page-head">
      ${homeAtlas ? '<a class="to-world" href="#/">← Home map</a><h1 class="sr">Explore the evidence</h1>' :
        '<div><p class="eyebrow">Archive</p><h1>Explore the evidence</h1></div>'}
      <div class="seg" role="group" aria-label="Evidence">${LAYERS.map(([v, t]) => `<button type="button" data-layer="${esc(v)}">${t === 'All' ? 'All evidence' : t}</button>`).join('')}</div>
    </header>
    <section class="atlas" aria-label="Geographic coverage">
      <div class="atlas-main">
        <figure class="map-frame">
          <div class="map-stage">
            <div class="the-map"></div><div class="tip" hidden></div>
            <label class="map-region"><span class="sr">Map region</span><select id="map-view">${VIEW_NAMES.map(([id, name]) => `<option value="${id}">${esc(name)}</option>`).join('')}</select></label>
            <button type="button" class="time-start" title="Play the records year by year on the map"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9.5-5.5z"/></svg><span></span></button>
            <div class="time-read" hidden aria-hidden="true"><b class="tr-year"></b><p class="tr-line"><b class="tr-total"></b> <span class="tr-unit"></span><span class="tr-new"></span></p><p class="tr-key"></p></div>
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
          <span class="key-group" role="group" aria-label="Mapped locations"><span class="key-head">Mapped locations</span><button type="button" class="key" data-key="places" aria-pressed="false" title="Show a dot for each place named in a press or official record"><i aria-hidden="true"></i>Press &amp; official</button><button type="button" class="key" data-key="studies" aria-pressed="false" title="Show a dot for each study site named in a research paper"><i aria-hidden="true"></i>Research</button></span>
          <span class="key-group" role="group" aria-label="Material"><span class="key-head">Material</span><button type="button" class="key" data-key="mat" data-mat="Sand" aria-pressed="false" title="Show only records about sand"><i aria-hidden="true"></i>Sand</button><button type="button" class="key" data-key="mat" data-mat="Gravel" aria-pressed="false" title="Show only records about gravel (pebbles, cobbles, boulders)"><i aria-hidden="true"></i>Gravel</button></span>
          <button type="button" class="key illicit" data-key="illegal" aria-pressed="false" title="Show only records whose title, summary or topics use illegal, unregulated or similar words (unlicensed, without a permit, smuggling, theft, mafia), on the map and in the list"><i aria-hidden="true"></i>Illegal or unregulated</button>
          <button type="button" class="key harm" data-key="harm" aria-pressed="false" title="Show only records whose source reports people killed or injured: collapses, drownings in pits, crashes with sand trucks and boats, and violence over the trade. Each record was read by hand"><i aria-hidden="true"></i>Deaths &amp; injuries</button>
          <button type="button" class="key" data-key="basins" aria-pressed="false" title="Show reference points for river basins and regions"><i aria-hidden="true"></i>Basins &amp; regions</button>
          <button type="button" class="key" data-key="noplace" aria-pressed="false" title="Show country totals for records without a mapped location"><i aria-hidden="true"></i>Unmapped records</button>
          <span class="key-group" role="group" aria-label="Basemap, shown once zoomed in"><span class="key-head">Basemap</span><button type="button" class="key" data-key="base" data-base="street" aria-pressed="true" title="Once zoomed in, show an OpenStreetMap street map with English labels (towns, roads, rivers) under the map. Select again to turn off"><i aria-hidden="true"></i>Street</button><button type="button" class="key" data-key="base" data-base="hillshade" aria-pressed="false" title="Once zoomed in, show a plain light relief map (hill shading, water) under the map. Select again to turn off"><i aria-hidden="true"></i>Hillshade</button><button type="button" class="key" data-key="base" data-base="terrain" aria-pressed="false" title="Once zoomed in, show OpenTopoMap's terrain map (contours, hill shading) under the map. Select again to turn off"><i aria-hidden="true"></i>Terrain</button><button type="button" class="key" data-key="base" data-base="satellite" aria-pressed="false" title="Once zoomed in, show a cloud-free Sentinel-2 satellite mosaic (10 m pixels) under the map. Select again to turn off"><i aria-hidden="true"></i>Satellite</button></span>
        </div>
        <div class="map-colors" role="group" aria-label="Map colors"><span>Colors</span><button type="button" data-colors="teal">Teal</button><button type="button" data-colors="sand">Sand</button></div>
        <button type="button" class="read-map" aria-expanded="false" aria-controls="map-bands" title="Plot the records in view by latitude and longitude">Latitude &amp; longitude <span aria-hidden="true">+</span></button>
        <button type="button" class="read-map" aria-expanded="false" aria-controls="map-guide">Map guide <span aria-hidden="true">+</span></button>
      </div>
      <section class="bands" id="map-bands" aria-label="Records by latitude and longitude" hidden></section>
      <div class="map-guide" id="map-guide" hidden>
        <div><h3>Archive coverage</h3><p>Shading counts records that name each country. It reflects reporting and research coverage. Extraction volumes cannot be inferred from these counts. A record can appear under several countries or basins. Global records may name no country. Use the country filter to select small islands that are difficult to see at world scale.</p></div>
        <div><h3>Location detail</h3><p>Each dot marks a place named in a source, such as a town or district. Orange dots come from press and official records, blue dots are study sites named in research papers, and a blue ring around an orange dot means both name the place. Positions are approximate. Larger dots indicate more records at the same coordinates. Zoom in to separate nearby dots. The Material switches keep only records about sand or about gravel, on the map and in the list. Illegal or unregulated keeps records whose title, summary or topics use such words (unlicensed, without a permit, smuggling, theft, mafia and similar), as red dots. It reflects the source's wording, not a legal finding. Diamonds mark basins and regions. Dashed rings count records without mapped locations by country. At world scale, rings start at 10 records. Zoom in to see smaller totals. Play, or drag along the year bars, to see the records dated up to each year on a dark map: a dot appears when a place is first named and grows as more records name it, orange for press and official records, blue for research. Dates are publication dates, and recent years are better covered online, so the growth is not a measure of mining.</p></div>
        <div><h3>Navigation and sources</h3><p>Select a country or region to filter the list. Zoom and pan to change the map extent. Use the scroll wheel, +/− or pinch. The Equal Earth map uses Natural Earth boundaries and rivers (1:50 million). Once a country is selected or the map is zoomed in, a basemap is drawn underneath, fitted to the Equal Earth frame: Street (OpenStreetMap, © OpenStreetMap contributors, ODbL), Terrain (OpenTopoMap, CC BY-SA) or Satellite (EOxCloudless 2024 by EOX, from Copernicus Sentinel-2 data, 10 m pixels, CC BY-NC-SA 4.0). Select the chosen one again to turn it off. Place matches use geoBoundaries (CC BY 4.0) and Natural Earth.</p></div>
      </div>
      <div class="timeline" role="group" aria-label="Records over time">
        <button type="button" class="tl-play" aria-label="Play the records year by year" title="Play the records year by year"><svg viewBox="0 0 16 16" aria-hidden="true"><path class="go" d="M4 2.5v11l9.5-5.5z"/><path class="hold" d="M3.5 2.5h3.2v11H3.5zM9.3 2.5h3.2v11H9.3z"/></svg></button>
        <p class="tl-read" aria-live="off"><b class="tl-year"></b><span class="tl-count"></span></p>
        <div class="tl-track"><div class="tl-bars" aria-hidden="true"></div><input type="range" class="tl-range" step="1" aria-label="Show records dated up to this year"><div class="tl-ticks" aria-hidden="true"></div></div>
        <button type="button" class="tl-speed" aria-label="Playing speed" title="Playing speed" hidden>1×</button>
        <button type="button" class="tl-all" hidden><span aria-hidden="true">×</span> All years</button>
      </div>
    </section>
    <p class="map-hint"></p>
    <form class="filters" id="filters" role="search">
      <div class="arch-top"><p class="arch-count" id="result-count" aria-live="polite"></p>
        ${SHOW_CSV ? '<button type="button" class="btn-line" id="export" hidden></button>' : ''}</div>
      <div class="search arch-search"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>
        <input name="q" type="search" placeholder="${phone() ? 'River, place or topic' : 'Rivers, places, publishers, topics'}" aria-label="Search the archive" aria-describedby="search-tip" value="${esc(f.q)}">
        <label class="sort-in"><span class="sr">Sort</span><select id="sort" aria-label="Sort"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option><option value="river">River A–Z</option></select></label>
        <button type="submit">Search</button></div>
      <p class="search-tip" id="search-tip">Combine terms with AND, OR, NOT, (brackets) or "quotes": <a href="${href('/archive', {q: SEARCH_EXAMPLE})}">${SEARCH_EXAMPLE}</a></p>
      <div class="arch-bar">
        ${MAIN.map(k => `<label class="pick"><span class="sr">${FACETS[k].label}</span><select name="${k}"></select></label>`).join('')}
        <button type="button" class="toggle" aria-expanded="${open}" aria-controls="more-filters">More filters <b></b></button>
        <button type="reset" class="clear">Clear all</button>
      </div>
      <div class="more-filters" id="more-filters"${open ? '' : ' hidden'}>
        ${EXTRA.map(k => `<label${k === 'from' || k === 'to' ? ' class="yr-pick"' : ''}><span>${FACETS[k]?.label || (k === 'from' ? 'From year' : 'To year')}</span><select name="${k}"></select></label>`).join('')}
      </div>
    </form>
    ${SHOW_RIS ? `<div class="arch-tools">
      <span class="grow"></span>
      ${SHOW_RIS ? `<button type="button" class="btn-line" id="export-ris" title="Reference-manager file (RIS) of the records in view" aria-label="References (RIS)"><span class="wide">References (</span>RIS<span class="wide">)</span></button>` : ''}
    </div>` : ''}
    <ol class="results" id="results"></ol>
    <p class="center"><button type="button" class="more" id="more" hidden>Show more</button></p>
  </section>
  ${basinsHtml()}`;
  homeAtlas?.attachMap();
  const form = $('#filters', view);
  $('#sort', view).value = sort;

  const drawFilters = () => {
    for (const [key, cfg] of Object.entries(FACETS)) {
      let opts = facetCounts(inView(state.records, mview), f, key, cfg.values);
      if (cfg.limit) opts = opts.slice(0, cfg.limit);
      if (cfg.order) opts.sort((a, b) => cfg.order.indexOf(a[0]) - cfg.order.indexOf(b[0]));
      if (f[key] && !opts.some(([v]) => v === f[key])) opts.unshift([f[key], 0]);
      const sel = form.elements[key];
      sel.innerHTML = `<option value="">${phone() ? cfg.label : cfg.all}</option>` + opts.map(([v, n]) => `<option value="${esc(v)}">${esc(cfg.name ? cfg.name(v) : v)} (${fmt(n)})</option>`).join('');
      sel.value = f[key];
      // A zoomed map view also shows in the region menu, as its own entry, unless a single region is chosen.
      if (key === 'region' && isRegionView(mview) && !f.region) {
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
    const active = FILTER_KEYS.filter(k => f[k]).length, where = isRegionView(mview) ? ` in ${VIEW_NAMES.find(([v]) => v === mview)[1]}` : '';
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
    const save = $('#export', view), refs = $('#export-ris', view);
    if (save) {
      save.hidden = !list.length || list.length === state.records.length;
      save.textContent = `Download ${fmt(list.length)} ${list.length === 1 ? 'record' : 'records'} (CSV)`;
    }
    if (refs) refs.disabled = !list.length;
  };
  let theMap;
  // Time layer (owner, 18 December 2026): the map restated for records dated up to a year, played or dragged along the
  // year bars. It changes the map only; the list keeps every record. Steps run from 2000, the first holding earlier years.
  // On stage (owner, 22 December 2026): while the layer is on, the feed steps aside so the map takes the full width, the
  // map turns dark so the dots stand out, the year and running counts are written on the map, and the year bars dock
  // under it. A year lasts longer the more records it holds; "All years" or Escape brings the usual map and feed back.
  let tyear = /^\d{4}$/.test(params.year || '') ? +params.year : null, playing = 0, tl = null, speed = 1, intro = false, counted = 0, counting = 0;
  const atlas = $('.atlas', view), timeline = $('.timeline', view), readout = $('.time-read', view), host = $('.the-map', view);
  const size = () => host.clientWidth + 'x' + host.clientHeight;
  let previous = '';
  const address = () => history.replaceState(null, '', href('/archive', {...f, sort: sort === 'newest' ? '' : sort,
    view: mview === 'world' ? '' : mview, places: placeMode, studies: studyMode, noplace: noPlaceMode, basins: basinMode, base: baseMode, bands: bandMode, year: tyear ?? ''}));
  const drawTimeline = records => {
    const by = new Map();
    let undated = 0, last = 0, first = 9999;
    for (const r of records) { const y = yearOf(r); if (!y) { undated++; continue; } by.set(y, (by.get(y) || 0) + 1); last = Math.max(last, y); first = Math.min(first, y); }
    timeline.hidden = !last;
    $('.time-start', view).hidden = !last;
    if (!last) { tl = null; return; }
    const lo = Math.min(last, Math.max(2000, first)), counts = [];
    for (let y = lo; y <= last; y++) counts.push(y === lo ? [...by].reduce((sum, [k, n]) => sum + (k <= lo ? n : 0), 0) : by.get(y) || 0);
    tl = {lo, hi: last, counts, undated, early: first < lo, top: Math.max(...counts)};
    if (tyear != null) tyear = Math.min(tl.hi, Math.max(tl.lo, tyear));
    const every = counts.length > 16 ? 5 : counts.length > 8 ? 2 : 1;
    $('.tl-bars', timeline).innerHTML = counts.map(n => `<i style="--h:${(100 * n / tl.top).toFixed(1)}%"></i>`).join('');
    $('.tl-ticks', timeline).innerHTML = counts.map((n, i) => `<span>${i === 0 || lo + i === last || ((lo + i) % every === 0 && i > 1 && last - lo - i > 1) ? lo + i : ''}</span>`).join('');
    Object.assign($('.tl-range', timeline), {min: lo, max: last});
    $('.time-start span', view).textContent = lo === last ? `Play ${last}` : `Play ${lo}–${last}`;
  };
  // The stage follows the layer: full-width map and docked year bars while a year is shown.
  const stageTime = () => {
    const on = tyear != null && Boolean(tl);
    if ((atlas.dataset.time === 'on') === on) return;
    atlas.dataset.time = on ? 'on' : 'off';
    if (on) $('.map-frame', view).insertBefore(timeline, $('.legend', view)); else atlas.append(timeline);
    readout.hidden = !on;
  };
  // The running total counts up over the step instead of jumping.
  // The figure is written into one text node: replacing the node on every frame would make the browser restyle the page.
  const figure = $('.tr-total', readout).appendChild(document.createTextNode(''));
  const countTo = (to, ms) => {
    const from = counted, t0 = performance.now();
    cancelAnimationFrame(counting);
    if (!ms) { counted = to; figure.data = fmt(to); return; }
    const run = now => {
      const k = Math.min(1, (now - t0) / ms);
      counted = Math.round(from + (to - from) * k);
      figure.data = fmt(counted);
      if (k < 1 && figure.isConnected) counting = requestAnimationFrame(run);
    };
    counting = requestAnimationFrame(run);
  };
  // A year's time on screen: short for the thin early years, longer where the records crowd in.
  const stepTime = () => tl ? (REDUCED ? 1200 : 380 + 620 * Math.sqrt(tl.counts[tyear - tl.lo] / tl.top)) / speed : 0;
  // The records in view by latitude and longitude, for the dots switched on and up to the year shown.
  const bandsHost = $('#map-bands', view), bandsButton = $('[aria-controls=map-bands]', view);
  const showBands = () => {
    bandsHost.hidden = !bandMode;
    bandsButton.setAttribute('aria-expanded', String(Boolean(bandMode)));
    $('span', bandsButton).textContent = bandMode ? '−' : '+';
    if (!bandMode) return;
    drawBands(bandsHost, {records: current.filter(r => r.layer === RESEARCH ? showStudies() : showPlaces()), archive: state.records, yearOf, year: tl ? tyear : null, site: f.site, percent: bandMode === 'percent',
      narrowed: current.length < state.records.length || !showStudies() || !showPlaces(), local: Boolean(f.country || f.site || f.basin || f.region || f.river || isRegionView(mview)), halves: !f.country && !(f.site && f.site !== 'none')});
  };
  bandTips(bandsHost);
  bandsButton.addEventListener('click', () => { bandMode = bandMode ? '' : 'number'; showBands(); address(); });
  bandsHost.addEventListener('click', e => {
    const mode = e.target.closest('[data-bands]')?.dataset.bands;
    if (mode) { bandMode = mode; showBands(); address(); }
  });
  const showTime = (animate = true, span = 0) => {
    if (!tl) { showBands(); return; }
    const on = tyear != null, at = on ? tyear - tl.lo : tl.counts.length - 1, ended = on && !playing && tyear >= tl.hi;
    timeline.dataset.on = String(on);
    timeline.dataset.playing = String(Boolean(playing));
    timeline.dataset.ended = String(ended);
    atlas.dataset.playing = String(Boolean(playing));
    const range = $('.tl-range', timeline), play = $('.tl-play', timeline);
    range.value = on ? tyear : tl.hi;
    range.setAttribute('aria-valuetext', on ? `Records to ${tyear}` : 'All years');
    play.setAttribute('aria-label', playing ? 'Pause' : ended ? 'Play again from the start' : 'Play the records year by year'); play.title = play.getAttribute('aria-label');
    $('.tl-bars', timeline).querySelectorAll('i').forEach((bar, i) => { bar.className = !on ? '' : i === at ? 'cur' : i < at ? 'on' : 'off'; });
    const total = tl.counts.slice(0, at + 1).reduce((a, b) => a + b, 0), n = tl.counts[at], bucket = tyear === tl.lo && tl.early;
    $('.tl-year', timeline).textContent = on ? tyear : 'Over time';
    $('.tl-count', timeline).textContent = on ? `${fmt(total)} ${total === 1 ? 'record' : 'records'} to ${tyear} · ${fmt(n)} ${bucket ? `to ${tyear}` : 'that year'}` : 'Play or drag to see records by year';
    $('.tl-all', timeline).hidden = !on;
    $('.tl-speed', timeline).hidden = !on;
    $('.tl-speed', timeline).textContent = `${speed}×`;
    showBands();
    if (!on) return;
    const year = $('.tr-year', readout), moving = animate && !REDUCED;
    if (year.textContent !== String(tyear)) {
      year.textContent = tyear;
      if (moving) year.animate([{transform: 'translateY(.14em)'}, {transform: 'none'}], {duration: 150, easing: 'ease-out'});
    }
    countTo(total, moving ? Math.max(200, span * .85) : 0);
    $('.tr-unit', readout).textContent = `${total === 1 ? 'record' : 'records'} to ${tyear}`;
    $('.tr-new', readout).textContent = bucket ? '' : `+${fmt(n)} in ${tyear}`;
    const kinds = f.harm ? [['k-harm', 'Deaths or injuries reported']] : f.illegal ? [['k-illicit', 'Illegal or unregulated wording']] :
      [showPlaces() && f.layer !== RESEARCH && ['k-press', 'Press & official'], showStudies() && f.layer !== WATCHED && ['k-study', 'Research']].filter(Boolean);
    $('.tr-key', readout).innerHTML = kinds.map(([cls, name]) => `<span><i class="${cls}"></i>${name}</span>`).join('') + (kinds.length ? '<span>Larger dot: more records</span>' : '');
    theMap?.time(tyear, tl.lo, {animate: moving, span: moving ? Math.max(0, span - 330) : 0, intro: moving && intro});
    intro = false;
    $('.map-hint', view).textContent = `Map shows records dated to ${tyear}. A dot appears when a place is first named and grows as more records name it. Dates are publication dates, and recent years are better covered online.${tl.undated ? ` ${fmt(tl.undated)} undated ${tl.undated === 1 ? 'record is' : 'records are'} left out.` : ''} The list below keeps all years.`;
  };
  const pause = () => { clearTimeout(playing); playing = 0; };
  const setYear = year => { pause(); const turn = (year == null) !== (tyear == null); tyear = year; address(); if (turn) { drawMap(); if (year != null) reveal(); } else showTime(); };
  // Bring the whole map on screen when the layer starts from further down the page.
  const reveal = () => {
    const box = atlas.getBoundingClientRect(), top = parseFloat(getComputedStyle(atlas).scrollMarginTop) || 0;
    if (box.top < top - 4 || timeline.getBoundingClientRect().bottom > innerHeight) scrollTo({top: scrollY + box.top - top, behavior: REDUCED ? 'auto' : 'smooth'});
  };
  const tick = () => {
    if (!tl || tyear == null || tyear >= tl.hi) { pause(); showTime(false); address(); return; }
    tyear++;
    const last = tyear >= tl.hi, span = stepTime();
    playing = last ? 0 : setTimeout(tick, span);
    showTime(true, span);
    if (last) address();
  };
  const play = () => {
    if (!tl) return;
    if (playing) { pause(); showTime(false); address(); return; }
    const entering = tyear == null, again = !entering && tyear >= tl.hi;
    tyear = entering || again ? tl.lo : tyear + 1;
    intro = entering || again;
    const span = stepTime();
    playing = tyear >= tl.hi ? 0 : setTimeout(tick, span + (entering ? 450 : 0));
    if (entering) { drawMap(span); reveal(); } else showTime(true, span);
    if (!playing) address();
  };
  timeline.addEventListener('click', e => {
    if (!tl) return;
    if (e.target.closest('.tl-all')) { setYear(null); return; }
    if (e.target.closest('.tl-speed')) { speed = speed === 1 ? 2 : speed === 2 ? .5 : 1; showTime(false); return; }
    if (e.target.closest('.tl-play')) play();
  });
  $('.time-start', view).addEventListener('click', () => { play(); $('.tl-play', timeline).focus({preventScroll: true}); });
  const onEscape = e => { if (e.key === 'Escape' && tyear != null && !e.defaultPrevented && !document.querySelector('dialog[open]')) setYear(null); };
  document.addEventListener('keydown', onEscape);
  $('.tl-range', timeline).addEventListener('input', e => setYear(+e.target.value));
  // Dots are on unless switched off (owner, 14 December 2026); press and official places and research study sites
  // have their own colour and switch (owner, 15 December 2026).
  const showPlaces = () => placeMode ? placeMode === 'on' : true;
  const showStudies = () => studyMode ? studyMode === 'on' : true;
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
  const feed = createFeed?.($('.archive', view), state, () => ({current, f, mview, mbox}));
  const drawMap = (span = 0) => {
    const press = showPlaces() && f.layer !== RESEARCH, studies = showStudies() && f.layer !== WATCHED, places = press || studies;
    const sel = f.site === 'none' && f.country ? {kind: 'noplace', id: f.country} :
      f.site ? {kind: 'site', id: f.site} :
      f.river && places && f.country ? {kind: 'river', id: f.river} :
      f.basin ? {kind: 'basin', id: f.basin} :
      f.country ? {kind: 'country', id: f.country} : null;
    const matches = filterRecords(inView(state.records, mview), {...f, country: '', site: ''});
    // The year bars are counted first: whether the layer is on decides how much room the map has.
    drawTimeline(f.country ? matches.filter(r => r.countries.includes(f.country)) : matches);
    stageTime();
    previous = size();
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
      places, placeLayers: {press, studies}, country: f.country, showBasins: showBasins(), showNoPlace: showNoPlace(), box: mbox, onFrame, onPick: pick, streets: basemap()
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
    $('.the-map svg', view)?.classList.toggle('illicit', Boolean(f.illegal));
    $('.the-map svg', view)?.classList.toggle('harm', Boolean(f.harm));
    const on = {illegal: Boolean(f.illegal), harm: Boolean(f.harm), places: press, studies, noplace: showNoPlace(), basins: showBasins()};
    view.querySelectorAll('.map-key .key').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mat ? f.material === b.dataset.mat : b.dataset.base ? basemap() === b.dataset.base : on[b.dataset.key])));
    $('.map-key [data-key=places]', view).hidden = f.layer === RESEARCH;
    $('.map-key [data-key=studies]', view).hidden = f.layer === WATCHED;
    const notes = [], {stats} = map;
    if (places && !f.site) {
      if (stats.places) {
        const locations = fmt(stats.places) + (stats.places === 1 ? ' mapped location' : ' mapped locations');
        const kinds = [stats.pressSites && `orange dots (${fmt(stats.pressSites)}) mark places named in press and official records`, stats.studySites && `blue dots (${fmt(stats.studySites)}) mark study sites named in research papers`, stats.mixedSites && `blue-ringed orange dots (${fmt(stats.mixedSites)}) mark places named by both`].filter(Boolean);
        const study = kinds.length ? ' ' + kinds.join('; ').replace(/^./, c => c.toUpperCase()) + '.' : '';
        if (f.harm) notes.push(`Black dots: ${locations} named in records whose source reports people killed or injured (${fmt(current.length)} records${f.harm === 'yes' ? ', each read by hand' : ''}). Select a dot to see its records.`);
        else if (f.illegal) notes.push(`Red dots: ${locations} named in records that use illegal, unregulated or similar words. Matched by rule on the source's wording, not a legal finding. Select a dot to see its records.`);
        else notes.push(`${locations}.${study} Select a dot to see its records. Zoom in to separate nearby dots.`);
      } else notes.push('No mapped locations in this selection.');
    }
    if (f.site && f.site !== 'none') notes.push('The dot marks the approximate location named in the source. Use + to zoom in on it.');
    if (on.basins) notes.push(stats.basins ? 'Diamonds mark basins and regions.' : 'No basin markers for this selection.');
    if (on.noplace) notes.push(f.layer === RESEARCH ? `${fmt(stats.noPlace)} ${stats.noPlace === 1 ? 'study names' : 'studies name'} no site. Dashed rings count those naming a country; global studies have no ring.` : `${fmt(stats.noPlace)} ${stats.noPlace === 1 ? 'record has' : 'records have'} no mapped location. Rings show totals by country.`);
    if (places && f.country && $('.river-recs .rrec', view)) notes.push('Dashed lines mark rivers named without a specific location.');
    if (basemap() && !stats.streets) notes.push(`Zoom in further to see the ${{street: 'street map', terrain: 'terrain map', satellite: 'satellite image'}[basemap()]}.`);
    $('.map-hint', view).textContent = notes.join(' ') || (f.country ?
      'Select a basin or region to narrow the record list.' :
      'Select a country to explore its basins and mapped locations. Shading reflects reporting and research coverage.');
    showTime(span > 0, span);
    feed?.schedule();
  };
  const update = () => {
    shown = PAGE;
    current = sortRecords(filterRecords(inView(state.records, mview), f), sort);
    drawMap();
    drawFilters();
    drawResults();
    const coverage = $('.coverage', view);
    coverage.innerHTML = coveragePanel(current, f, mview);
    coverage.scrollTop = 0;
    feed?.reset();
    address();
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
      mview = REGION_CONTINENT[el.value] || (el.value ? 'world' : (isRegionView(mview) ? 'world' : mview));
      update();
      return;
    }
    timer = setTimeout(() => {
      if (el.name === 'country') focusCountry(el.value);
      else f[el.name] = el.value.trim();
      if (homeAtlas && el.name === 'q') refreshRiverBox();
      if (el.name === 'basin') basinMode = '';
      update();
    }, el.name === 'q' ? 220 : 0);
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    clearTimeout(timer);
    f.q = form.elements.q.value.trim();
    if (homeAtlas) refreshRiverBox();
    update();
  });
  form.addEventListener('reset', e => {
    e.preventDefault();
    clearTimeout(timer);
    for (const k of FILTER_KEYS) f[k] = '';
    form.elements.q.value = '';
    placeMode = studyMode = noPlaceMode = basinMode = baseMode = '';
    pause(); tyear = null;
    mview = 'world';
    mbox = null;
    update();
  });
  $('.zoomer', view).addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]')?.dataset.zoom;
    if (z === 'reset') theMap ? theMap.home(() => { mbox = null; drawMap(); }) : (mbox = null, drawMap()); else if (z) theMap?.zoom(z === 'in' ? .5 : 2);
  });
  $('.map-key', view).addEventListener('click', e => {
    const k = e.target.closest('.key')?.dataset.key;
    if (k === 'places') placeMode = showPlaces() ? 'off' : 'on';
    else if (k === 'studies') studyMode = showStudies() ? 'off' : 'on';
    else if (k === 'noplace') noPlaceMode = showNoPlace() ? 'off' : 'on';
    else if (k === 'basins') basinMode = showBasins() ? 'off' : 'on';
    else if (k === 'base') { const b = e.target.closest('.key').dataset.base; baseMode = basemap() === b ? 'off' : b === 'street' ? '' : b; }
    else if (k === 'illegal') f.illegal = f.illegal ? '' : 'yes';
    else if (k === 'harm') f.harm = f.harm ? '' : 'yes';
    else if (k === 'mat') { const m = e.target.closest('.key').dataset.mat; f.material = f.material === m ? '' : m; }
    else return;
    update();
  });
  const colors = $('.map-colors', view);
  const showColors = () => colors.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.colors === mapColors)));
  colors.addEventListener('click', e => {
    const value = e.target.closest('button')?.dataset.colors;
    if (value) { applyMapColors(value); showColors(); if (tyear != null) showTime(false); }
  });
  showColors();
  $('[aria-controls=map-guide]', view).addEventListener('click', e => {
    const guide = $('#map-guide', view);
    guide.hidden = !guide.hidden;
    e.currentTarget.setAttribute('aria-expanded', String(!guide.hidden));
    $('span', e.currentTarget).textContent = guide.hidden ? '+' : '−';
  });
  // Tie the comparison rows to their corresponding map features.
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
    if (!button || button.dataset.gid || button.hasAttribute("data-feed")) return;
    if (button.matches('.show-breakdown')) {
      const panel = button.closest('.coverage');
      const breakdown = panel.querySelector('.coverage-breakdown');
      panel.scrollTop += breakdown.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      breakdown.focus({preventScroll: true});
      return;
    }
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
  $('#export', view)?.addEventListener('click', () => {
    const rows = [CSV_COLUMNS.map(([h]) => h), ...current.map(r => CSV_COLUMNS.map(([, fn]) => fn(r)))];
    download(csv(rows), 'text/csv;charset=utf-8', `${['gsgw', slug(f.q), state.archive.updated].filter(Boolean).join('-')}.csv`);
  });
  $('#export-ris', view)?.addEventListener('click', () => download(ris(current), 'application/x-research-info-systems;charset=utf-8', `global-sand-watch-${state.archive.updated}.ris`));
  update();
  const resize = new ResizeObserver(() => {
    if (host.clientWidth && size() !== previous) drawMap();
  });
  resize.observe(host);
  return () => {
    clearTimeout(timer);
    pause();
    cancelAnimationFrame(counting);
    document.removeEventListener('keydown', onEscape);
    resize.disconnect();
    feed?.dispose();
  };
}

// A search as part of a file name.
const slug = text => normalize(text).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);

function download(text, type, name) {
  const blob = new Blob([text], {type});
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name});
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- insights ---------- */
function insightsPage() {
  showInsights(view, state, STAGES, DOMAINS, SHOW_CSV ? rows => download(csv(rows), 'text/csv;charset=utf-8', 'country-mix.csv') : null, {countries: compareTab});
}

/* ---------- policies ---------- */
function policiesPage(params) {
  const area = document.createElement('section');
  area.className = 'policies wrap';
  area.innerHTML = '<p class="loading">Loading the policy documents…</p>';
  view.replaceChildren(area);
  const draw = () => showPolicies(area, state, params, route().anchor, toast);
  if (state.policy) { draw(); return; }
  fetch('data/policy.json', {cache:'no-cache'}).then(r => {
    if (!r.ok) throw new Error('policy');
    return r.json();
  }).then(data => {
    state.policy = data;
    if (area.isConnected) draw();
  }).catch(() => {
    area.innerHTML = '<div class="load-error" role="alert">The policy documents could not be loaded. Reload the page to try again.</div>';
  });
}

/* ---------- compare two countries ---------- */
// Loads the public policy list once, shared with the Policies page.
function loadPolicy() {
  return state.policy ? Promise.resolve(state.policy) : fetch('data/policy.json', {cache: 'no-cache'}).then(r => {
    if (!r.ok) throw new Error('policy');
    return r.json();
  }).then(data => (state.policy = data));
}
// Drawn in the Insights "Compare countries" tab.
function compareTab(sheet) {
  sheet.innerHTML = '<p class="loading">Loading…</p>';
  loadPolicy().catch(() => null).then(() => { if (sheet.isConnected) showCompare(sheet, state, route().params, setParam); });
}

/* ---------- influential papers ---------- */
function papersPage(params) { showPapers(view, state, params, setParam); }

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
    ['Collected by', w ? `Global Sand and Gravel Watch (${esc(w.name)}) · record ${esc(r.sourceId)}` : esc(r.watch)],
    ['Listed in', esc((r.evidenceBase || []).join('; '))],
    ['Counties / districts', esc((r.counties || []).join(', '))],
    [r.category === 'Research' ? 'Journal / publisher' : 'Publisher', esc([r.publisher, r.authors].filter(Boolean).join(' — '))],
    ['Date', `${esc(dateLabel(r))}${r.dateKind ? ` (${esc(r.dateKind)})` : ''}`],
    ['Date evidence', esc(r.dateEvidence)],
    ['Basin', r.basins.map(b => `<a href="${href('/archive', {basin: b})}">${esc(state.basinById[b]?.name || b)}</a>`).join(', ')],
    ['Countries', esc(r.countries.join(', '))],
    ['Location', esc(r.location)],
    ['Site type', esc(r.siteType || '')],
    ['Environment', r.environments?.length ? `${esc(r.environments.join(', '))} <span class="how">(${r.siteType && !/^(mixed|not stated|multiple|unspecified)$/i.test(r.siteType) ? 'from site type' : 'indexed by rule'})</span>` : ''],
    ['Rivers', esc(r.rivers.join(', '))],
    ['Materials', esc(r.materials.join(', '))],
    ['People harmed', r.harm?.length ? `${esc(r.harm.join(', '))} reported <span class="how">(read by hand)</span>` : ''],
    ['Enforcement reported', r.steps?.length ? `${esc(r.steps.join(', '))} <span class="how">(indexed by rule; convictions read by hand)</span>` : ''],
    ['Wording', r.illicit ? 'Uses illegal, unregulated or similar words <span class="how">(indexed by rule)</span>' : ''],
    ['Sand or gravel', r.materialKinds?.length ? `${esc(r.materialKinds.join(', '))} <span class="how">(indexed by rule)</span>` : ''],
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
    ${abstractBlock(r)}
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

// The abstract in English, for papers not written in English, with how it was made and the licence that allows it.
function abstractBlock(r) {
  const a = r.abstractEn;
  if (!a) return '';
  const {label, note} = ABSTRACT_KINDS[a.kind], name = LICENCES[a.licence];
  const licence = name ? ` ${a.kind === 'translation' ? 'Original' : 'Abstract'} by ${esc(r.authors)}, licensed <a href="https://creativecommons.org/share-your-work/cclicenses/" rel="noopener noreferrer" target="_blank">${name}</a>${a.kind === 'translation' && name.endsWith('SA') ? '; this translation is under the same licence' : ''}.` : '';
  return `<details class="abstract-en" open><summary>${esc(label)}</summary>${a.text.split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('')}
      <p class="how">${esc(note)}${licence}</p></details>`;
}

function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2600);
}

/* ---------- pages and addresses ---------- */
/* ---------- game ---------- */
// River Patrol, a short arcade game, linked only from the footer (it opens in its own tab). Loaded only when opened.
function playPage() {
  let stop = null, gone = false;
  view.innerHTML = '<p class="loading wrap">Loading the game…</p>';
  const counts = {illegal: filterRecords(state.records, {q: 'illegal'}).length, night: filterRecords(state.records, {q: 'night'}).length};
  import('./game-patrol.js').then(({patrolPage}) => { const s = patrolPage(view, {patrolCounts: counts}); if (gone) s?.(); else stop = s; })
    .catch(error => { console.error(error); if (!gone) toast('The game could not load. Please refresh to try again.'); });
  return () => { gone = true; stop?.(); };
}

const PAGES = {'': [home, ''], archive: [archivePage, 'Archive'], insights: [insightsPage, 'Insights'], policies: [policiesPage, 'Policies'], papers: [papersPage, 'Influential papers'], play: [playPage, 'River Patrol, a game']};
// Addresses of the earlier one-page site: its section anchors, and filters or a record in the query string.
const OLD_ANCHORS = {top: '/', map: '/archive', basins: '/archive/basins', lenses: '/insights', compare: '/insights/compare', archive: '/archive', method: '/'};
function upgradeAddress() {
  const q = new URLSearchParams(location.search);
  if ([...q.keys()].some(k => FILTER_KEYS.includes(k) || k === 'record' || k === 'sort')) {
    history.replaceState(null, '', `${location.pathname}#/archive?${q}`);
  } else if (/^#\/map(\/|\?|$)/.test(location.hash)) {
    // The map now heads the archive page; its filters (basin, country, layer, view) carry over.
    history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/^#\/map(\/basins)?/, (m, b) => b ? '#/archive/basins' : '#/archive'));
  } else if (/^#\/compare(\?|$)/.test(location.hash)) {
    // The country comparison now lives in Insights.
    history.replaceState(null, '', location.pathname + location.search + location.hash.replace(/^#\/compare/, '#/insights/countries'));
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
  if (atlasEnabled && !homeAtlas && (!page || page === 'archive')) {
    try {
      homeAtlas = await import('./home-atlas.js');
      $('#home-atlas-css').media = 'all';
    } catch (error) {
      console.warn('Using the original layout because the home map could not load.', error);
    }
    if (request !== navigation) return;
  }
  if (page === 'archive' && !countryMap) {
    try {
      ({countryMap, SHADES, VIEWS, VIEW_NAMES, continentOf, REGION_CONTINENT, yearOf} = await import('./map.js'));
    } catch (error) {
      if (request === navigation) toast('The map could not load. Please refresh to try again.');
      console.error(error);
      return;
    }
    if (request !== navigation) return;
  }
  if (page === 'archive' && homeAtlas && feedEnabled && !createFeed) {
    try {
      ({createFeed} = await import('./evidence-feed.js'));
      $('#evidence-feed-css').media = 'all';
    } catch (error) {
      console.warn('Using the original archive sidebar because the feed could not load.', error);
    }
    if (request !== navigation) return;
  }
  const [show, title] = PAGES[page] || PAGES[''];
  cleanup();
  if (dialog.open) dialog.close();
  document.querySelectorAll('[data-nav]').forEach(a => a.dataset.nav === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.title = title ? `${title} · Global Sand and Gravel Watch` : 'Global Sand and Gravel Watch';
  const origin = homeAtlas?.captureMap(page);
  const stop = show(params);
  const unreveal = reveal(view);
  cleanup = () => { stop?.(); unreveal?.(); };
  view.classList.remove('enter'); void view.offsetWidth; view.classList.add('enter');
  const target = anchor && document.getElementById(anchor);
  if (target) { target.classList.add('in'); target.scrollIntoView(); } else window.scrollTo(0, 0);
  if (!first) view.focus({preventScroll: true});
  first = false;
  if (!anchor && !params.record) homeAtlas?.transition(origin);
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
  siteColorsSwitch();
  applySiteColors();
  const top = $('.top');
  addEventListener('scroll', () => top.classList.toggle('scrolled', scrollY > 24), {passive: true});
}

try {
  await load();
  bind();
  render();
} catch (error) {
  console.error(error);
  view.innerHTML = '<div class="load-error wrap" role="alert"><strong>The archive could not be loaded.</strong> Reload the page; if it persists, check <code>data/archive-index.json</code>.</div>';
}
