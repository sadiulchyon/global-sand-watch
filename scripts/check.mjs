// Validate the registry, the aggregated archive, the adapters and the browser helpers.
// Run before every build: node scripts/check.mjs
import assert from 'node:assert/strict';
import {countrySelection, comparisonRows, documentDate, indexPolicies, searchPolicies} from '../public/policy-data.js';
import {compareThemes, countryMix, themeShifts, histories, benefitRows, extractionRows} from '../public/analysis.js';
import {readFileSync, existsSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {readArchive, hashOf} from './archive-data.mjs';
import {PART_SIZE, splitRecords} from '../public/archive-parts.js';
import {fileURLToPath} from 'node:url';
import {adapt, stepsFor, riverFacet, themesFor, lensesFor, listsFor, environmentsFor, materialKindsFor, ENVIRONMENTS, MATERIAL_KINDS, SOURCE_LISTS, CATEGORIES, STAGES, DOMAINS, UNEP_FRONTS, IMPACTS} from './adapters.mjs';
import {normalize as normalizeFigure, SCALES} from '../public/extraction.js';
import {ABSTRACT_KINDS, LICENCES, UNEP, IMPACT_NAMES, ENFORCEMENT_STEPS, WORLD_REGIONS, worldRegion, csv, dateLabel, filterRecords, facetCounts, normalize, queryTest, ris, safeUrl, sortRecords} from '../public/core.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(path.join(root, p), 'utf8');
let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// Registry
const registry = JSON.parse(read('public/watches.json'));
const basinIds = new Set(registry.basins.map(b => b.id));
ok(basinIds.size === registry.basins.length, 'basin ids are unique');
ok(new Set(registry.watches.map(w => w.id)).size === registry.watches.length, 'watch ids are unique');
const stageNames = STAGES.map(x => x[0]), domainNames = DOMAINS.map(x => x[0]);
for (const w of registry.watches) {
  ok(['live', 'planned', 'paused'].includes(w.status), `${w.id}: known status`);
  ok(w.basins.every(b => basinIds.has(b)) && basinIds.has(w.defaultBasin), `${w.id}: basins exist`);
  if (w.archivePath) {
    ok(w.hosted && existsSync(path.join(root, w.archivePath)), `${w.id}: hosted archive file exists`);
    const hostedArchive = JSON.parse(read(w.archivePath));
    ok(hostedArchive.schemaVersion === 1 && Array.isArray(hostedArchive.records), `${w.id}: hosted archive shape`);
    for (const r of hostedArchive.records) {
      ok(new RegExp(`^${w.prefix}-(\\d{3,}|[0-9a-f]{16})$`).test(r.id), `${w.id}: record id ${r.id}`);
      ok(r.countries.every(c => w.countries.includes(c)) && r.basins.every(b => w.basins.includes(b)), `${r.id}: country and basin belong to ${w.id}`);
      ok(r.date === null ? /\S/.test(r.dateKind) : /\S/.test(r.dateEvidence), `${r.id}: date has evidence, or says why there is none`);
      ok(typeof r.review === 'string' && r.review && typeof r.summary === 'string' && r.summary.length > 40, `${r.id}: review and summary`);
      if (w.kind === 'literature') {
        ok(Array.isArray(r.evidenceBase) && r.evidenceBase.length, `${r.id}: says where the source was listed`);
        const a = r.abstractEn;
        ok(!a || (r.language !== 'English' && ABSTRACT_KINDS[a.kind] && a.text.length > 150 && (a.kind === 'summary' ? !a.licence : LICENCES[a.licence])), `${r.id}: abstract in English has a known kind, and a licence that allows it unless it is our own summary`);
        ok(!r.doi || /^10\.\d{4,9}\/\S+$/.test(r.doi), `${r.id}: DOI format`);
        ok(r.date === null || ['day', 'month', 'year'].includes(r.datePrecision), `${r.id}: date precision`);
        if (r.frameworkSource) ok(r.stages.every(x => stageNames.includes(x)) && r.domains.every(x => domainNames.includes(x)), `${r.id}: framework coding uses known stages and domains`);
      }
    }
    if (hostedArchive.records.length) ok(w.status === 'live', `${w.id}: has records so status should be live`);
    const removedPath = `watches/${w.id}/removed.json`;
    if (existsSync(path.join(root, removedPath))) {
      const gone = JSON.parse(read(removedPath)), ids = new Set(gone.map(x => x.id)), urls = new Set(gone.map(x => x.url));
      ok(hostedArchive.records.every(r => !ids.has(r.id) && !urls.has(r.url)), `${w.id}: removed records stay removed`);
    }
  } else ok(w.status !== 'live', `${w.id}: a live watch has an archive in this repository`);
  ok(!w.archiveUrl && !w.siteUrl && !w.repositoryUrl, `${w.id}: reads nothing from other sites`);
  if (w.collectionPlan) {
    ok(existsSync(path.join(root, w.collectionPlan)), `${w.id}: collection plan file exists`);
    const plan = JSON.parse(read(w.collectionPlan));
    ok(plan.watch === w.id && plan.basins.every(b => basinIds.has(b.id)), `${w.id}: plan matches registry`);
  }
}
for (const b of registry.basins) {
  ok(b.covered.every(c => b.countries.includes(c)), `${b.id}: covered countries are basin countries`);
  // Scopes with no single place on the map (global and multi-region studies) have no pin.
  if (b.pin === null) ok(b.layer === 'literature' && !b.countries.length, `${b.id}: only place-less research scopes may omit a pin`);
  else ok(b.pin.length === 2 && Math.abs(b.pin[0]) <= 180 && Math.abs(b.pin[1]) <= 90, `${b.id}: pin is lon/lat`);
  ok(typeof b.region === 'string' && b.region && typeof b.name === 'string' && b.name, `${b.id}: has a name and region`);
}

// Archive
const archive = readArchive();
// The archive is kept in parts (public/archive-parts.js): the index lists every file, nothing is lost or left over, and
// no file comes near GitHub's limit of 100 MB.
{
  const index = JSON.parse(read('public/data/archive-index.json'));
  const expected = splitRecords([...archive.records]);
  ok(index.parts.length === expected.length && expected.every((p, i) => index.parts[i].file === `archive/${p.name}.json`), 'archive parts: files are as split');
  ok(readdirSync(path.join(root, 'public/data/archive')).filter(f => f.endsWith('.json')).length === index.parts.length, 'archive parts: no leftover files');
  for (const [i, p] of index.parts.entries()) {
    const text = read(`public/data/${p.file}`);
    ok(hashOf(text) === p.hash, `${p.file}: hash matches the index`);
    ok(p.records === expected[i]?.records.length && p.records <= PART_SIZE, `${p.file}: record count matches the index`);
    ok(Buffer.byteLength(text) < 50e6, `${p.file}: under 50 MB`);
  }
  ok(archive.records.length === index.watches.reduce((n, w) => n + w.records, 0), 'archive parts: every record is in a file');
}
const watchIds = new Set(registry.watches.map(w => w.id));
const gids = new Set();
for (const r of archive.records) {
  ok(!gids.has(r.gid), `unique gid ${r.gid}`); gids.add(r.gid);
  ok(watchIds.has(r.watch) && r.gid === `${r.watch}:${r.sourceId}`, `${r.gid}: watch and gid agree`);
  ok(r.basins.length && r.basins.every(b => basinIds.has(b)), `${r.gid}: known basin`);
  ok(CATEGORIES.includes(r.category), `${r.gid}: known category ${r.category}`);
  ok(r.date === null || /^\d{4}-\d{2}-\d{2}$/.test(r.date), `${r.gid}: ISO date or null`);
  ok(typeof r.title === 'string' && r.title.trim(), `${r.gid}: has title`);
  ok(typeof r.summary === 'string', `${r.gid}: summary is text`);
  ok(!r.url || safeUrl(r.url), `${r.gid}: url is http(s)`);
  for (const k of ['countries', 'rivers', 'topics', 'themes', 'materials', 'stages', 'domains', 'unep', 'impacts', 'benefits', 'harm', 'steps', 'environments', 'materialKinds']) ok(Array.isArray(r[k]), `${r.gid}: ${k} is a list`);
  ok(r.environments.length && r.environments.every(v => ENVIRONMENTS.includes(v)) && r.materialKinds.length && r.materialKinds.every(v => MATERIAL_KINDS.includes(v)), `${r.gid}: environment and material are known values`);
  ok(['Watch records', 'Research literature'].includes(r.layer), `${r.gid}: layer`);
  for (const g of r.alsoIn || []) ok(g !== r.gid, `${r.gid}: alsoIn does not point at itself`);
}
// One record per source (owner, 19 December 2026). A research paper (by DOI or title) is held once on the whole site:
// if it is in the literature layer it stays there, and a watch's copy is taken out with tools/press/remove.py after
// moving any tags it adds. A press or official page may be held once per watch; two country watches may each file the
// same page (they must, since a watch's records carry its own country), and sync links them with alsoIn.
{
  const {canonicalUrl: canon} = await import('../collector/search-plan.mjs');
  const doiKey = r => (String(r.doi || '').match(/10\.\d{4,9}\/\S+/) || String(r.url || '').match(/(10\.\d{4,9}\/[^\s?#]+)/)?.slice(1) || [''])[0].toLowerCase().replace(/\.(html?|pdf|xml)$/, '').replace(/[.,;)/]+$/, '');
  const urlKey = r => r.url ? canon(r.url).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '') : '';
  const titleKey = r => String(r.titleEn || r.title || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const seen = new Map();
  const claim = (key, r) => {
    if (!key) return;
    const prior = seen.get(key);
    ok(!prior, `duplicate source: ${r.gid} and ${prior?.gid} share ${key}; keep one record (literature first) and remove the other with tools/press/remove.py`);
    seen.set(key, r);
  };
  for (const r of archive.records) {
    const research = r.category === 'Research' || r.watch === 'literature';
    claim(urlKey(r) && (research ? `url:${urlKey(r)}` : `url in ${r.watch}:${urlKey(r)}`), r);
    claim(doiKey(r) && `doi:${doiKey(r)}`, r);
    if (research) {
      const t = titleKey(r);
      if (t.length >= 30) claim(`research title:${t}`, r);
    }
  }
}
for (const w of archive.watches) {
  const n = archive.records.filter(r => r.watch === w.id).length;
  ok(n === w.records, `${w.id}: record count matches status (${n})`);
  const reg = registry.watches.find(x => x.id === w.id);
  if (reg?.status === 'live' && !w.stale) ok(w.records > 0, `${w.id}: live watch contributed records`);
}

// Adapters on fixtures
const kept = adapt({records: [{id: 'BSW-001', title: 'T', countries: 'Bangladesh', basins: ['se-bangladesh-hill-rivers'], rivers: 'Halda River; Karnaphuli', materials: 'sand; soil', topics: ['illegal extraction'], date: '2026-01-02', summary: 'S', review: 'Accepted'}]}, registry.watches.find(w => w.id === 'bangladesh'));
ok(kept.records[0].gid === 'bangladesh:BSW-001' && kept.records[0].basins[0] === 'se-bangladesh-hill-rivers' && kept.records[0].review === 'Accepted', 'global adapter keeps ids, basins and review');
ok(kept.records[0].rivers.join() === 'Halda,Karnaphuli' && kept.records[0].materials.join() === 'Sand,Soil', 'river and material lists are normalised and split');
ok(kept.records[0].themes.includes('Illegal extraction'), 'themes derived');
ok(riverFacet('Not named') === '' && riverFacet('Padma River') === 'Padma', 'river facet cleanup');
ok(!themesFor('Erosion threatens the river').includes('Violence & intimidation'), 'threatens is not violence');
ok(!themesFor('Benthic community structure').includes('Livelihoods & community conflict') && themesFor('Community protests dredging').includes('Livelihoods & community conflict'), 'a benthic community is not a human one');
ok(!themesFor('Impact of urban growth on a refined model').some(t => /Policy|Enforcement/.test(t)) && themesFor('Mining Act amended; court bans dredging').includes('Policy, law & courts'), 'impact, urban and refined are not Act, ban and fine');
const lens = lensesFor({topics: ['Illegal extraction', 'Riverbank erosion'], materials: ['Sand'], titleEn: 'Mobile court fines dredger owners'});
ok(lens.stages.includes('Impacts') && lens.stages.includes('Management') && lens.domains.includes('Hydrogeomorphic') && lens.frameworkSource === 'derived', 'stages and domains derived for watch records');
ok(lens.unep.includes(3) && !lens.unep.includes(5), 'UNEP front index');
const coded = lensesFor({topics: ['erosion'], title: 'T', stages: ['Extent'], domains: [], frameworkSource: 'review table'});
ok(coded.stages.join() === 'Extent' && coded.domains.length === 0 && coded.frameworkSource === 'review table', 'review coding is kept, not re-derived');
ok(IMPACTS.map(x => x[0]).join('|') === IMPACT_NAMES.join('|'), 'impact names in the browser match the indexing rules');
ok(lensesFor({topics: [], titleEn: 'Bridge pillars exposed as riverbank erodes; two boys drown'}).impacts.join('|') === 'Bank and coastal erosion|Bridges, roads and embankments|Deaths and injuries', 'reported impacts derived');
ok(environmentsFor({siteType: 'estuary'}).join() === 'Estuary & delta' && environmentsFor({siteType: 'beach'}).join() === 'Coast & sea', 'environment from site type');
ok(environmentsFor({siteType: 'mixed', title: 'Illegal miners on notice', location: 'Kisumu', rivers: ['Lake Victoria shore'], topics: []}).join() === 'Lake & wetland', 'a lake shore is not the coast');
ok(environmentsFor({title: 'Police refer extraction to prosecutor', location: 'Zvornik', rivers: ['Drina'], topics: []}).join() === 'River', 'a named river places a record on a river');
ok(environmentsFor({title: 'Sand mined at Homa Bay', location: 'Homa Bay County', rivers: [], topics: []}).join() === 'Not identified' && environmentsFor({title: 'Sand dredged off Ivory Coast city', rivers: [], topics: []}).join() === 'Not identified', 'Homa Bay and Ivory Coast are not coasts');
ok(materialKindsFor({title: 'Sand and gravel mix seized'}).join() === 'Sand,Gravel' && materialKindsFor({summary: 'Boulders lifted from the riverbed'}).join() === 'Gravel' && materialKindsFor({title: 'Aggregates hauled', materials: ['Gravel']}).join() === 'Other or unspecified', 'sand and gravel indexed from the record text only');
ok(!lensesFor({topics: [], titleEn: 'Fishermen protest as well as farmers'}).impacts.some(x => /Water|Fish/.test(x)), 'fishermen and as well are not fish or wells');
const benefitLens = JSON.parse(read('lenses/benefits.json'));
const benefitNames = benefitLens.categories.map(c => c.name);
for (const [gid, kinds] of Object.entries(benefitLens.records)) ok(archive.records.some(r => r.gid === gid) && kinds.length && kinds.every(k => benefitNames.includes(k)), `benefits: ${gid} exists and uses known kinds`);
ok(archive.records.filter(r => r.benefits.length).length >= Object.keys(benefitLens.records).length && archive.benefits?.categories?.length === benefitNames.length, 'benefits merged into the archive');
const harmLens = JSON.parse(read('lenses/casualties.json'));
const recordByGid = new Map(archive.records.map(r => [r.gid, r]));
const squash = t => String(t || '').replace(/\s+/g, ' ');
for (const [gid, h] of Object.entries(harmLens.records)) {
  const r = recordByGid.get(gid);
  ok(r && h.kinds.length && h.kinds.every(k => harmLens.kinds.includes(k)), `casualties: ${gid} exists and uses known kinds`);
  ok(r && squash([r.titleEn || r.title, r.summary].join(' ')).includes(squash(h.words)), `casualties: ${gid} words are in the record`);
}
for (const gid of Object.keys(harmLens.setAside || {})) ok(!harmLens.records[gid], `casualties: ${gid} is not both kept and set aside`);
ok(archive.records.filter(r => r.harm.length).length === Object.keys(harmLens.records).length, 'casualties merged into the archive');
for (const [gid, m] of Object.entries(JSON.parse(read('lenses/material-confirmed.json')).records)) {
  const r = archive.records.find(x => x.gid === gid);
  ok(r && m.words && m.kinds.length && m.kinds.every(k => ['Sand', 'Gravel'].includes(k) && r.materialKinds.includes(k)), `material read in the source: ${gid} exists, keeps the page's words and carries the kinds`);
}
for (const [gid, c] of Object.entries(JSON.parse(read('lenses/tag-corrections.json')).records)) {
  const r = archive.records.find(x => x.gid === gid);
  ok(r && c.reason && Object.entries(c.remove || {}).every(([k, v]) => v.every(x => !r[k].includes(x))) && Object.entries(c.set || {}).every(([k, v]) => r[k] === v), `tag correction applied: ${gid}`);
}
const stepLens = JSON.parse(read('lenses/enforcement.json'));
for (const [gid, s] of Object.entries(stepLens.records)) {
  const r = recordByGid.get(gid);
  ok(r && r.layer === 'Watch records' && squash([r.titleEn || r.title, r.summary].join(' ')).includes(squash(s.words)), `enforcement: ${gid} is a watch record and its words are in the record`);
}
for (const gid of Object.keys(stepLens.setAside || {})) ok(!stepLens.records[gid], `enforcement: ${gid} is not both kept and set aside`);
ok(archive.records.filter(r => r.steps.includes(archive.enforcement.steps.at(-1))).length === Object.keys(stepLens.records).length, 'convictions and sentences merged into the archive');
ok(archive.enforcement.steps.join() === ENFORCEMENT_STEPS.join(), 'the site lists the enforcement steps the build sets');
ok(archive.records.every(r => r.steps.every(s => archive.enforcement.steps.includes(s))) && archive.enforcement.prison.length > 0, 'enforcement steps use known names and the prison list is filled');
ok(stepsFor({summary: 'Police seized two dredgers and arrested three men in May.'}).join() === 'Seizure,Arrest' && !stepsFor({summary: 'Offenders face a fine of up to Tk 10 lakh. No arrests were made, and residents demanded the seizure of the dredgers.'}).length, 'enforcement steps count only what is stated as done');
if (existsSync(path.join(root, 'lenses/extraction-figures.json'))) {   // extraction figures read from each record's own amount field
  const lens = JSON.parse(read('lenses/extraction-figures.json'));
  const byGid = new Map(archive.records.map(r => [r.gid, r]));
  const scales = SCALES.map(([s]) => s), kinds = ['rate', 'total', 'day', 'month', 'single'], units = ['m3', 't', 'ton', 'ft3'];
  const acts = ['dredging', 'licensed', 'illegal', 'export', 'demand', 'production'];
  const num = v => Array.isArray(v) ? v.length === 2 && v.every(x => x > 0) && v[0] <= v[1] : v > 0;
  for (const f of [...lens.figures, ...lens.excluded]) {
    const r = byGid.get(`literature:${f.id}`);
    ok(r && f.text && r.reported?.amount?.includes(f.text), `extraction figures: ${f.id} "${f.text}" is in the record's amount field`);
  }
  for (const f of lens.figures) ok(scales.includes(f.scale) && kinds.includes(f.kind) && units.includes(f.unit) && num(f.v) && (!f.t || num(f.t)) &&
    (!f.act || acts.includes(f.act)) && (!f.trend || f.trend in lens.trends) && (!f.years || f.years[0] <= (f.years[1] ?? 9999)) && f.place,
    `extraction figures: ${f.id} "${f.text}" is well formed`);
  const withAmount = archive.records.filter(r => r.layer === 'Research literature' && r.reported?.amount);
  const seen = new Set([...lens.figures, ...lens.excluded].map(f => `literature:${f.id}`));
  ok(withAmount.every(r => seen.has(r.gid)), 'extraction figures: every research record with an amount has been read');
  ok(archive.records.filter(r => r.figures).length === new Set(lens.figures.map(f => f.id)).size, 'extraction figures merged into the archive');
  // Arithmetic: a yearly rate, a period average over inclusive years, a stated density, a stated tonnage, a per-day total.
  const n = f => normalizeFigure({place: 'x', scale: 'river', ...f});
  ok(n({kind: 'rate', v: 31e6, unit: 'm3', rho: 1.6}).t[0] === 31e6 * 1.6 && !n({kind: 'rate', v: 31e6, unit: 'm3', rho: 1.6}).assumed, 'extraction: stated density');
  ok(n({kind: 'rate', v: 10, unit: 'm3'}).assumed && n({kind: 'rate', v: 10, unit: 'm3'}).t[0] === 16, 'extraction: declared density flagged');
  ok(Math.abs(n({kind: 'total', v: 756.3e6, unit: 't', years: [2004, 2020]}).t[0] - 44.49e6) < .01e6, 'extraction: period average uses inclusive years (LIT-0055: 756.3 Mt, 44.5 Mt/yr)');
  ok(n({kind: 'total', v: 200e6, unit: 'm3', years: [1998, 2008], over: {years: 10}}).t[0] === 32e6, 'extraction: a stated duration wins');
  ok(n({kind: 'rate', v: 9e6, unit: 'm3', t: 17e6}).t[0] === 17e6 && n({kind: 'total', v: 110, unit: 't', over: {days: 11}}).per === 'day', 'extraction: stated tonnage and per-day totals');
  ok(n({kind: 'single', v: 5, unit: 't'}).per === null && n({kind: 'total', v: 5, unit: 't', years: [2000, null]}).per === null, 'extraction: no period, no rate');
}
const placesPath = path.join(root, 'lenses/places.json');
if (existsSync(placesPath)) {
  const placed = JSON.parse(read('lenses/places.json')).records;
  for (const [gid, p] of Object.entries(placed)) ok(Array.isArray(p) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && typeof p[2] === 'string' && typeof p[3] === 'string', `places: ${gid} has a point`);
  ok(archive.records.filter(r => r.place).length >= Object.keys(placed).length * .99, 'places merged into the archive');
  const dPath = path.join(root, 'lenses/place-districts.json');
  if (existsSync(dPath)) for (const [gid, pts] of Object.entries(JSON.parse(read('lenses/place-districts.json')).records))
    ok(!placed[gid] && Array.isArray(pts) && pts.length >= 1 && pts.length <= 12 && pts.every(p => Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && p[2] === 'district' && typeof p[3] === 'string'), `district points: ${gid} has district centres and no single point`);
  for (const pgFile of ['lenses/place-page-hints.json', 'lenses/place-page-hints-2.json']) if (existsSync(path.join(root, pgFile))) for (const [gid, h] of Object.entries(JSON.parse(read(pgFile)).records))
    ok(!placed[gid] && typeof h.sentence === 'string' && h.sentence.length > 10 && typeof h.place === 'string' && (!h.point || (Math.abs(h.point[0]) <= 90 && Math.abs(h.point[1]) <= 180 && typeof h.point[3] === 'string')), `page place: ${gid} is unplaced and keeps the page sentence that names it`);
  const oPath = path.join(root, 'lenses/place-overture.json');
  if (existsSync(oPath)) {
    const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[đð]/g, 'd').replace(/ł/g, 'l').replace(/ø/g, 'o').replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();
    const byGid = new Map(archive.records.map(r => [r.gid, r]));
    for (const [gid, p] of Object.entries(JSON.parse(read('lenses/place-overture.json')).records))
      ok(!placed[gid] && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && typeof p[3] === 'string' && fold(byGid.get(gid)?.location).includes(fold(p[3])), `Overture point: ${gid} is unplaced and its place is named in its location`);
  }
  if (existsSync(path.join(root, 'lenses/place-hints.json'))) {   // places read from each record's own text: every name must be in it
    const byGid = new Map(archive.records.map(r => [r.gid, r]));
    const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
    for (const [gid, hint] of Object.entries(JSON.parse(read('lenses/place-hints.json')).records)) {
      const r = byGid.get(gid), text = r ? plain([r.location, r.titleEn || r.title, r.summary].join(' ')) : '';
      ok(r && hint.split(',').every(part => text.includes(plain(part.trim()))), `place hints: ${gid} names only places in its own text`);
    }
  }
  if (existsSync(path.join(root, 'lenses/study-site-hints.json'))) {   // study sites read from each paper's own text: every name must be in it
    const byGid = new Map(archive.records.map(r => [r.gid, r]));
    const plain = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');
    for (const [id, sites] of Object.entries(JSON.parse(read('lenses/study-site-hints.json')).records)) {
      const r = byGid.get(`literature:${id}`), text = r ? plain([r.location, r.titleEn || r.title, r.summary].join(' ')) : '';
      // A site read from the abstract or full text must be named in its quoted sentence; a last part naming the country may come from the record.
      const named = site => typeof site === 'string' ? site.split(',').every(part => text.includes(plain(part.trim()))) :
        site.quote && site.from && ('lat' in site ? /°|degrees|-?\d+\.\d{3,}/.test(site.quote) && Math.abs(site.lat) <= 90 && Math.abs(site.lon) <= 180 :   // coordinates: the quote gives them
        site.site.split(',').every((part, i, all) => plain(site.quote).includes(plain(part.trim())) || (i === all.length - 1 && r.countries.includes(part.trim()))));
      ok(r && sites.every(named), `study sites: ${id} names only places in its own text or quoted sentences`);
    }
    const sites = archive.records.filter(r => r.sites);
    ok(sites.every(r => r.layer === 'Research literature' && r.sites[0] === r.place || JSON.stringify(r.sites[0]) === JSON.stringify(r.place)), 'study sites: several points only on research papers, the first being the place');
  }
}
ok(UNEP_FRONTS.length === 6 && UNEP_FRONTS.every((x, i) => x[0] === i + 1), 'six UNEP 2026 fronts in order');
ok(UNEP.every((u, i) => u.n === i + 1 && u.label === UNEP_FRONTS[i][1] && u.quote), 'UNEP labels in the browser match the indexing rules');

// Browser helpers
const recs = archive.records;
ok(filterRecords(recs, {basin: 'mekong'}).every(r => r.basins.includes('mekong')) && filterRecords(recs, {basin: 'mekong', layer: 'Watch records'}).every(r => r.watch === 'mekong'), 'basin filter');
ok(filterRecords(recs, {q: 'vietnam'}).length === filterRecords(recs, {q: 'Viet Nam'}).length, 'country aliases in search');
ok(normalize('Tiền') === 'tien', 'diacritics folded');
// Combined search terms (J. Best, 23 December 2026)
const finds = (q, text) => { const t = queryTest(q); return !t || t(normalize(text)); };
for (const [q, text, want] of [
  ['death OR injury OR silicosis', 'Two deaths at a pit', true], ['death OR injury OR silicosis', 'A dredger seized', false],
  ['death AND injury', 'Two deaths at a pit', false], ['death AND injury', 'A death and three injuries', true], ['death injury', 'A death and three injuries', true],
  ['river erosion OR flood', 'Flood on the coast', true], ['river erosion OR flood', 'River traffic', false],
  ['river (erosion OR flood)', 'Flood on the coast', false], ['river (erosion OR flood)', 'Flood on the river', true],
  ['sand NOT gravel', 'Sand and gravel', false], ['sand AND NOT gravel', 'Sand only', true], ['sand NOT (gravel OR beach)', 'Beach sand', false],
  ['“river sand”', 'Sand in the river', false], ['"river sand"', 'River sand taken', true], ['"injury"', 'Three injuries', false],
  ['death OR', 'A dredger seized', false], ['OR death', 'A death', true], ['(death', 'A death', true], ['death)', 'A death', true], ['()', 'Anything', true], ['NOT', 'Anything', true], ['', 'Anything', true],
  ['Vietnam OR Laos', 'Lao PDR', true], ['death or injury', 'Three injuries', true]
]) ok(finds(q, text) === want, `search ${q || '(empty)'} on "${text}"`);
{
  const ids = q => new Set(filterRecords(recs, {q}).map(r => r.gid)), [a, b, any, both, not] = ['death', 'injury', 'death OR injury', 'death AND injury', 'death NOT injury'].map(ids);
  ok(any.size === new Set([...a, ...b]).size && both.size === [...a].filter(x => b.has(x)).length && not.size === a.size - both.size && any.size > both.size, 'OR, AND and NOT agree with the separate searches');
}
const sorted = sortRecords(recs, 'newest');
ok(sorted.findIndex(r => !r.date) === -1 || sorted.slice(sorted.findIndex(r => !r.date)).every(r => !r.date), 'undated records sort last');
const fc = facetCounts(recs, {basin: 'gbm'}, 'basin', r => r.basins);
ok(fc.some(([v]) => v === 'mekong'), 'facet counts ignore their own filter');
ok(csv([['=SUM(1)', 'a"b']]) === '﻿"\'=SUM(1)","a""b"', 'CSV escapes formulas and quotes');
ok(safeUrl('javascript:alert(1)') === '', 'unsafe URLs rejected');
ok(filterRecords(recs, {layer: 'Research literature'}).every(r => r.watch === 'literature'), 'layer filter');
// World regions
for (const b of registry.basins) ok(b.region === 'Global' || worldRegion(b.region), `${b.id}: region "${b.region}" belongs to a world region`);
for (const r of recs) ok(Array.isArray(r.regions) && r.regions.every(v => WORLD_REGIONS.includes(v)) && (r.regions.length > 0 || r.basins.every(b => registry.basins.find(x => x.id === b).region === 'Global')), `${r.gid}: world regions follow its basins`);
ok(worldRegion('East Africa') === 'Africa' && worldRegion('Latin America & Caribbean') === 'Americas' && worldRegion('South Asia') === 'South Asia' && worldRegion('Global') === '', 'basin regions map to world regions');
ok(filterRecords(recs, {region: 'Africa'}).length > 0 && filterRecords(recs, {region: 'Africa'}).every(r => r.regions.includes('Africa')), 'world region filter');
ok(filterRecords(recs, {region: 'Africa', layer: 'Watch records'}).every(r => r.layer === 'Watch records'), 'world region and layer filters combine');
const listNames = SOURCE_LISTS.map(([name]) => name);
for (const r of recs) ok(Array.isArray(r.lists) && r.lists.every(v => listNames.includes(v)) && (r.watch === 'literature' ? r.lists.length > 0 : r.lists.length === 0), `${r.gid}: source lists`);
ok(listsFor({evidenceBase: ['RoG review table, entry 12', 'UNEP 2019 references']}).join('|') === `${listNames[0]}|${listNames[3]}`, 'source lists are read from evidenceBase');
ok(listsFor({evidenceBase: ['RoG review, supporting-information reference list']})[0] === listNames[1] && !listsFor({}).length, 'reference-list sources are not counted as table entries');
ok(filterRecords(recs, {list: listNames[2]}).length > 0 && filterRecords(recs, {list: listNames[2]}).every(r => r.evidenceBase.some(b => /^UNEP 2022/.test(b))), 'source list filter');
ok(filterRecords(recs, {stage: 'Extent', unep: '6'}).every(r => r.stages.includes('Extent') && r.unep.includes(6)), 'stage and UNEP filters');
ok(dateLabel({date: '2019-01-01', datePrecision: 'year'}) === '2019' && dateLabel({date: '2019-03-01', datePrecision: 'month'}) === 'Mar 2019', 'coarse dates are not shown as days');
const risText = ris([{category: 'Research', title: 'A study', authors: 'A. One, B. Two et al.', publisher: 'J', date: '2020-05-01', datePrecision: 'month', doi: '10.1/x', url: 'https://doi.org/10.1/x', summary: 'S'}]);
ok(/^TY  - JOUR/.test(risText) && risText.includes('AU  - B. Two') && risText.includes('PY  - 2020') && risText.trim().endsWith('ER  -'), 'RIS export');

// Collector helpers (the collector itself needs API keys and runs in GitHub Actions)
const {focusedSearch, interleave, canonicalUrl} = await import('../collector/search-plan.mjs');
const {titleContainsGoldMining} = await import('../collector/editorial-rules.mjs');
ok(focusedSearch(['a', 'b'], 3) === 'b' && focusedSearch([], 1) === null, 'rotating focus search');
ok(interleave([['a1', 'a2'], ['b1']]).join() === 'a1,b1,a2', 'interleave search results');
ok(canonicalUrl('https://example.org/a/?utm_source=x#y') === 'https://example.org/a', 'canonical URLs');
const {parseRobots, closedBy} = await import('../collector/robots.mjs');
const rules = parseRobots('User-agent: *\nDisallow: /\n\nUser-agent: ClaudeBot\nUser-agent: Claude-User\nDisallow: /news/\nAllow: /news/open$');
ok(closedBy(rules, 'https://example.org/news/a') === 'claude-user' && closedBy(rules, 'https://example.org/news/open') === null && closedBy(rules, 'https://example.org/b') === null, 'robots: the Claude-User group applies when present');
ok(closedBy(parseRobots('\uFEFFUser-agent: *\r\r\nDisallow: /'), 'https://example.org/a') === '*' && closedBy(parseRobots('User-agent: ClaudeBot\nDisallow: /'), 'https://example.org/a') === null && closedBy(parseRobots('User-agent: *\nDisallow: /*.pdf$'), 'https://example.org/x/a.pdf') === '*', 'robots: otherwise the general group applies');
ok(titleContainsGoldMining('Uchimbaji wa dhahabu Migori') && !titleContainsGoldMining('Sand is the new gold for Makueni youth'), 'gold-mining screen');
for (const w of registry.watches.filter(w => w.hosted && existsSync(path.join(root, `watches/${w.id}/collector.json`)))) {
  const c = JSON.parse(read(`watches/${w.id}/collector.json`));
  ok(c.watch === w.id && c.idPrefix === w.prefix && c.basins.every(b => w.basins.includes(b.id)), `${w.id}: collector config matches registry`);
}

// Insights uses records as the denominator, even when several tags apply.
{
  const sample = (name, date, n) => Array.from({length:n}, () => ({
    countries: [name], date, themes:name==='A'?['topic','another']:[]
  }));
  const early = [...sample('A','2016',10),...sample('B','2020',30)];
  const late = [...sample('A','2021',30),...sample('B','2025',10)];
  const excluded = [...sample('C','2018',9),...sample('C','2021',50),
    ...sample('A','2026',10),...sample('A',null,10),{countries:['A','B'],date:'2023',themes:[]}];
  const mix = countryMix([...early,...late,...excluded],'topic',2025);
  ok(mix.rows.length===2 && mix.rates[0]===25 && mix.rates[1]===75, 'fixed periods, single countries and minimum sample in both periods');
  ok(mix.fixed===25 && mix.rows.every(r=>r.without===0), 'changing sample weights alone leaves the standardized rate unchanged');
  ok(!countryMix(early,'topic',2025).rows.length,'empty periods');
  const verdict = (...groups) => themeShifts(groups.flat(),['topic'],2025).rows[0].verdict;
  const tagged = (name, date, n, k) => Array.from({length:n}, (_,i) => ({countries:[name], date, themes: i<k?['topic']:[]}));
  ok(verdict(early,late)==='mix','a change made by coverage alone does not hold');
  ok(verdict(tagged('A','2016',500,100),tagged('A','2021',500,200),tagged('B','2016',500,100),tagged('B','2021',500,200))==='yes','a rise in every country holds');
  ok(verdict(tagged('A','2016',500,100),tagged('A','2021',500,300),tagged('B','2016',500,100),tagged('B','2021',500,90))==='one','a rise in one country is named');
  ok(verdict(tagged('A','2016',500,100),tagged('A','2021',500,110))==='small','a change within the noise is too small to tell');
  const pair = compareThemes(early,late,['absent','topic']);
  ok(pair[0].name==='topic' && pair[0].difference===50 && !compareThemes([],late,['topic']).length,'source differences use shares');
  const point = {place:[1,2,'town','Example'],countries:['A'],date:'2016'};
  const p = histories([point,point,{...point,date:'2018',countries:['A','B']},{...point,date:'2026'},...early],2016,2025);
  ok(p.length===1 && p[0].years.size===2 && p[0].n===3 && p[0].countries.join()==='A', 'repeated place reports grouped by point and publication year');
  const {rows,reviewed} = benefitRows(recs,archive.benefits.categories);
  ok(rows.every(r=>r.parts.reduce((s,v)=>s+v,0)===r.n && r.n===filterRecords(recs,{benefit:r.name}).length && r.overlap<=r.n),'benefit sources partition each Archive selection');
  ok(reviewed.length===recs.filter(r=>r.benefits.length).length,'count a reviewed record once across benefits');
  const lit = recs.filter(r=>r.layer==='Research literature');
  const estimates = extractionRows(lit,registry.basins);
  ok(estimates.length>0 && estimates.every(g=>g.figures===filterRecords(lit,{basin:g.id}).filter(r=>r.reported?.amount).length),'literature figures use the same basin groups as the archive');
}

// Policy comparisons and library links use the same public catalogue.
{
  const {countries} = JSON.parse(read('public/data/policy.json'));
  const index = indexPolicies(countries);
  const ids = new Set(countries.map(c=>c.id));
  const picks = countrySelection(countries,[countries[0].id,countries[0].id,'missing',countries[1].id].join(','));
  ok(picks.length===2 && picks.every(id=>ids.has(id)), 'policy country selectors drop unknown and duplicate countries');
  for(const by of ['type','area','status','custom']) {
    const rows = comparisonRows(countries,by);
    countries.forEach((c,i)=>{
      const documents = rows.flatMap(row=>row.cells[i]);
      ok(documents.length===c.documents.length && new Set(documents).size===documents.length, c.id+' has each document exactly once by '+by);
    });
  }
  const topic = comparisonRows([{documents:[{title:'Sand export licence'},{title:'Minerals Act'}]}],'topic');
  ok(topic.filter(row=>row.cells[0].length).length===3, 'multiple policy title matches allowed');
  ok(documentDate({date:'2016'})==='2016' && documentDate({date:'2020-01'})==='Jan 2020' && documentDate({})==='Date unavailable','keep policy date precision');
  for(const {country,doc} of index){
    ok(searchPolicies(index,{country:country.id,q:doc.sid,type:doc.docType,status:doc.status,language:doc.language}).some(x=>x.doc===doc),'library finds '+doc.sid);
    ok(Boolean(safeUrl(doc.url)) && !!documentDate(doc),'document source and date '+doc.sid);
  }
}

// Static assets referenced by the page
const html = read('public/index.html');
const page = html + read('public/app.js') + read('public/insights.js');
for (const id of ['lit-regions', 'lens-regions', 'lens-unep', 'lens-benefits', 'lens-enforcement', 'lens-rivers', 'lens-volumes', 'lens-gaps', 'export-ris', 'toast', 'detail']) ok(page.includes(`id="${id}"`), `page has #${id}`);
for (const ref of ['styles.css', 'atlas.css', 'time-layer.css', 'insights.css', 'policies.css', 'app.js', 'assets/mark.svg']) ok(html.includes(ref) && existsSync(path.join(root, 'public', ref)), `asset ${ref}`);
for (const mod of ['core.js', 'map.js', 'util.js', 'insights.js', 'benefit-map.js', 'analysis.js', 'policies.js', 'policy-data.js', 'policy-summary.js', 'papers.js']) ok(existsSync(path.join(root, 'public', mod)), `module ${mod}`);
ok(existsSync(path.join(root, 'public/world-shapes.js')), 'world shapes built');

console.log(`${checks} checks passed · ${recs.length} records · ${archive.watches.filter(w => w.records).length} contributing watches`);
