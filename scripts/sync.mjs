// Rebuild the site's archive (public/data/archive-index.json and public/data/archive/) from the archives kept in this
// repository. Also writes the whole archive to public/data/archive.json, which is not in version control.
//
//   node scripts/sync.mjs
//
// Every watch (countries, basins and the research literature) is read from its archivePath under watches/.
// Nothing is fetched from other sites.
//
// If one archive cannot be parsed, its records from the previous global archive
// are kept and the watch is marked stale, so a single bad file never empties the archive.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {adapt, stepsFor, STEPS, SENTENCE_STEP, MATERIAL_KINDS} from './adapters.mjs';
import {readArchive, writeArchive} from './archive-data.mjs';
import {sortRecords} from '../public/archive-parts.js';
import {worldRegion} from '../public/core.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const registry = JSON.parse(readFileSync(path.join(root, 'public/watches.json'), 'utf8'));
// The previous archive is needed only when a watch cannot be read. It may itself be unreadable after a merge conflict in
// the generated files; those are then rebuilt whole.
let previousArchive;
const previous = () => previousArchive ||= readArchive();

function load(watch) {
  if (!watch.archivePath) throw new Error('no archivePath');
  const file = path.join(root, watch.archivePath);
  return {body: readFileSync(file), origin: watch.archivePath};
}

function canonicalUrl(value) {
  try {
    const u = new URL(value);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/i.test(key)) u.searchParams.delete(key);
    return (u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search).toLowerCase();
  } catch { return ''; }
}

const now = new Date().toISOString();
const records = [];
const watchStatus = [];
for (const watch of registry.watches) {
  const base = {id: watch.id, status: watch.status, records: 0};
  if (!watch.archivePath) { watchStatus.push(base); continue; }
  try {
    const {body, origin} = load(watch);
    const archive = JSON.parse(body.toString('utf8'));
    const {records: adapted, excluded} = adapt(archive, watch);
    records.push(...adapted);
    watchStatus.push({
      ...base, records: adapted.length, excluded,
      upstreamUpdated: archive.updated || archive.runs?.[0]?.finishedAt?.slice(0, 10) || null,
      upstreamRecords: archive.records.length,
      sha256: createHash('sha256').update(body).digest('hex'),
      fetchedAt: now, origin, stale: false
    });
    console.log(`${watch.id}: ${adapted.length} records${excluded ? ` (${excluded} excluded by decision)` : ''}`);
  } catch (error) {
    const kept = previous().records.filter(r => r.watch === watch.id);
    const prior = previous().watches?.find(w => w.id === watch.id) || {};
    records.push(...kept);
    watchStatus.push({...prior, ...base, records: kept.length, stale: true, error: String(error.message || error)});
    console.warn(`::warning::${watch.id}: ${error.message || error}; kept ${kept.length} previous records`);
  }
}

// The same article can be filed by two watches (e.g. a regional story). Keep both records,
// since each watch's summary and review are its own, but link them so counts can be read carefully.
// A study is the same source whether a watch filed its publisher page or its DOI, so DOIs are matched too.
const doiOf = r => (String(r.doi || '').match(/10\.\d{4,9}\/\S+/) || String(r.url || '').match(/doi\.org\/(10\.\d{4,9}\/\S+)/i)?.slice(1) || [''])[0].toLowerCase().replace(/[.,;)]+$/, '');
const bySource = new Map();
const file = (key, r) => { if (!key) return; if (!bySource.has(key)) bySource.set(key, new Set()); bySource.get(key).add(r); };
for (const r of records) {
  delete r.alsoIn;
  file(canonicalUrl(r.url), r);
  const doi = doiOf(r);
  file(doi && `doi:${doi}`, r);
}
const linked = new Map();
for (const group of bySource.values()) {
  if (new Set([...group].map(r => r.watch)).size < 2) continue;
  for (const r of group) {
    if (!linked.has(r)) linked.set(r, new Set());
    for (const o of group) if (o !== r && o.watch !== r.watch) linked.get(r).add(o.gid);
  }
}
for (const [r, others] of linked) r.alsoIn = [...others].sort();
const crossWatch = new Set([...linked.keys()].map(r => [r.gid, ...r.alsoIn].sort()[0])).size;

// World region(s) of each record, from the regions of its basins; used to group and filter collections.
const regionOfBasin = Object.fromEntries(registry.basins.map(b => [b.id, worldRegion(b.region)]));
for (const r of records) r.regions = [...new Set(r.basins.map(b => regionOfBasin[b]).filter(Boolean))];

// Reported benefits: a reviewed list (lenses/benefits.json), not a rule, because keyword rules mistake lost jobs and
// lost revenue for benefits.
const benefitsFile = path.join(root, 'lenses/benefits.json');
const benefitLens = existsSync(benefitsFile) ? JSON.parse(readFileSync(benefitsFile, 'utf8')) : {records: {}, categories: []};
for (const r of records) r.benefits = benefitLens.records[r.gid] || [];

// People killed or injured: a reviewed list (lenses/casualties.json, candidates from tools/casualties/candidates.mjs),
// not a rule, because keyword rules also catch dead rivers, fish kills, death threats and laws on deaths.
const harmFile = path.join(root, 'lenses/casualties.json');
const harmLens = existsSync(harmFile) ? JSON.parse(readFileSync(harmFile, 'utf8')) : {records: {}, kinds: []};
for (const r of records) r.harm = harmLens.records[r.gid]?.kinds || [];

// Enforcement steps a watch record reports. Seizure, arrest, case and fine are read by rule (stepsFor in adapters.mjs);
// convictions and sentences come from a list read by hand (lenses/enforcement.json, candidates from
// tools/enforcement/candidates.mjs), because most keyword matches for prison terms describe what a law allows.
// The archive also carries which countries' laws were read and which of them provide prison (policy/insights.json),
// so Insights can set what is reported beside what the law allows.
const stepFile = path.join(root, 'lenses/enforcement.json');
const stepLens = existsSync(stepFile) ? JSON.parse(readFileSync(stepFile, 'utf8')) : {records: {}};
for (const r of records) r.steps = r.layer === 'Watch records' ? [...stepsFor(r), ...(stepLens.records[r.gid] ? [SENTENCE_STEP] : [])] : [];
const lawFile = path.join(root, 'policy/insights.json');
const lawInsights = existsSync(lawFile) ? JSON.parse(readFileSync(lawFile, 'utf8')) : {tools: []};
const lawCountry = id => { const f = path.join(root, 'policy/documents', id + '.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).country : null; };
const lawIds = [...new Set(lawInsights.tools.flatMap(t => t.countries))];
const prisonIds = lawInsights.tools.find(t => t.id === 'prison')?.countries || [];

// Materials read in the source page where the record's own words name none (lenses/material-confirmed.json), and tags
// a reader found wrong for one record (lenses/tag-corrections.json).
const lens = f => { const p = path.join(root, 'lenses', f); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).records : {}; };
const materialRead = lens('material-confirmed.json');
const tagFixes = lens('tag-corrections.json');
for (const r of records) {
  const read = materialRead[r.gid]?.kinds;
  if (read) r.materialKinds = MATERIAL_KINDS.filter(k => read.includes(k) || (k !== 'Other or unspecified' && r.materialKinds.includes(k)));
  const fix = tagFixes[r.gid];
  for (const [key, values] of Object.entries(fix?.remove || {})) r[key] = r[key].filter(v => !values.includes(v));
  if (fix?.set) Object.assign(r, fix.set);
}

// Extraction figures: each research record's amount field read by hand into separate figures with unit, period and scale
// (lenses/extraction-figures.json), so the Insights page can put them on common units (public/extraction.js).
const figuresFile = path.join(root, 'lenses/extraction-figures.json');
const figureLens = existsSync(figuresFile) ? JSON.parse(readFileSync(figuresFile, 'utf8')) : {figures: []};
const figuresBy = new Map();
for (const {id, ...f} of figureLens.figures) { const gid = `literature:${id}`; if (!figuresBy.has(gid)) figuresBy.set(gid, []); figuresBy.get(gid).push(f); }
for (const r of records) { if (figuresBy.has(r.gid)) r.figures = figuresBy.get(r.gid); else delete r.figures; }

// Reported places: an approximate point per watch record, matched from its location text by scripts/geo/match_places.py.
const placesFile = path.join(root, 'lenses/places.json');
const places = existsSync(placesFile) ? JSON.parse(readFileSync(placesFile, 'utf8')).records : {};
for (const r of records) { if (places[r.gid]) r.place = places[r.gid]; else delete r.place; delete r.sites; }
// Records naming districts but no single place: a point at the centre of each district named (also match_places.py).
const districtsFile = path.join(root, 'lenses/place-districts.json');
const districtPts = existsSync(districtsFile) ? JSON.parse(readFileSync(districtsFile, 'utf8')).records : {};
for (const r of records) {
  const d = !r.place && r.layer === 'Watch records' ? districtPts[r.gid] : null;
  if (!d?.length) continue;
  r.place = d[0];
  if (d.length > 1) r.sites = d;
}
// Records the place lists miss: one locality from Overture Maps that the record names (scripts/geo/overture_places.py).
const overtureFile = path.join(root, 'lenses/place-overture.json');
const overturePts = existsSync(overtureFile) ? JSON.parse(readFileSync(overtureFile, 'utf8')).records : {};
for (const r of records) if (!r.place && r.layer === 'Watch records' && overturePts[r.gid]) r.place = overturePts[r.gid];
// Places read in each record's saved source page, with the sentence that names them (lenses/place-page-hints.json).
const pagePts = {};
for (const f of ['lenses/place-page-hints.json', 'lenses/place-page-hints-2.json'])
  if (existsSync(path.join(root, f))) Object.assign(pagePts, JSON.parse(readFileSync(path.join(root, f), 'utf8')).records);
for (const r of records) if (!r.place && r.layer === 'Watch records' && pagePts[r.gid]?.point) r.place = pagePts[r.gid].point;
// Study sites of the research papers: one or more points per paper, matched by scripts/geo/match_study_sites.py.
// The first is the paper's place; `sites` lists them all where there are several.
const studyFile = path.join(root, 'lenses/study-sites.json');
const studySites = existsSync(studyFile) ? JSON.parse(readFileSync(studyFile, 'utf8')).records : {};
for (const r of records) {
  const s = r.layer === 'Research literature' ? studySites[r.gid] : null;
  if (!s?.length) continue;
  r.place = s[0];
  if (s.length > 1) r.sites = s;
}

// Citation counts of the research papers, for the Influential papers page: OpenAlex cited_by_count, fetched by
// tools/literature/citations.py into lenses/citations.json (Google Scholar has no open interface).
const citeFile = path.join(root, 'lenses/citations.json');
const citeLens = existsSync(citeFile) ? JSON.parse(readFileSync(citeFile, 'utf8')) : {counts: {}, missing: []};
for (const r of records) {
  const c = r.gid.startsWith('literature:') ? citeLens.counts[r.gid.slice(11)] : null;
  if (c) r.citedBy = c.citedBy; else delete r.citedBy;
}

// Construction-mineral demand by country (lenses/sand-demand.json, built by scripts/demand/build_demand.py), for the
// Sand demand section of Insights (the map's Mineral use shading was removed, owner, 21 December 2026). External data, not archive evidence.
const demandFile = path.join(root, 'lenses/sand-demand.json');
const demand = existsSync(demandFile) ? JSON.parse(readFileSync(demandFile, 'utf8')) : null;

sortRecords(records);
const archive = {
  schemaVersion: 1,
  updated: now.slice(0, 10),
  syncedAt: now,
  watches: watchStatus,
  crossWatchDuplicates: crossWatch,
  benefits: {about: benefitLens.about, reviewed: benefitLens.reviewed, categories: benefitLens.categories},
  harm: {about: harmLens.about, reviewed: harmLens.reviewed, kinds: harmLens.kinds},
  enforcement: {about: stepLens.about, reviewed: stepLens.reviewed, steps: [...STEPS.map(([name]) => name), SENTENCE_STEP], lawsRead: lawInsights.countries || 0, prison: prisonIds.map(lawCountry).filter(Boolean).sort()},
  citations: {source: citeLens.source, retrieved: citeLens.retrieved, counted: Object.keys(citeLens.counts).length},
  figures: {reviewed: figureLens.reviewed, density: figureLens.density, densityNote: figureLens.densityNote, trends: figureLens.trends, excluded: (figureLens.excluded || []).length},
  ...(demand ? {demand} : {}),
  records
};
const parts = writeArchive(archive);
console.log(`Wrote ${records.length} records from ${watchStatus.filter(w => w.records).length} watches; ${crossWatch} sources shared across watches; ${parts.length} files.`);
if (watchStatus.some(w => w.stale)) process.exitCode = 0; // stale data is reported, not fatal
