import {esc, fmt, href} from './util.js';
import {safeUrl} from './core.js';
import {families, subjects} from './policy-data.js';

// Overview of the collected policy documents: what kind, what subjects they address, when they are dated and
// how many each country has. Subjects come from the provisions quoted from each document when it was read
// (owner, 15 December 2026); the comparison itself (summaries, quotes, ratings) stays private. It describes the collection only, never the private comparison of provisions.
// Every sentence above a figure is computed from public/data/policy.json.

const regions = {
  Africa: ['Algeria','Benin','Cabo Verde','Ghana','Kenya','Mali','Morocco','Namibia','Nigeria','Rwanda','Senegal','South Africa','Tanzania','The Gambia','Uganda'],
  Asia: ['Bangladesh','Bhutan','Cambodia','China','Georgia','India','Indonesia','Iran','Laos','Malaysia','Myanmar','Nepal','Pakistan','Philippines','Singapore','South Korea','Sri Lanka','Taiwan','Thailand','Turkey','Uzbekistan','Viet Nam'],
  Europe: ['Czechia','France','Germany','Italy','Netherlands','Portugal','Romania','Russia','Spain','Ukraine','United Kingdom'],
  Americas: ['Brazil','Canada','Chile','Colombia','Dominican Republic','Mexico','Peru','United States'],
  Oceania: ['Australia','New Zealand']
};
const regionOf = name => Object.keys(regions).find(r => regions[r].includes(name)) || 'Other';
const groups = families.type.map((g,i) => ({...g, n:i}));
const groupOf = d => groups.find(g => g.match(d)) || groups.at(-1);
const lib = params => href('/policies/library', params);
const pct = (a,b) => b ? Math.round(100*a/b)+'%' : '0%';
const plural = (n,one,many=one+'s') => `${fmt(n)} ${n===1?one:many}`;
const median = xs => { const s=[...xs].sort((a,b)=>a-b), m=s.length>>1; return s.length%2?s[m]:(s[m-1]+s[m])/2; };
const count = (list,key) => { const m=new Map(); for (const x of list) { const k=key(x); m.set(k,(m.get(k)||0)+1); } return m; };
const year = d => /^\d{4}/.test(d.date||'') ? Number(d.date.slice(0,4)) : null;
const answer = html => `<p class="ps-answer">${html}</p>`;
const figure = (id,title,body,note='') => `<section class="ps-figure" id="ps-${id}" aria-labelledby="ps-${id}-h">
  <h2 id="ps-${id}-h">${title}</h2>${body}${note?`<p class="ps-note">${note}</p>`:''}</section>`;
const key = () => `<ul class="ps-key" aria-label="Document types">${groups.map(g=>`<li><i class="ps-g${g.n}"></i>${esc(g.label)}</li>`).join('')}</ul>`;
const segments = (docs,scale) => groups.map(g => {
  const n = docs.filter(d=>groupOf(d)===g).length;
  return n ? `<i class="ps-g${g.n}" style="width:${100*n/scale}%" title="${esc(g.label)}: ${n}"></i>` : '';
}).join('');

// Key insights (owner, 15 December 2026): what the laws say, read from the private comparison of provisions.
// Only counts reach the site: per question, how many countries are answered in full, in part or not at all;
// per tool, which countries have it. Wording here is ours; every number is computed from policy.json.
const questions = {
  legal_basis:'Who owns the sand, and which law governs it?',
  licensing:'Who issues permits, and how?',
  extraction_rules:'What limits apply: depth, distance, season, machinery?',
  assessment:'Is an environmental assessment required first?',
  monitoring:'How is extraction watched and measured?',
  penalties:'What are the penalties for illegal extraction?',
  trade_revenue:'What royalties, fees and export rules apply?',
  communities:'Are communities consulted and livelihoods protected?',
  alternatives:'Does policy promote substitutes or recycling?'
};
const tools = {
  prison:['Prison terms','prison terms','A prison term is stated for extracting without a permit or a closely related offence.'],
  assessment:['Environmental assessment first','an environmental assessment','An environmental impact assessment or environmental approval is required before extraction, often above a size threshold.'],
  seizure:['Seizure of equipment','seizure of equipment','Vessels, vehicles or machinery used in illegal extraction can be seized or forfeited.'],
  substitutes:['Substitutes and recycling','substitutes and recycling','Policy promotes manufactured sand, recycled aggregates or other substitutes for river and coastal sand.'],
  export:['Limits on sand exports','limits on sand exports','Sand exports are banned, need a licence or approval, or are otherwise restricted.'],
  tracking:['Electronic tracking','electronic tracking','Position tracking of vessels or trucks, cameras, satellite data or electronic traceability is provided for.'],
  replenishment:['Replenishment or sand budget study','a replenishment or sand budget study','Extraction is tied to a study of how much sand the river or coast receives.']
};
const numberWords = ['no','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const asWord = n => numberWords[n] || fmt(n);
const words = list => list.length>1 ? `${list.slice(0,-1).join(', ')} and ${list.at(-1)}` : list.join('');

function coverage(insights) {
  const total = insights.countries, label = Object.fromEntries(subjects);
  const rows = insights.coverage.filter(r=>questions[r.id]).sort((a,b)=>b.full-a.full || a.notFound-b.notFound);
  const low = rows.filter(r=>r.full*4<=total), gap = [...rows].sort((a,b)=>b.notFound-a.notFound)[0];
  const body = answer(`<strong>${esc(label[rows[0].id])}</strong> ${rows[0].id==='penalties'?'are':'is'} the best-documented subject: the documents answer the question in full for ${rows[0].full} of ${total} countries, followed by ${esc(label[rows[1].id].toLowerCase())} (${rows[1].full}) and ${esc(label[rows[2].id].toLowerCase())} (${rows[2].full}). The documents say far less about ${esc(words(low.map(r=>`${label[r.id].toLowerCase()} (${r.full})`)))}.${gap.notFound?` On ${esc(label[gap.id].toLowerCase())}, nothing was found for ${gap.notFound} countries.`:''}`) +
    `<ul class="ps-key" aria-label="How far the documents answer"><li><i class="ps-full"></i>Answered in full</li><li><i class="ps-part"></i>Answered in part</li><li><i class="ps-gap"></i>Nothing found</li></ul>
    <ol class="ps-bars ps-cover">${rows.map(r=>`<li><a href="${esc(lib({subject:r.id}))}" aria-label="${esc(label[r.id])}: in full ${r.full}, in part ${r.part}, nothing found ${r.notFound+r.none} of ${total} countries">
      <span class="ps-name"><span>${esc(label[r.id])}<small>${esc(questions[r.id])}</small></span></span>
      <span class="ps-bar"><i class="ps-full" style="width:${100*r.full/total}%" title="Answered in full: ${r.full}"></i><i class="ps-part" style="width:${100*r.part/total}%" title="Answered in part: ${r.part}"></i><i class="ps-gap" style="width:${100*(r.notFound+r.none)/total}%" title="Nothing found: ${r.notFound+r.none}"></i></span>
      <b>${r.full}</b></a></li>`).join('')}</ol>`;
  return figure('answers','Which questions do the laws answer?', body,
    `Each country’s documents were read against the same ${asWord(rows.length)} questions. The number is the count of countries, out of ${total}, whose documents answer the question in full. “In part” and “nothing found” describe the documents that could be collected and read openly; they do not show that a country has no rule. Select a row to open the documents on that subject.`);
}

function toolbox(insights, countries) {
  const total = insights.countries, name = Object.fromEntries(countries.map(c=>[c.id,c.country]));
  const docs = new Map(countries.flatMap(c=>c.documents.map(d=>[d.sid,d])));
  const example = t => { const d = t.example && docs.get(t.example.sid), url = d && safeUrl(d.url);
    return d ? `<p class="ps-eg"><span>Example</span> ${esc(t.example.text)}${url?` <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Source <span aria-hidden="true">↗</span><span class="sr"> (opens in a new tab)</span></a>`:''}</p>` : ''; };
  const rows = insights.tools.filter(t=>tools[t.id]).sort((a,b)=>b.countries.length-a.countries.length);
  const oneRegion = rows.map(t=>({t, r:[...new Set(t.countries.map(id=>regionOf(name[id])))]})).filter(x=>x.r.length===1 && x.t.countries.length>1);
  const short = t => tools[t.id][1], rare = rows.slice(-2).reverse();
  const body = answer(`The most common tools are <strong>${esc(short(rows[0]))}</strong> (${rows[0].countries.length} of ${total} countries) and <strong>${esc(short(rows[1]))}</strong> (${rows[1].countries.length}). The rarest are ${rare.map(t=>`<strong>${esc(short(t))}</strong> (${t.countries.length})`).join(' and ')}: few countries set out how extraction is measured against what a river or coast can supply.${oneRegion.length?` ${oneRegion.map(x=>`All ${x.t.countries.length} countries with ${esc(short(x.t))} are in ${x.r[0]}.`).join(' ')}`:''}`) +
    `<ol class="ps-bars ps-tools">${rows.map(t=>{
      const list = [...t.countries].sort((a,b)=>name[a].localeCompare(name[b]));
      return `<li><div class="ps-row"><span class="ps-name"><span>${esc(tools[t.id][0])}<small>${esc(tools[t.id][2])}</small></span></span>
        <span class="ps-bar"><i class="ps-full" style="width:${100*list.length/total}%"></i></span><b>${list.length}</b></div>
        ${example(t)}<details><summary>${plural(list.length,'country','countries')}</summary><p>${list.map(id=>`<a href="${esc(lib({country:id,subject:t.subject}))}">${esc(name[id])}</a>`).join('')}</p></details></li>`;
    }).join('')}</ol>`;
  return figure('tools','Which tools are written into the rules?', body,
    `A country is counted when a provision of this kind was read in its documents; it may apply nationally or in one state or province, and being written down does not mean it is enforced. A country not listed may still have such a rule in a text that was not collected. Open “countries” to see them; each name opens that country’s documents on the subject.`);
}

function atGlance(all, countries) {
  const dated = all.filter(d=>year(d)!==null), recent = dated.filter(d=>year(d)>=2010);
  const national = all.filter(d=>/^national\b/i.test(d.jurisdiction||''));
  const languages = new Set(all.map(d=>d.language).filter(Boolean));
  const stat = (n,label) => `<div><strong>${n}</strong><span>${label}</span></div>`;
  return `<div class="ps-glance">
    ${stat(fmt(all.length),'documents')}
    ${stat(fmt(countries.length),'countries')}
    ${stat(fmt(median(countries.map(c=>c.documents.length))),'documents in the median country')}
    ${stat(pct(national.length,all.length),'national in scope; the rest cover a state, province or other named area')}
    ${stat(pct(recent.length,dated.length),'of dated documents are from 2010 or later')}
    ${stat(fmt(languages.size),'languages of the original texts')}
  </div>`;
}

function byCountry(countries) {
  const rows = [...countries].sort((a,b)=>b.documents.length-a.documents.length || a.country.localeCompare(b.country));
  const max = rows[0].documents.length, n = rows.map(c=>c.documents.length);
  const few = rows.filter(c=>c.documents.length<=Math.min(...n)+1).map(c=>c.country);
  const perRegion = Object.keys(regions).map(r=>{
    const cs = countries.filter(c=>regionOf(c.country)===r);
    return {r, cs:cs.length, docs:cs.reduce((s,c)=>s+c.documents.length,0)};
  }).filter(x=>x.cs);
  const lawsShare = c => c.documents.filter(d=>groupOf(d).id==='laws').length;
  const body = answer(`Countries hold between <strong>${Math.min(...n)}</strong> and <strong>${max}</strong> documents (median ${fmt(median(n))}). ${esc(rows[0].country)} has the most; ${esc(few.join(' and '))} the fewest. Laws and amendments are the largest group in ${countries.filter(c=>lawsShare(c)*2>=c.documents.length).length} of ${countries.length} countries.`) +
    key() + `<ol class="ps-bars ps-countries">${rows.map(c=>`<li><a href="${esc(lib({country:c.id}))}">
      <span class="ps-name">${esc(c.country)}<small>${esc(regionOf(c.country))}</small></span>
      <span class="ps-bar">${segments(c.documents,max)}</span><b>${c.documents.length}</b></a></li>`).join('')}</ol>
    <table class="ps-table ps-regions"><caption>By region</caption><thead><tr><th scope="col">Region</th><th scope="col">Countries</th><th scope="col">Documents</th><th scope="col">Per country</th></tr></thead>
    <tbody>${perRegion.map(x=>`<tr><th scope="row">${x.r}</th><td>${x.cs}</td><td>${x.docs}</td><td>${(x.docs/x.cs).toFixed(1)}</td></tr>`).join('')}</tbody></table>`;
  return figure('countries','How many documents does each country have?', body,
    'Select a country to open its documents. A longer list reflects what was collected and could be read openly, not stricter regulation.');
}

function byType(all, countries) {
  const types = [...count(all,d=>d.docType)].sort((a,b)=>b[1]-a[1]);
  const max = types[0][1];
  const spread = t => countries.filter(c=>c.documents.some(d=>d.docType===t)).length;
  const many = t => ({Statute:'statutes',Rules:'rules',Guideline:'guidelines',Report:'reports',Order:'orders','Gazette notice':'gazette notices',Amendment:'amendments','Court judgment':'court judgments',Audit:'audits'})[t] || t.toLowerCase();
  const [top,second] = types, rare = types.slice(-2).reverse();
  const body = answer(`${esc(many(top[0])).replace(/^./,c=>c.toUpperCase())} are the most common type (<strong>${top[1]}</strong>, ${pct(top[1],all.length)}, from ${spread(top[0])} countries), then ${esc(many(second[0]))} (${second[1]}). The rarest are ${rare.map(([t,n])=>`${esc(many(t))} (${n}, from ${spread(t)} countries)`).join(' and ')}.`) +
    `<table class="ps-table ps-types"><thead><tr><th scope="col">Type</th><th scope="col">Documents</th><th scope="col" class="ps-wide"></th><th scope="col">Countries</th></tr></thead><tbody>
    ${types.map(([t,n])=>`<tr><th scope="row"><i class="ps-g${groupOf({docType:t}).n}"></i><a href="${esc(lib({type:t}))}">${esc(t)}</a></th><td>${n}</td>
      <td class="ps-wide"><span class="ps-bar"><i class="ps-g${groupOf({docType:t}).n}" style="width:${100*n/max}%"></i></span></td><td>${spread(t)}</td></tr>`).join('')}
    </tbody></table>`;
  return figure('types','What kind of documents are they?', body,
    'Type is recorded from the document itself: statutes and amendments; rules and orders made under them; guidelines and gazette notices; court judgments; audits and reports. Colours follow these five groups throughout.');
}

function byDate(all) {
  const dated = all.filter(d=>year(d)!==null), undated = all.length-dated.length;
  const first = Math.min(...dated.map(year)), start = Math.max(1950, Math.floor(first/10)*10);
  const bins = [];
  bins.push({label:`Before ${start}`, docs:dated.filter(d=>year(d)<start)});
  for (let y=start; y<=2020; y+=10) bins.push({label:`${y}s`, docs:dated.filter(d=>year(d)>=y && year(d)<y+10)});
  bins.push({label:'No date', docs:all.filter(d=>year(d)===null), none:true});
  const max = Math.max(...bins.map(b=>b.docs.length));
  const recent = dated.filter(d=>year(d)>=2020).length;
  const oldest = dated.reduce((a,d)=>year(d)<year(a)?d:a);
  const kinds = count(dated,d=>/amend|consolidat|compil|revis|updated/i.test(d.dateKind||'')?'version':'original');
  const body = answer(`${pct(dated.filter(d=>year(d)>=2010).length,dated.length)} of the ${fmt(dated.length)} dated documents are from 2010 or later, and <strong>${recent}</strong> from 2020 or later. The oldest is from ${year(oldest)}. ${plural(undated,'document')} show no date that could be read.`) +
    key() + `<div class="ps-columns" role="img" aria-label="${esc(bins.map(b=>`${b.label}: ${b.docs.length}`).join(', '))}">
    ${bins.map(b=>`<div class="${b.none?'ps-none':''}"><b>${b.docs.length}</b><span class="ps-stack">${groups.map(g=>{
      const n=b.docs.filter(d=>groupOf(d)===g).length;
      return n?`<i class="ps-g${g.n}" style="height:${100*n/max}%" title="${esc(g.label)}: ${n}"></i>`:'';
    }).reverse().join('')}</span><small>${b.label}</small></div>`).join('')}
    </div>`;
  return figure('dates','When are they dated?', body,
    `The date is the one shown on the page, so it can be enactment, publication, signature or the date of the latest consolidated text. ${fmt(kinds.get('version')||0)} of the dated documents carry the date of an amended, consolidated or revised version, which pulls the collection towards recent years.`);
}

function bySubject(all, countries) {
  const has = k => d => (d.subjects||[]).includes(k);
  const rows = subjects.map(([id,label])=>({id,label,match:has(id),docs:all.filter(has(id))}));
  const ranked = [...rows].sort((a,b)=>b.docs.length-a.docs.length);
  const reach = t => countries.filter(c=>c.documents.some(t.match)).length;
  const multi = all.filter(d=>(d.subjects||[]).length>1).length;
  const list = [...countries].sort((a,b)=>a.country.localeCompare(b.country));
  const max = Math.max(...list.flatMap(c=>rows.map(t=>c.documents.filter(t.match).length)));
  const cell = (c,t) => { const n=c.documents.filter(t.match).length;
    return `<td style="--h:${n?.12+.88*n/max:0}">${n?`<a href="${esc(lib({country:c.id,subject:t.id}))}" aria-label="${esc(c.country)}, ${esc(t.label)}: ${n}">${n}</a>`:''}</td>`; };
  const thin = ranked.at(-1);
  const body = answer(`<strong>${esc(ranked[0].label)}</strong> is the subject most often addressed (${ranked[0].docs.length} documents in ${reach(ranked[0])} countries), then ${esc(ranked[1].label.toLowerCase())} (${ranked[1].docs.length}) and ${esc(ranked[2].label.toLowerCase())} (${ranked[2].docs.length}). ${esc(thin.label)} is the least (${thin.docs.length} documents, ${reach(thin)} countries). ${pct(multi,all.length)} of documents address more than one subject.`) +
    key() + `<ol class="ps-bars ps-topics">${ranked.map(t=>`<li><a href="${esc(lib({subject:t.id}))}"><span class="ps-name">${esc(t.label)}<small>${reach(t)} countries</small></span>
      <span class="ps-bar">${segments(t.docs,ranked[0].docs.length)}</span><b>${t.docs.length}</b></a></li>`).join('')}</ol>
    <div class="ps-scroll" tabindex="0" role="region" aria-label="Documents by subject and country"><table class="ps-table ps-heat">
      <thead><tr><th scope="col">Country</th>${rows.map(t=>`<th scope="col">${esc(t.label)}</th>`).join('')}<th scope="col">Documents</th></tr></thead>
      <tbody>${list.map(c=>`<tr><th scope="row"><a href="${esc(lib({country:c.id}))}">${esc(c.country)}</a></th>${rows.map(t=>cell(c,t)).join('')}<td>${c.documents.length}</td></tr>`).join('')}</tbody>
    </table></div>`;
  return figure('subjects','What subjects do they address?', body,
    'A document is counted under a subject when a provision on it was read and quoted from that document while the collection was checked, so a document can count under several subjects. A blank cell means no such provision was taken from that country’s documents, not that the country has no rule on it. Select a bar or a number to open those documents.');
}

function byScope(all) {
  const small = (title,map,link) => {
    const rows=[...map].sort((a,b)=>/other/.test(a[0])-/other/.test(b[0]) || b[1]-a[1]), max=Math.max(...rows.map(r=>r[1]));
    return `<div class="ps-small"><h3>${title}</h3><ol class="ps-bars">${rows.map(([k,n])=>`<li>${link?`<a href="${esc(lib({[link]:k}))}">`:'<span class="ps-row">'}
      <span class="ps-name">${esc(k)}</span><span class="ps-bar"><i style="width:${100*n/max}%"></i></span><b>${n}</b>${link?'</a>':'</span>'}</li>`).join('')}</ol></div>`;
  };
  const scope = count(all,d=>/^national\b/i.test(d.jurisdiction||'')?'National':'State, province or named area');
  const status = count(all,d=>d.status||'Unknown');
  const lang = count(all,d=>d.language||'Unknown');
  const top = [...lang].sort((a,b)=>b[1]-a[1]).slice(0,8), rest = [...lang].sort((a,b)=>b[1]-a[1]).slice(8);
  if (rest.length) top.push([`${rest.length} other languages`, rest.reduce((s,[,n])=>s+n,0)]);
  const body = answer(`${pct(scope.get('National'),all.length)} of documents apply nationally. ${pct(status.get('In force')||0,all.length)} were in force when collected and ${pct(status.get('Unknown')||0,all.length)} have a status that could not be established. ${pct(all.length-(lang.get('English')||0),all.length)} were read in a language other than English.`) +
    `<div class="ps-trio">${small('Scope',scope)}${small('Status when collected',status,'status')}${small('Language of the text',new Map(top))}</div>`;
  return figure('scope','Where do they apply, and are they in force?', body,
    'Status is recorded at collection. Check the original text for later changes.');
}

export function policySummary(root, countries) {
  const all = countries.flatMap(c=>c.documents);
  root.innerHTML = `<div class="ps">
    ${atGlance(all,countries)}
    <nav class="ps-jump" aria-label="Overview figures"><a href="#ps-countries">Countries</a><a href="#ps-types">Types</a><a href="#ps-dates">Dates</a><a href="#ps-subjects">Subjects</a><a href="#ps-scope">Scope and status</a></nav>
    ${byCountry(countries)}${byType(all,countries)}${byDate(all)}${bySubject(all,countries)}${byScope(all)}
  </div>`;
  jump(root);
}
// Key insights has its own tab after the overview (owner, 15 December 2026).
export function policyInsights(root, countries, insights) {
  root.innerHTML = `<div class="ps">
    <p class="ps-lede">What the collected laws say, read country by country against the same ${asWord(insights.coverage.filter(r=>questions[r.id]).length)} questions. Counts cover ${countries.length} countries and describe the documents that could be collected and read openly.</p>
    <nav class="ps-jump" aria-label="Key insights figures"><a href="#ps-answers">What the laws answer</a><a href="#ps-tools">Tools in the rules</a></nav>
    ${coverage(insights)}${toolbox(insights,countries)}
  </div>`;
  jump(root);
}
function jump(root) {
  root.querySelectorAll('.ps-jump a').forEach(a=>a.onclick=e=>{
    e.preventDefault(); root.querySelector(a.getAttribute('href'))?.scrollIntoView({behavior:'smooth',block:'start'});
  });
}
