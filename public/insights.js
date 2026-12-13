import {esc, fmt, href, route, WATCHED, RESEARCH} from './util.js';
import {WORLD_REGIONS, IMPACT_NAMES, UNEP, UNEP_REPORT, filterRecords, dateLabel} from './core.js';
import {share, unique, tally, count, year, byName, compareThemes, countryMix, histories, benefitRows, extractionRows} from './analysis.js';

const tabs = [
  ['sources', 'Source comparison', 'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-5 2v4'],
  ['trends', 'Trends', 'M3 18l6-7 4 3 8-10m-6 0h6v6'],
  ['places', 'Place histories', 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'],
  ['benefits', 'Reported benefits', 'M12 20V8M12 16C5 16 3 13 3 7c7 0 9 3 9 9Zm0-4c0-7 3-9 9-9 0 7-3 9-9 9Z'],
  ['volumes', 'Extraction figures', 'M3 20h18M5 16V9h3v7M11 16V4h3v12m3 0v-5h3v5'],
  ['tables', 'Reference tables', 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11']
];
const tables = [['impacts','Impact topics'],['framework','Drivers to management'],['compare','Themes by region'],['unep','UNEP action areas'],['rivers','Named rivers'],['timeline','Publication years'],['gaps','Country coverage']];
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
  const theme = valid(topics, q.theme || 'Construction & infrastructure demand');
  const span = valid(durations,q.span);
  const mix = countryMix(ctx.news, theme, ctx.last, +span);
  const {start, mid, last, totals, tagged, rates, fixed, rows, minimum} = mix;
  const head = subTitle('How much does the country mix matter?',select('theme','News theme',topics,theme)+select('span','Period length',durations,span));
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
  return head + `<div class="in-split" id="lens-enforcement"><div class="in-plot">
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
  const title = subTitle('Who reports benefits from extraction?');
  if (!rows.length) return title + noData('No reviewed benefit records.');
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
  const chart = groups.filter(g=>g.n>=10);
  const intro = `<div class="in-keyline"><b>Share with an entry for extraction amount</b><span class="in-context">Groups with 10+ records</span></div>`;
  const bars = chart.map(g=>`<button type="button" class="in-amount" data-set="basin" data-value="${g.id===basin?'':g.id}" aria-pressed="${g.id===basin}" title="${esc(g.name)}"><span>${esc(g.short)}</span><span class="in-meter"><i class="m1" style="width:${g.rate}%"></i></span><span>${fmt(g.figures)} / ${fmt(g.n)}</span><b>${percent(g.rate)}</b></button>`).join('');
  const records = amounts.slice(0,q.all==='yes'?amounts.length:6).map(r=>`<tr><th scope="row">${esc(r.countries.join(', ') || 'Several regions')}<small>${esc(r.rivers.slice(0,3).join(', '))}</small></th><td>${esc(r.reported.amount)}</td><td>${esc(r.reported.method || 'No entry')}</td><td><button class="link" type="button" data-gid="${esc(r.gid)}">${esc(r.titleEn || r.title)}</button><small>${esc(dateLabel(r))}</small></td></tr>`).join('');
  return subTitle('Where are extraction amounts documented?',select('basin','Basin or region',options,basin)) + `<div id="lens-volumes" class="in-split"><div class="in-plot">${intro}${bars}
    <div class="in-bottom"><span>Select a group to read its figures below</span>${basin?button('basin','','All groups ↺'):''}</div></div>
    <aside class="in-reading"><div class="in-kicker">${country ? esc(country) : 'Literature collection'}</div><h3>${esc(options.find(([id])=>id===basin)[1])}</h3>
      <div class="in-big">${percent(share(amounts.length,scope.length))}</div>
      <p>${fmt(amounts.length)} of ${numberLink({layer:RESEARCH,country,basin},scope.length,'Literature collection')} literature records have an entry for extraction amount.</p>
      ${amounts.length?`<p>${fmt(methods)} include a method note or citation. Several papers may use the same estimate.</p>`:''}
    </aside></div>
    <p class="in-caveat">We count filled entries, including cited estimates and descriptions. An empty field can reflect how a paper was indexed. Adding figures across studies could count the same extraction twice.</p>
    <div class="in-subhead"><h3>Amounts and source notes</h3>${select('country','Filter reported figures by country',countries,country)}</div>
    ${records?table(['Location','Amount as recorded','Method or citation','Source'],records,'Reported figures','in-volumes'):noData('No figure recorded for this selection.')}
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

function reference(ctx,q) {
  const key = valid(tables,q.table);
  const headings = {impacts:'Where do impact topics appear?',framework:'Which stages receive attention?',compare:'How do themes vary by region?',unep:'Which UNEP priorities appear in the archive?',rivers:'Which rivers appear most often?',timeline:'How has coverage changed?',gaps:'Where do the collections overlap?'};
  const header = subTitle(headings[key],select('table','Reference table',tables,key));
  let body;
  if (key==='impacts') body = `<div id="lens-impacts">${matrix(ctx,key)}<p class="in-caveat">These are keyword matches in topics and titles. They can include risk, prevention and mitigation as well as damage.</p></div>`;
  if (key==='framework') body = `<div id="lens-framework">${matrix(ctx,key)}<p class="in-caveat">The first four rows cover stages in the mining system. The last three describe impact domains. Tags follow the <a href="https://doi.org/10.1029/2024RG000868">Park et al. review</a>. Watch tags use keyword rules. Literature tags mix review coding, machine-assisted coding and keyword rules.</p></div>`;
  if (key==='compare') body = matrix(ctx,key);
  if (key==='unep') {
    const rows=UNEP.map(u=>`<tr><th scope="row">${esc(u.label)}<small>${esc(u.quote)}</small></th>${[ctx.watch,ctx.literature].map((g,i)=>`<td>${numberLink({layer:i?RESEARCH:WATCHED,unep:u.n},tally(g,'unep',u.n),u.label)}</td>`).join('')}</tr>`).join('');
    body=`<div id="lens-unep"><p class="in-caveat">The six headings and descriptions come from <a href="${esc(UNEP_REPORT.url)}">UNEP’s ${UNEP_REPORT.year} report</a>. Counts reflect keyword matches in archive records. They cannot establish policy performance.</p>${table(['Action area','Watch records','Literature'],rows,'UNEP topics','in-unep')}</div>`;
  }
  if (key==='gaps') {
    const choices = [['','All countries'],['watch','Watch records only'],['literature','Literature only'],['both','Both collections']];
    const mode = valid(choices,q.coverage);
    const rows = unique(ctx.records.flatMap(r=>r.countries)).map(name=>{
      const a=tally(ctx.watch,'countries',name),b=tally(ctx.literature,'countries',name);
      return {name,a,b,kind:a&&b?'both':a?'watch':'literature'};
    }).sort((x,y)=>y.a+y.b-x.a-x.b||byName(x,y));
    const sub = rows.filter(r=>!mode||mode===r.kind);
    const title = `<div class="in-subhead"><p>${fmt(count(rows,r=>r.kind==='both'))} countries have both kinds of records. ${fmt(count(rows,r=>r.kind==='watch'))} appear only in watches and ${fmt(count(rows,r=>r.kind==='literature'))} only in literature.</p>${select('coverage','Country coverage',choices,mode)}</div>`;
    body=`<div id="lens-gaps">${title}${sub.length?table(['Country','Watch records','Literature'],sub.map(r=>`<tr><th scope="row">${esc(r.name)}</th><td>${numberLink({country:r.name,layer:WATCHED},r.a,r.name)}</td><td>${numberLink({country:r.name,layer:RESEARCH},r.b,r.name)}</td></tr>`).join(''),'Coverage by country'):noData('No countries in this group.')}</div>`;
  }
  if (key==='rivers') {
    const rivers=new Map();
    for(const r of ctx.watch) for(const v of unique(r.rivers)) {
      if(!v||/coast|ocean|\bsea\b|marine|lake|gulf|bay\b|beach|island|not named|unspecified|various/i.test(v))continue;
      if(!rivers.has(v)) rivers.set(v,[]);
      rivers.get(v).push(r);
    }
    const rows=[...rivers].sort((a,b)=>b[1].length-a[1].length).slice(0,20).map(([name,records])=>{
      const topics=ctx.themes.map(t=>[t,stats(records,t)]).sort((a,b)=>b[1]-a[1]).slice(0,2);
      return `<tr><th scope="row">${esc(name)}<small>${esc(unique(records.flatMap(r=>r.countries)).join(', '))}</small></th><td>${archive({layer:WATCHED,river:name},fmt(records.length))}</td><td>${unique(records.map(year).filter(Boolean)).length}</td><td>${topics.map(([topic])=>esc(topic)).join(' · ')}</td></tr>`;
    }).join('');
    body=`<div id="lens-rivers"><p class="in-caveat">The 20 most frequently named rivers in watch records. The same record can name several rivers. Counts reflect reporting and collection effort.</p>${table(['River','Records','Publication years','Most frequent themes'],rows,'Named rivers')}</div>`;
  }
  if (key==='timeline') {
    const topicOptions=ctx.themes.map(t=>[t,tagLabel(t)]), t=valid(topicOptions,q.theme||'Enforcement & penalties');
    const rows = unique(ctx.records.map(year).filter(Boolean)).sort((a,b)=>b-a).map(y=>{
      const f={from:y,to:y}, a=ctx.watch.filter(r=>year(r)===y), b=count(ctx.literature,r=>year(r)===y), hits=stats(a,t);
      return `<tr><th scope="row">${y}</th><td>${numberLink({...f,layer:WATCHED},a.length,String(y))}</td><td>${numberLink({...f,layer:RESEARCH},b,String(y))}</td><td>${numberLink({...f,layer:WATCHED,theme:t},hits,t,percent(share(hits,a.length)))}</td></tr>`;
    }).join('');
    body=`<div class="in-subhead"><p>Publication years include the partial current year. Undated records are excluded.</p>${select('theme','Theme in watch records',topicOptions,t)}</div>${table(['Year','Watch records','Literature','Theme share in watches'],rows,'Records by year')}`;
  }
  return header + body;
}

export function insightsPage(view,state,stages,domains,downloadMix) {
  const {anchor,params} = route();
  const legacy = tables.some(([k])=>k===anchor);
  const tab = legacy ? 'tables' : anchor==='enforcement'?'trends':valid(tabs,anchor);
  const i = tabs.findIndex(([key])=>key===tab), next = tabs[i+1];
  let q = legacy ? {table:anchor} : anchor==='enforcement' ? {theme:'Enforcement & penalties'} : {...params};
  delete q.record;
  const {records,archive: data,benefits,registry} = state;
  const ctx = {records, benefits, stages, domains, basins: registry.basins, last: Number(data.updated.slice(0,4))-1,
    watch: records.filter(r=>r.layer===WATCHED), literature:records.filter(r=>r.layer===RESEARCH),
    themes:unique(records.flatMap(facets)).sort()};
  for(const [key,s] of Object.entries(sources)) ctx[key] = filterRecords(records,s.filter);
  const draw = {sources:comparison,trends,places:placeHistory,benefits:benefitsView,volumes,tables:reference}[tab];
  const tabLink = key=>href('/insights/'+key);
  const nav = tabs.map(([key,label,path])=>`<a href="${tabLink(key)}"${tab===key?' aria-current="page"':''}>${symbol(path)}${label}</a>`).join('');
  view.innerHTML = `<section class="insights wrap">
    <header class="page-head"><div><p class="eyebrow">Insights</p><h1>What the evidence shows</h1></div>
      <div class="in-stamp">${archive({},fmt(records.length)+' records ↗')}<span>Updated ${dateLabel({date:data.updated})}</span></div>
    </header>
    <nav class="in-nav" aria-label="Insights sections">${nav}</nav>
    <div class="in-mobile-nav">${select('section','Insights section',tabs.map(([v,label],j)=>[v,`0${j+1}   ${label}`]),tab)}</div>
    <section aria-label="${tabs[i][1]}" class="in-sheet"></section>
    <footer class="in-foot"><p>Counts refer to archive records. Several sources can cover the same event.</p>${next?`<a href="${tabLink(next[0])}">Next · ${next[1]} →</a>`:`<a href="${tabLink('sources')}">Source comparison →</a>`}</footer>
  </section>`;
  const root=view.querySelector('.insights'), sheet=root.querySelector('.in-sheet');
  const redraw=()=>{sheet.innerHTML=draw(ctx,q);};
  redraw();
  function update(key, value, previous) {
    if(key==='section'){ location.hash=tabLink(value); return; }
    if(key==='download'){
      const theme = valid(ctx.themes.map(t=>[t,t]),q.theme||'Construction & infrastructure demand');
      const d = countryMix(ctx.news,theme,ctx.last,q.span==='3'?3:5);
      const data=d.rows.flatMap(r=>r.samples.flatMap((g,i)=>g.map(x=>[r.name,x.gid,year(x),x.themes.includes(theme)?1:0,r.weight[i],x.url])));
      downloadMix([['Country','Record ID','Year',theme,'Period country weight','Source URL'],...data]);return;
    }
    if(key==='pair'||key==='region'){delete q.topic;delete q.all;}
    if(key==='all' && !value && ![...sheet.querySelectorAll('[data-set="topic"]')].slice(0,6).some(el=>el.dataset.value===q.topic))delete q.topic;
    if(key==='basin'){delete q.country;delete q.all;}
    if(key==='country')delete q.all;
    if(key==='table')q={};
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
