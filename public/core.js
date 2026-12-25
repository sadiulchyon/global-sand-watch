// Pure helpers shared by the browser app and scripts/check.mjs.
// Search normalisation, filtering, sorting and CSV escaping.

export function normalize(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/\b(vietnam|viet nam)\b/g, 'viet nam')
    .replace(/\b(laos|lao pdr)\b/g, 'lao pdr').replace(/\s+/g, ' ').trim();
}

export function safeUrl(value) {
  try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; }
  catch { return ''; }
}

// Enforcement steps a watch record can report, in the order they follow one another (set in scripts/adapters.mjs).
export const ENFORCEMENT_STEPS = ['Seizure', 'Arrest', 'Case or charge', 'Fine', 'Conviction or sentence'];
export const FILTER_KEYS = ['q', 'layer', 'watch', 'region', 'basin', 'country', 'category', 'env', 'material', 'illegal', 'harm', 'step', 'source', 'theme', 'stage', 'domain', 'impact', 'benefit', 'unep', 'list', 'site', 'language', 'river', 'review', 'from', 'to'];

// World regions used to group collections on the site. Basin regions in the registry are finer (e.g. "East Africa").
export const WORLD_REGIONS = ['South Asia', 'Southeast Asia', 'East Asia', 'West & Central Asia', 'Africa', 'Europe', 'Americas', 'Oceania'];
const REGION_GROUPS = {'West Asia': 'West & Central Asia', 'North & Central Asia': 'West & Central Asia', 'East Africa': 'Africa', 'West & Central Africa': 'Africa',
  'Southern Africa': 'Africa', 'North Africa': 'Africa', 'North America': 'Americas', 'Latin America & Caribbean': 'Americas'};
export function worldRegion(basinRegion) {
  const name = REGION_GROUPS[basinRegion] || basinRegion;
  return WORLD_REGIONS.includes(name) ? name : '';   // "Global" and unknown names have no world region
}

// Global North: UNCTAD's developed economies (https://unctadstat.unctad.org/EN/Classifications/DimCountries_All_Hierarchy.pdf,
// read 24 December 2026), under the names used in this archive. Every other country is counted as Global South.
export const GLOBAL_NORTH = new Set(['Bermuda', 'Canada', 'Greenland', 'United States', 'Israel', 'Japan', 'South Korea', 'Australia', 'New Zealand',
  'Albania', 'Andorra', 'Austria', 'Belarus', 'Belgium', 'Bosnia and Herzegovina', 'Bulgaria', 'Croatia', 'Cyprus', 'Czechia', 'Denmark', 'Estonia',
  'Faroe Islands', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Iceland', 'Ireland', 'Italy', 'Kosovo', 'Latvia', 'Liechtenstein', 'Lithuania',
  'Luxembourg', 'Malta', 'Moldova', 'Monaco', 'Montenegro', 'Netherlands', 'North Macedonia', 'Norway', 'Poland', 'Portugal', 'Republic of Serbia',
  'Romania', 'Russia', 'San Marino', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'Ukraine', 'United Kingdom']);

// UNEP (2026), Sand and Sustainability: An Essential Resource for Nature and Development, Executive Summary p. XIV:
// "Closing them requires coordinated action across six fronts." Labels are the report's headings; each quote is the
// first sentence under the heading. The matching rules are in scripts/adapters.mjs.
// Names of the reported-impact index; the matching rules are in scripts/adapters.mjs (IMPACTS).
export const IMPACT_NAMES = ['Bank and coastal erosion', 'Bridges, roads and embankments', 'Flooding', 'Water supply and groundwater', 'Farmland and homes', 'Fish and wildlife', 'Deaths and injuries'];

export const UNEP_REPORT = {
  title: 'Sand and Sustainability: An Essential Resource for Nature and Development',
  year: 2026, url: 'https://doi.org/10.59117/20.500.11822/49463'
};
export const UNEP = [
  {n: 1, label: 'Strategic governance and planning', page: 33, quote: 'Governments must recognise sand as a strategic asset and establish national inventories that capture its multiple values.'},
  {n: 2, label: 'Mainstream biodiversity in sand management and governance', page: 61, quote: 'Biodiversity mainstreaming requires better indicators and data, shared tools, and cross-sector collaboration to measure and monitor impacts.'},
  {n: 3, label: 'Governance across scales: Artisanal to industrial extraction', page: 43, quote: 'Formalising artisanal mining through cooperative structures, phased and scale-appropriate regulation, and targeted community oversight, while tightening corporate accountability with binding international standards and full transparency of environmental and human rights data.'},
  {n: 4, label: 'System-level environmental assessment at ecologically meaningful scales', page: 48, quote: 'Environmental governance must shift from project-based approvals to system-level assessments that capture cumulative, transboundary, and long-term effects across river basins and coastal zones.'},
  {n: 5, label: 'Financial system reform', page: 53, quote: 'Clear biodiversity and social safeguards need to be embedded in lending and guarantee processes.'},
  {n: 6, label: 'Data, transparency, accountability & social justice', page: null, quote: 'Greater transparency and community engagement are needed to strengthen sand governance.'}
];

// Outlet: the publisher's name without the notes sometimes added after it (a domain, a news agency, "(English)",
// the office that issued a notice), so that "Liberty Times (LTN)" and "Liberty Times" count as one source.
const outletStem = p => {
  const s = String(p || '').trim(), stem = s.split(/\s*[(;]|\s+—\s+|,\s+(?:account|government|media|from|via|citing|lead agency|notice)\b/i)[0].trim().replace(/[.,:]+$/, '');
  return stem || s;
};
const keyCache = new Map();
export const outletKey = p => { let k = keyCache.get(p); if (k === undefined) { k = normalize(outletStem(p)).replace(/[’‘`´]/g, "'"); keyCache.set(p, k); } return k; };
// Sets r.outlet on every record: the most common spelling among the records of each outlet.
export function setOutlets(records) {
  const seen = new Map();
  for (const r of records) {
    const k = outletKey(r.publisher), stem = outletStem(r.publisher);
    if (!seen.has(k)) seen.set(k, new Map());
    seen.get(k).set(stem, (seen.get(k).get(stem) || 0) + 1);
  }
  const name = new Map([...seen].map(([k, m]) => [k, [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
  for (const r of records) r.outlet = name.get(outletKey(r.publisher)) || '';
}

const searchCache = new WeakMap();
function corpus(r) {
  let c = searchCache.get(r);
  if (!c) {
    c = normalize([r.gid, r.title, r.titleEn, r.publisher, r.authors, r.summary, r.abstractEn?.text, r.location,
      r.countries.join(' '), (r.counties || []).join(' '), r.rivers.join(' '), r.topics.join(' '), r.themes.join(' '),
      r.materials.join(' '), (r.stages || []).join(' '), (r.domains || []).join(' '), r.reported?.amount, r.doi].join(' '));
    searchCache.set(r, c);
  }
  return c;
}

// Search terms (J. Best, 23 December 2026). Terms side by side must all appear, as with AND; OR means any of them; NOT
// (capitals only, so titles pasted in still work) leaves records out; brackets group and quotes keep a phrase together.
// AND binds tighter than OR. A term also matches inside a longer word, and one ending in -y matches its -ies plural.
// Returns a test on normalized text, or null for an empty search. Half-typed searches ("death OR") are read without the
// loose end, and AND/OR with nothing on one side is dropped.
const OPERATOR = {and: '&', or: '|', '&&': '&', '||': '|'};
function parseQuery(q) {
  const tokens = [];
  for (const [, phrase, bracket, word] of String(q ?? '').replace(/[“”„«»]/g, '"').matchAll(/"([^"]*)"?|([()])|([^\s()"]+)/g)) {
    if (bracket) { tokens.push({op: bracket}); continue; }
    const op = word && (word === 'NOT' ? '!' : OPERATOR[word.toLowerCase()]);
    if (op) { tokens.push({op}); continue; }
    const text = normalize(phrase ?? word);
    if (!text) continue;
    if (phrase !== undefined) { tokens.push({test: c => c.includes(text)}); continue; }
    const plural = /[^aeiou\W]y$/.test(text) ? text.slice(0, -1) + 'ies' : '';
    // One word can normalize to several (Vietnam: viet nam); each part must appear, as in earlier searches.
    const parts = text.split(' ');
    tokens.push({test: c => parts.every(t => c.includes(t)) || Boolean(plural) && c.includes(plural)});
  }
  let i = 0;
  const either = () => {
    const any = [];
    for (;;) {
      const t = all();
      if (t) any.push(t);
      if (tokens[i]?.op === '|') i++; else break;
    }
    return any.length > 1 ? c => any.some(t => t(c)) : any[0] || null;
  };
  const all = () => {
    const every = [];
    while (i < tokens.length && tokens[i].op !== '|' && tokens[i].op !== ')') {
      if (tokens[i].op === '&') { i++; continue; }
      const t = one();
      if (t) every.push(t);
    }
    return every.length > 1 ? c => every.every(t => t(c)) : every[0] || null;
  };
  const one = () => {
    const token = tokens[i++];
    if (token.test) return token.test;
    if (token.op === '!') {
      while (tokens[i]?.op === '&') i++;
      if (i >= tokens.length || tokens[i].op === '|' || tokens[i].op === ')') return null;
      const t = one();
      return t && (c => !t(c));
    }
    const t = either();   // an opening bracket
    if (tokens[i]?.op === ')') i++;
    return t;
  };
  const tests = [];
  while (i < tokens.length) {
    const t = either();
    if (t) tests.push(t);
    if (tokens[i]?.op === ')') i++;   // a closing bracket with no opening one
  }
  return tests.length ? c => tests.every(t => t(c)) : null;
}
let asked, answer = null;   // every record is tested against the same search, so the last one is kept
export function queryTest(q) {
  if (q !== asked) { answer = parseQuery(q); asked = q; }
  return answer;
}

export function matches(r, f, skip) {
  const found = skip === 'q' ? null : queryTest(f.q);
  if (found && !found(corpus(r))) return false;
  const is = (key, test) => skip === key || !f[key] || test(f[key]);
  return is('watch', v => r.watch === v) &&
    is('layer', v => r.layer === v) &&
    is('stage', v => (r.stages || []).includes(v)) &&
    is('domain', v => (r.domains || []).includes(v)) &&
    is('site', v => v === 'none' ? !r.place : Boolean(r.place) && (r.sites || [r.place]).some(p => `${p[0]},${p[1]}` === v)) &&   // 'none': records that name no place
    is('benefit', v => (r.benefits || []).includes(v)) &&
    is('impact', v => (r.impacts || []).includes(v)) &&
    is('unep', v => (r.unep || []).includes(Number(v))) &&
    is('list', v => (r.lists || []).includes(v)) &&
    is('region', v => (r.regions || []).includes(v)) &&
    is('basin', v => r.basins.includes(v)) &&
    is('country', v => r.countries.includes(v)) &&
    is('category', v => r.category === v) &&
    is('theme', v => r.themes.includes(v)) &&
    is('env', v => (r.environments || []).includes(v)) &&
    is('material', v => (r.materialKinds || []).includes(v)) &&
    is('illegal', () => Boolean(r.illicit)) &&
    is('harm', v => v === 'yes' ? Boolean(r.harm?.length) : (r.harm || []).includes(v)) &&
    is('step', v => (r.steps || []).includes(v)) &&
    is('source', v => outletKey(r.publisher) === outletKey(v)) &&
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

// Sort key for "River A–Z": the first entry in `rivers` that names a river. Coasts, seas,
// lakes, wadis, ponds, farmland and descriptive notes ("Unnamed river at ...") give no key,
// so those records sort after every named river.
const NOT_NAMED_RIVER = /coast|ocean|\bsea\b|seabed|marine|lake|gulf|\bbay\b|beach|island|dune|wadi|pond|agricultur|farmland|\bland\b|hill area|not named|name not given|no river|names no|does not name|unspecified|various|multiple/i;
const DESCRIPTIVE = /^(the|a|an|adjacent|near|between|several|unnamed|sites?|residents)\b/i;
const riverCollator = new Intl.Collator(undefined, {sensitivity: 'base'});
export function riverKey(r) {
  return (r.rivers || []).map(v => String(v || '').trim()).find(v => v && !NOT_NAMED_RIVER.test(v) && !DESCRIPTIVE.test(v)) || '';
}

export function sortRecords(records, sort = 'newest') {
  const keys = sort === 'river' ? new Map(records.map(r => [r, riverKey(r)])) : null;
  return [...records].sort((a, b) => {
    if (sort === 'title') return (a.titleEn || a.title).localeCompare(b.titleEn || b.title);
    if (keys) {
      const ka = keys.get(a), kb = keys.get(b);
      if (ka !== kb) { if (!ka) return 1; if (!kb) return -1; const c = riverCollator.compare(ka, kb); if (c) return c; }
      return (b.date || '').localeCompare(a.date || '') || a.gid.localeCompare(b.gid);
    }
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

// Abstracts in English for papers not written in English (owner, 24 December 2026). A translated or reprinted abstract
// is shown only where the paper's licence allows it; the rest get a fuller summary in the archive's own words.
export const ABSTRACT_KINDS = {
  translation: {label: 'Abstract in English (our translation)', note: 'Machine-assisted translation of the published abstract, made for this archive and not checked by the authors.'},
  published: {label: 'Abstract in English (as published)', note: 'English abstract published with the paper.'},
  summary: {label: 'What the abstract reports', note: 'A fuller machine-assisted summary of the abstract in our own words. The paper’s licence does not allow a translated abstract, or we found none stated.'}
};
export const LICENCES = {'cc-by': 'CC BY', 'cc-by-sa': 'CC BY-SA', 'cc-by-nc': 'CC BY-NC', 'cc-by-nc-sa': 'CC BY-NC-SA'};

export const CSV_COLUMNS = [
  ['Global ID', r => r.gid], ['Watch', r => r.watch], ['Watch record ID', r => r.sourceId],
  ['World regions', r => (r.regions || []).join('; ')], ['Basins', r => r.basins.join('; ')], ['Countries', r => r.countries.join('; ')],
  ['Location', r => r.location], ['Counties / districts', r => (r.counties || []).join('; ')], ['Rivers', r => r.rivers.join('; ')],
  ['Title (original)', r => r.title], ['Title (English)', r => r.titleEn],
  ['Publisher', r => r.publisher], ['Category', r => r.category], ['Date', r => r.date || ''],
  ['Date precision', r => r.date ? r.datePrecision || 'day' : ''], ['Date kind', r => r.dateKind], ['Language', r => r.language], ['Environment (derived)', r => (r.environments || []).join('; ')], ['Sand or gravel (derived)', r => (r.materialKinds || []).join('; ')], ['Themes (derived)', r => r.themes.join('; ')],
  ['Stages', r => (r.stages || []).join('; ')], ['Impact domains', r => (r.domains || []).join('; ')], ['Stage and domain coding', r => r.frameworkSource || ''],
  ['Reported impacts (derived)', r => (r.impacts || []).join('; ')], ['Reported benefits (reviewed)', r => (r.benefits || []).join('; ')], ['UNEP 2026 fronts (derived)', r => (r.unep || []).join('; ')], ['Reported extraction', r => r.reported?.amount || ''], ['Listed in', r => (r.evidenceBase || []).join('; ')],
  ['Topics', r => r.topics.join('; ')], ['Materials', r => r.materials.join('; ')],
  ['English summary', r => r.summary], ['Abstract in English', r => r.abstractEn?.text || ''], ['Abstract in English: kind', r => r.abstractEn ? ABSTRACT_KINDS[r.abstractEn.kind].label : ''], ['Limitations', r => r.limitations],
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
    line('N1', `Summary written for Global Sand and Gravel Watch (${r.gid || ''}); not the publisher's abstract.`),
    'ER  - '
  ].filter(Boolean).join('\r\n')).join('\r\n\r\n') + '\r\n';
}
