// Builds public/data/policy.json, the list of collected policy documents (laws, rules, guidelines, court
// orders, audits) on sand and gravel extraction, from policy/documents/*.json. The comparative analysis
// built on these documents is kept privately for now (owner, 7 December 2026); only the documents are public.
// Run: node scripts/build-policy.mjs (it fails on a document without an ID, title or address, or a reused ID).
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const dir = path.join(root, 'policy/documents');
const errors = [], seen = new Set();
const SUBJECTS = ['legal_basis', 'licensing', 'extraction_rules', 'assessment', 'monitoring', 'penalties', 'enforcement', 'trade_revenue', 'communities', 'alternatives'];
const countries = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => {
  const c = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
  for (const r of c.retiredIds || []) { if (seen.has(r.sid)) errors.push(`${f}: ${r.sid} reused`); seen.add(r.sid); }
  for (const d of c.documents) {
    if (!/^[A-Z]{3}-P\d{2,3}$/.test(d.sid || '')) errors.push(`${f}: bad ID ${d.sid}`);
    if (seen.has(d.sid)) errors.push(`${f}: ${d.sid} reused`);
    seen.add(d.sid);
    for (const k of ['title', 'issuer', 'docType', 'url', 'language']) if (!d[k]) errors.push(`${f}: ${d.sid} has no ${k}`);
    for (const k of d.subjects || []) if (!SUBJECTS.includes(k)) errors.push(`${f}: ${d.sid} has unknown subject ${k}`);
    if (!/^https?:\/\//.test(d.url || '')) errors.push(`${f}: ${d.sid} address is not a web address`);
  }
  const {retiredIds, schemaVersion, ...rest} = c;
  return {id: f.replace(/\.json$/, ''), ...rest};
}).sort((a, b) => a.country.localeCompare(b.country));
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
// Key insights (owner, 15 December 2026): counts from the private comparison, written by its insights.py.
// Only counts per question and the list of countries per tool are public.
const insights = JSON.parse(readFileSync(path.join(root, 'policy/insights.json'), 'utf8'));
const ids = new Set(countries.map(c => c.id));
if (insights.countries !== countries.length) errors.push(`insights.json covers ${insights.countries} countries, the documents ${countries.length}`);
for (const q of insights.coverage) {
  if (!SUBJECTS.includes(q.id)) errors.push(`insights.json: unknown question ${q.id}`);
  if (q.full + q.part + q.none + q.notFound !== insights.countries) errors.push(`insights.json: ${q.id} does not add up to ${insights.countries}`);
}
for (const t of insights.tools) {
  if (!SUBJECTS.includes(t.subject)) errors.push(`insights.json: ${t.id} has unknown subject ${t.subject}`);
  if (t.example && !countries.some(c => c.documents.some(d => d.sid === t.example.sid))) errors.push(`insights.json: ${t.id} example cites unknown document ${t.example.sid}`);
  for (const id of t.countries) {
    const c = countries.find(x => x.id === id);
    if (!c) errors.push(`insights.json: ${t.id} names unknown country ${id}`);
    else if (!c.documents.some(d => (d.subjects || []).includes(t.subject))) errors.push(`insights.json: ${t.id} names ${id}, which has no document on ${t.subject}`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
// Questions kept off the site (owner, 21 December 2026): enforcement in practice is not something laws
// document; it is measured from the press records instead. insights.py may still write it; it is dropped here.
const HIDDEN_QUESTIONS = ['enforcement'];
insights.coverage = insights.coverage.filter(q => !HIDDEN_QUESTIONS.includes(q.id));
const updated = countries.map(c => c.updated || '').sort().pop() || '';
writeFileSync(path.join(root, 'public/data/policy.json'), JSON.stringify({schemaVersion: 2, updated, countries, insights}) + '\n');
console.log(`Policy documents: ${countries.reduce((n, c) => n + c.documents.length, 0)} from ${countries.length} countries -> public/data/policy.json`);
