// Pull every live member watch's public archive and rebuild public/data/archive.json.
//
//   node scripts/sync.mjs                 fetch from each watch's archiveUrl
//   node scripts/sync.mjs --from DIR      read DIR/<watch-id>.json for member watches (offline / testing)
//
// Hosted regions and layers (watches with archivePath: Kenya, Rwanda, the research literature) are always
// read from this repository.
//
// If one watch cannot be fetched or parsed, its records from the previous global archive
// are kept and the watch is marked stale, so a single outage never empties the archive.
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {adapt} from './adapters.mjs';
import {worldRegion} from '../public/core.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const registry = JSON.parse(readFileSync(path.join(root, 'public/watches.json'), 'utf8'));
const outFile = path.join(root, 'public/data/archive.json');
const fromIndex = process.argv.indexOf('--from');
const fromDir = fromIndex > -1 ? path.resolve(process.argv[fromIndex + 1]) : null;
const previous = existsSync(outFile) ? JSON.parse(readFileSync(outFile, 'utf8')) : {records: [], watches: []};

async function load(watch) {
  if (watch.archivePath) {
    // Hosted region: its archive lives in this repository.
    const file = path.join(root, watch.archivePath);
    return {body: readFileSync(file), origin: watch.archivePath};
  }
  if (fromDir) {
    const file = path.join(fromDir, `${watch.id}.json`);
    const body = readFileSync(file);
    return {body, origin: file};
  }
  const url = `${watch.archiveUrl}?t=${Date.now()}`;
  const response = await fetch(url, {headers: {'User-Agent': 'global-sand-watch-sync', Accept: 'application/json'}});
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return {body: Buffer.from(await response.arrayBuffer()), origin: watch.archiveUrl};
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
  const hosted = Boolean(watch.archivePath);
  if (!hosted && (watch.status !== 'live' || !watch.archiveUrl)) { watchStatus.push(base); continue; }
  try {
    const {body, origin} = await load(watch);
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
    const kept = previous.records.filter(r => r.watch === watch.id);
    const prior = previous.watches?.find(w => w.id === watch.id) || {};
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

records.sort((a, b) => (b.date || '').localeCompare(a.date || '') || a.gid.localeCompare(b.gid));
const archive = {
  schemaVersion: 1,
  updated: now.slice(0, 10),
  syncedAt: now,
  watches: watchStatus,
  crossWatchDuplicates: crossWatch,
  records
};
mkdirSync(path.dirname(outFile), {recursive: true});
writeFileSync(outFile, JSON.stringify(archive) + '\n');
console.log(`Wrote ${records.length} records from ${watchStatus.filter(w => w.records).length} watches; ${crossWatch} sources shared across watches.`);
if (watchStatus.some(w => w.stale)) process.exitCode = 0; // stale data is reported, not fatal
