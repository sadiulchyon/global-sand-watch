import {normalize, dateLabel} from './core.js';

// Group the public document catalogue only. Title matches are search aids, not coding of legal provisions.
const types = [
  ['laws','Laws & amendments',['Statute','Amendment']],
  ['rules','Rules & orders',['Rules','Order']],
  ['guidance','Guidelines & notices',['Guideline','Gazette notice']],
  ['courts','Court judgments',['Court judgment']],
  ['audits','Audits & reports',['Audit','Report']]
];
const topics = [
  ['sand','Sand & gravel',/\b(?:sands?|gravel|aggregates?|balumahal)\b/i],
  ['permits','Permits & licences',/\b(?:permits?|licen[cs]\w*|leas(?:ing|es?)|concessions?|authori[sz]ations?)\b/i],
  ['environment','Environment',/\b(?:environment\w*|eia|impact assessments?|ecolog\w*|biodiversity)\b/i],
  ['enforcement','Monitoring & enforcement',/\b(?:enforce\w*|monitor\w*|inspect\w*|penalt\w*|offen[cs]es?|sanctions?|prosecut\w*|illegal|criminal|violations?)\b/i],
  ['fees','Fees & revenue',/\b(?:royalt\w*|revenues?|fees?|tax\w*|levy|levies|dues)\b/i],
  ['trade','Trade',/\b(?:export\w*|import(?:s|ed|ing|ation)?|trade|trading)\b/i],
  ['rivers','Rivers & water',/\b(?:rivers?|streams?|water\w*|flood\w*)\b/i],
  ['coasts','Coasts & seas',/\b(?:coast\w*|marine|seas?|beach\w*|ocean\w*|shore\w*|seabed)\b/i]
];
// Subjects a document was read for: each is backed by a provision quoted from it when the collection was read.
export const subjects = [
  ['legal_basis','Legal basis'], ['licensing','Licensing'], ['extraction_rules','Extraction rules'],
  ['assessment','Environmental assessment'], ['monitoring','Monitoring'], ['penalties','Penalties'],
  ['enforcement','Enforcement'], ['trade_revenue','Trade and revenue'], ['communities','Communities'],
  ['alternatives','Alternatives and recycling']
];
export const subjectLabel = Object.fromEntries(subjects);
export const criteria = [
  ['type','Document type'], ['topic','Topic in title'], ['area','Jurisdiction'], ['status','Recorded status'], ['custom','Specific documents']
];
export const distinct = list => [...new Set(list.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'en'));
export const families = {
  custom: [{id:'all',label:'Selected documents',match:()=>true}],
  type: types.map(([id,label,values])=>({id,label,match:d=>values.includes(d.docType)})),
  topic: topics.map(([id,label,re])=>({id,label,match:d=>re.test(d.title)})),
  area: [
    {id:'national',label:'National',match:d=>/^national\b/i.test(d.jurisdiction)},
    {id:'named',label:'Named area',match:d=>!!d.jurisdiction && !/^national\b/i.test(d.jurisdiction)}
  ],
  status: ['In force','Amended','Draft','Repealed','Unknown'].map(label=>({
    id:label.toLowerCase().replace(' ','-'), label, match:d=>(d.status||'Unknown')===label
  }))
};
export function countrySelection(countries, query) {
  const ids = new Set(countries.map(c=>c.id));
  const picks = [...new Set((query || '').split(',').filter(x=>ids.has(x)))].slice(0,3);
  const size = picks.length === 2 ? 2 : 3;
  return [...new Set([...picks,'india','kenya','cambodia',...ids])].filter(x=>ids.has(x)).slice(0,size);
}
export function comparisonRows(selected, by) {
  return families[by].map(({id,label,match})=>({
    id,label, cells:selected.map(c=>c.documents.filter(match))
  }));
}
export function documentDate(d) {
  if (!d.date) return 'Date unavailable';
  const date = d.date;
  if (date.length===4) return date;
  if (date.length===7) return dateLabel({date:date+'-01',datePrecision:'month'});
  return dateLabel(d);
}
export function indexPolicies(countries) {
  return countries.flatMap(c=>c.documents.map(d=>({
    country:c, doc:d,
    text:normalize([c.country,d.sid,d.title,d.originalTitle,d.issuer,d.number,d.jurisdiction,d.language,d.docType,d.date].join(' '))
  })));
}
export function searchPolicies(index, filters) {
  const terms = normalize(filters.q).split(' ');
  return index.filter(({country,doc,text})=>
    (!filters.country || country.id===filters.country) &&
    (!filters.type || doc.docType===filters.type) &&
    (!filters.status || (doc.status || 'Unknown')===filters.status) &&
    (!filters.language || doc.language===filters.language) &&
    (!filters.subject || (doc.subjects||[]).includes(filters.subject)) &&
    terms.every(t=>text.includes(t)));
}
