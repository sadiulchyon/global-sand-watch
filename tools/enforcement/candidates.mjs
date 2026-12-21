// Keyword rules that find CANDIDATE records reporting a conviction or a sentence for sand or gravel extraction, for
// review by hand.
// Usage: node tools/enforcement/candidates.mjs [--new] [--json FILE]
//   --new   lists only records not yet reviewed in lenses/enforcement.json (kept or set aside)
//   --json  also writes the candidates, with the matching sentences, to FILE
// Kept records go into lenses/enforcement.json with the sentence that states the conviction or sentence. The rules
// alone are not precise enough: most matches describe what a law allows (up to five years in prison), a demand, a
// remand in custody before trial, or a case about something other than extraction.
import fs from 'node:fs';
import {sentencesOf} from '../../scripts/adapters.mjs';
const a = JSON.parse(fs.readFileSync(new URL('../../public/data/archive.json', import.meta.url)));
const lensAt = new URL('../../lenses/enforcement.json', import.meta.url);
const lens = fs.existsSync(lensAt) ? JSON.parse(fs.readFileSync(lensAt)) : {records: {}, setAside: {}};
const onlyNew = process.argv.includes('--new');
const jsonAt = process.argv.indexOf('--json');

export const SENTENCE = /\b(convict(ed|s|ions?)|sentenc(ed|es|ing)|sentences? of|(prison|jail|custodial|suspended) (terms?|sentences?)|imprison(ed|ment)|jailed|(years?|months?|days?)('|’)? (in|of) (prison|jail|imprisonment|detention|rigorous imprisonment)|(years?|months?|days?)('|’)? (imprisonment|jail)|found guilty|pleaded guilty|pled guilty|guilty verdicts?|guilty plea|probation|behind bars|put away|sent to (prison|jail) for)\b/i;

export const candidate = r => { const hits = sentencesOf(r).filter(s => SENTENCE.test(s)); return hits.length ? hits : null; };

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = [];
  for (const r of a.records) {
    if (r.layer !== 'Watch records') continue;
    if (onlyNew && (lens.records[r.gid] || lens.setAside[r.gid])) continue;
    const c = candidate(r);
    if (c) out.push({gid: r.gid, illicit: Boolean(r.illicit), category: r.category, title: r.titleEn || r.title, sentences: c});
  }
  if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
  for (const c of out) console.log(`${c.gid} | ${c.sentences[0].slice(0, 200)}`);
  console.error(`${out.length} candidates`);
}
