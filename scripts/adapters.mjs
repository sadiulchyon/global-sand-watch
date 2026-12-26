// The adapter normalises each archive kept in this repository into the shared global record shape.
// It only reshapes and labels fields. Summaries, dates, figures and editorial decisions are
// copied unchanged; nothing is re-written or re-verified here.

import {riverKey} from '../public/core.js';

export const CATEGORIES = ['News', 'Research', 'Official', 'Opinion', 'Project', 'Context'];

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
// Wording index for the map's "Illegal or unregulated" switch (owner, 18 December 2026): a record is flagged when its
// own title, English title, summary or topics use illegal, unregulated or similar words. It reports the wording, not a
// legal finding.
export const ILLICIT = /illegal|illicit|unlawful|unauthori[sz]ed|unlicen[sc]ed|unpermitted|non-?permitted|unregulated|uncontrolled|clandestin|smuggl|\bthefts?\b|\bstolen\b|\bsteal(s|ing)?\b|\bloot|mafia|black market|without (a |any |valid |proper |the )?(permits?|licen[cs]es?|permission|authori[sz]ation|approval)|\bno (valid )?(permits?|licen[cs]es?)\b|(beyond|exceed\w*|outside) (the |its |their )?(permitted|licen[cs]ed|approved|allowed|authori[sz]ed)/i;
// "Needs no permit" states an exemption, not a breach (accuracy audit, 26 December 2026).
const NO_PERMIT_NEEDED = /\b(needs?|needed|requires?|required) no (permits?|licen[cs]es?)\b|\bno (permits?|licen[cs]es?) (is|are|was|were) (needed|required|necessary)\b/gi;
export const illicitFor = r => ILLICIT.test([r.title, r.titleEn, r.summary, ...(r.topics || [])].filter(Boolean).join(' | ').replace(NO_PERMIT_NEEDED, ' '));
// Enforcement steps a record reports (Insights, "How far does enforcement go?"): read by rule, sentence by sentence,
// from the English title and summary. A step counts only where the sentence states it as done: wording that is
// negated (no arrests), possible (could be fined, up to five years) or asked for (demanded the arrest of) is skipped.
// Convictions and sentences are not set here; they come from a list read by hand (lenses/enforcement.json), because
// most keyword matches for prison terms describe what a law allows.
export const STEPS = [
  ['Seizure', /\b(seiz(ed|es|ing|ures?)|impound(ed|s|ing)?|confiscat(ed|es|ing|ions?)|forfeit(ed|ure)?)\b/gi],
  ['Arrest', /\b(arrest(ed|s|ing)?|detain(ed|s|ing)?|detentions?|apprehend(ed|s|ing)?|nabbed|taken into custody|remanded|(police|judicial) custody|sent to (jail|prison))\b/gi],
  ['Case or charge', /\b(charged (with|under|over|for|in)|(was|were|been) charged|charges (were|was|have been|had been) (filed|brought|laid|framed|pressed)|prosecut(ed|es|ing|ions?)|indict(ed|ments?)|first information reports?|cases? (was |were |has been |have been |had been )?(registered|filed|lodged|opened|booked)|(registered|filed|lodged|opened) (a |an |\d+ |two |three |four |five |several |criminal |police |separate |new )*(cases?|criminal complaints?|criminal proceedings)|booked|charge ?sheet(ed|s)?|criminal (cases?|proceedings|investigations?|complaints?)|(stood|on|went on|put on|facing) trial)\b|\bFIRs?\b/g],
  ['Fine', /\b(fined|fines? (of|totall?ing|worth|amounting)|fines (were|was) (imposed|levied|issued|collected)|(imposed|levied|issued|collected|slapped|handed) (a |an |\w+ )?(fines?|penalt(y|ies))|penalt(y|ies) (of|totall?ing|worth|amounting)|penalt(y|ies) (was|were) (imposed|levied|collected)|penali[sz]ed|in fines|in penalties)\b/gi]
];
// Case-sensitive, so that the month of May and names are not read as "may". A cue counts only inside the same clause
// (no comma between it and the step) and at most three words before it.
const STEP_OFF_BEFORE = /\b([Nn]o|[Nn]ot|[Nn]ever|[Ww]ithout|[Nn]one|[Nn]obody|[Nn]o one|yet to|failed? to|fails to|unable to|will|would|could|can|cannot|may|might|should|must|shall|to be|liable (to|for)|faces?|faced|facing|false|fake|fabricated|extort\w*|public[- ]interest|risks?|risked|threaten\w*|[Dd]emand\w*|[Cc]alls? for|called for|calling for|[Uu]rg\w+|sought|seeks?|seeking|warn\w* (of|that|against|about)|[Ii]f|[Uu]nless|whether|powers? to|allows?( for)?|provid\w+ for|propos\w+|plans? to|vow\w*|pledg\w*|promis\w*|punishable (by|with)|carr(y|ies|ying)|maximum|subject to|instead of|rather than|lack of|absence of|order\w* to|directed to|instructed to|asked to|want\w*|avoid\w*|escap\w*|fear\w* of|threat of|for fear of|efforts? to|continu\w+ to|trying to|tried to|way to|in order to|[Oo]n conviction( on)?)\s+([^\s,;:]+\s+){0,3}$|\bto\s+$/;
const STEP_OFF_AFTER = /^\s*([^\s,;:]+\s+){0,2}(of )?(up to|as high as|as much as)\b|^\s+warrants?\b|^\W*([^\s;:]+\s+){0,5}(would be|will be|to follow)\b/i;
export const sentencesOf = r => [r.titleEn || r.title, r.summary].filter(Boolean).join(' || ').split(/(?<=[.!?;])\s+|\s*\|\|\s*/).map(s => s.trim()).filter(Boolean);
export const SENTENCE_STEP = 'Conviction or sentence';
export function stepsFor(r) {
  const found = [];
  const sentences = sentencesOf(r);
  for (const [name, re] of STEPS) {
    const stated = sentences.some(s => [...s.matchAll(re)].some(m => !STEP_OFF_BEFORE.test(s.slice(0, m.index)) && !STEP_OFF_AFTER.test(s.slice(m.index + m[0].length))));
    if (stated) found.push(name);
  }
  return found;
}
export function themesFor(...texts) {
  const corpus = texts.flat().filter(Boolean).join(' | ');
  return THEMES.filter(([, re]) => re.test(corpus)).map(([name]) => name);
}

// Evidence lenses. Two more coarse, rule-based indices sit beside the themes:
//  - the Drivers -> Extent -> Impacts -> Management stages and the three impact domains used by the
//    2026 Reviews of Geophysics review of river sand and gravel mining (doi:10.1029/2024RG000868);
//  - the six fronts for action of UNEP's 2026 report "Sand and Sustainability: An Essential Resource for Nature and
//    Development" (Executive Summary, p. XIV; doi:10.59117/20.500.11822/49463).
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
export const UNEP_FRONTS = [
  [1, 'Strategic governance and planning', /strategic|polic(y|ies)|\blaws?\b|(?<!il)legal|legislat|regulat|governance|framework|\bact\b|decree|strategy|roadmap|institution|ministry|parliament|moratorium|\bban(s|ned)?\b|planning|inventor|demand|(sand|aggregate|material|construction) supply|supply (of sand|shortage|crisis|gap)|shortage|scarc|consumption|alternative|substitut|manufactured sand|m-sand|recycl|crushed (rock|stone|sand)|desert sand|quarry dust|fly ash|slag/i],
  [2, 'Mainstream biodiversity in sand management and governance', /biodivers|ecolog|ecosystem|habitat|species|\bfish\b|dolphin|turtle|crocodil|gharial|\bbirds?\b|wildlife|mangrove|coral|seagrass|wetland|riparian|spawning|aquatic|protected area|sanctuary|nature reserve|national park|restor|rehabilit|replant|land-sea|marine spatial/i],
  [3, 'Governance across scales: Artisanal to industrial extraction', /artisanal|small-scale|informal|formali[sz]|cooperative|illegal|unauthori[sz]ed|unlicen[sc]ed|smuggl|mafia|cartel|syndicate|enforce|crackdown|\braids?\b|arrest|seiz|penalt|\bfine[sd]?\b|lease|licen[sc]|permit|concession|quota|mahal|corporate|transnational|multinational|\bexports?\b|\bimports?\b|cross-border|human rights/i],
  [4, 'System-level environmental assessment at ecologically meaningful scales', /impact assessment|\beias?\b|environmental (clearance|approval|assessment|compliance|management plan)|cumulative|transboundary|basin[- ](scale|wide|level)|catchment|sediment budget|sediment (deficit|starv|load|transport|supply|flux|loss)|upstream|downstream|precaution/i],
  [5, 'Financial system reform', /financ|banking|(development|world|central|commercial) bank|lend(er|ing)|\bloans?\b|investment|investor|insur|guarantee|royalt|revenue|\btax|levy|\bfees?\b|tender|procure|auction|\bprices?\b|pricing|subsid|\bfund(s|ing|ed)?\b|due diligence|supply chain|responsible sourc|traceab|purchas/i],
  [6, 'Data, transparency, accountability & social justice', /monitor|mapping|\bmaps?\b|remote sensing|satellite|drone|\bgis\b|geospatial|tracking|\bgps\b|cctv|\bdata\b|transparen|disclos|accountab|corrupt|audit|right to information|court|petition|livelihood|(?<!(benthic|fish|macroinvertebrate|invertebrate|plant|microbial|bacterial|phytoplankton|zooplankton|ecological|biological|species|bird|aquatic|vegetation|biotic) )communit|indigenous|gender|women|child|fisher(s|men|folk)|farmer|displac|resident|protest|conflict|violence|attack|killed|death|drown|journalist|activist|whistleblow|tenure|compensat|health|safety|labou?r/i]
];
// Reported impacts: what a record says extraction damaged, matched by rule over topics and titles. Coarser than the
// review's coding and meant for comparing regions on the Insights page; it says nothing about cause or scale.
export const IMPACTS = [
  ['Bank and coastal erosion', /erosion|bank collapse|riverbank|landslide|sạt lở|subsid|cave-in|caving/i],
  ['Bridges, roads and embankments', /bridges?|embankment|\bdykes?\b|\bdikes?\b|levees?|culvert|\bpillars?\b|\broads?\b|irrigation (canal|scheme|infrastructure)|water intake/i],
  ['Flooding', /flood/i],
  ['Water supply and groundwater', /groundwater|water table|aquifer|drinking water|water (supply|shortage|scarcity|level)|\bwells\b|tube ?wells?|boreholes?|salin/i],
  ['Farmland and homes', /farmland|farm land|agricultur|\bcrops?\b|paddy|orchard|plantation|\bhomes?\b|\bhouses?\b|displac|relocat|landless/i],
  ['Fish and wildlife', /\bfish(es|eries|ery|ing grounds?| stocks?| breeding)?\b|dolphin|turtle|gharial|crocodil|\bbirds?\b|wildlife|habitat|biodivers|mangrove|coral|seagrass|spawning/i],
  ['Deaths and injuries', /drown|killed|\bdeaths?\b|\bdead\b|\bdied\b|\bdies\b|injur|buried alive|crushed (to death|by|under)/i]
];
// Words that name something other than damage are dropped before the impact rules read a record (accuracy audit,
// 26 December 2026): a road only counts where the same topic or title says it was damaged or put at risk; flood
// defences, floodplains and flood seasons are not floods; "State House" and "Wildlife Rescue Center" are names.
const HARM_WORDS = /damag|destr|degrad|deteriorat|wreck|broke|\bbreak|ruin|collaps|crack|\btear|\btore|\btorn|sink|subsid|cave|wash|erod|erosion|undermin|threat|\brisk|danger|unsafe|weaken|\bcut|pothole|impassable|swallow|\blos[st]|loss|\bhit\b|harm|impact|infrastructure|vanish|fall|fell/i;
const FLOOD_NAMES = /flood[- ]?(plains?|ways?|defen[cs]es?|control|protection|prevention|safety|management|recovery|relief|season|diversion|discharge|works|sediment|deposits?)|(post|after|before)[- ](the )?floods?|(reduc\w*|lower\w*|cut|prevent\w*) (the )?flood(ing| risks?)?/gi;
const OTHER_NAMES = /\b(state|white|upper|lower|full) house\b|\b(tree|forest) plantations?\b|\bwildlife (rescue|department|service|warden|officials?|officers?|division|board)\b|\bfish(eries)? and wildlife (service|department|commission|agency)\b|\bfish river\b|\b(ministry|department|directorate|minister|bureau|secretary) (of|for) (agriculture|fisheries)[\w, ]*|\b(agriculture|fisheries) (ministry|department|minister|bureau|officials?|officers?)\b/gi;
const impactText = part => {
  let s = part.replace(OTHER_NAMES, ' ');
  if (!HARM_WORDS.test(s)) s = s.replace(/\broads?\b/gi, ' ').replace(FLOOD_NAMES, ' ').replace(/\bfish (farm(s|ing)?|ponds?)\b/gi, ' ');
  return s.replace(/flood[- ]?(plains?|ways?|season)/gi, ' ');
};
const tagsFor = (rules, corpus) => rules.filter(r => r.at(-1).test(corpus)).map(r => r[0]);
export function lensesFor(record) {
  const corpus = [record.topics, record.titleEn || record.title].flat().filter(Boolean).join(' | ');
  const coded = Array.isArray(record.stages) && Array.isArray(record.domains) && record.frameworkSource;
  return {
    stages: coded ? record.stages : tagsFor(STAGES, corpus),
    domains: coded ? record.domains : tagsFor(DOMAINS, corpus),
    frameworkSource: coded ? record.frameworkSource : 'derived',
    unep: tagsFor(UNEP_FRONTS, corpus),
    impacts: tagsFor(IMPACTS, [record.topics, record.titleEn || record.title].flat().filter(Boolean).map(impactText).join(' | '))
  };
}

// Environment and material: two coarse, rule-based indices for filtering (asked for by J. Best, 14 December 2026).
// A record can sit in more than one environment and name both materials. The record's own siteType is used first;
// where it is missing, mixed or not stated, keyword rules read the title, topics, location, rivers and materials,
// then the summary only if those name nothing.
export const ENVIRONMENTS = ['River', 'Estuary & delta', 'Coast & sea', 'Lake & wetland', 'Land pit', 'Not identified'];
const SITE_ENV = [
  ['River', /^(river|riverbank|riverbed|river ?bed|floodplain|river floodplain|river channel|river channel and mouth|river island|river terrace|stream|creek)$/],
  ['Estuary & delta', /^(estuary|river mouth|river channel and mouth|delta|lagoon)$/],
  ['Coast & sea', /^(beach|seabed|nearshore seabed|offshore|coast|coastal|coastal dunes|coastal ridge|dune|dune coast)$/],
  ['Lake & wetland', /^(lake|lakeshore|reservoir|wetland)$/],
  ['Land pit', /^(land pit|inland gravel pit|pit|land)$/]
];
const ENV_RULES = [
  ['River', /\brivers?\b|riverbed|riverbank|river-bed|river-bank|\bstreams?\b|stream-?bed|\bcreeks?\b|\bkhad\b|\bnadi\b|\bnodi\b|\bnala\b|nullah|\bwadis?\b|floodplain|alluvial|\bchars?\b|sông|\bríos?\b|\brio\b|fleuve|rivière|\bfiume|\btorrente?\b|\bfluvial|in-?channel|channel (bed|bar|incision)|\bghats?\b|\brij?ek|\brzek|řek|\bfluss|flussbett|\brivier|\bjoki/i],
  ['Estuary & delta', /estuar|river mouths?|mouths? of the|lagoon|\btidal\b|deltaic|\bdeltas?\b(?! state)|distributar|cửa sông/i],
  ['Coast & sea', /(?<!ivory |gold )\bcoast(al|line|s)?\b|\bsea\b|seabed|sea-?bed|sea ?sand|marine|offshore|nearshore|\bdunes?\b|\bocean|continental shelf|\bgulf\b|(?<!homa )\bbays?\b|bãi biển/i],
  ['Lake & wetland', /\blakes?\b|lakeshore|reservoir|wetland|\bhaors?\b|\bbeels?\b|swamp|marsh/i]
];
// Beaches and shores belong to the coast unless the text is about a lake (Lake Victoria's beaches, for instance).
const SHORE = /\bbeach|shore/i;
// Named sea channels and bays held in the river list are sea, not river; a marine police unit can patrol a river.
const SEA_NAME = /\b(sandwip|kutubdia|mah?eshkhali|moheshkhali) (sea )?channel\b|\bbay of bengal\b|\barabian sea\b|\b(north|south|east|west|java|black|caspian|baltic|adriatic) (china )?sea\b|\b(atlantic|pacific|indian) ocean\b/i;
function envMatches(text) {
  text = text.replace(/\bmarine police\b/gi, ' ');
  const found = ENV_RULES.filter(([, re]) => re.test(text)).map(([name]) => name);
  if (SHORE.test(text) && !found.includes('Coast & sea') && !found.includes('Lake & wetland')) found.push('Coast & sea');
  return ENVIRONMENTS.filter(e => found.includes(e));
}
export function environmentsFor(record) {
  const site = String(record.siteType || '').trim().toLowerCase();
  const fromSite = SITE_ENV.filter(([, re]) => re.test(site)).map(([name]) => name);
  if (fromSite.length) return fromSite;
  const main = [record.title, record.titleEn, record.topics, record.location, record.rivers, record.materials].flat().filter(Boolean).join(' | ');
  let found = envMatches(main);
  if ((record.rivers || []).some(v => SEA_NAME.test(v)) && !found.includes('Coast & sea')) found = ENVIRONMENTS.filter(e => e === 'Coast & sea' || found.includes(e));
  const inland = {...record, rivers: (record.rivers || []).filter(v => !SEA_NAME.test(v))};
  if (riverKey(inland) && !found.includes('River')) found = ENVIRONMENTS.filter(e => e === 'River' || found.includes(e));
  if (!found.length) found = envMatches(record.summary || '');
  return found.length ? found : ['Not identified'];
}

// Gravel in the sedimentologist's sense: grains coarser than 2 mm, so pebbles, cobbles, shingle and boulders count.
// Aggregates, "riverbed material", stone and soil name neither and fall under "Other or unspecified".
// Only the record's own words count (title, summary, topics), not the materials list filled in at collection, which
// sometimes holds a guess (owner, 15 December 2026).
export const MATERIAL_KINDS = ['Sand', 'Gravel', 'Other or unspecified'];
const MATERIAL_RULES = [
  ['Sand', /\bsands?\b|sand-|sable|\barenas?\b|\bareia|sabbia|\bcát\b|\bbalu\b|morang|maurang|jable|\bpasir\b/i],
  ['Gravel', /gravel|pebble|shingle|cobble|boulder|bajri|ballast|ripio|seixo|canto rodado|\bgrava\b|ghiaia|\bkies\b|\bgrit\b|river ?stones?|burgau|\bsỏi\b|\bkerikil\b/i]
];
export function materialKindsFor(record) {
  const corpus = [record.title, record.titleEn, record.summary, record.topics].flat().filter(Boolean).join(' | ');
  const found = MATERIAL_RULES.filter(([, re]) => re.test(corpus)).map(([name]) => name);
  return found.length ? found : ['Other or unspecified'];
}

// Where a research record was found, normalised from evidenceBase so the source lists can be filtered.
export const SOURCE_LISTS = [
  ['Reviews of Geophysics review: literature table', /^RoG review table/],
  ['Reviews of Geophysics review: reference lists', /^RoG review(?! table)/],
  ['UNEP (2022) report bibliography', /^UNEP 2022/],
  ['UNEP (2019) report references', /^UNEP 2019/],
  ['Searches of OpenAlex, Semantic Scholar, Crossref and open repositories', /^(OpenAlex|Semantic Scholar|DOAJ|HAL|J-STAGE|DataCite|Europe PMC|OpenAIRE|CORE|USGS|Crossref search,)/],
  ['Dissertation and core-paper reference lists', /^(Dissertation reference|Reference list of|Crossref\/OpenAlex search while resolving)/],
  ['Literature lists of sand extraction studies', /^Literature lists of sand extraction studies/]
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

// Every archive (countries, basins and the research-literature layer) is written directly in the global schema;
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

const ADAPTERS = {'global-v1': globalV1};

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
    adapted.environments = environmentsFor(adapted);
    adapted.materialKinds = materialKindsFor(adapted);
    if (illicitFor(adapted)) adapted.illicit = true;
    adapted.layer = watch.kind === 'literature' ? 'Research literature' : 'Watch records';
    adapted.lists = listsFor(adapted);
    out.push({gid: `${watch.id}:${raw.id}`, watch: watch.id, sourceId: raw.id, ...adapted});
  }
  return {records: out, excluded};
}
