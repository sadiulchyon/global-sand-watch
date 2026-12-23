// About page (#/about): what the archive is, and how it relates to UNESCO's Sandwatch programme (owner, 22 December 2026).
// Archive counts are computed. Sandwatch counts were read from its open file (beaches_fixed.csv, 150 entries, published
// 13 October 2025). The file states no licence, so it is cited and linked here, not copied into this repository.
import {esc, fmt, href, WATCHED, RESEARCH} from './util.js';

const DATASET = 'https://doi.org/10.63253/xw9puuem';
const MANUAL_2005 = 'https://www.vliz.be/imisdocs/publications/ocrd/259070.pdf';
const MANUAL_2010 = 'https://www.uncclearn.org/wp-content/uploads/library/unesco43.pdf';
const ENTRIES = 150;
// Countries and territories in the Sandwatch file, in this archive's spelling, with its variants merged.
const SANDWATCH = ['Anguilla', 'Australia', 'Bahamas', 'Belize', 'Cape Verde', 'China', 'Colombia', 'Cook Islands', 'Cuba', 'Dominican Republic', 'Fiji', 'France', 'Gambia',
  'Grenada', 'Guinea-Bissau', 'Guyana', 'India', 'Indonesia', 'Japan', 'Kiribati', 'Madagascar', 'Mauritius', 'Mexico', 'Palau', 'Puerto Rico', 'Saint Lucia',
  'Saint Vincent and the Grenadines', 'Senegal', 'Spain', 'Trinidad and Tobago', 'Turks and Caicos Islands', 'US Virgin Islands', 'United Kingdom', 'United States', 'Viet Nam'];
// Puerto Rico's records are filed under the United States.
const names = (r, c) => r.countries.includes(c) || (c === 'Puerto Rico' && r.countries.includes('United States') && /Puerto Rico/.test([r.counties, r.location, r.summary].join(' ')));

// Brighton, St Vincent: one beach followed through both sources.
const BRIGHTON = [
  {when: '1995', text: `A photograph in UNESCO’s <a href="${MANUAL_2005}" target="_blank" rel="noopener">2005 Sandwatch manual</a> shows the beach already mined.`},
  {when: '2017', gid: 'saint-vincent:VCT-001', text: 'Residents ask for the mining to stop. They say it has removed the dunes that protected the coast.'},
  {when: '2018', gid: 'saint-vincent:VCT-002', text: 'The works minister says mining at Brighton has stopped, and that the country must consider ending beach sand mining.'},
  {when: '2023', gid: 'saint-vincent:VCT-016', text: 'A plan to dredge the seabed between Brighton and Stubbs Bay, also a Sandwatch beach, is questioned.'},
];
const SHARED = [
  {place: 'Richmond, St Vincent', gid: 'saint-vincent:VCT-015', text: 'A pass is required to take sand from the beach (2018).'},
  {place: 'Betio, Kiribati', gid: 'kiribati:KIR-001', text: 'The government reports more illegal sand and aggregate mining (2021).'},
  {place: 'Flic en Flac, Mauritius', gid: 'mauritius:MUS-001', text: 'Sand outside the reef is studied as a supply for eroding beaches (2013).'},
  {place: 'Tran De, Viet Nam', gid: 'mekong:MSW-1042', text: 'Sea sand is licensed offshore for expressways (2024).'},
];

export function showAbout(view, state) {
  const all = state.records, coast = all.filter(r => r.environments?.includes('Coast & sea'));
  const countries = new Set(all.flatMap(r => r.countries)).size;
  const both = SANDWATCH.filter(c => all.some(r => names(r, c)));
  const source = gid => state.byGid.has(gid) ? ` <button type="button" class="link" data-gid="${esc(gid)}">Record</button>` : '';
  view.innerHTML = `<article class="about wrap">
    <header class="page-head"><div><p class="eyebrow">About</p><h1>Following the sand, from river to beach</h1>
      <p class="lede">Global Sand and Gravel Watch gathers what has been published about sand and gravel taken from rivers and coasts, and makes it searchable by place.</p></div></header>
    <section class="ab-sec" aria-labelledby="ab-here"><h2 id="ab-here" class="h-sub">What is here</h2>
      <div class="ab-text"><p>The <a href="${href('/archive')}">archive</a> holds ${fmt(all.length)} records from ${fmt(countries)} countries and territories: ${fmt(all.filter(r => r.layer === WATCHED).length)} press and official records and ${fmt(all.filter(r => r.layer === RESEARCH).length)} research studies. Each names its source. Laws and rules are collected separately under <a href="${href('/policies')}">Policies</a>.</p>
      <p>Most records concern rivers. ${fmt(coast.length)} concern the <a href="${href('/archive', {env: 'Coast & sea'})}">coast and sea</a>, where this archive meets an older effort with a similar name.</p></div></section>
    <section class="ab-sec" aria-labelledby="ab-sw"><h2 id="ab-sw" class="h-sub">Sandwatch, on the beach</h2>
      <div class="ab-text"><p>Sandwatch is a UNESCO program in which schools and community groups monitor their own beaches: width, sand, waves, water quality, wildlife and human activity. It grew out of a 1998 workshop in Trinidad and Tobago and works in <a href="${MANUAL_2010}" target="_blank" rel="noopener">four steps</a>: monitor, analyze, share, take action.</p>
      <p>Its <a href="${DATASET}" target="_blank" rel="noopener">open beach list</a> has ${ENTRIES} entries in ${SANDWATCH.length} countries and territories, many of them small islands. This archive has records from ${both.length} of the ${SANDWATCH.length}.</p>
      <table class="ab-table"><thead><tr><td></td><th scope="col">Sandwatch</th><th scope="col">This archive</th></tr></thead><tbody>
        <tr><th scope="row">Who observes</th><td>Students, teachers and residents</td><td>Reporters, agencies and researchers</td></tr>
        <tr><th scope="row">What is recorded</th><td>The condition of a beach</td><td>Reported extraction, its effects and the response</td></tr>
        <tr><th scope="row">Main setting</th><td>Beaches</td><td>Rivers, then coasts</td></tr>
        <tr><th scope="row">Main gap</th><td>The open list names beaches but has no measurements over time</td><td>Places nobody has reported on are missing</td></tr>
      </tbody></table></div></section>
    <section class="ab-sec" aria-labelledby="ab-br"><h2 id="ab-br" class="h-sub">One beach, both sources</h2>
      <div class="ab-text"><p>Brighton, on St Vincent, is on the Sandwatch list (as Brighton Salt Pond) and in this archive.</p>
      <ol class="ab-time">${BRIGHTON.map(b => `<li><b>${b.when}</b><p>${b.text}${b.gid ? source(b.gid) : ''}</p></li>`).join('')}</ol>
      <h3>Other places in both</h3>
      <ul class="ab-places">${SHARED.map(s => `<li><b>${esc(s.place)}</b><span>${esc(s.text)}${source(s.gid)}</span></li>`).join('')}</ul></div></section>
    <section class="ab-sec" aria-labelledby="ab-use"><h2 id="ab-use" class="h-sub">Using the two together</h2>
      <div class="ab-text"><p>Beach monitoring can show that a shore is narrowing. Reports of extraction, on the beach or in the rivers that feed it, suggest one cause to check. Neither source proves the link alone.</p>
      <p class="note">Global Sand and Gravel Watch is independent of UNESCO and Sandwatch. Dataset: IHP-WINS (2025), <cite>Global Sandwatch Dataset: Participatory Monitoring of Beaches and Coastal Environments</cite>, UNESCO, <a href="${DATASET}" target="_blank" rel="noopener">doi.org/10.63253/xw9puuem</a>. Entries were counted from its file; spelling variants of country names were merged.</p></div></section>
  </article>`;
}
