// Adapters convert each member watch's published archive into the shared global record shape.
// They only reshape and label fields. Summaries, dates, figures and editorial decisions are
// copied from the member archive unchanged; nothing is re-written or re-verified here.

export const CATEGORIES = ['News', 'Research', 'Official', 'Opinion', 'Project', 'Context'];

const BD_CATEGORY = {
  News: 'News', Research: 'Research', Editorial: 'Opinion', Context: 'Context',
  Lease: 'Official', Law: 'Official', Rules: 'Official', Project: 'Project'
};

// Rivers of the Chittagong hills and coast that reach the Bay of Bengal outside the GBM system.
const SE_BD_RIVERS = /\b(karnaphuli|karnafuli|halda|sangu|matamuhuri|bakkhali|naf|maheshkhali|kutubdia)\b/i;
const NOT_A_RIVER = /^(no (specific )?river|national|multiple rivers|not (stated|named)|none|n\/a|unspecified)/i;

export function splitList(value) {
  if (Array.isArray(value)) return value.map(v => String(v).trim()).filter(Boolean);
  return String(value ?? '').split(/;|\n/).map(v => v.trim()).filter(Boolean);
}

// "Padma River" and "Padma" become one facet value; local-script names are kept as written.
export function riverName(value) {
  const v = String(value).replace(/\s+/g, ' ').trim();
  if (!v || NOT_A_RIVER.test(v)) return '';
  const base = v.replace(/\s+(river|rivers|nadi|nodi)$/i, '').replace(/^(sông|river)\s+/i, '');
  return base.charAt(0).toUpperCase() + base.slice(1);
}

// Spelling and script variants of the same river, merged for facets only.
const RIVER_ALIASES = {
  'tiền': 'Tien', 'tien river': 'Tien', 'hậu': 'Hau / Bassac', 'hau': 'Hau / Bassac', 'bassac': 'Hau / Bassac',
  'hau river': 'Hau / Bassac', 'แม่น้ำโขง': 'Mekong', 'ទន្លេមេគង្គ': 'Mekong', 'mekong river': 'Mekong',
  'ទន្លេសាប': 'Tonle Sap', 'vàm nao': 'Vam Nao', 'lancang-mekong': 'Lancang', 'karnafuli': 'Karnaphuli',
  'jamuna (brahmaputra)': 'Jamuna', 'not named': '', 'unnamed': '', 'unspecified': ''
};
export function riverFacet(value) {
  const name = riverName(value);
  const alias = RIVER_ALIASES[name.toLowerCase()];
  return alias === undefined ? name : alias;
}

// Derived cross-basin themes. Member topics stay as written; themes are a coarse, rule-based
// index over each record's own topics and English title so basins can be compared.
export const THEMES = [
  ['Illegal extraction', /illegal|unauthori[sz]ed|unlicen[sc]ed|looting|theft|smuggl|lut\b/i],
  ['Enforcement & penalties', /enforce|mobile court|\braids?\b|arrest|seiz|\bfine[sd]?\b|penalt|prosecut|crackdown|jail|confiscat/i],
  ['Riverbank & coastal erosion', /erosion|bank collapse|riverbank|landslide|sạt lở|subsid/i],
  ['Leasing & licensing', /lease|licen[sc]|permit|auction|mahal|quota|concession|tender/i],
  ['Construction & infrastructure demand', /expressway|highway|construction|infrastructure|embankment|reclamation|concrete|supply chain|demand|price|shortage/i],
  ['Sediment & riverbed change', /sediment|riverbed|bathymetr|incision|deficit|delta (sinking|shrink)|morpholog|hydrolog/i],
  ['Livelihoods & community conflict', /livelihood|farmer|fisher|protest|complain|residents|conflict|clash|(?<!(benthic|fish|macroinvertebrate|invertebrate|plant|microbial|bacterial|phytoplankton|zooplankton|ecological|biological|species|bird|aquatic|vegetation|biotic) )communit|displac/i],
  ['Violence & intimidation', /\b(attack|assault|murder|stabb|gunfight|gunshot|shot dead|kidnap|abduct|beaten|injur|shoot|armed|clash|killed|violence|intimidat|death threat|hacked to death|journalist)/i],
  ['Policy, law & courts', /governance|oversight|management plan|hotline|polic(y|ies)|\blaws?\b|legislat|regulat|court|\bwrits?\b|\bban(s|ned)?\b|moratorium|decree|\brules?\b|\bact\b|ministry|parliament/i],
  ['Marine & coastal sand', /sea sand|marine sand|offshore|coastal sand|beach sand|dredg(ing|e) (at|in) sea/i],
  ['Stone, gravel & hill cutting', /stone|gravel|quarr|boulder|hill cutting|tila/i],
  ['Ecology & biodiversity', /ecolog|biodivers|dolphin|fish (stock|breed)|habitat|wetland|mangrove|spawning/i]
];
export function themesFor(...texts) {
  const corpus = texts.flat().filter(Boolean).join(' | ');
  return THEMES.filter(([, re]) => re.test(corpus)).map(([name]) => name);
}

// Evidence lenses. Two more coarse, rule-based indices sit beside the themes:
//  - the Drivers -> Extent -> Impacts -> Management stages and the three impact domains used by the
//    2026 Reviews of Geophysics review of river sand and gravel mining (doi:10.1029/2024RG000868);
//  - the ten recommendations of UNEP's 2022 "Sand and Sustainability" report.
// Research-literature records carry the review's own coding (or an agent's coding of the abstract) and keep it;
// every other record gets the rule-based version, marked frameworkSource: 'derived'.
export const STAGES = [
  ['Drivers', /demand|construction (boom|sector|industry|materials?)|building boom|infrastructure|urbani[sz]|\bprices?\b|market|\btrade|\bexports?\b|\bimports?\b|expressway|highway|reclamation|housing|real estate|supply|shortage|poverty|unemploy|econom/i],
  ['Extent', /volume|quantit|scale of|\bextent\b|hotspot|mapping|remote sensing|satellite|bathymetr|cubic|\btonnes?\b|truckloads?|sediment budget|extraction rates?|how much|(volume|extraction|sand|sediment|mining) estimat|estimat\w+ (of |the )*(sand|volume|extraction|sediment|mining)|inventor/i],
  ['Impacts', /erosion|collapse|landslide|subsid|sediment (deficit|starv|load|transport|supply|flux|loss)|(river)?bed (lowering|incision|degradation|change|deepening)|incision|morpholog|flood|groundwater|salin|water (level|quality|supply|table)|pollut|turbid|ecolog|biodivers|\bfish\b|fisher(y|ies)|habitat|wetland|mangrove|dolphin|livelihood|farmland|\bcrops?\b|displac|conflict|clash|protest|violence|attack|killed|death|drown|injur|health|damage|impact|threat/i],
  ['Management', /enforce|mobile court|\braids?\b|arrest|seiz|\bfine[sd]?\b|penalt|prosecut|crackdown|\bban(s|ned)?\b|moratorium|lease|licen[sc]|permit|auction|tender|quota|polic(y|ies)|\blaws?\b|legislat|regulat|court|governance|management|monitoring|guideline|restor|rehabilit|alternative|ministry|parliament|decree|\brules?\b|\bact\b/i]
];
export const DOMAINS = [
  ['Hydrogeomorphic', /erosion|collapse|landslide|subsid|sediment (deficit|starv|load|transport|supply|flux|loss)|(river)?bed (lowering|incision|degradation|change|deepening)|incision|morpholog|bathymetr|flood|groundwater|water (level|table)|salin|channel (change|migration|widening|deepening|instability|adjustment)|delta (sinking|shrink|erosion|subsid)|scour|hydrolog/i],
  ['Ecological', /ecolog|biodivers|\bfish\b|fisher(y|ies)|habitat|wetland|mangrove|dolphin|\bbirds?\b|turtle|species|water quality|pollut|turbid|vegetation|riparian|wildlife|spawning|aquatic/i],
  ['Socio-economic', /livelihood|farm|\bcrops?\b|fisher(s|men|folk)|displac|conflict|clash|protest|violence|attack|killed|death|drown|injur|health|income|\bjobs?\b|employment|revenue|corrupt|(?<!(benthic|fish|macroinvertebrate|invertebrate|plant|microbial|bacterial|phytoplankton|zooplankton|ecological|biological|species|bird|aquatic|vegetation|biotic) )communit|residents|women|child|poverty|labou?r|\bhouses?\b|\bhomes?\b|school|road damage/i]
];
export const UNEP_RECOMMENDATIONS = [
  [1, 'Recognise sand as a strategic resource', /strategic|demand|supply|shortage|scarc|\bprices?\b|market|\btrade|\bexports?\b|\bimports?\b|consumption|material flow|urbani[sz]|construction boom|revenue|royalt/i],
  [2, 'Include place-based perspectives for just sand transitions', /livelihood|(?<!(benthic|fish|macroinvertebrate|invertebrate|plant|microbial|bacterial|phytoplankton|zooplankton|ecological|biological|species|bird|aquatic|vegetation|biotic) )communit|indigenous|gender|women|youth|artisanal|conflict|protest|displac|resident|farmer|fisher(s|men|folk)|labou?r|child|health|safety|violence|social|perception|just transition/i],
  [3, 'Enable a paradigm shift to a regenerative and circular future', /circularity|circular (econom|future|construction|materials?|use)|regenerat|nature-based|paradigm|decoupl|sufficien|green (building|construction|infrastructure)|low-carbon|sustainab\w+ (transition|transformation|future|pathway)/i],
  [4, 'Adopt strategic and integrated policy and legal frameworks', /polic(y|ies)|\blaws?\b|legal|legislat|regulat|governance|framework|\bact\b|decree|court|strategy|institution|ministry|parliament|moratorium|\bban(s|ned)?\b/i],
  [5, 'Establish ownership and access through mineral rights and consenting', /lease|licen[sc]|permit|concession|tender|auction|royalt|tenure|mineral right|ownership|consent|quota|mahal|cooperative/i],
  [6, 'Map, monitor and report sand resources', /monitor|mapping|\bmaps?\b|remote sensing|satellite|bathymetr|inventor|sediment budget|(volume|extraction|sand|sediment|mining) estimat|estimat\w+ (of |the )*(sand|volume|extraction|sediment|mining)|quantif|detect|\bgis\b|tracking|drone|audit|transparen|\bdata\b/i],
  [7, 'Establish best practices, national standards and a coherent international framework', /standard|guideline|best practice|impact assessment|\beia\b|code of practice|certif|transboundary|international|cooperation|treaty|cross-border/i],
  [8, 'Promote resource efficiency and circularity', /recycl|alternative|substitut|manufactured sand|m-sand|crushed (rock|stone|sand)|by-product|fly ash|slag|\bwaste\b|reuse|secondary (material|aggregate)|efficien|quarry dust|desert sand/i],
  [9, 'Source responsibly', /illegal|unauthori[sz]ed|unlicen[sc]ed|smuggl|enforce|crackdown|\braids?\b|arrest|seiz|penalt|\bfine[sd]?\b|supply chain|procure|responsible sourc|traceab|due diligence|corrupt|mafia|cartel|syndicate/i],
  [10, 'Restore ecosystems and compensate for remaining losses', /restor|rehabilit|compensat|replenish|remediat|\brecovery\b|offset|mitigat|nourish|replant|backfill/i]
];
const tagsFor = (rules, corpus) => rules.filter(r => r.at(-1).test(corpus)).map(r => r[0]);
export function lensesFor(record) {
  const corpus = [record.topics, record.titleEn || record.title].flat().filter(Boolean).join(' | ');
  const coded = Array.isArray(record.stages) && Array.isArray(record.domains) && record.frameworkSource;
  return {
    stages: coded ? record.stages : tagsFor(STAGES, corpus),
    domains: coded ? record.domains : tagsFor(DOMAINS, corpus),
    frameworkSource: coded ? record.frameworkSource : 'derived',
    unep: tagsFor(UNEP_RECOMMENDATIONS, corpus)
  };
}

// Where a research record was found, normalised from evidenceBase so the source lists can be filtered.
export const SOURCE_LISTS = [
  ['Reviews of Geophysics review: literature table', /^RoG review table/],
  ['Reviews of Geophysics review: reference lists', /^RoG review(?! table)/],
  ['UNEP (2022) report bibliography', /^UNEP 2022/],
  ['UNEP (2019) report references', /^UNEP 2019/],
  ['Search for studies since 2025', /^OpenAlex/]
];
export function listsFor(record) {
  const bases = record.evidenceBase || [];
  return SOURCE_LISTS.filter(([, re]) => bases.some(b => re.test(b))).map(([name]) => name);
}

export function uniq(values) {
  const seen = new Map();
  for (const v of values) {
    const key = String(v).toLowerCase();
    if (v && !seen.has(key)) seen.set(key, v);
  }
  return [...seen.values()];
}

// Topic facets are case-folded so "Riverbank erosion" and "riverbank erosion" merge.
export function topicName(value) {
  const v = String(value).replace(/\s+/g, ' ').trim();
  return v ? v.charAt(0).toUpperCase() + v.slice(1) : '';
}

function isoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? value : null;
}

function bangladesh(record, watch) {
  const riversRaw = splitList(record.river);
  const rivers = uniq(riversRaw.map(riverFacet).filter(Boolean));
  const basin = rivers.some(r => SE_BD_RIVERS.test(r)) ? 'se-bangladesh-hill-rivers' : watch.defaultBasin;
  const limitations = [record.flag, record.notes].filter(Boolean).join(' ');
  return {
    title: record.title,
    titleEn: record.titleEn || (record.language === 'English' ? record.title : ''),
    publisher: record.source || '',
    authors: '',
    category: BD_CATEGORY[record.type] || 'Context',
    categoryOriginal: record.type,
    date: isoDate(record.date),
    dateKind: record.dateKind || '',
    dateEvidence: record.evidence || '',
    language: record.language || '',
    countries: ['Bangladesh'],
    basins: [basin],
    location: record.district || '',
    rivers,
    materials: uniq(splitList(record.material).map(topicName)),
    topics: uniq(splitList(record.topics).map(topicName)),
    summary: record.en || '',
    hasLocalSummary: Boolean(record.bn),
    limitations,
    url: record.url || '',
    doi: record.documentId && /^10\./.test(record.documentId) ? record.documentId : '',
    review: record.decision === 'Accept' ? 'Accepted by member watch' : (record.decision || 'Pending'),
    reviewDetail: record.auto ? `Automated collection (${record.collector || 'collector'}) with second-pass editorial review` : 'Owner-accepted record',
    collectedAt: record.collectedAt ? String(record.collectedAt).slice(0, 10) : ''
  };
}

function mekong(record, watch) {
  const reviewPending = /pending|awaiting/i.test(record.editorialStatus || '');
  return {
    title: record.originalTitle || record.title,
    titleEn: record.title,
    publisher: record.publisher || '',
    authors: record.authors || '',
    category: CATEGORIES.includes(record.category) ? record.category : 'Context',
    categoryOriginal: record.category,
    date: isoDate(record.date),
    dateKind: record.dateKind || '',
    dateEvidence: record.dateEvidence || '',
    language: record.language || '',
    countries: splitList(record.countries),
    basins: [watch.defaultBasin],
    location: record.location || '',
    rivers: uniq(splitList(record.rivers).map(riverFacet).filter(Boolean)),
    materials: ['Sand'],
    topics: uniq(splitList(record.topics).map(topicName)),
    summary: record.summary || '',
    hasLocalSummary: false,
    limitations: record.limitations || '',
    url: record.url || '',
    doi: record.doi || '',
    review: reviewPending ? 'Member review pending' : 'Accepted by member watch',
    reviewDetail: record.editorialStatus || '',
    collectedAt: record.retrievedAt || ''
  };
}

// Hosted regions (Kenya, Rwanda) and the research-literature layer are written directly in the global schema;
// this only normalises lists.
function globalV1(record, watch) {
  const {id, decision, figureQuotes, ...rest} = record;
  return {
    ...rest,
    counties: splitList(record.counties),
    countries: splitList(record.countries),
    basins: splitList(record.basins).length ? splitList(record.basins) : [watch.defaultBasin],
    rivers: uniq(splitList(record.rivers).map(riverFacet).filter(Boolean)),
    materials: uniq(splitList(record.materials).map(topicName)),
    topics: uniq(splitList(record.topics).map(topicName)),
    date: isoDate(record.date)
  };
}

const ADAPTERS = {'bangladesh-v1': bangladesh, 'mekong-v1': mekong, 'global-v1': globalV1};

export function adapt(archive, watch) {
  const fn = ADAPTERS[watch.adapter];
  if (!fn) throw new Error(`No adapter "${watch.adapter}" for watch ${watch.id}`);
  if (!archive || !Array.isArray(archive.records)) throw new Error(`${watch.id}: archive has no records array`);
  const reviews = archive.reviews || {};
  const out = [];
  let excluded = 0;
  for (const raw of archive.records) {
    const record = {...raw, decision: reviews[raw.id]?.decision ?? raw.decision};
    if (watch.includeDecisions && !watch.includeDecisions.includes(record.decision)) { excluded++; continue; }
    const adapted = fn(record, watch);
    adapted.themes = themesFor(adapted.topics, adapted.materials, adapted.titleEn || adapted.title);
    Object.assign(adapted, lensesFor(adapted));
    adapted.layer = watch.kind === 'literature' ? 'Research literature' : 'Watch records';
    adapted.lists = listsFor(adapted);
    out.push({gid: `${watch.id}:${raw.id}`, watch: watch.id, sourceId: raw.id, ...adapted});
  }
  return {records: out, excluded};
}
