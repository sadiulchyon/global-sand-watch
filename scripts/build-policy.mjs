// Builds the policy comparison from policy/countries/*.json: public/data/policy.json for the site's
// Policies page, and docs/policy-report.md, the written comparative report. Both are generated; edit
// the country files, then run: node scripts/build-policy.mjs (python3 -I tools/policy/check.py first).
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const read = f => JSON.parse(readFileSync(path.join(root, f), 'utf8'));
const framework = read('policy/framework.json');
const dir = 'policy/countries';
const countries = readdirSync(path.join(root, dir)).filter(f => f.endsWith('.json')).sort()
  .map(f => ({id: f.replace(/\.json$/, ''), ...read(`${dir}/${f}`)}))
  .sort((a, b) => a.country.localeCompare(b.country));
const updated = countries.map(c => c.updated || '').sort().pop() || '';

writeFileSync(path.join(root, 'public/data/policy.json'), JSON.stringify({schemaVersion: 1, updated, framework, countries}) + '\n');

// ---- written report ----
const STATUS = {documented: 'Documented', partial: 'Partial', none: 'None', unknown: 'Unknown'};
const cite = (c, p) => { const s = c.sources.find(x => x.sid === p.sid); return `[${p.sid}${p.pinpoint ? ', ' + p.pinpoint : ''}](${s.url})`; };
const lines = [];
const L = s => lines.push(s);
L('# Sand and gravel extraction governance: a country comparison');
L('');
L(`_Generated from \`policy/countries/*.json\` by \`scripts/build-policy.mjs\`; do not edit by hand. Data updated ${updated}. ${countries.length} countries._`);
L('');
L('## Scope and method');
L('');
L('This report compares how countries govern the extraction of river, lake, coastal and marine sand and gravel. Each country is read against ten questions (below). Every statement rests on a primary document (statute, rules, guideline, court order or official report), cited by section and linked to the official text; each quoted passage and date has been re-downloaded and checked verbatim by `tools/literature/verify.py`. A cell marked Unknown means no primary source has been found or read: the answer is "I don\'t know", not "no rule". Quotes in languages other than English are given with machine-assisted translations unless an official translation is cited. Enforcement cells also point to records in the Global Sand Watch archive.');
L('');
L('| # | Dimension | Question | UNEP 2022 recommendations |');
L('|---|---|---|---|');
framework.dimensions.forEach((d, i) => L(`| ${i + 1} | ${d.label} | ${d.question} | ${d.unep.join(', ')} |`));
L('');
L('## Coverage');
L('');
L(`| Country | ${framework.dimensions.map(d => d.label).join(' | ')} |`);
L(`|---|${framework.dimensions.map(() => '---').join('|')}|`);
for (const c of countries) L(`| ${c.country} | ${framework.dimensions.map(d => STATUS[c.cells[d.id]?.status] || '').join(' | ')} |`);
L('');
for (const d of framework.dimensions) {
  L(`## ${d.label}`);
  L('');
  L(`_${d.question}_`);
  L('');
  for (const c of countries) {
    const cell = c.cells[d.id];
    if (!cell) continue;
    L(`### ${c.country} (${STATUS[cell.status].toLowerCase()})`);
    L('');
    L(cell.summary);
    L('');
    for (const p of cell.provisions || []) L(`- ${p.point} ${cite(c, p)}: “${p.quote}”${p.translation ? ` (${p.translation})` : ''}`);
    if (cell.records?.length) L(`- Archive records: ${cell.records.map(g => `\`${g}\``).join(', ')}`);
    if (cell.gaps) L(`- Gaps: ${cell.gaps}`);
    L('');
  }
}
L('## Sources by country');
L('');
for (const c of countries) {
  L(`### ${c.country}`);
  L('');
  L(`Scope: ${c.scope}`);
  L('');
  for (const s of c.sources) L(`- **${s.sid}** ${s.issuer}, *${s.title}*${s.number ? `, ${s.number}` : ''}${s.date ? ` (${s.dateKind || 'dated'} ${s.date})` : ''}. ${s.status}. ${s.language}.${s.host ? ` ${s.host}.` : ''} <${s.url}>`);
  L('');
}
writeFileSync(path.join(root, 'docs/policy-report.md'), lines.join('\n'));
console.log(`Policy: ${countries.length} countries -> public/data/policy.json, docs/policy-report.md`);
