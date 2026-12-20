// Keyword rules that find CANDIDATE records reporting people killed or injured, for review by hand.
// Usage: node tools/casualties/candidates.mjs [--new] [--json FILE]
//   --new   lists only records not yet reviewed in lenses/casualties.json (kept or set aside)
//   --json  also writes the candidates, with the matching sentences, to FILE
// Kept records go into lenses/casualties.json with the sentence that states the death or injury; the rules alone
// are not precise enough to tag records (dead rivers, fish kills, death threats, laws on deaths, risk warnings).
import fs from 'node:fs';
const a = JSON.parse(fs.readFileSync(new URL('../../public/data/archive.json', import.meta.url)));
const lens = JSON.parse(fs.readFileSync(new URL('../../lenses/casualties.json', import.meta.url)));
const onlyNew = process.argv.includes('--new');
const jsonAt = process.argv.indexOf('--json');

const HUMAN = /\b(people|persons?|man|men|woman|women|child|children|boys?|girls?|workers?|labou?rers?|villagers?|residents?|youths?|students?|farmers?|officers?|officials?|drivers?|passengers?|miners?)\b/i;
const ANIMAL = /\b(fish|fishes|porpoises?|dolphins?|salmon|turtles?|crocodiles?|gharials?|birds?|cattle|cows?|buffalo(es)?|goats?|livestock|animals?|wildlife|trees?|mangroves?|coral|reefs?|seagrass|species|eggs?|crops?|plants?|vegetation|orchards?|habitat|ecosystems?|mussels?|shellfish|clams?|oysters?|elephants?|hippos?|carcass)\b/i;
export const DEATH = [
  /\b(died|drowned|electrocuted|suffocated|perished|lynched|murdered)\b/i,
  /\bdies\b/i,
  /\bkilled\b/i,
  /\bkills? (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+|several|many|his|her|their|at least)\b/i,
  /\bdeaths?\b/i,
  /\b(to death|shot dead|found dead|(were|was|are|lay|left|declared|confirmed|pronounced) dead|dead bod(y|ies))\b/i,
  /\bfatalit(y|ies)\b|\bfatal(ly)? (accident|injur|crash|collision|incident|attack|shooting|collapse|clash)/i,
  /\b(lost (his|her|their) li(fe|ves)|li(fe|ves) (were |was |have been |had been )?(lost|claimed)|claimed (the )?li(fe|ves)|loss of (human )?li(fe|ves))\b/i,
  /\bburied alive\b|\bdrowning (of|deaths?|incidents?|cases?|victims?)\b|\b(boy|girl|child|man|woman|youth|teen\w*|students?|people|persons?|children|men|women|siblings|brothers|sisters) drown/i,
  /\b(recovered|found|retrieved|pulled out|fished out|recovery of) (the )?(\w+ )?bod(y|ies)\b|\bbod(y|ies) (of|was|were|has|had) (\w+ ){0,3}(found|recovered|retrieved|pulled|missing)\b|\bbod(y|ies) of (a|an|the|his|her|two|three|\d)/i
];
export const INJURY = [
  /\binjur(ed|ing)\b/i,
  /\binjuries\b/i,
  /\b(wounded|maimed)\b/i,
  /\b(was|were|been|got|people|persons?|men|women|workers?|officials?|officers?|policem[ae]n|constables?|inspectors?|journalists?|villagers?|residents?|seriously|badly|critically|severely)\s+(\w+\s+)?hurt\b/i,
  /\bhurt in\b/i,
  /\bhospitali[sz]ed\b/i
];
// Wording that uses these words without reporting a person killed or hurt.
export const NOT = /\bdeath threats?\b|\bthreat\w* (\w+ ){0,3}(with|of|to) (prison and )?(death|kill)|\bthreat\w* to kill|\b(dead|dying) (river|rivers|lake|lagoon|sea|zones?|delta|beach|coast|seabed|stays)\b|\b(river|lake|delta)s? (is|are|was|has been|have been) (dead|dying|killed)\b|\bslow death\b|\bdeath (of|knell|trap|traps|penalty|sentences?) (of )?(the )?(river|rivers|lake|delta|beach|island|coast|\w+ river)\b|\bdeath (knell|penalty|sentence)\b|\bdeath ?pits?\b|\bdeath ?traps?\b|\bdead ?line\b|\blife and death\b|\bfast unto death\b|\bkill(ed|ing|s)? (the )?(tourism|river|rivers|business|trade|irrigation|industry|economy|livelihoods?)\b|\bhurt (the )?(livelihoods?|econom\w*|business\w*|trade|sales|income|farmers' income)\b|\binjur(y|ies|ed|ing) (to|of) (the )?(river|environment|ecology|ecosystem|aquatic|fish|economy|state|public interest|interests?)\b|\binjured party\b|\binjured or disturbed\b|\bcovid\b|\bno(body| one|-one)? (was |were |had been )?(\w+ )?(injured|hurt|killed|dead|died)\b|\bno (deaths?|injuries|casualties|one was hurt)\b|\bwithout (causing )?(any )?(injur|casualt|deaths)|\bnot say whether\b|\bnarrowly escaped?\b|\bnearly drowned\b|\bescaped death\b|\b(could|might|may|would|risk of|risks of|danger of|fear\w* of|warn\w* of) (\w+ ){0,2}(die|death|deaths|drown\w*|injur\w*|kill)/ig;

export function sentencesOf(r) {
  const text = [r.titleEn || r.title, r.summary].filter(Boolean).join(' || ');
  return text.split(/(?<=[.!?;])\s+|\s*\|\|\s*/).map(s => s.trim()).filter(Boolean);
}
export function candidate(r) {
  const deaths = [], injuries = [];
  for (const s of sentencesOf(r)) {
    const t = s.replace(NOT, ' ');
    const animalOnly = ANIMAL.test(t) && !HUMAN.test(t);
    if (animalOnly) continue;
    if (DEATH.some(re => re.test(t))) deaths.push(s);
    if (INJURY.some(re => re.test(t))) injuries.push(s);
  }
  return deaths.length || injuries.length ? {deaths, injuries} : null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = [];
  for (const r of a.records) {
    if (onlyNew && (lens.records[r.gid] || lens.setAside[r.gid])) continue;
    const c = candidate(r);
    if (c) out.push({gid: r.gid, title: r.titleEn || r.title, ...c});
  }
  if (jsonAt > 0) fs.writeFileSync(process.argv[jsonAt + 1], JSON.stringify(out, null, 1));
  for (const c of out) console.log(`${c.gid} | ${c.deaths.length ? 'D' : ''}${c.injuries.length ? 'I' : ''} | ${[...c.deaths, ...c.injuries][0].slice(0, 160)}`);
  console.error(`${out.length} candidates`);
}
