import {esc, fmt, href, route, WATCHED, RESEARCH} from './util.js';
import {WORLD_REGIONS, IMPACT_NAMES, UNEP, UNEP_REPORT, filterRecords, dateLabel} from './core.js';
import {share, has, unique, tally, count, year, byName, compareThemes, countryMix, histories, benefitRows, extractionRows} from './analysis.js';
import {overTime, recordsVsDemand} from './demand.js';
import {normalize, distinct, isExtraction, mass, massRange, depth, SCALES, SHORT_TON, MILE, DENSITY} from './extraction.js';

// A summary and five sections. Each section answers one question, and each figure opens with its answer.
const tabs = [
  ['findings', 'Key findings', 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7Z'],
  ['reported', 'What is reported', 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11'],
  ['sources', 'Who reports it', 'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-5 2v4'],
  ['time', 'Over time', 'M3 18l6-7 4 3 8-10m-6 0h6v6'],
  ['places', 'Places & rivers', 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'],
  ['volumes', 'Extraction figures', 'M3 20h18M5 16V9h3v7M11 16V4h3v12m3 0v-5h3v5'],
  ['demand', 'Sand demand', 'M3 20h18M6 20l3-9h6l3 9M9 11l1.5-5h3L15 11']
];
// Addresses used by earlier versions of this page: the section each now lives in, the figure to scroll to,
// and the view of that figure to open.
const MOVED = {
  tables:['reported'], frameworks:['reported','lens-regions',{lens:'framework'}], framework:['reported','lens-regions',{lens:'framework'}],
  impacts:['reported','lens-regions',{lens:'impacts'}], compare:['reported','lens-regions',{lens:'compare'}],
  unep:['reported','lens-unep'], benefits:['reported','lens-benefits'], gaps:['sources','lens-gaps'], outlets:['sources','lens-outlets'],
  trends:['time','lens-mix'], enforcement:['time','lens-enforcement'], steps:['reported','lens-steps'], timeline:['time'], rivers:['places','lens-rivers']
};
const NOT_RIVER = /coast|ocean|\bsea\b|marine|lake|gulf|bay\b|beach|island|not named|unspecified|various/i;
const tallyBy = (rows, values) => { const m = new Map(); for (const r of rows) for (const v of values(r)) m.set(v, (m.get(v) || 0) + 1); return m; };
const answer = html => `<p class="in-takeaway">${html}</p>`;
const pct = n => n.toFixed(n < 10 ? 1 : 0) + '%';
const NEWS = {layer: WATCHED, category:'News'};
const sources = {
  news: {name:'News', filter:NEWS},
  official: {name:'Official', filter:{layer: WATCHED, category:'Official'}},
  research: {name:'Research', filter:{layer: RESEARCH, category:'Research'}}
};
const regionOptions = [['', 'All regions'], ...WORLD_REGIONS.map(r => [r, r])];
const percent = n => n == null ? '—' : n === 0 ? '0%' : n < .1 ? '<0.1%' : n.toFixed(1) + '%';
const delta = n => (n > .005 ? '+' : n < -.005 ? '−' : '') + Math.abs(n).toFixed(2);
const opts = (list, value) => list.map(([id, name]) => `<option value="${esc(id)}"${String(id) === String(value) ? ' selected' : ''}>${esc(name)}</option>`).join('');
const select = (param, label, list, value) => `<label class="in-choice"><span class="sr">${label}</span><select data-param="${param}" aria-label="${label}">${opts(list,value)}</select></label>`;
const valid = (list, value) => list.some(([v]) => v === value) ? value : list[0][0];
const archive = (filters, text, title = '') => `<a href="${esc(href('/archive', filters))}"${title ? ` title="${esc(title)}" aria-label="${esc(title)}"` : ''}>${text}</a>`;
const numberLink = (filters, n, label, text = fmt(n)) => n ? archive(filters, text, `${label}, ${fmt(n)} ${n === 1 ? 'record' : 'records'}`) : `<span>${text}</span>`;
const mark = (i, name) => `<span class="in-key"><i class="in-marker m${i}"></i>${name}</span>`;
const more = (label, body, open = false) => `<details class="in-more"${open ? ' open' : ''}><summary>${label}</summary><div class="in-notes">${body}</div></details>`;
const subTitle = (title, controls = '') => `<header class="in-figure-head"><h2>${title}</h2><div class="in-controls">${controls}</div></header>`;
const button = (param, value, label, cls = '') => `<button type="button" data-set="${param}" data-value="${esc(value)}" class="in-action ${cls}">${label}</button>`;
const strip = (items, total) => `<span class="in-strip" aria-hidden="true">${items.map((v,i) => `<i class="m${i}" style="width:${share(v,total)}%"></i>`).join('')}</span>`;
const table = (columns, body, label, extra = '') => `${extra==='in-matrix'?'<span class="in-scroll-tip">Scroll across for more regions →</span>':''}<div class="in-scroll" tabindex="0" role="region" aria-label="${esc(label)}"><table class="in-table ${extra}"><thead><tr>${columns.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
const noData = msg => `<p class="in-empty">${msg}</p>`;
const years = (from, to) => Array.from({length:to - from + 1}, (_,i) => from + i);
const annualTitle = (a, b) => `${a}–${b}`;
const symbol = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const axis = max => `<div class="in-ticks" aria-hidden="true">${[0,1,2,3,4].map(i => `<span style="left:${i*25}%">${max*i/4}%</span>`).join('')}</div>`;
const tagLabel = name => name.replace('Construction & infrastructure demand','Construction demand').replace('Livelihoods & community conflict','Livelihoods & conflict');
const facets = r => r.themes || [];
const getRows = (rows, region) => region ? rows.filter(r => r.regions.includes(region)) : rows;
const stats = (rows, theme) => tally(rows, 'themes', theme);

function comparison(ctx, q) {
  const modes = [['news-research','News vs research'],['news-official','News vs official'],['official-research','Official vs research']];
  const pair = valid(modes, q.pair), region = valid(regionOptions, q.region);
  const [a,b] = pair.split('-').map(k => ({...sources[k], rows:getRows(ctx[k],region)}));
  const filters = select('pair','Source types',modes,pair) + select('region','Geography',regionOptions,region);
  const head = subTitle('Which themes set the sources apart?', filters);
  const rows = compareThemes(a.rows,b.rows,ctx.themes);
  if (!rows.length) return head + noData('This comparison needs records in both groups. Try a different region.');
  const active = rows.find(r => r.name === q.topic) || rows[0];
  const expanded = q.all === 'yes' || rows.indexOf(active) >= 6;
  const top = Math.max(20, Math.ceil(Math.max(...rows.flatMap(r => [r.x, r.y]))/20)*20);
  const pairKey = [a,b].map((s,i) => mark(i, archive({...s.filter,region},`${s.name} <b>${fmt(s.rows.length)}</b>`))).join('');
  const line = r => {
    const lo = Math.min(r.x, r.y) / top * 100, len = Math.abs(r.difference) / top * 100;
    return `<button type="button" class="in-pair-row" data-set="topic" data-value="${esc(r.name)}" aria-pressed="${active === r}" title="${esc(r.name)} · ${a.name} ${fmt(r.first)} of ${fmt(a.rows.length)} · ${b.name} ${fmt(r.second)} of ${fmt(b.rows.length)}">
      <span>${esc(tagLabel(r.name))}</span>
      <span class="in-track" aria-hidden="true"><i class="in-range" style="left:${lo}%;width:${len}%"></i><i class="in-marker m0" style="left:${100*r.x/top}%"></i><i class="in-marker m1" style="left:${100*r.y/top}%"></i></span>
      <b class="in-a"><span class="sr">${a.name} </span>${percent(r.x)}</b><b class="in-b"><span class="sr">${b.name} </span>${percent(r.y)}</b>
    </button>`;
  };
  const high = active.difference > 0 ? b : a;
  const small = Math.min(a.rows.length,b.rows.length) < 20;
  const linked = [a,b].map((s,i) => {
    const k = i ? active.second : active.first;
    return `<div>${mark(i, s.name)}${numberLink({...s.filter,region,theme:active.name}, k, s.name + ' · ' + active.name, `${fmt(k)} of ${fmt(s.rows.length)}${k?' ↗':''}`)}</div>`;
  }).join('');
  // Check whether a global contrast also holds in comparable basin groups.
  const overlap = ctx.basins.map(basin => {
    const lists = [a,b].map(s => s.rows.filter(r => r.basins.includes(basin.id)));
    return {basin, lists};
  }).filter(x => x.basin.id !== 'global' && x.lists.every(list => list.length >= 20));
  let aligned = 0;
  const checks = overlap.map(({basin,lists}) => {
    const hits = lists.map(g => stats(g,active.name)), rates = hits.map((k,i) => share(k,lists[i].length));
    if ((rates[1] - rates[0]) * active.difference > 0) aligned++;
    return `<tr><th scope="row">${esc(basin.name)}</th>${[a,b].map((s,i) => `<td>${numberLink({...s.filter,region,basin:basin.id,theme:active.name},hits[i],s.name + ' · ' + basin.name,percent(rates[i]))} <small>${fmt(hits[i])} / ${fmt(lists[i].length)}</small></td>`).join('')}<td>${delta(rates[1]-rates[0])}</td></tr>`;
  });
  const highLabel = {News:'News reports', Research:'Research records', Official:'Official records'}[high.name];
  const pattern = checks.length ? ` The same holds in <strong>${aligned} of ${checks.length}</strong> basin groups with at least 20 records of each type.` : '';
  return head + `<div class="in-split">
    <div class="in-plot">
      <div class="in-keyline">${pairKey}<span class="in-context">Share within each source</span></div>
      <div class="in-pair-row in-scale"><span>Theme</span>${axis(top)}<span class="in-a">${a.name}</span><span class="in-b">${b.name}</span></div>
      ${rows.slice(0,expanded?rows.length:6).map(line).join('')}
      <div class="in-bottom">${button('all', expanded?'':'yes',expanded?'Show top six −':`Show all ${rows.length} themes +`)}<span>Select a theme for the counts</span></div>
    </div>
    <aside class="in-reading" aria-live="polite">
      <div class="in-kicker">${small ? 'Small sample' : rows.indexOf(active) === 0 ? 'Largest difference' : 'Selected theme'}</div>
      <h3>${esc(active.name)}</h3>
      <div class="in-big">${Math.abs(active.difference).toFixed(1)}<small>percentage points</small></div>
      <p>${small?'One group has fewer than 20 records. A single record can change its share substantially.':Math.abs(active.difference)<.05?'The two shares are nearly identical.':`${highLabel} carry this tag more often.${pattern}`}</p>
      <div class="in-links">${linked}</div>
    </aside>
  </div>
  <p class="in-caveat">Tags come from titles, topics and materials. The gaps reflect the sources in this archive and how they are indexed.</p>
  ${checks.length ? more(`Compare the same sources by basin group`,`<p>${esc(active.name)} · Groups with at least 20 records of each type. The difference is ${b.name.toLowerCase()} minus ${a.name.toLowerCase()} in percentage points.</p>` + table(['Basin or region',a.name,b.name,'Difference'],checks.join(''),'Comparison by basin')) : ''}
  ${more('Sources and calculation', `<p>News and official records come from the country watches. Research includes records classified as Research in the literature collection. Each share divides the records with one theme by the full selected source group. Records can have several themes. The chart ranks gaps by absolute size, using unrounded shares. Differences in dates, languages, collection methods and geographic coverage can affect the comparison.</p>`)}`;
}

function trends(ctx,q) {
  const durations = [['5','Five-year periods'],['3','Three-year periods']];
  const topics = ctx.themes.map(t=>[t,tagLabel(t)]);
  const theme = valid(topics, q.theme || 'Enforcement & penalties');
  const span = valid(durations,q.span);
  const mix = countryMix(ctx.news, theme, ctx.last, +span);
  const {start, mid, last, totals, tagged, rates, fixed, rows, minimum} = mix;
  const head = subTitle('Is a change real, or a change in which countries are covered?',select('theme','News theme',topics,theme)+select('span','Period length',durations,span));
  if (!rows.length) return head + noData('No country has enough reports in both periods for this comparison.');
  const periods = [annualTitle(start,mid-1), annualTitle(mid,last)];
  const changes = [rates[1]-rates[0], fixed-rates[0]];
  const high = Math.max(4,Math.ceil(Math.max(...rates,fixed)/4)*4);
  const bars = [...rates,fixed].map((v,i) => `<div class="in-mix-row"><div><strong>${periods[Math.min(i,1)]}</strong> <span>${i<2?fmt(tagged[i])+' of '+fmt(totals[i])+' reports':'With the earlier country mix'}</span><b>${v.toFixed(2)}%</b></div>
    <div class="in-meter"><i class="m${i}" style="width:${v/high*100}%"></i></div></div>`).join('');
  const body = rows.map(row => `<tr><th scope="row">${esc(row.name)}</th>${[0,1].map(i=>`<td>${percent(row.rate[i])}<small>${fmt(row.hit[i])} / ${fmt(row.n[i])}</small></td><td>${percent(100*row.weight[i])}</td>`).join('')}<td>${delta(row.rate[1]-row.rate[0])}</td><td>${row.without==null?'—':delta(row.without)}</td></tr>`).join('');
  const growing = count(rows,r=>r.rate[1]>r.rate[0]);
  const driver = mix.influence?.row;
  const sensitivity = driver ? `<div class="in-annotation"><strong>Without ${esc(driver.name)}, the observed change is ${delta(driver.without)} percentage points.</strong> This is the largest shift when we omit one country at a time. ${esc(driver.name)}’s share of coverage went from ${percent(100*driver.weight[0])} to ${percent(100*driver.weight[1])}. Within its news reports, the share carrying this tag went from ${percent(driver.rate[0])} to ${percent(driver.rate[1])}.</div>` : '';
  return head + `<div class="in-split" id="lens-mix"><div class="in-plot">
    <div class="in-keyline"><b>${esc(theme)}</b><span class="in-context">Share of news reports</span></div>
    <div class="in-mix">${bars}${axis(high)}</div>
    <p class="in-caveat">The striped bar uses the later rates within each country and gives each country its earlier share of news coverage.</p>
  </div><aside class="in-reading"><div class="in-kicker">Change in percentage points</div>
    <div class="in-delta"><span>Observed</span><b>${delta(changes[0])}</b></div>
    <div class="in-delta"><span>Fixed mix</span><b>${delta(changes[1])}</b></div>
    <p>${Math.abs(changes[1]) < .005 ? 'The change nearly disappears when country weights are held constant.' : changes[0]*changes[1]<0?'Holding the country mix constant reverses the direction of the change.':`With fixed country weights, the change is ${Math.abs(changes[1])<Math.abs(changes[0])?'smaller':'larger'}.`} The share rose in <strong>${growing} of ${rows.length} countries</strong>.</p>
  </aside></div>
  ${sensitivity}
  <p class="in-caveat">The sample includes single-country news reports from countries with at least ${minimum} reports in each period. Changes in coverage do not establish changes in extraction.</p>
  ${more(`Inspect all ${rows.length} countries and their weights`, `<p>Rates show tagged reports divided by all eligible reports for that country. Weights are each country’s share of the period’s sample. The final two columns show the change within each country and the pooled change when that country is excluded. Both are in percentage points, calculated from unrounded shares.</p>`+table(['Country',periods[0],'Weight',periods[1],'Weight','Within country','Without country'],body,'Country rates and sample weights') + button('download','mix','Download source records ↓'))}
  ${more('How the comparison works',`<p>For both periods, the observed share is the total tagged reports divided by the sample size. For the fixed mix, multiply each country’s later rate by its earlier weight and sum across countries. To check sensitivity, we omit each country in turn and compare the observed changes. The largest influence is the biggest absolute shift from the full sample. Both periods end before the archive’s update year. Changing the period length also changes which countries qualify. This adjustment leaves shifts in publishers, languages and indexing untouched.</p>`)}`;
}

function placeHistory(ctx,q) {
  const region = valid(regionOptions,q.region);
  const last = ctx.last, first = last-9;
  const pool = getRows(ctx.news,region).filter(r => year(r)>=first && year(r)<=last);
  const rows = histories(pool, first, last);
  const title = subTitle('Which places return to the news?',select('region','Geography',regionOptions,region));
  if (!rows.length) return title + noData('No mapped news records for this selection.');
  const once = count(rows,p=>p.years.size===1), many = count(rows,p=>p.years.size>=5);
  const mapped = pool.filter(r=>r.place).length;
  const expanded = q.all === 'yes';
  const header = years(first,last).map(y=>`<span>${String(y).slice(2)}</span>`).join('');
  const dots = rows.slice(0,expanded?30:7).map(p=>{
    const f = {...NEWS,region,site:p.site};
    if(p.countries.length===1) f.country = p.countries[0];
    const label = [f.country, p.level].filter(Boolean).join(' · ');
    const tip = `${p.name}, ${label} · ${p.years.size} publication years`;
    return `<div class="in-years"><div>${archive({...f,from:first,to:last},esc(p.name),tip)}<small>${esc(label)}</small></div>
    ${years(first,last).map(y=>{
      const n=p.years.get(y);
      return n ? archive({...f,from:y,to:y},`<i class="in-bead b${n===1?1:n<5?2:3}"></i>`,`${p.name}, ${y}, ${n} ${n===1?'report':'reports'}`) : '<span class="in-missing"></span>';
    }).join('')}<b>${p.years.size}</b></div>`;
  }).join('');
  return title + `<div class="in-split"><div class="in-plot"><div class="in-keyline"><b>${first}–${last}</b><span class="in-context">Reports per year</span>${['1','2–4','5+'].map((s,i)=>`<span class="in-key"><i class="in-bead b${i+1}"></i>${s}</span>`).join('')}</div>
    <div class="in-years in-year-key"><span>Location</span>${header}<span>Years</span></div>${dots}
    <div class="in-bottom">${rows.length>7?button('all',expanded?'':'yes',expanded?'Show top seven −':`Show top ${Math.min(30,rows.length)} +`):''}<span>Select a place or year to see reports</span></div></div>
    <aside class="in-reading"><div class="in-kicker">Years in the news</div>
      <div class="in-big">${percent(share(once,rows.length))}</div><p>of mapped locations appear in just one publication year.</p>
      <div class="in-counts">${[['One year',once],['2–4 years',rows.length-once-many],['5+ years',many]].map(([label,n])=>`<div>${label}<b>${fmt(n)}</b></div>`).join('')}</div>
      <p>${fmt(rows.length)} distinct locations in ${fmt(mapped)} mapped news reports.</p>
    </aside></div>
    <p class="in-caveat">Coverage can recur at the same town or district even when the extraction sites differ. A blank year means no matching report in this collection.</p>
    ${more('Location matching and coverage',`<p>${fmt(mapped)} of ${fmt(pool.length)} news reports in the period have a mapped location. Points represent approximate locations at different administrative levels. A country label appears when exactly one country is common to all the reports at that point. Each coordinate counts once per distinct publication year. Ties are sorted by total reports, then by name. The summary includes every location, including those outside the displayed ranking.</p>`)}`;
}

function benefitsView(ctx,q) {
  const {rows,reviewed} = benefitRows(ctx.records,ctx.benefits);
  const head = subTitle('Who reports benefits from extraction?');
  if (!rows.length) return head + noData('No reviewed benefit records.');
  const harm = count(reviewed, r => r.impacts?.length);
  const title = head + answer(`${fmt(reviewed.length)} records report a benefit, most often <strong>${esc(rows[0].name.toLowerCase())}</strong> (${fmt(rows[0].n)}). ${pct(share(harm,reviewed.length))} of them also mention a kind of damage, so benefit and harm are often reported together.`);
  const active = rows.find(b=>b.name===q.benefit)||rows[0];
  const kinds = ['News','Official','Research','Other'];
  const mentions = IMPACT_NAMES.map(name=>[name,tally(active.list,'impacts',name)]).filter(([,n])=>n).sort((a,b)=>b[1]-a[1]);
  const rowsHtml = rows.map(r=>`<button class="in-benefit" data-set="benefit" data-value="${esc(r.name)}" type="button" aria-pressed="${r===active}" title="${kinds.map((t,i)=>t+' '+fmt(r.parts[i])).join(' · ')}">
    <span>${esc(r.name)}</span>${strip(r.parts,r.n)}<b>${fmt(r.n)}</b></button>`).join('');
  const selected = {benefit:active.name};
  const c = active.contrast;
  const authors = ['News reports','Official records','Research records','Other sources'];
  const contrast = c ? `<p>${authors[c.i]} account for <strong>${percent(c.selected)}</strong> of this group, compared with ${percent(c.rest)} of the other ${fmt(reviewed.length - active.n)} records with reviewed benefits.</p>` : '';
  return title + `<div class="in-split" id="lens-benefits"><div class="in-plot"><div class="in-keyline">${kinds.map((t,i)=>mark(i,t)).join('')}<span class="in-context">Share by source type</span></div>
    <div class="in-benefit in-scale"><span>Benefit reported</span>${axis(100)}<span>Records</span></div>${rowsHtml}
    <div class="in-bottom"><span>Choose a row to explore the sources</span></div>
    </div><aside class="in-reading">
      <div class="in-kicker">Source breakdown</div><h3>${esc(active.name)}</h3>${contrast}
      <div class="in-links">${kinds.map((label,i)=>`<div>${mark(i,label)}${i<3?numberLink({...selected,category:label},active.parts[i],label):fmt(active.parts[i])}</div>`).join('')}</div>
      <p>${archive(selected,`View all ${fmt(active.n)} records ↗`)}</p>
    </aside></div>
    <div class="in-annotation"><strong>${fmt(active.overlap)} of ${fmt(active.n)}</strong> also mention at least one impact topic. ${mentions.length?`The most common is ${archive({...selected,impact:mentions[0][0]},esc(mentions[0][0].toLowerCase())+' ('+fmt(mentions[0][1])+')')}.`:''} A mention may describe a problem the project aims to address.</div>
    ${more('See all related impact topics',mentions.length?`<div class="in-related">${mentions.map(([name,n])=>archive({...selected,impact:name},esc(name)+` <b>${fmt(n)}</b>`)).join('')}</div>`:'No impact topics in this category.')}
    ${more('What qualifies as a reported benefit?',`<p>${fmt(reviewed.length)} records have manually reviewed benefit tags. One source can report several benefits. Review is ongoing, so untagged records may still describe benefits. Source types use the record category in both collections. Other includes context, opinion and project records. The comparison highlights the largest difference in source shares between records with this benefit and all other records with reviewed benefit tags. Impact topics are keyword matches. Neither the size of the benefit nor the net effect is estimated here.</p><p><b>${esc(active.name)}</b> · ${esc(active.description)}</p>`)}`;
}

// Extraction figures on common units. Each figure was read by hand from a record's amount field
// (lenses/extraction-figures.json); public/extraction.js does the arithmetic.
const LOG = [3, 11];                                  // 1 thousand to 100 billion tonnes
const logX = (t, us) => Math.min(100, Math.max(0, (Math.log10(us ? t * SHORT_TON : t) - LOG[0]) / (LOG[1] - LOG[0]) * 100));
const unitChoice = q => select('units', 'Units', [['', 'Metric (tonnes)'], ['us', 'US (short tons)']], q.units === 'us' ? 'us' : '');
const TICKS = ['1 thousand', '10 thousand', '100 thousand', '1 million', '10 million', '100 million', '1 billion', '10 billion', '100 billion'];
const median = list => { const s = list.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.sqrt(s[m - 1] * s[m]); };
const orders = (a, b) => { const n = Math.floor(Math.log10(b / a)); return n >= 2 ? `more than ${['','ten','a hundred','a thousand','ten thousand','a hundred thousand','a million','ten million','a hundred million'][n] || '10^' + n} times apart` : `within ${(b / a).toFixed(1)} times of each other`; };
const recordOf = (ctx, id) => ctx.literature.find(r => r.gid === 'literature:' + id);
const yearsLabel = f => f.years ? (f.years[1] == null ? `since ${f.years[0]}` : f.years[0] === f.years[1] ? String(f.years[0]) : `${f.years[0]}–${f.years[1]}`) : f.over ? `over ${Object.values(f.over)[0]} ${Object.keys(f.over)[0]}` : 'period not stated';
const basis = f => [f.averaged ? `total over ${f.n} years, averaged` : '', f.assumed ? `tonnes from m³ at ${DENSITY} t/m³` : f.rho ? `source's density ${f.rho} t/m³` : '', f.min ? 'at least' : '', f.max ? 'upper value' : '', f.act && f.act !== 'mining' ? f.act : ''].filter(Boolean).join('; ');
function figures(ctx) {
  if (!ctx.figures) ctx.figures = ctx.literature.flatMap(r => (r.figures || []).map(f => normalize({...f, id: r.gid.replace('literature:', '')})));
  return ctx.figures;
}
const dotTitle = (f, us) => `${f.place}: ${massRange(f.t, us)} a ${f.per} (${yearsLabel(f)}). As stated: “${f.text}”.${basis(f) ? ' ' + basis(f) + '.' : ''} ${f.records.join(', ')}`;

function scaleView(ctx, q) {
  const us = q.units === 'us';
  const all = figures(ctx), list = distinct(all.filter(isExtraction)), yearly = list.filter(f => f.per === 'year');
  const sorted = yearly.slice().sort((a, b) => a.mid - b.mid), low = sorted[0], high = sorted.at(-1);
  const rivers = yearly.filter(f => f.scale === 'river').map(f => f.mid);
  const assumed = count(yearly, f => f.assumed), averaged = count(yearly, f => f.averaged);
  const head = subTitle('How large are the reported amounts, on one scale?', unitChoice(q));
  if (!yearly.length) return head + noData('No extraction figure has been read yet.');
  const ticks = TICKS.map((label, i) => `<span style="left:${i / (TICKS.length - 1) * 100}%">${label}</span>`).join('');
  const rows = SCALES.map(([key, label]) => {
    const g = yearly.filter(f => f.scale === key);
    if (!g.length) return '';
    const dots = g.sort((a, b) => a.mid - b.mid).map((f, i) => {
      const [a, b] = f.t.map(t => logX(t, us)), x = logX(f.mid, us), y = 18 + (i % 5) * 16;
      return `${b - a > .4 ? `<i class="in-span" style="left:${a}%;width:${b - a}%;top:${y}px"></i>` : ''}<button type="button" class="in-dot${f.averaged ? ' avg' : ''}${f.act && f.act !== 'mining' ? ' alt' : ''}" style="left:${x}%;top:${y}px" data-gid="literature:${esc(f.records[0])}" title="${esc(dotTitle(f, us))}" aria-label="${esc(dotTitle(f, us))}"></button>`;
    }).join('');
    return `<div class="in-log-row" style="--h:${Math.min(5, g.length) * 16 + 20}px"><span>${esc(label)}<small>${fmt(g.length)}</small></span><div class="in-log-track">${dots}</div></div>`;
  }).join('');
  const noYear = list.filter(f => f.per !== 'year'), other = distinct(all.filter(f => !isExtraction(f)));
  return head + answer(`The yearly amounts reported in the literature run from <strong>${mass(low.mid, us)}</strong> (${esc(low.place)}) to <strong>${mass(high.mid, us)}</strong> (${esc(high.place)}), ${orders(low.mid, high.mid)}.${rivers.length > 4 ? ` For a whole river the middle figure is ${mass(median(rivers), us)} a year.` : ''}`) +
    `<div id="lens-scale" class="in-logplot">
      <div class="in-keyline"><span class="in-key"><i class="in-dot-key"></i>Yearly amount as stated</span><span class="in-key"><i class="in-dot-key avg"></i>Total over a stated period, divided by its years</span><span class="in-key"><i class="in-dot-key alt"></i>Dredging, licensed, illegal share or exports</span><span class="in-context">${us ? 'Short tons' : 'Tonnes'} a year, log scale</span></div>
      ${rows}<div class="in-log-row in-log-axis"><span></span><div class="in-ticks">${ticks}</div></div>
      <div class="in-bottom"><span>Each dot is one estimate; choose one to open its source. Several records repeating one estimate count once.</span></div></div>
    <p class="in-caveat">${fmt(yearly.length)} distinct yearly estimates from ${fmt(new Set(yearly.flatMap(f => f.records)).size)} records. ${fmt(assumed)} are given only in volume and are shown at ${DENSITY} t/m³, the dry density Bravard et al. (2013) use for Mekong sand; real densities differ by place and material. ${fmt(averaged)} are period totals divided by the number of years. Scale follows what each figure covers, so a delta-wide total and one mine sit in different rows.</p>
    ${more('What is left out, and how figures were read', `<p>${fmt(noYear.filter(f => f.per === 'day').length)} estimates are per day or per month and ${fmt(noYear.filter(f => !f.per).length)} give no period; they are not turned into yearly amounts, since working days and seasons are rarely stated (see the other measures below). ${fmt(other.length)} figures measure sand demand or aggregate production, which include quarries, and are left off the chart. ${fmt(ctx.figureInfo?.excluded || 0)} amounts were set aside because the unit, or whether a total is yearly, is not clear from the text.</p><p>Each figure keeps the words it was read from, and the site checks that they appear in the record. A period such as 2004–2020 counts both end years (17 years), as the Yangtze bulletin study does; a duration the source states, such as ten years for 1998–2008, is used instead. Tons not said to be metric are treated as tonnes; if they are short tons the true amount is 9% lower.</p>`)}`;
}

function agreeView(ctx, q) {
  const us = q.units === 'us', names = Object.entries(ctx.figureInfo?.trends || {});
  if (!names.length) return '';
  const all = figures(ctx);
  const keys = new Set(all.filter(f => f.trend).map(f => f.same).filter(Boolean));
  const series = name => distinct(all.filter(f => isExtraction(f) && f.per === 'year' && f.year && (f.trend === name || keys.has(f.same) && all.some(g => g.trend === name && g.same === f.same))));
  const options = names.filter(([k]) => series(k).length >= 3).map(([k, v]) => [k, v]);
  const pick = valid(options, q.series), list = series(pick).sort((a, b) => a.year - b.year || a.mid - b.mid);
  const head = subTitle('Do estimates for the same place agree?', select('series', 'River or lake', options, pick) + unitChoice(q));
  const lo = Math.min(...list.map(f => f.t[0])), hi = Math.max(...list.map(f => f.t[1]));
  const y0 = Math.floor(Math.min(...list.map(f => f.years[0])) / 5) * 5, y1 = Math.ceil(Math.max(...list.map(f => f.years[1])) / 5) * 5;
  const d0 = Math.floor(Math.log10(us ? lo * SHORT_TON : lo)), d1 = Math.ceil(Math.log10(us ? hi * SHORT_TON : hi));
  const W = 1100, H = 360, L = 84, R = 16, T = 14, B = 34;
  const X = yr => L + (yr - y0) / Math.max(1, y1 - y0) * (W - L - R), Y = t => T + (d1 - Math.log10(us ? t * SHORT_TON : t)) / Math.max(1, d1 - d0) * (H - T - B);
  const grid = [];
  for (let d = d0; d <= d1; d++) for (const m of [1, 2, 5]) { const v = m * 10 ** d; if (Math.log10(v) > d1 + 1e-9) continue;
    grid.push(`<line x1="${L}" x2="${W - R}" y1="${Y(v / (us ? SHORT_TON : 1))}" y2="${Y(v / (us ? SHORT_TON : 1))}" class="${m === 1 ? 'major' : ''}"/>${m === 1 || d1 - d0 < 2 ? `<text x="${L - 8}" y="${Y(v / (us ? SHORT_TON : 1)) + 4}" text-anchor="end">${mass(v / (us ? SHORT_TON : 1), us).replace(/ (short tons|t)$/, '')}</text>` : ''}`); }
  for (let yr = y0; yr <= y1; yr += 5) grid.push(`<text x="${X(yr)}" y="${H - 10}" text-anchor="middle">${yr}</text>`);
  const marks = list.map(f => {
    const x = X(f.year), y = Y(f.mid), title = esc(dotTitle(f, us));
    const span = f.years[1] > f.years[0] ? `<line class="span" x1="${X(f.years[0])}" x2="${X(f.years[1])}" y1="${y}" y2="${y}"/>` : '';
    const range = f.t[1] / f.t[0] > 1.02 ? `<line class="span" x1="${x}" x2="${x}" y1="${Y(f.t[0])}" y2="${Y(f.t[1])}"/>` : '';
    const shape = f.act === 'licensed' ? `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" transform="rotate(45 ${x} ${y})"/>` : `<circle cx="${x}" cy="${y}" r="5.5"/>`;
    return `<g class="mk${f.averaged ? ' avg' : ''}${f.act === 'licensed' ? ' lic' : ''}" data-gid="literature:${esc(f.records[0])}" tabindex="0" role="button" aria-label="${title}"><title>${title}</title>${span}${range}${shape}</g>`;
  }).join('');
  const rows = list.map(f => `<tr><th scope="row">${esc(yearsLabel(f))}</th><td>${esc(massRange(f.t, us))}</td><td>${esc(f.text)}<small>${esc(basis(f) || 'as stated')}</small></td><td>${f.records.map(id => { const r = recordOf(ctx, id); return r ? `<button class="link" type="button" data-gid="${esc(r.gid)}">${esc(id)}</button>` : esc(id); }).join(', ')}</td></tr>`).join('');
  const minF = list.reduce((a, b) => b.mid < a.mid ? b : a), maxF = list.reduce((a, b) => b.mid > a.mid ? b : a);
  const overlap = list.filter(f => list.some(g => g !== f && g.years[0] <= f.years[1] && f.years[0] <= g.years[1] && g.mid / f.mid >= 3));
  return head + answer(`${fmt(list.length)} distinct estimates for ${esc(options.find(([k]) => k === pick)[1])} run from <strong>${mass(minF.mid, us)}</strong> a year (${esc(yearsLabel(minF))}) to <strong>${mass(maxF.mid, us)}</strong> (${esc(yearsLabel(maxF))}).${overlap.length ? ` Some cover the same years and still differ more than threefold, so the spread reflects method as well as change.` : ''}`) +
    `<div id="lens-agree"><div class="in-keyline"><span class="in-key"><i class="in-dot-key"></i>Yearly amount</span><span class="in-key"><i class="in-dot-key avg"></i>Period total ÷ years</span><span class="in-key"><i class="in-dot-key lic"></i>Licensed or legal volume</span><span class="in-context">Lines show the years covered and stated ranges</span></div>
      <svg class="in-agree" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimates by year, ${us ? 'short tons' : 'tonnes'} a year on a log scale"><g class="grid">${grid.join('')}</g>${marks}</svg></div>
    ${more('Read every estimate', table(['Years', us ? 'Short tons a year' : 'Tonnes a year', 'As stated', 'Records'], rows, 'Estimates for one place', 'in-norm'))}`;
}

function measuresView(ctx, q) {
  const us = q.units === 'us', all = figures(ctx);
  const modes = [['', 'Depth removed, where the area is given'], ['km', 'Per kilometre of river, where the reach is given'], ['day', 'Per day, as stated']];
  const mode = valid(modes, q.measure);
  const head = subTitle('Other ways to compare', select('measure', 'Measure', modes, mode) + unitChoice(q));
  const link = f => `<button class="link" type="button" data-gid="literature:${esc(f.id)}">${esc(f.id)}</button>`;
  let list, cols, row, line;
  if (mode === 'km') {
    list = distinct(all.filter(f => f.perKm)).sort((a, b) => b.perKm[0] - a.perKm[0]);
    const k = us ? MILE : 1, u = us ? 'mile' : 'km';
    cols = ['Place', 'As stated', `A year per ${u}`, 'Source'];
    row = f => `<tr><th scope="row">${esc(f.place)}<small>${esc(yearsLabel(f))}, ${us ? (f.km / MILE).toFixed(1) + ' miles' : f.km + ' km'}</small></th><td>${esc(f.text)}</td><td>${esc(massRange(f.perKm.map(x => x * k), us))}<small>${esc(basis(f))}</small></td><td>${link(f)}</td></tr>`;
    line = list.length ? `Per ${u} of river, reported yearly extraction runs from <strong>${mass(list.at(-1).perKm[0] * k, us)}</strong> (${esc(list.at(-1).place)}) to <strong>${mass(list[0].perKm[0] * k, us)}</strong> (${esc(list[0].place)}).` : '';
  } else if (mode === 'day') {
    list = distinct(all.filter(f => f.per === 'day' && isExtraction(f))).sort((a, b) => b.mid - a.mid);
    cols = ['Place', 'As stated', us ? 'Short tons a day' : 'Tonnes a day', 'Source'];
    row = f => `<tr><th scope="row">${esc(f.place)}<small>${esc(yearsLabel(f))}</small></th><td>${esc(f.text)}</td><td>${esc(massRange(f.t, us))}<small>${esc([f.kind === 'month' ? 'monthly ÷ 30.4 days' : f.over ? 'total ÷ days' : '', basis(f)].filter(Boolean).join('; '))}</small></td><td>${f.records.map(id => `<button class="link" type="button" data-gid="literature:${esc(id)}">${esc(id)}</button>`).join(', ')}</td></tr>`;
    line = list.length ? `Daily figures run from <strong>${mass(list.at(-1).mid, us)}</strong> (${esc(list.at(-1).place)}) to <strong>${mass(list[0].mid, us)}</strong> (${esc(list[0].place)}) a day. They are not multiplied up to a year, since working days and seasons are rarely stated.` : '';
  } else {
    list = all.filter(f => f.depth).sort((a, b) => b.depth[0] - a.depth[0]);
    cols = ['Place', 'As stated', 'Area', us ? 'Average depth (ft)' : 'Average depth (m)', 'Source'];
    const area = m2 => us ? `${fmt(Math.round(m2 / 4046.856))} acres` : m2 >= 1e6 ? `${(m2 / 1e6).toFixed(1)} km²` : `${(m2 / 1e4).toFixed(1)} ha`;
    row = f => `<tr><th scope="row">${esc(f.place)}</th><td>${esc(f.text)}</td><td>${esc(area(f.area))}</td><td>${esc(depth(f.depth[0], us))}${f.depthAssumed ? `<small>volume from tonnes at ${DENSITY} t/m³</small>` : ''}</td><td>${link(f)}</td></tr>`;
    line = list.length ? `Where a study gives the area mined, the volume equals an average of <strong>${depth(list.at(-1).depth[0], us)}</strong> (${esc(list.at(-1).place)}) to <strong>${depth(list[0].depth[0], us)}</strong> (${esc(list[0].place)}) of bed removed across that area.` : '';
  }
  return head + (list.length ? answer(line) + table(cols, list.map(row).join(''), modes.find(([k]) => k === mode)[1], 'in-norm') : noData('No figure gives this measure.')) +
    `<p class="in-caveat">${mode === 'km' ? 'Per-kilometre rates use the reach length the text states and spread the amount evenly along it, which mining rarely does.' : mode === 'day' ? 'Monthly amounts are divided by the average month (30.4 days); totals over a stated number of days by those days.' : 'Average depth is volume divided by the area the record gives; pits are deeper at their centre. An area of mining can differ from the area mined.'}</p>`;
}

function volumes(ctx,q) {
  const all = ctx.literature;
  const groups = extractionRows(all,ctx.basins);
  const options = [['','All basins and regions'],...groups.slice().sort(byName).map(g=>[g.id,g.name]),['global','Global, marine and other studies']];
  const basin = valid(options, q.basin);
  const pool = all.filter(r=>!basin || r.basins.includes(basin));
  const countries = [['','All countries'], ...unique(pool.flatMap(r=>r.countries)).sort().map(x=>[x,x])];
  const country = valid(countries,q.country);
  const scope = pool.filter(r=>!country || r.countries.includes(country));
  const amounts = scope.filter(r=>r.reported?.amount).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const methods = count(amounts,r=>r.reported.method);
  const chart = groups.filter(g=>g.n>=10).sort((a,b)=>b.rate-a.rate||b.n-a.n);
  const intro = `<div class="in-keyline"><b>Share with an entry for extraction amount</b><span class="in-context">Groups with 10+ records</span></div>`;
  const bars = chart.map(g=>`<button type="button" class="in-amount" data-set="basin" data-value="${g.id===basin?'':g.id}" aria-pressed="${g.id===basin}" title="${esc(g.name)}"><span>${esc(g.short)}</span><span class="in-meter"><i class="m1" style="width:${g.rate}%"></i></span><span>${fmt(g.figures)} / ${fmt(g.n)}</span><b>${percent(g.rate)}</b></button>`).join('');
  const us = q.units === 'us', common = r => { const list = figures(ctx).filter(f => 'literature:' + f.id === r.gid); return list.length ? list.map(f => `${massRange(f.t, us)}${f.per ? ' a ' + f.per : ', no period stated'}`).join('<br>') : 'Not comparable'; };
  const records = amounts.slice(0,q.all==='yes'?amounts.length:6).map(r=>`<tr><th scope="row">${esc(r.countries.join(', ') || 'Several regions')}<small>${esc(r.rivers.slice(0,3).join(', '))}</small></th><td>${esc(r.reported.amount)}</td><td>${common(r)}</td><td>${esc(r.reported.method || 'No entry')}</td><td><button class="link" type="button" data-gid="${esc(r.gid)}">${esc(r.titleEn || r.title)}</button><small>${esc(dateLabel(r))}</small></td></tr>`).join('');
  return subTitle('Where are extraction amounts documented?',select('basin','Basin or region',options,basin)) + `<div id="lens-volumes" class="in-split"><div class="in-plot">${intro}${bars}
    <div class="in-bottom"><span>Select a group to read its figures below</span>${basin?button('basin','','All groups ↺'):''}</div></div>
    <aside class="in-reading"><div class="in-kicker">${country ? esc(country) : 'Literature collection'}</div><h3>${esc(options.find(([id])=>id===basin)[1])}</h3>
      <div class="in-big">${percent(share(amounts.length,scope.length))}</div>
      <p>${fmt(amounts.length)} of ${numberLink({layer:RESEARCH,country,basin},scope.length,'Literature collection')} literature records have an entry for extraction amount.</p>
      ${amounts.length?`<p>${fmt(methods)} include a method note or citation. Several papers may use the same estimate.</p>`:''}
    </aside></div>
    <p class="in-caveat">We count filled entries, including cited estimates and descriptions. An empty field can reflect how a paper was indexed. Adding figures across studies could count the same extraction twice.</p>
    <div class="in-subhead"><h3>Amounts and source notes</h3>${select('country','Filter reported figures by country',countries,country)}</div>
    ${records?table(['Location','Amount as recorded',us?'In short tons':'In tonnes','Method or citation','Source'],records,'Reported figures','in-volumes'):noData('No figure recorded for this selection.')}
    ${amounts.length>6?button('all',q.all==='yes'?'':'yes',q.all==='yes'?'Show fewer sources −':`Show all ${fmt(amounts.length)} sources +`):''}`;
}

function matrix(ctx, key) {
  const groups = WORLD_REGIONS.map(name=>({name,filter:{layer:WATCHED,region:name},rows:getRows(ctx.watch,name)}));
  groups.push({name:'Literature',filter:{layer:RESEARCH},rows:ctx.literature});
  const field = key==='impacts'?'impact':key==='compare'?'theme':'';
  const variables = field ? (key==='impacts'?IMPACT_NAMES:ctx.themes).map(t=>[field,t]) :
    [...ctx.stages.map(t=>['stage',t]), ...ctx.domains.map(t=>['domain',t])];
  const cols = ['Topic', ...groups.map(g=>archive(g.filter,esc(g.name)+`<small>${fmt(g.rows.length)}</small>`))];
  const rows = variables.map(([k,t])=>`<tr><th scope="row">${esc(tagLabel(t))}</th>${groups.map(g=>{
    const n = tally(g.rows,k+'s',t), rate=share(n,g.rows.length);
    return `<td style="--intensity:${(rate||0)/100}">${numberLink({...g.filter,[k]:t},n,`${g.name}, ${t}, out of ${fmt(g.rows.length)}`,percent(rate))}</td>`;
  }).join('')}</tr>`).join('');
  return `<p class="in-caveat">Each column shows the share of its records tagged with a topic. Regional columns use country watches. The literature column covers all regions. Records can have multiple tags.</p>`+table(cols,rows,'Shares by world region','in-matrix');
}

// Countries with many press and official records and almost no research in the literature collection.
function researchLag(ctx, minimum = 30, most = 1) {
  return unique(ctx.watch.flatMap(r => r.countries)).map(name => ({name, a:tally(ctx.watch,'countries',name), b:tally(ctx.literature,'countries',name)}))
    .filter(r => r.a >= minimum && r.b <= most).sort((x,y) => y.a - x.a || byName(x,y));
}

// Six readings of the archive in plain words. Every number is computed from the records on the page,
// and every sentence that depends on a direction is chosen from the data.
function findings(ctx) {
  const cards = [];
  const add = (big, unit, title, text, caution, link, label) => cards.push(`<article class="in-finding">
    <div class="in-big">${big}<small>${unit}</small></div><h3>${title}</h3><p>${text}</p>
    <p class="in-caution"><b>Read with care.</b> ${caution}</p><a href="${esc(link)}">${label} →</a></article>`);
  const to = (tab, q) => href('/insights/' + tab, q);

  // 1. News and research describe different problems.
  const pair = compareThemes(ctx.news, ctx.research, ctx.themes);
  const press = pair.find(r => r.difference < 0), science = pair.find(r => r.difference > 0);
  if (press && science) add(Math.abs(pair[0].difference).toFixed(0), 'percentage points apart', 'The press and the research describe different problems',
    `<strong>${esc(press.name)}</strong> appears in ${pct(press.x)} of news reports and ${pct(press.y)} of studies. <strong>${esc(science.name)}</strong> appears in ${pct(science.y)} of studies and ${pct(science.x)} of news reports.`,
    'Neither source is the whole picture. News follows events and arrests; studies follow what can be measured.', to('sources'), 'Compare the sources');

  // 2. How much is extracted is the least documented part.
  const amounts = count(ctx.literature, r => r.reported?.amount), extent = tally(ctx.watch,'stages','Extent'), mgmt = tally(ctx.watch,'stages','Management');
  if (ctx.literature.length && ctx.watch.length) add(pct(share(extent,ctx.watch.length)), 'of press and official records', 'How much sand is taken is the least documented question',
    `Only ${pct(share(extent,ctx.watch.length))} of press and official records deal with the extent of extraction, against ${pct(share(mgmt,ctx.watch.length))} that deal with management. ${fmt(amounts)} of ${fmt(ctx.literature.length)} studies (${pct(share(amounts,ctx.literature.length))}) record an extraction amount.`,
    'The amounts that exist use different units, periods and methods, so they cannot be added into a total.', to('volumes'), 'See the extraction figures');

  // 3. Ecological harm is the least reported kind of impact.
  const kinds = ctx.domains.map(d => [d, share(tally(ctx.watch,'domains',d),ctx.watch.length), share(tally(ctx.literature,'domains',d),ctx.literature.length)]).sort((a,b) => a[1]-b[1]);
  if (kinds.length > 1 && ctx.watch.length && ctx.literature.length) { const [low, ...rest] = kinds, high = rest.at(-1);
    add(pct(low[1]), 'of press and official records', `${esc(low[0])} harm is the least visible in the press`,
      `${esc(low[0])} impacts appear in ${pct(low[1])} of press and official records, against ${pct(high[1])} for ${esc(high[0].toLowerCase())} impacts. In the research literature, ${esc(low[0].toLowerCase())} impacts appear in ${pct(low[2])} of studies.`,
      'A low share shows what gets reported, not how much harm occurs. Tags come from keywords in titles and topics.', to('reported',{lens:'framework'}), 'See the stages and impacts'); }

  // 4. Most places are reported once.
  const last = ctx.last, first = last - 9, places = histories(ctx.news.filter(r => year(r) >= first && year(r) <= last), first, last);
  if (places.length) { const once = count(places, p => p.years.size === 1), many = count(places, p => p.years.size >= 5);
    add(pct(share(once,places.length)), 'of mapped places', 'Most places make the news once, and a few never leave it',
      `Of ${fmt(places.length)} mapped places in news reports from ${first} to ${last}, ${fmt(once)} appear in a single year. ${fmt(many)} ${many === 1 ? 'place appears' : 'places appear'} in five or more years.`,
      'A place that drops out of the news has not necessarily stopped being mined. It may only have stopped being covered.', to('places'), 'See the place histories'); }

  // 5. The theme whose apparent trend depends most on which countries are covered.
  const mixes = ctx.themes.map(t => { const m = countryMix(ctx.news, t, ctx.last); return m.rows.length ? {t, m, seen:m.rates[1]-m.rates[0], held:m.fixed-m.rates[0]} : null; })
    .filter(Boolean).sort((a,b) => Math.abs(b.seen-b.held) - Math.abs(a.seen-a.held));
  if (mixes.length) { const {t, m, seen, held} = mixes[0];
    add(delta(seen) + ' → ' + delta(held), 'points, before and after the check', 'Some trends come from coverage, not from the rivers',
      `The share of news reports on <strong>${esc(t.toLowerCase())}</strong> moved by ${delta(seen)} percentage points between ${m.start}–${m.mid-1} and ${m.mid}–${m.last}. When each country keeps its earlier share of the coverage, the change is ${delta(held)}.`,
      'The archive grew country by country, so any change over time should be checked against the mix of countries before it is read as a change in mining.', to('time',{theme:t}), 'Test a theme yourself'); }

  // 6. Where research lags behind the press record.
  const lag = researchLag(ctx);
  if (lag.length) add(fmt(lag.length), lag.length === 1 ? 'country' : 'countries', 'In many countries the press record has no research beside it',
    `${fmt(lag.length)} ${lag.length === 1 ? 'country has' : 'countries have'} at least 30 press or official records and no more than one study in the literature collection. The largest are ${lag.slice(0,3).map(r => `${esc(r.name)} (${fmt(r.a)} records, ${r.b} ${r.b === 1 ? 'study' : 'studies'})`).join(', ')}.`,
    'The literature collection is built from one published review and later additions, so a missing study can be a gap in the collection as well as in the science.', to('gaps'), 'See the countries');

  const countries = unique(ctx.records.flatMap(r => r.countries)).length;
  const glance = [[fmt(countries),'countries',href('/archive')],[fmt(ctx.news.length),'news reports',href('/archive',NEWS)],[fmt(ctx.official.length),'official records',href('/archive',sources.official.filter)],[fmt(ctx.literature.length),'studies',href('/archive',{layer:RESEARCH})]]
    .map(([n,label,link]) => `<a href="${esc(link)}"><b>${n}</b><span>${label}</span></a>`).join('');
  return `<nav class="in-glance" aria-label="The archive at a glance">${glance}</nav>` + subTitle('What the archive shows, and how far to trust it') + `<p class="in-caveat">Six readings of ${fmt(ctx.records.length)} records. The numbers are recalculated whenever records are added. The archive counts what sources report, so each finding comes with its main limit.</p>
    <div class="in-findings">${cards.join('')}</div>`;
}

// One table of shares by world region, read three ways. The answer above it is computed from the table.
const LENSES = [['framework','Stages of the mining system (Park et al.)'],['impacts','Kinds of damage reported'],['compare','Themes']];
function regionView(ctx,q) {
  const key = valid(LENSES,q.lens);
  const field = key==='impacts'?'impact':key==='compare'?'theme':'';
  const vars = field ? (key==='impacts'?IMPACT_NAMES:ctx.themes).map(t=>[field,t]) : [...ctx.stages.map(t=>['stage',t]), ...ctx.domains.map(t=>['domain',t])];
  const rate = (rows,[k,t]) => share(tally(rows,k+'s',t),rows.length) || 0;
  const rows = vars.map(v => ({v, w:rate(ctx.watch,v), l:rate(ctx.literature,v)}));
  const name = r => `<strong>${esc(tagLabel(r.v[1]).toLowerCase())}</strong>`;
  const top = rows.slice().sort((a,b)=>b.w-a.w)[0], lean = rows.slice().sort((a,b)=>(b.l-b.w)-(a.l-a.w))[0];
  let peak = null;
  for (const region of WORLD_REGIONS) { const list = getRows(ctx.watch,region); if (list.length < 200) continue;
    for (const r of rows) { const x = rate(list,r.v); if (!peak || x - r.w > peak.x - peak.r.w) peak = {region, r, x}; } }
  const text = `In press and official records, ${name(top)} is the most common (${pct(top.w)}).` +
    (lean && lean.l - lean.w > 5 && lean !== top ? ` The research literature leans most toward ${name(lean)} (${pct(lean.l)} of studies, against ${pct(lean.w)} of watch records).` : '') +
    (peak && peak.x - peak.r.w > 5 ? ` ${esc(peak.region)} stands out on ${name(peak.r)} (${pct(peak.x)}).` : '');
  const notes = {
    framework:'The first four rows are stages of the mining system and the last three are kinds of impact, as defined in the review. Watch tags use keyword rules. Literature tags mix the review’s own coding, machine-assisted coding and keyword rules.',
    impacts:'Keyword matches in topics and titles. They can include risk, prevention and mitigation as well as damage, and they show what sources report, not how often damage occurs.',
    compare:'Themes are derived by rule from topics and English titles, so a record can carry several.'};
  return `<p class="in-lede">The archive is read through two published frameworks: the drivers, extent, impacts and management sequence of the 2026 <a href="https://doi.org/10.1029/2024RG000868"><cite>Reviews of Geophysics</cite> review of river sand and gravel mining</a> by Park et al., and the six fronts for action of UNEP’s ${UNEP_REPORT.year} report <a href="${esc(UNEP_REPORT.url)}"><cite>${esc(UNEP_REPORT.title)}</cite></a>, which estimates that “around 50 billion tonnes of sand are extracted every year” (p. 2). Select any figure to open the records behind it.</p>` +
    subTitle('What does each region’s evidence talk about?', select('lens','Read the table by',LENSES,key)) +
    `<div id="lens-regions">${answer(text)}${matrix(ctx,key)}<p class="in-caveat">${notes[key]}</p></div>`;
}

// UNEP's six fronts, each with the report's opening line for it and the records that bear on it.
function unepView(ctx) {
  const cards = UNEP.map(u => {
    const w = tally(ctx.watch,'unep',u.n), l = tally(ctx.literature,'unep',u.n);
    return `<article class="in-card"><span class="in-num" aria-hidden="true">${u.n}</span><h3>${esc(u.label)}</h3><q>${esc(u.quote)}</q>
      <p>${numberLink({layer:WATCHED,unep:u.n},w,u.label+' · watch records',fmt(w)+' watch records')} · ${numberLink({layer:RESEARCH,unep:u.n},l,u.label+' · studies',fmt(l)+' studies')}</p></article>`;
  }).join('');
  const by = UNEP.map(u => ({u, w:tally(ctx.watch,'unep',u.n), l:tally(ctx.literature,'unep',u.n)}));
  const most = by.slice().sort((a,b)=>b.w-a.w)[0], least = by.slice().sort((a,b)=>a.w-b.w)[0], thin = by.slice().sort((a,b)=>a.l-b.l)[0];
  const front = x => `front ${x.u.n}, <strong>${esc(x.u.label.toLowerCase())}</strong>`;
  return subTitle(`Which of UNEP’s six fronts for action does the evidence bear on?`) + `<div id="lens-unep">
    ${answer(`Records bear most often on ${front(most)} (${fmt(most.w)} watch records), and least on ${front(least)} (${fmt(least.w)}). Research is thinnest on ${front(thin)}, with ${fmt(thin.l)} studies.`)}
    <p class="in-caveat">The ${UNEP_REPORT.year} report finds “two fundamental fault lines in global sand governance”, strategic recognition and biodiversity mainstreaming, which “give rise to five persistent gaps”; “Closing them requires coordinated action across six fronts” (pp. XIII–XIV). Each card quotes the report’s opening line for that front and counts the records whose topics or titles bear on it. This is a keyword index of relevant evidence. It does not assess whether any country acts on a front.</p>
    <div class="in-cards">${cards}</div></div>`;
}

// How far reported enforcement goes. Of the watch records that use illegal or unregulated wording, the share that
// report each step, from seizure to sentence, set beside what the laws on the Policies page allow. Seizure, arrest,
// case and fine are indexed by rule; convictions and sentences come from a list read by hand (lenses/enforcement.json).
const STEP_NOTES = {'Seizure': 'Equipment, vehicles or sand taken', 'Arrest': 'Arrest, detention or custody', 'Case or charge': 'Case filed, charge or prosecution', 'Fine': 'Fine or penalty imposed', 'Conviction or sentence': 'A court convicts or jails someone'};
function enforcementView(ctx, q) {
  const info = ctx.enforcement, title = 'How far does enforcement go?';
  const base = ctx.watch.filter(r => r.illicit);
  if (!info?.steps?.length || !base.length) return subTitle(title) + noData('No enforcement steps are indexed.');
  const steps = info.steps, last = steps.at(-1), lower = s => s.toLowerCase();
  const groups = new Map();
  for (const r of base) for (const c of r.countries) { if (!groups.has(c)) groups.set(c, []); groups.get(c).push(r); }
  const stepCount = rows => ({n: rows.length, k: Object.fromEntries(steps.map(s => [s, count(rows, r => r.steps.includes(s))])), none: count(rows, r => !r.steps.length)});
  const countries = [...groups].filter(([, rows]) => rows.length >= 100).map(([name, rows]) => ({name, ...stepCount(rows), prison: info.prison.includes(name)}))
    .sort((a, b) => b.n - a.n || byName(a, b));
  const place = countries.find(c => c.name === q.where);
  const all = stepCount(base), t = place || all;
  const filter = {layer: WATCHED, illegal: 'yes', ...(place ? {country: place.name} : {})};
  const rate = (x, s) => share(x.k[s], x.n);
  const ranked = steps.slice().sort((a, b) => t.k[b] - t.k[a]), most = ranked[0], least = ranked.at(-1);
  const where = place ? ` from ${esc(place.name)}` : '';
  let said = `Of ${fmt(t.n)} press and official records${where} on illegal or unregulated mining, <strong>${esc(lower(most))}</strong> is the step reported most (${pct(rate(t, most))}) and <strong>${esc(lower(least))}</strong> the least (${pct(rate(t, least))}). ${pct(share(t.none, t.n))} report none of the five steps.`;
  const lead = countries[0], peak = countries.slice().sort((a, b) => rate(b, last) - rate(a, last))[0];
  if (!place && lead) said += ` ${esc(lead.name)} has the most such records (${fmt(lead.n)}): ${pct(rate(lead, steps[0]))} report a ${esc(lower(steps[0]))} and ${percent(rate(lead, last))} a ${esc(lower(last))}.${peak && peak !== lead ? ` The share is highest in ${esc(peak.name)} (${pct(rate(peak, last))}).` : ''}`;
  const top = Math.max(...steps.map(s => rate(t, s)), 1), scale = Math.ceil(top / 10) * 10;
  const ladder = steps.map((s, i) => `<li${s === last ? ' class="in-hand"' : ''}><span class="in-step"><b>${i + 1}</b>${esc(s)}<small>${esc(STEP_NOTES[s] || '')}</small></span>
    <span class="in-meter"><i class="${s === last ? 'm0' : 'm1'}" style="width:${(rate(t, s) / scale * 100).toFixed(1)}%"></i></span>
    <strong>${percent(rate(t, s))}</strong>${numberLink({...filter, step: s}, t.k[s], `${s}${place ? ', ' + place.name : ''}`, fmt(t.k[s]) + ' ↗')}</li>`).join('');
  // What the law allows: prison in the laws read for the Policies page, against sentences reported.
  const withLaw = countries.filter(c => c.prison), rare = withLaw.filter(c => rate(c, last) < 1);
  const lawLink = `<a href="${esc(href('/policies/insights'))}">See what the laws provide →</a>`;
  const reading = place
    ? `<div class="in-kicker">${esc(place.name)}</div><div class="in-big">${percent(rate(place, last))}<small>of records report a ${esc(lower(last))}</small></div>
      <p>${place.prison ? `The laws read for ${esc(place.name)} provide prison for illegal extraction.` : `Prison is not among the provisions found in the laws read for ${esc(place.name)}; it may sit in a law outside the library.`} Across all countries the share is ${percent(rate(all, last))}.</p><p>${button('where', '', 'Show all countries')}</p>`
    : `<div class="in-kicker">Against the law</div><div class="in-big">${fmt(info.prison.length)}<small>of ${fmt(info.lawsRead)} countries’ laws provide prison</small></div>
      <p>${withLaw.length ? `${fmt(withLaw.length)} of the ${fmt(countries.length)} countries in the table below are among them. In ${fmt(rare.length)} of those ${fmt(withLaw.length)}, fewer than 1 record in 100 reports a ${esc(lower(last))}${rare.length ? ': ' + esc(rare.slice(0, 5).map(c => c.name).join(', ')) + (rare.length > 5 ? ' and others' : '') : ''}.` : ''}</p><p>${lawLink}</p>`;
  // Before and after the midpoint of the last ten full years, to show whether the top step moves with time.
  const mid = ctx.last - 5, rowsOf = place ? groups.get(place.name) : base;
  const early = stepCount(rowsOf.filter(r => year(r) && year(r) <= mid)), late = stepCount(rowsOf.filter(r => year(r) > mid));
  const steady = early.n >= 50 && late.n >= 50 ? ` Dated up to ${mid}, ${percent(rate(early, last))} of such records report a ${esc(lower(last))}; dated since, ${percent(rate(late, last))}.` : '';
  const heat = x => Math.min(1, (x || 0) / 40);
  const cols = ['Country', 'Records', ...steps.map(s => esc(s)), 'Prison in the laws read'];
  const body = countries.map(c => `<tr${place === c ? ' class="in-on"' : ''}><th scope="row">${button('where', place === c ? '' : c.name, esc(c.name), 'in-pick')}</th><td class="in-plain">${fmt(c.n)}</td>${steps.map(s =>
    `<td style="--intensity:${heat(rate(c, s)).toFixed(3)}">${numberLink({layer: WATCHED, illegal: 'yes', country: c.name, step: s}, c.k[s], `${c.name}, ${s}, out of ${fmt(c.n)}`, percent(rate(c, s)))}</td>`).join('')}<td class="in-plain">${c.prison ? 'Yes' : '<span title="Not among the provisions found in the laws read; it may sit in a law outside the library">not in the laws read</span>'}</td></tr>`).join('');
  return subTitle(title) + `<div id="lens-steps">${answer(said)}
    <p class="in-caveat">Press and official records that use illegal, unregulated or similar words. A record counts for every step it reports, so the rows do not add up.</p>
    <div class="in-split"><div class="in-plot"><ol class="in-ladder" aria-label="Share of records reporting each enforcement step">${ladder}</ol>
      <div class="in-bottom"><span>${fmt(t.none)} of ${fmt(t.n)} records report none of these steps.${steady}</span></div></div>
      <aside class="in-reading">${reading}</aside></div>
    ${countries.length ? `<div class="in-subhead"><h3>Country by country</h3><p>Countries with at least 100 such records. Select a country to read its ladder.</p></div>` + table(cols, body, 'Enforcement steps by country', 'in-matrix in-steps') : ''}
    ${more('How the steps are read, and what they cannot show', `<p>Seizure, arrest, case and fine are matched by rule in each record’s English title and summary, sentence by sentence. Wording that is negated (no arrests), possible (could be fined, up to five years) or only asked for (demanded the seizure) is skipped. A hand check of 180 matches found about one in ten wrong.</p>
      <p>Convictions and sentences were read one by one${info.reviewed ? ` (list reviewed ${esc(dateLabel({date: info.reviewed}))})` : ''}. ${esc(info.about || '')}</p>
      <p>A raid is reported the day it happens. A verdict comes years later and draws less coverage, and a summary may leave out a step its source reports. The figure shows what the record holds, not court statistics. “Prison in the law” marks countries whose laws in the Policies library provide prison for illegal extraction; elsewhere it may sit in a law outside the library.</p>`)}</div>`;
}

function impactsView(ctx) {
  return subTitle('What is extraction reported to damage?') + `<div id="lens-impacts">${matrix(ctx,'impacts')}<p class="in-caveat">These are keyword matches in topics and titles. They can include risk, prevention and mitigation as well as damage, and they show what sources report, not how often damage occurs.</p></div>`;
}

function regionThemes(ctx) {
  return subTitle('How do themes vary by region?') + `<div id="lens-compare">${matrix(ctx,'compare')}</div>`;
}

// Share of each year's watch records carrying a theme. Shares, not counts, so that years with more
// collected records do not look busier for that reason alone.
function themeYears(ctx) {
  const themes = ['Illegal extraction','Enforcement & penalties','Livelihoods & community conflict','Violence & intimidation'];
  const byYear = new Map();
  for (const r of ctx.watch) { const y = year(r); if (y >= 2010) { if (!byYear.has(y)) byYear.set(y,[]); byYear.get(y).push(r); } }
  const ys = [...byYear.keys()].filter(y => byYear.get(y).length >= 25).sort();
  const head = subTitle('Illegal mining, enforcement and conflict, year by year');
  if (!ys.length) return head + noData('No year has enough dated watch records.');
  const charts = themes.map((t,i) => {
    const pts = ys.map(y => { const list = byYear.get(y), n = stats(list,t); return {y, n, total:list.length, p:share(n,list.length)}; });
    const top = Math.max(5, ...pts.map(d => d.p));
    const all = count(ctx.watch, r => year(r) && has(r,'themes',t));
    return `<figure class="in-trend"><figcaption>${archive({theme:t,layer:WATCHED},esc(t))}<span>${fmt(all)} watch records</span></figcaption>
      <div class="in-bars" role="group" aria-label="${esc(t)}: share of each year’s watch records">${pts.map(d =>
        archive({theme:t,layer:WATCHED,from:d.y,to:d.y},`<i class="m${i}" style="height:${(d.p/top*100).toFixed(1)}%"></i>`,`${d.y}: ${fmt(d.n)} of ${fmt(d.total)} watch records (${percent(d.p)})`)).join('')}</div>
      <div class="in-bar-axis"><span>${ys[0]}</span><span>peak ${top.toFixed(0)}%</span><span>${ys.at(-1)}</span></div></figure>`;
  }).join('');
  const full = ys.filter(y => y <= ctx.last), early = full.slice(0,5), late = full.slice(-5);
  let change = null;
  if (full.length >= 10) for (const t of themes) {
    const p = list => share(list.reduce((n,y)=>n+stats(byYear.get(y),t),0), list.reduce((n,y)=>n+byYear.get(y).length,0));
    const c = {t, a:p(early), b:p(late)};
    if (!change || Math.abs(c.b-c.a) > Math.abs(change.b-change.a)) change = c;
  }
  const said = change ? answer(Math.abs(change.b-change.a) < 2 ? `The four themes hold roughly steady: none moves by more than two percentage points between ${early[0]}–${early.at(-1)} and ${late[0]}–${late.at(-1)}.` :
    `The largest shift is in <strong>${esc(change.t.toLowerCase())}</strong>: ${pct(change.a)} of watch records in ${early[0]}–${early.at(-1)}, ${pct(change.b)} in ${late[0]}–${late.at(-1)}. The other three themes move less.`) : '';
  return head + `<div id="lens-enforcement">${said}<p class="in-caveat">Share of each year’s watch records that carry each theme, from ${ys[0]} (years with at least 25 dated records). Each chart is scaled to that theme’s peak year. Select a bar for that year’s records. The figure below tests whether such a change holds once the mix of countries is held constant.</p>
    <div class="in-trends">${charts}</div></div>`;
}

// Rivers named in the most watch records. Seas, coasts and lakes are left out.
function riversView(ctx) {
  const rivers = new Map();
  for (const r of ctx.watch) for (const v of unique(r.rivers)) {
    if (!v || NOT_RIVER.test(v)) continue;
    if (!rivers.has(v)) rivers.set(v,[]);
    rivers.get(v).push(r);
  }
  const list = [...rivers].sort((a,b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0,20);
  const max = list[0]?.[1].length || 1;
  const rows = list.map(([name,records]) => {
    const topics = ctx.themes.map(t => [t,stats(records,t)]).sort((a,b) => b[1]-a[1]).slice(0,2).map(([t]) => tagLabel(t)).join(' · ');
    const ys = records.map(year).filter(Boolean).sort();
    const span = ys.length ? (ys[0] === ys.at(-1) ? ys[0] : `${ys[0]}–${ys.at(-1)}`) : '';
    return `<li><a href="${esc(href('/archive',{river:name,layer:WATCHED}))}"><span class="in-river">${esc(name)}<small>${esc(unique(records.flatMap(r => r.countries)).slice(0,3).join(', '))}</small></span>
      <span class="in-meter"><i class="m1" style="width:${(Math.sqrt(records.length/max)*100).toFixed(1)}%"></i></span><b>${fmt(records.length)}</b>
      <span class="in-river-meta">${esc(topics)}${span ? ' · ' + span : ''}</span></a></li>`;
  }).join('');
  const home = new Map();
  for (const [, records] of list) { const c = records.flatMap(r=>r.countries).reduce((m,x)=>m.set(x,(m.get(x)||0)+1),new Map());
    const first = [...c].sort((a,b)=>b[1]-a[1])[0]?.[0]; if (first) home.set(first,(home.get(first)||0)+1); }
  const [lead, k] = [...home].sort((a,b)=>b[1]-a[1])[0] || [];
  const said = list.length ? answer(`The <strong>${esc(list[0][0])}</strong> is named in ${fmt(list[0][1].length)} watch records${list[1] ? `, ${(list[0][1].length/list[1][1].length).toFixed(1)} times the next river` : ''}.${k > 1 ? ` ${k} of the ${list.length} rivers are mainly reported from ${esc(lead)}.` : ''}`) : '';
  return subTitle('Which rivers are named most often?') + `<div id="lens-rivers">${said}<p class="in-caveat">The 20 rivers named in the most watch records, with the countries, the two leading themes and the years covered. Counts follow where records are collected and how much the press reports, so they are not a ranking of extraction. Bars use a square-root scale so that smaller rivers stay visible.</p>
    <ol class="in-hot">${rows}</ol></div>`;
}

function coverageView(ctx,q) {
  const choices = [['','All countries'],['watch','Watch records only'],['literature','Literature only'],['both','Both collections']];
  const mode = valid(choices,q.coverage);
  const rows = unique(ctx.records.flatMap(r => r.countries)).map(name => {
    const a = tally(ctx.watch,'countries',name), b = tally(ctx.literature,'countries',name);
    return {name,a,b,kind:a&&b?'both':a?'watch':'literature'};
  }).sort((x,y) => y.a+y.b-x.a-x.b || byName(x,y));
  const sub = rows.filter(r => !mode || mode === r.kind);
  const chips = researchLag(ctx).slice(0,18).map(r => archive({country:r.name,layer:WATCHED},`${esc(r.name)} <b>${fmt(r.a)}</b>`,`${r.name}: ${fmt(r.a)} watch records, ${r.b} ${r.b === 1 ? 'study' : 'studies'}`)).join('');
  const full = `<div class="in-subhead"><p>Every country named in the archive, with its records of each kind.</p>${select('coverage','Country coverage',choices,mode)}</div>` +
    (sub.length ? table(['Country','Watch records','Literature'],sub.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${numberLink({country:r.name,layer:WATCHED},r.a,r.name)}</td><td>${numberLink({country:r.name,layer:RESEARCH},r.b,r.name)}</td></tr>`).join(''),'Coverage by country') : noData('No countries in this group.'));
  return subTitle('Where does research lag behind the press record?') + `<div id="lens-gaps">
    <p class="in-caveat">${fmt(count(rows,r => r.kind==='both'))} countries have both press or official records and research studies, and ${fmt(count(rows,r => r.kind==='watch'))} have press or official records only.${count(rows,r => r.kind==='literature') ? ` ${fmt(count(rows,r => r.kind==='literature'))} appear only in the literature.` : ''} ${chips ? 'The countries below have at least 30 watch records and no more than one study in the literature collection, with their number of watch records.' : ''}</p>
    ${chips ? `<div class="in-chips">${chips}</div>` : ''}
    ${more('See every country in both collections',full,!!q.coverage)}</div>`;
}

// Every outlet, agency and journal the records come from (owner, 21 December 2026). An outlet's countries are the
// countries its records name, not where it is based, which the records do not state.
const OUTLET_TYPES = [['', 'All types'], ['News', 'News'], ['Official', 'Official'], ['Research', 'Research'], ['other', 'Other']];
const MAIN_TYPES = ['News', 'Official', 'Research'];
function outletsView(ctx, q) {
  const type = valid(OUTLET_TYPES, q.otype), region = valid(regionOptions, q.oregion);
  const ofType = r => !type || (type === 'other' ? !MAIN_TYPES.includes(r.category) : r.category === type);
  const pool = ctx.records.filter(r => r.outlet && ofType(r) && (!region || (r.regions || []).includes(region)));
  const countryList = [['', 'All countries'], ...[...tallyBy(pool, r => r.countries)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c, n]) => [c, `${c} (${fmt(n)})`])];
  const country = valid(countryList, q.ocountry);
  const term = String(q.oq || '').trim().toLowerCase();
  const rows = new Map();
  for (const r of pool) {
    if (country && !r.countries.includes(country)) continue;
    let o = rows.get(r.outlet);
    if (!o) rows.set(r.outlet, o = {name: r.outlet, n: 0, types: new Map(), countries: new Map(), languages: new Map(), first: 9999, last: 0});
    o.n++;
    o.types.set(r.category, (o.types.get(r.category) || 0) + 1);
    for (const c of r.countries) o.countries.set(c, (o.countries.get(c) || 0) + 1);
    if (r.language) o.languages.set(r.language, (o.languages.get(r.language) || 0) + 1);
    const y = year(r); if (y) { o.first = Math.min(o.first, y); o.last = Math.max(o.last, y); }
  }
  const all = [...rows.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  const shown = term ? all.filter(o => o.name.toLowerCase().includes(term)) : all;
  const total = all.reduce((t, o) => t + o.n, 0), single = count(all, o => o.n === 1), top10 = all.slice(0, 10).reduce((t, o) => t + o.n, 0);
  const controls = select('otype', 'Source type', OUTLET_TYPES, type) + select('oregion', 'World region', regionOptions, region) + select('ocountry', 'Country', countryList, country) +
    `<label class="in-choice in-find"><span class="sr">Find a source</span><input type="search" data-param="oq" value="${esc(q.oq || '')}" placeholder="Find a source" aria-label="Find a source"></label>`;
  const head = subTitle('Which outlets, agencies and journals do the records come from?', controls);
  if (!all.length) return head + noData('No records match. Try another type or region.');
  const lead = all[0];
  const said = answer(`${fmt(total)} records come from <strong>${fmt(all.length)}</strong> ${all.length === 1 ? 'source' : 'different sources'}. ${all.length > 1 ? `The largest, ${esc(lead.name)}, supplied ${fmt(lead.n)} (${pct(share(lead.n, total))}); ` : ''}${all.length > 10 ? `the ten largest together supplied ${pct(share(top10, total))}, and ${fmt(single)} sources supplied a single record.` : ''}`);
  const limit = Math.max(25, Math.min(Number(q.on) || 25, shown.length));
  const ranked = (m, k) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k);
  const filters = name => ({source: name, country, region, ...(type && type !== 'other' ? {category: type} : {})});
  const row = o => {
    const cs = ranked(o.countries, 3), more = o.countries.size - cs.length;
    const kind = ranked(o.types, 1)[0][0];
    return `<tr><th scope="row">${esc(o.name)}</th><td class="in-count">${numberLink(filters(o.name), o.n, o.name)}</td><td>${esc(kind)}</td>
      <td>${cs.map(([c, n]) => `${esc(c)} <span class="in-dim">${fmt(n)}</span>`).join(', ')}${more > 0 ? ` <span class="in-dim">+${more} more</span>` : ''}</td>
      <td>${esc(ranked(o.languages, 2).map(([l]) => l).join(', '))}</td>
      <td>${o.last ? (o.first === o.last ? o.first : `${o.first}–${o.last}`) : '—'}</td></tr>`;
  };
  const list = shown.length ? table(['Source', 'Records', 'Type', 'Countries its records name', 'Language', 'Years'], shown.slice(0, limit).map(row).join(''), 'Sources of the records', 'in-outlets') : noData(`No source name contains “${esc(q.oq)}”.`);
  const step = shown.length > limit ? button('on', String(limit + 100), `Show ${fmt(Math.min(100, shown.length - limit))} more of ${fmt(shown.length)} +`) : '';
  return head + `<div id="lens-outlets">${said}${list}${step}
    <p class="in-caveat">Countries are those the records name, not where a source is based. A source's name is read from each record without the notes sometimes added to it (a news agency, a web address), so its editions and syndicated reports count together. Select a count to open those records in the archive.</p></div>`;
}

const SECTIONS = {
  findings: [findings],
  reported: [regionView, enforcementView, benefitsView, unepView],
  sources: [outletsView, comparison, coverageView],
  time: [themeYears, trends],
  places: [placeHistory, riversView],
  volumes: [scaleView, agreeView, measuresView, volumes],
  demand: [overTime, recordsVsDemand]
};

export function insightsPage(view,state,stages,domains,downloadMix) {
  const {anchor,params} = route();
  const moved = MOVED[anchor];
  const tab = moved ? moved[0] : valid(tabs,anchor);
  const i = tabs.findIndex(([key])=>key===tab), next = tabs[i+1];
  let q = moved ? {...(moved[2] || {})} : {...params};
  delete q.record;
  const {records,archive: data,benefits,registry} = state;
  const ctx = {records, benefits, stages, domains, basins: registry.basins, figureInfo: data.figures, demand: data.demand, enforcement: data.enforcement, last: Number(data.updated.slice(0,4))-1,
    watch: records.filter(r=>r.layer===WATCHED), literature:records.filter(r=>r.layer===RESEARCH),
    themes:unique(records.flatMap(facets)).sort()};
  for(const [key,s] of Object.entries(sources)) ctx[key] = filterRecords(records,s.filter);
  const draw = (c,query) => SECTIONS[tab].map(f => `<section class="in-figure">${f(c,query)}</section>`).join('');
  const tabLink = key=>href('/insights/'+key);
  const nav = tabs.map(([key,label,path])=>`<a href="${tabLink(key)}"${tab===key?' aria-current="page"':''}>${symbol(path)}${label}</a>`).join('');
  view.innerHTML = `<section class="insights wrap">
    <header class="page-head"><div><p class="eyebrow">Insights</p><h1>What the evidence shows</h1></div>
      <div class="in-stamp">${archive({},fmt(records.length)+' records ↗')}<span>Updated ${dateLabel({date:data.updated})}</span></div>
    </header>
    <nav class="in-nav" aria-label="Insights sections">${nav}</nav>
    <div class="in-mobile-nav">${select('section','Insights section',tabs.map(([v,label],j)=>[v,`0${j+1}   ${label}`]),tab)}</div>
    <section aria-label="${tabs[i][1]}" class="in-sheet"></section>
    <footer class="in-foot"><p>Counts refer to archive records. Several sources can cover the same event.</p>${next?`<a href="${tabLink(next[0])}">Next · ${next[1]} →</a>`:`<a href="${tabLink(tabs[0][0])}">${tabs[0][1]} →</a>`}</footer>
  </section>`;
  const root=view.querySelector('.insights'), sheet=root.querySelector('.in-sheet');
  const redraw=()=>{sheet.innerHTML=draw(ctx,q);};
  redraw();
  // The page scrolls to the top after drawing, so move to the figure once that is done.
  if (moved?.[1]) setTimeout(() => document.getElementById(moved[1])?.closest('.in-figure').scrollIntoView());
  function update(key, value, previous) {
    if(key==='section'){ location.hash=tabLink(value); return; }
    if(key==='download'){
      const theme = valid(ctx.themes.map(t=>[t,t]),q.theme||'Enforcement & penalties');
      const d = countryMix(ctx.news,theme,ctx.last,q.span==='3'?3:5);
      const data=d.rows.flatMap(r=>r.samples.flatMap((g,i)=>g.map(x=>[r.name,x.gid,year(x),x.themes.includes(theme)?1:0,r.weight[i],x.url])));
      downloadMix([['Country','Record ID','Year',theme,'Period country weight','Source URL'],...data]);return;
    }
    if(key==='pair'||key==='region'){delete q.topic;delete q.all;}
    if(key==='all' && !value && ![...sheet.querySelectorAll('[data-set="topic"]')].slice(0,6).some(el=>el.dataset.value===q.topic))delete q.topic;
    if(key==='basin'){delete q.country;delete q.all;}
    if(key==='country')delete q.all;
    if(key==='otype'||key==='oregion'){delete q.ocountry;delete q.on;}
    if(key==='ocountry'||key==='oq')delete q.on;
    if(key==='units'||key==='measure'||key==='series')delete q.all;
    if(value) q[key]=value; else delete q[key];
    const control = previous.tagName==='SELECT'? '[data-param="'+key+'"]' : '[data-set="'+key+'"]';
    const offset = previous.getBoundingClientRect().top;
    const oldY=window.scrollY;
    history.replaceState(null,'',href('/insights/'+tab,q));
    redraw();
    const options=[...sheet.querySelectorAll(control)];
    const active=options.find(el=>el.getAttribute('aria-pressed')==='true')||options.find(el=>el.dataset.value===value)||options[0];
    if(active){
      active.focus({preventScroll:true});
      if(key==='all' && !value && oldY>200)window.scrollBy(0,active.getBoundingClientRect().top-offset);
    }
  }
  root.addEventListener('change',e=>{if(e.target.dataset.param)update(e.target.dataset.param,e.target.value,e.target);});
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-set]');
    if(el)update(el.dataset.set,el.dataset.value,el);
  });
}
