// Pure helpers shared by the browser app and scripts/check.mjs.
// Search normalisation, filtering, sorting and CSV escaping follow the member watches' utilities.

export function normalize(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/\b(vietnam|viet nam)\b/g, 'viet nam')
    .replace(/\b(laos|lao pdr)\b/g, 'lao pdr').replace(/\s+/g, ' ').trim();
}

export function safeUrl(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; }
  catch { return ''; }
}

export const FILTER_KEYS = ['q', 'layer', 'watch', 'region', 'basin', 'country', 'category', 'theme', 'stage', 'domain', 'unep', 'list', 'language', 'river', 'review', 'from', 'to'];

// World regions used to group collections on the site. Basin regions in the registry are finer (e.g. "East Africa").
export const WORLD_REGIONS = ['South Asia', 'Southeast Asia', 'East Asia', 'West & Central Asia', 'Africa', 'Europe', 'Americas', 'Oceania'];
const REGION_GROUPS = {'West Asia': 'West & Central Asia', 'North & Central Asia': 'West & Central Asia', 'East Africa': 'Africa', 'West & Central Africa': 'Africa',
  'Southern Africa': 'Africa', 'North Africa': 'Africa', 'North America': 'Americas', 'Latin America & Caribbean': 'Americas'};
export function worldRegion(basinRegion) {
  const name = REGION_GROUPS[basinRegion] || basinRegion;
  return WORLD_REGIONS.includes(name) ? name : '';   // "Global" and unknown names have no world region
}

// UNEP (2022), Sand and Sustainability: 10 strategic recommendations to avert a crisis. Titles shortened;
// the three levels are the report's own grouping. The matching rules are in scripts/adapters.mjs.
export const UNEP = [
  {n: 1, label: 'Recognise sand as a strategic resource', level: 'Setting the overarching agenda'},
  {n: 2, label: 'Include place-based perspectives for just sand transitions', level: 'Setting the overarching agenda'},
  {n: 3, label: 'Enable a paradigm shift to a regenerative and circular future', level: 'Setting the overarching agenda'},
  {n: 4, label: 'Adopt strategic and integrated policy and legal frameworks', level: 'Institutional and legal structure'},
  {n: 5, label: 'Establish ownership and access through mineral rights and consenting', level: 'Institutional and legal structure'},
  {n: 6, label: 'Map, monitor and report sand resources', level: 'Implementation'},
  {n: 7, label: 'Establish best practices, national standards and a coherent international framework', level: 'Implementation'},
  {n: 8, label: 'Promote resource efficiency and circularity', level: 'Implementation'},
  {n: 9, label: 'Source responsibly', level: 'Implementation'},
  {n: 10, label: 'Restore ecosystems and compensate for remaining losses', level: 'Implementation'}
];

const searchCache = new WeakMap();
function corpus(r) {
  let c = searchCache.get(r);
  if (!c) {
    c = normalize([r.gid, r.title, r.titleEn, r.publisher, r.authors, r.summary, r.location,
      r.countries.join(' '), (r.counties || []).join(' '), r.rivers.join(' '), r.topics.join(' '), r.themes.join(' '),
      r.materials.join(' '), (r.stages || []).join(' '), (r.domains || []).join(' '), r.reported?.amount, r.doi].join(' '));
    searchCache.set(r, c);
  }
  return c;
}

export function matches(r, f, skip) {
  const terms = skip === 'q' ? [] : normalize(f.q).split(' ').filter(Boolean);
  if (terms.length) { const c = corpus(r); if (!terms.every(t => c.includes(t))) return false; }
  const is = (key, test) => skip === key || !f[key] || test(f[key]);
  return is('watch', v => r.watch === v) &&
    is('layer', v => r.layer === v) &&
    is('stage', v => (r.stages || []).includes(v)) &&
    is('domain', v => (r.domains || []).includes(v)) &&
    is('unep', v => (r.unep || []).includes(Number(v))) &&
    is('list', v => (r.lists || []).includes(v)) &&
    is('region', v => (r.regions || []).includes(v)) &&
    is('basin', v => r.basins.includes(v)) &&
    is('country', v => r.countries.includes(v)) &&
    is('category', v => r.category === v) &&
    is('theme', v => r.themes.includes(v)) &&
    is('language', v => r.language === v) &&
    is('river', v => r.rivers.includes(v)) &&
    is('review', v => r.review === v) &&
    is('from', v => Boolean(r.date) && r.date.slice(0, 4) >= v) &&
    is('to', v => Boolean(r.date) && r.date.slice(0, 4) <= v);
}

export function filterRecords(records, f = {}) {
  return records.filter(r => matches(r, f));
}

// Counts for one facet given every other active filter (so options never lead to zero results).
export function facetCounts(records, f, key, valuesOf) {
  const counts = new Map();
  for (const r of records) {
    if (!matches(r, f, key)) continue;
    for (const v of valuesOf(r)) if (v) counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
}

export function sortRecords(records, sort = 'newest') {
  return [...records].sort((a, b) => {
    if (sort === 'title') return (a.titleEn || a.title).localeCompare(b.titleEn || b.title);
    if (!a.date && !b.date) return a.gid.localeCompare(b.gid);
    if (!a.date) return 1;
    if (!b.date) return -1;
    return (sort === 'oldest' ? 1 : -1) * a.date.localeCompare(b.date) || a.gid.localeCompare(b.gid);
  });
}

export function csv(rows) {
  const cell = value => {
    let s = String(value ?? '');
    if (/^[\s]*[=+@\-\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return '﻿' + rows.map(row => row.map(cell).join(',')).join('\r\n');
}

export const CSV_COLUMNS = [
  ['Global ID', r => r.gid], ['Watch', r => r.watch], ['Watch record ID', r => r.sourceId],
  ['World regions', r => (r.regions || []).join('; ')], ['Basins', r => r.basins.join('; ')], ['Countries', r => r.countries.join('; ')],
  ['Location', r => r.location], ['Counties / districts', r => (r.counties || []).join('; ')], ['Rivers', r => r.rivers.join('; ')],
  ['Title (original)', r => r.title], ['Title (English)', r => r.titleEn],
  ['Publisher', r => r.publisher], ['Category', r => r.category], ['Date', r => r.date || ''],
  ['Date precision', r => r.date ? r.datePrecision || 'day' : ''], ['Date kind', r => r.dateKind], ['Language', r => r.language], ['Themes (derived)', r => r.themes.join('; ')],
  ['Stages', r => (r.stages || []).join('; ')], ['Impact domains', r => (r.domains || []).join('; ')], ['Stage and domain coding', r => r.frameworkSource || ''],
  ['UNEP recommendations (derived)', r => (r.unep || []).join('; ')], ['Reported extraction', r => r.reported?.amount || ''], ['Listed in', r => (r.evidenceBase || []).join('; ')],
  ['Topics (member)', r => r.topics.join('; ')], ['Materials', r => r.materials.join('; ')],
  ['English summary', r => r.summary], ['Limitations', r => r.limitations],
  ['Review status', r => r.review], ['URL', r => r.url], ['DOI', r => r.doi]
];

// Journal metadata often gives only a month or a year; those dates are stored as the first day of the
// period with datePrecision set, and must not be shown as if the day were known.
export function dateLabel(r) {
  if (!r.date) return 'Date unverified';
  if (r.datePrecision === 'year') return r.date.slice(0, 4);
  const opts = r.datePrecision === 'month' ? {year: 'numeric', month: 'short'} : {year: 'numeric', month: 'short', day: 'numeric'};
  return new Intl.DateTimeFormat('en', {...opts, timeZone: 'UTC'}).format(new Date(r.date + 'T12:00:00Z'));
}

// Reference-manager export (RIS) for the records in view.
export function ris(records) {
  const type = {Research: 'JOUR', Official: 'RPRT', News: 'NEWS', Opinion: 'NEWS', Project: 'RPRT', Context: 'GEN'};
  const line = (tag, value) => value ? `${tag}  - ${String(value).replace(/\s+/g, ' ').trim()}` : '';
  return records.map(r => [
    line('TY', type[r.category] || 'GEN'),
    line('TI', r.titleEn || r.title),
    ...String(r.authors || '').replace(/\s+et al\.?$/, '').split(/,\s*/).filter(a => a && a !== 'Not stated').map(a => line('AU', a)),
    line(r.category === 'Research' ? 'JO' : 'PB', r.publisher),
    line('PY', r.date ? r.date.slice(0, 4) : ''),
    line('DA', r.date ? (r.datePrecision === 'year' ? r.date.slice(0, 4) + '///' : r.datePrecision === 'month' ? r.date.slice(0, 7).replace('-', '/') + '//' : r.date.replace(/-/g, '/')) : ''),
    line('DO', r.doi), line('UR', r.url), line('LA', r.language), line('AB', r.summary),
    line('N1', `Summary written for Global Sand Watch (${r.gid || ''}); not the publisher's abstract.`),
    'ER  - '
  ].filter(Boolean).join('\r\n')).join('\r\n\r\n') + '\r\n';
}
