import {esc, fmt, href, route, WATCHED, RESEARCH} from './util.js';
import {WORLD_REGIONS, IMPACT_NAMES, UNEP, UNEP_REPORT, filterRecords, dateLabel} from './core.js';
import {share, has, unique, tally, count, year, byName, compareThemes, countryMix, themeShifts, histories, benefitRows, extractionRows} from './analysis.js';
import {demandView, overTime, demandTables} from './demand.js';
import {benefitMapView} from './benefit-map.js';
import {normalize, distinct, isExtraction, mass, massRange, depth, SCALES, SHORT_TON, MILE, DENSITY} from './extraction.js';

// A summary and five sections. Each section answers one question, and each figure opens with its answer.
const tabs = [
  ['findings', 'Key findings', 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7Z'],
  ['reported', 'What is reported', 'M3 4h18v16H3zM3 9h18M3 14h18M10 9v11'],
  ['sources', 'Who reports it', 'M3 6h18M3 12h18M3 18h18M8 4v4m8 2v4m-5 2v4'],
  ['time', 'Over time', 'M3 18l6-7 4 3 8-10m-6 0h6v6'],
  ['places', 'Places & rivers', 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'],
  ['volumes', 'Extraction figures', 'M3 20h18M5 16V9h3v7M11 16V4h3v12m3 0v-5h3v5'],
  ['demand', 'Sand demand', 'M3 20h18M6 20l3-9h6l3 9M9 11l1.5-5h3L15 11'],
  ['countries', 'Compare countries', 'M3 4h7v16H3zM14 4h7v16h-7zM6 8h1m10 0h1']
];
// Addresses used by earlier versions of this page: the section each now lives in, the figure to scroll to,
// and the view of that figure to open.
const MOVED = {
  tables:['reported'], frameworks:['reported','lens-regions',{lens:'framework'}], framework:['reported','lens-regions',{lens:'framework'}],
  impacts:['reported','lens-damage'], compare:['reported','lens-regions',{lens:'compare'}],
  unep:['reported','lens-unep'], benefits:['reported','lens-benefits'], 'benefits-map':['reported','lens-benefit-map'], themes:['sources','lens-themes'], gaps:['sources','lens-gaps'], outlets:['sources','lens-outlets'],
  trends:['time','lens-mix'], enforcement:['time','lens-enforcement'], steps:['reported','lens-steps'], timeline:['time'], rivers:['places','lens-rivers']
};
const NOT_RIVER = /coast|ocean|\bsea\b|marine|lake|gulf|bay\b|beach|island|not named|unspecified|various/i;
const tallyBy = (rows, values) => { const m = new Map(); for (const r of rows) for (const v of values(r)) m.set(v, (m.get(v) || 0) + 1); return m; };
const answer = html => `<p class="in-takeaway">${html}</p>`;
const pct = n => n === 0 ? '0%' : n < .05 ? '<0.1%' : n.toFixed(n < 10 ? 1 : 0) + '%';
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
const more = (label, body, attrs = '') => `<details class="in-more" ${attrs}><summary>${label}</summary><div class="in-notes">${body}</div></details>`;
const subTitle = (title, controls = '') => `<header class="in-figure-head"><h2>${title}</h2><div class="in-controls">${controls}</div></header>`;
const button = (param, value, label, cls = '') => `<button type="button" data-set="${param}" data-value="${esc(value)}" class="in-action ${cls}">${label}</button>`;
// A plain row: name, bar and value. It opens the records behind it (filter), or one record (gid).
const barRow = ({name, note = '', x, text, tip, filter, gid, cls = 'm1'}) => {
  const body = `<span>${esc(name)}${note ? `<small>${esc(note)}</small>` : ''}</span><span class="in-meter" aria-hidden="true"><i class="${cls}" style="width:${Math.max(.6, Math.min(100, x)).toFixed(1)}%"></i></span><b>${text}</b>`;
  return gid ? `<button type="button" class="in-bar" data-gid="${esc(gid)}" data-tip="${esc(tip)}">${body}</button>` : filter ? tipLink(filter, tip, body, 'in-bar', ' ') : `<div class="in-bar" data-tip="${esc(tip)}">${body}</div>`;
};
// A short row of buttons that each show one view of a figure.
const choose = (param, label, list, value) => `<div class="bm-switch" role="group" aria-label="${esc(label)}">${list.map(([v, name]) => `<button type="button" data-set="${param}" data-value="${esc(v)}" aria-pressed="${v === value}">${name}</button>`).join('')}</div>`;
const folds = (body, title = 'Full tables and methods') => subTitle(title) + `<div class="in-folds">${body}</div>`;
const table = (columns, body, label, extra = '') => `${extra==='in-matrix'?'<span class="in-scroll-tip">Scroll across for more regions →</span>':''}<div class="in-scroll" tabindex="0" role="region" aria-label="${esc(label)}"><table class="in-table ${extra}"><thead><tr>${columns.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
// A mark or number that shows its counts on hover or focus and opens its records when selected.
const tipLink = (filters, tip, inner, cls = '', attrs = '') => `<a href="${esc(href('/archive', filters))}" class="${cls}" data-tip="${esc(tip)}" ${attrs || `aria-label="${esc(tip)}"`}>${inner}</a>`;
const ofTotal = (n, total, what = 'records') => `${fmt(n)} of ${fmt(total)} ${what} (${pct(share(n, total) || 0)})`;
const noData = msg => `<p class="in-empty">${msg}</p>`;
const years = (from, to) => Array.from({length:to - from + 1}, (_,i) => from + i);
const annualTitle = (a, b) => `${a}–${b}`;
const symbol = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const axis = max => `<div class="in-ticks" aria-hidden="true">${[0,1,2,3,4].map(i => `<span style="left:${i*25}%">${max*i/4}%</span>`).join('')}</div>`;
const tagLabel = name => name.replace('Construction & infrastructure demand','Construction demand').replace('Livelihoods & community conflict','Livelihoods & conflict');
const facets = r => r.themes || [];
const getRows = (rows, region) => region ? rows.filter(r => r.regions.includes(region)) : rows;
const stats = (rows, theme) => tally(rows, 'themes', theme);

const PAIRS = [['news-research','News and research'],['news-official','News and official'],['official-research','Official and research']];
function pairOf(ctx, q) {
  const pair = valid(PAIRS, q.pair), region = valid(regionOptions, q.region);
  const [a,b] = pair.split('-').map(k => ({...sources[k], short:sources[k].name, rows:getRows(ctx[k],region), filter:{...sources[k].filter, region}}));
  return {pair, region, a, b, rows: compareThemes(a.rows,b.rows,ctx.themes)};
}
function comparison(ctx, q) {
  const {pair, region, a, b, rows} = pairOf(ctx, q);
  const head = subTitle('Do they report the same things?', select('pair','Source types',PAIRS,pair) + select('region','World region',regionOptions,region));
  if (!rows.length) return head + `<div id="lens-themes">${noData('This comparison needs records of both kinds. Try another region.')}</div>`;
  const lean = side => rows.find(r => side ? r.difference > 0 : r.difference < 0), x = lean(0), y = lean(1);
  const said = (s, r, i) => r ? `${s.name === 'Research' ? 'Studies write' : s.name === 'News' ? 'News writes' : 'Official records write'} more about <strong>${esc(tagLabel(r.name).toLowerCase())}</strong> (${pct(i ? r.y : r.x)} against ${pct(i ? r.x : r.y)}).` : '';
  const small = Math.min(a.rows.length, b.rows.length) < 20;
  const all = q.all === 'yes';
  return head + `<div id="lens-themes">${answer([said(a,x,0), said(b,y,1)].filter(Boolean).join(' '))}
    ${pairChart(rows.slice(0, all ? rows.length : 6).map(r => ({name:tagLabel(r.name), filter:{theme:r.name}, wn:r.first, ln:r.second, wt:a.rows.length, lt:b.rows.length, w:r.x, l:r.y})), 'Topic', [a,b])}
    <div class="in-bottom">${button('all', all?'':'yes', all?'Show six topics −':`Show all ${rows.length} topics +`)}</div>
    <p class="in-caveat">Share of ${fmt(a.rows.length)} ${a.name.toLowerCase()} and ${fmt(b.rows.length)} ${b.name.toLowerCase()} records, widest gap first.${small ? ' One group has fewer than 20 records, so a single record can change its share a lot.' : ''}</p></div>`;
}

const SPANS = [['5','Five-year periods'],['3','Three-year periods']];
const HOLDS = {small:['Too small to tell','The change is within the noise expected from this many reports.'], mix:['Coverage','The change shrinks to nothing or reverses once each country keeps its earlier share of the news.'],
  one:['One country','The change reverses if one country is left out.'], yes:['Yes','The change keeps its direction with a fixed mix of countries, and whichever country is left out.']};
function trends(ctx,q) {
  const span = valid(SPANS,q.span), {start, mid, last, n, rows} = themeShifts(ctx.news, ctx.themes, ctx.last, +span);
  const head = subTitle('Which topics are growing in the news?', select('span','Period length',SPANS,span));
  if (!rows.length) return head + noData('No country has enough reports in both periods for this comparison.');
  const periods = [annualTitle(start,mid-1), annualTitle(mid,last)];
  const real = rows.filter(r => r.verdict === 'yes'), all = q.all === 'yes';
  const say = r => `<strong>${esc(tagLabel(r.name).toLowerCase())}</strong> (${pct(r.rates[0])} to ${pct(r.rates[1])})`;
  const up = real.filter(r => r.change > 0), down = real.filter(r => r.change < 0);
  const list = rs => rs.slice(0,2).map(say).join(' and ');
  const said = real.length ? `${[up.length ? `News reports now write more about ${list(up)}` : '', down.length ? `${up.length ? 'less' : 'News reports now write less'} about ${list(down)}` : ''].filter(Boolean).join(', and ')}. ${real.length === rows.length ? 'Every change holds' : `${fmt(real.length)} of ${fmt(rows.length)} changes hold`} up when the mix of countries is kept the same.` : 'None clearly. Every shift is too small to tell, or comes from which countries are covered.';
  const sides = periods.map((name,i) => ({name, short:name.replace(/–20/, '–'), what:'reports'}));
  const chart = pairChart(rows.slice(0, all ? rows.length : 6).map(r => ({name:tagLabel(r.name), wn:r.tagged[0], ln:r.tagged[1], wt:n[0], lt:n[1], w:r.rates[0], l:r.rates[1],
    extra:`<span class="in-holds ${r.verdict}" data-tip="${esc(HOLDS[r.verdict][1] + (r.verdict === 'one' ? `\nCountry: ${r.driver}` : ''))}" tabindex="0">${r.verdict === 'one' ? `Only with ${esc(r.driver)}` : HOLDS[r.verdict][0]}</span>`})), 'Topic', sides, 'Does it hold?');
  return head + `<div id="lens-mix">${answer(said)}${chart}
    <div class="in-bottom">${button('all', all?'':'yes', all?'Show six topics −':`Show all ${rows.length} topics +`)}</div>
    <p class="in-caveat">Share of news reports, largest change first. “Does it hold?” checks that a change is not just more reports from one country. It shows what the press writes about, not how much sand is mined.</p></div>`;
}
function timeDetail(ctx,q) {
  const topics = ctx.themes.map(t=>[t,tagLabel(t)]), theme = valid(topics, q.theme || 'Enforcement & penalties');
  const {start, mid, last, rates, fixed, rows, minimum} = countryMix(ctx.news, theme, ctx.last, +valid(SPANS,q.span));
  const periods = [annualTitle(start,mid-1), annualTitle(mid,last)];
  const body = rows.map(row => `<tr><th scope="row">${esc(row.name)}</th>${[0,1].map(i=>`<td>${percent(row.rate[i])}<small>${fmt(row.hit[i])} / ${fmt(row.n[i])}</small></td><td>${percent(100*row.weight[i])}</td>`).join('')}<td>${delta(row.rate[1]-row.rate[0])}</td><td>${row.without==null?'—':delta(row.without)}</td></tr>`).join('');
  return folds((rows.length ? more('One topic, country by country', select('theme','News topic',topics,theme) +
      `<p>The share of news reports went from ${percent(rates[0])} to ${percent(rates[1])} (${delta(rates[1]-rates[0])} percentage points). With each country kept at its earlier share of the news, the change is ${delta(fixed-rates[0])}. The last column shows the overall change if that country is left out.</p>` +
      table(['Country',periods[0],'Share of news',periods[1],'Share of news','Change','Overall without it'],body,'Country rates and sample weights') + (ctx.canDownload ? button('download','mix','Download source records ↓') : ''), 'id="lens-mix-table"') : '') +
    more('How the check works',`<p><b>Sample.</b> News reports that name one country, from countries with at least ${minimum} such reports in each period. Both periods end before the archive’s update year.</p>
      <p><b>Too small to tell.</b> The change is under one percentage point, or smaller than about twice its standard error.</p>
      <p><b>Same mix.</b> Each country’s later rate is weighted by its earlier share of the news. A change marked “Coverage” reverses or falls below half a point under these weights.</p>
      <p><b>One country.</b> Each country is left out in turn. If the change reverses, the country behind it is named.</p>
      <p>Shifts in publishers, languages and indexing are not adjusted for.</p>`, 'id="lens-mix-method"'));
}

function placeHistory(ctx,q) {
  const region = valid(regionOptions,q.region);
  const last = ctx.last, first = last-9;
  const pool = getRows(ctx.news,region).filter(r => year(r)>=first && year(r)<=last);
  const rows = histories(pool, first, last);
  const title = subTitle('Which places keep coming back?',select('region','World region',regionOptions,region));
  if (!rows.length) return title + noData('No mapped news records for this selection.');
  const many = count(rows,p=>p.years.size>=5);
  const expanded = q.all === 'yes';
  const header = years(first,last).map(y=>`<span>${String(y).slice(2)}</span>`).join('');
  const dots = rows.slice(0,expanded?30:7).map(p=>{
    const f = {...NEWS,region,site:p.site};
    if(p.countries.length===1) f.country = p.countries[0];
    const label = [f.country, p.level].filter(Boolean).join(' · ');
    return `<div class="in-years"><div>${tipLink({...f,from:first,to:last},`${p.name}: ${fmt(p.n)} reports in ${p.years.size} years`,esc(p.name))}<small>${esc(label)}</small></div>
    ${years(first,last).map(y=>{
      const n=p.years.get(y);
      return n ? tipLink({...f,from:y,to:y},`${p.name}, ${y}: ${n} ${n===1?'report':'reports'}`,`<i class="in-bead b${n===1?1:n<5?2:3}"></i>`) : '<span class="in-missing"></span>';
    }).join('')}<b>${p.years.size}</b></div>`;
  }).join('');
  const top = rows[0], tied = count(rows, p => p.years.size === top.years.size);
  return title + `<div id="lens-returns">${answer(`<strong>${esc(top.name)}</strong> was in the news in ${top.years.size} of the last ${last-first+1} full years${tied > 1 ? `, as ${tied === 2 ? 'was one other place' : `were ${fmt(tied-1)} other places`}` : ''}. ${many ? `${fmt(many)} ${many === 1 ? 'place' : 'places'} came back in five years or more.` : 'No place came back in five years or more.'}`)}
    <div class="in-simple"><div class="in-keyline"><b>Reports in a year</b>${['1','2–4','5+'].map((s,i)=>`<span class="in-key"><i class="in-bead b${i+1}"></i>${s}</span>`).join('')}</div>
    <div class="in-years in-year-key"><span>Place</span>${header}<span>Years</span></div>${dots}
    <div class="in-bottom">${rows.length>7?button('all',expanded?'':'yes',expanded?'Show seven places −':`Show ${Math.min(30,rows.length)} places +`):''}</div></div>
    <p class="in-caveat">${first}–${last}, from news reports with a mapped place. Select a dot to read its reports. A blank year means no report in this archive, not that mining stopped.</p></div>`;
}
function placesDetail(ctx,q) {
  const last = ctx.last, first = last-9, pool = getRows(ctx.news,valid(regionOptions,q.region)).filter(r => year(r)>=first && year(r)<=last);
  const rows = histories(pool,first,last), once = count(rows,p=>p.years.size===1), many = count(rows,p=>p.years.size>=5);
  return folds(more('How places and rivers are counted',`<p><b>Rivers.</b> Press and official records that name the river. Seas, coasts and lakes are left out. Branches such as the Tien and the Hau / Bassac count apart from the Mekong. Counts follow where records are collected and how much the press writes, so this is not a ranking of extraction.</p>
    <p><b>Places.</b> ${fmt(count(pool,r=>r.place))} of ${fmt(pool.length)} news reports from ${first}–${last} have a mapped place, ${fmt(rows.length)} places in all: ${fmt(once)} in one year only, ${fmt(rows.length-once-many)} in two to four years and ${fmt(many)} in five or more. Points are approximate, at different administrative levels, so one town can stand for several mining sites. Ties are ordered by number of reports.</p>`, 'id="lens-places-method"'), 'Methods');
}

// Benefits come from a list read by hand (lenses/benefits.json), so they are shown as counts, not as shares.
function benefitsView(ctx) {
  const {rows,reviewed} = benefitRows(ctx.records,ctx.benefits);
  const head = subTitle('What benefits are reported?');
  if (!rows.length) return head + noData('No reviewed benefit records.');
  const harm = count(reviewed, r => r.impacts.length), max = rows[0].n;
  return head + `<div id="lens-benefits">${answer(`${fmt(reviewed.length)} records report a benefit, most often <strong>${esc(rows[0].name.toLowerCase())}</strong> (${fmt(max)}). ${pct(share(harm,reviewed.length))} of them also mention damage.`)}
    <div class="in-simple">${rows.map(r => `<a class="in-bar" href="${esc(href('/archive',{benefit:r.name}))}" data-tip="${esc(`${r.name}: ${fmt(r.n)} records\n${r.description}`)}">
      <span>${esc(r.name)}</span><span class="in-meter" aria-hidden="true"><i class="m1" style="width:${share(r.n,max)}%"></i></span><b>${fmt(r.n)}<span class="sr"> records</span></b></a>`).join('')}</div>
    <p class="in-caveat">Number of records, read by hand. One record can report several benefits.</p></div>`;
}

const benefitPlaces = (ctx, q) => benefitMapView(ctx, q, subTitle, answer);

// Extraction figures on common units. Each figure was read by hand from a record's amount field
// (lenses/extraction-figures.json); public/extraction.js does the arithmetic.
const LOG = [3, 11];                                  // 1 thousand to 100 billion tonnes
const logX = (t, us) => Math.min(100, Math.max(0, (Math.log10(us ? t * SHORT_TON : t) - LOG[0]) / (LOG[1] - LOG[0]) * 100));
const unitChoice = q => select('units', 'Units', [['', 'Metric (tonnes)'], ['us', 'US (short tons)']], q.units === 'us' ? 'us' : '');
const TICKS = ['1 thousand', '100 thousand', '10 million', '1 billion', '100 billion'];
const median = list => { const s = list.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.sqrt(s[m - 1] * s[m]); };
const yearsLabel = f => f.years ? (f.years[1] == null ? `since ${f.years[0]}` : f.years[0] === f.years[1] ? String(f.years[0]) : `${f.years[0]}–${f.years[1]}`) : f.over ? `over ${Object.values(f.over)[0]} ${Object.keys(f.over)[0]}` : 'period not stated';
const basis = f => [f.averaged ? `total over ${f.n} years, averaged` : '', f.assumed ? `tonnes from m³ at ${DENSITY} t/m³` : f.rho ? `source's density ${f.rho} t/m³` : '', f.min ? 'at least' : '', f.max ? 'upper value' : '', f.act && f.act !== 'mining' ? f.act : ''].filter(Boolean).join('; ');
function figures(ctx) {
  if (!ctx.figures) ctx.figures = ctx.literature.flatMap(r => (r.figures || []).map(f => normalize({...f, id: r.gid.replace('literature:', '')})));
  return ctx.figures;
}
const dotTitle = (f, us) => `${f.place}: ${massRange(f.t, us)}${f.per ? ' a ' + f.per : ''}\n${yearsLabel(f)}\n“${f.text}”${basis(f) ? '\n' + basis(f) : ''}`;
const yearlyFigures = ctx => distinct(figures(ctx).filter(isExtraction)).filter(f => f.per === 'year');

function scaleView(ctx, q) {
  const us = q.units === 'us', yearly = yearlyFigures(ctx);
  const head = subTitle('How much sand is taken in a year?', unitChoice(q));
  if (!yearly.length) return head + noData('No extraction figure has been read yet.');
  const groups = SCALES.map(([key, label]) => { const g = yearly.filter(f => f.scale === key).sort((a, b) => a.mid - b.mid); return {key, label, g, mid: g.length ? median(g.map(f => f.mid)) : 0}; }).filter(r => r.g.length);
  const by = key => groups.find(r => r.key === key), river = by('river'), world = by('world');
  const rows = groups.map(({label, g, mid}) => {
    const lo = logX(g[0].mid, us), hi = logX(g.at(-1).mid, us);
    return `<div class="in-log-row"><span>${esc(label)}<small>${fmt(g.length)} ${g.length === 1 ? 'estimate' : 'estimates'}</small></span><div class="in-log-track"><i class="in-span" style="left:${lo}%;width:${hi - lo}%"></i>${
      g.map(f => `<button type="button" class="in-dot" style="left:${logX(f.mid, us)}%" data-gid="literature:${esc(f.records[0])}" data-tip="${esc(dotTitle(f, us))}" aria-label="${esc(dotTitle(f, us))}"></button>`).join('')}<i class="in-mid" style="left:${logX(mid, us)}%"></i></div><b>${mass(mid, us)}</b></div>`;
  }).join('');
  return head + `<div id="lens-scale">${answer(`${river ? `A typical estimate for one river is <strong>${mass(river.mid, us)}</strong> a year.` : ''}${world ? ` Estimates for the whole world are around <strong>${mass(world.mid, us)}</strong>.` : ''}`)}
    <div class="in-simple"><div class="in-keyline"><span class="in-key"><i class="in-dot-key"></i>One estimate</span><span class="in-key"><i class="in-mid-key"></i>Middle estimate</span></div>
      <div class="in-log-row in-log-axis"><span>What the estimate covers</span><div class="in-ticks" aria-hidden="true">${TICKS.map((label, i) => `<span style="left:${i / (TICKS.length - 1) * 100}%">${label}</span>`).join('')}</div><b>Middle</b></div>${rows}</div>
    <p class="in-caveat">${us ? 'Short tons' : 'Tonnes'} a year, from ${fmt(new Set(yearly.flatMap(f => f.records)).size)} studies. Each step along the scale is 100 times more. Select a dot to open its study. Rows cover different places and years, so they cannot be added up or compared directly.</p></div>`;
}

function agreeView(ctx, q) {
  const us = q.units === 'us', names = Object.entries(ctx.figureInfo?.trends || {});
  if (!names.length) return '';
  const all = figures(ctx);
  const keys = new Set(all.filter(f => f.trend).map(f => f.same).filter(Boolean));
  const series = name => distinct(all.filter(f => isExtraction(f) && f.per === 'year' && f.year && (f.trend === name || keys.has(f.same) && all.some(g => g.trend === name && g.same === f.same))));
  const options = names.filter(([k]) => series(k).length >= 3);
  if (!options.length) return '';
  const pick = valid(options, q.series), list = series(pick).sort((a, b) => a.year - b.year || a.mid - b.mid);
  const place = options.find(([k]) => k === pick)[1], max = Math.max(...list.map(f => f.mid));
  const low = maxBy(list, f => -f.mid), high = maxBy(list, f => f.mid);
  const overlap = list.some(f => list.some(g => g.years[0] <= f.years[1] && f.years[0] <= g.years[1] && g.mid / f.mid >= 3));
  const rows = list.map(f => barRow({name: yearsLabel(f), note: f.act === 'licensed' ? 'licensed amount' : f.act && f.act !== 'mining' ? f.act : f.averaged ? 'yearly average' : '', x: f.mid / max * 100, text: massRange(f.t, us), tip: dotTitle(f, us), gid: 'literature:' + f.records[0], cls: f.act === 'licensed' ? 'm2' : 'm1'})).join('');
  return subTitle('Do studies of one place agree?', select('series', 'River or lake', options, pick)) + `<div id="lens-agree">
    ${answer(`Not closely. The ${fmt(list.length)} estimates for ${esc(place)} run from <strong>${mass(low.mid, us)}</strong> to <strong>${mass(high.mid, us)}</strong> a year.${overlap ? ' Some cover the same years and still differ more than threefold, so method matters as well as change.' : ''}`.replace('Not closely. ', high.mid / low.mid >= 2 ? 'Not closely. ' : ''))}
    <div class="in-simple in-wide">${rows}</div>
    <p class="in-caveat">${us ? 'Short tons' : 'Tonnes'} a year, earliest first. Bars for a stated range show its middle. Select a bar to open the study.</p></div>`;
}

const MEASURES = [['', 'Depth removed'], ['km', 'Per length of river'], ['day', 'Per day']];
function measuresView(ctx, q) {
  const us = q.units === 'us', all = figures(ctx), mode = valid(MEASURES, q.measure);
  let list, value, text, line, caveat, note = f => yearsLabel(f);
  if (mode === 'km') {
    const k = us ? MILE : 1, u = us ? 'mile' : 'km';
    list = distinct(all.filter(f => f.perKm)); value = f => f.perKm[0] * k; text = f => massRange(f.perKm.map(x => x * k), us);
    line = (a, b) => `For each ${u} of river, reported mining runs from <strong>${mass(value(a), us)}</strong> (${esc(a.place)}) to <strong>${mass(value(b), us)}</strong> (${esc(b.place)}) a year.`;
    caveat = 'The yearly amount divided by the length of river the study gives. Mining is rarely spread that evenly.';
  } else if (mode === 'day') {
    list = distinct(all.filter(f => f.per === 'day' && isExtraction(f))); value = f => f.mid; text = f => massRange(f.t, us);
    line = (a, b) => `Daily amounts run from <strong>${mass(a.mid, us)}</strong> (${esc(a.place)}) to <strong>${mass(b.mid, us)}</strong> (${esc(b.place)}).`;
    caveat = 'Not multiplied up to a year, since studies rarely state working days or seasons. Monthly amounts are divided by 30.4 days.';
  } else {
    list = all.filter(f => f.depth); value = f => f.depth[0]; text = f => depth(f.depth[0], us);
    note = f => { const m2 = f.area; return 'over ' + (us ? `${fmt(Math.round(m2 / 4046.856))} acres` : m2 >= 1e6 ? `${(m2 / 1e6).toFixed(1)} km²` : `${(m2 / 1e4).toFixed(1)} ha`); };
    line = (a, b) => `Spread over the area mined, the sand taken equals a layer from <strong>${depth(value(a), us)}</strong> (${esc(a.place)}) to <strong>${depth(value(b), us)}</strong> deep (${esc(b.place)}).`;
    caveat = 'The volume divided by the area the study gives. Pits are deeper at their centre.';
  }
  list.sort((a, b) => value(b) - value(a));
  const show = q.mall === 'yes' ? list : list.slice(0, 8), max = list.length ? value(list[0]) : 1;
  return subTitle('What does that mean on the ground?', choose('measure', 'Measure', MEASURES, mode)) + `<div id="lens-measures">${list.length ? answer(line(list.at(-1), list[0])) +
    `<div class="in-simple in-wide">${show.map(f => barRow({name: f.place, note: note(f), x: value(f) / max * 100, text: text(f), tip: `${f.place}: ${text(f)}\n“${f.text}”${f.assumed || f.depthAssumed ? `\nVolume and weight converted at ${DENSITY} t/m³` : ''}`, gid: 'literature:' + (f.records?.[0] || f.id)})).join('')}</div>
    ${list.length > 8 ? `<div class="in-bottom">${button('mall', q.mall === 'yes' ? '' : 'yes', q.mall === 'yes' ? 'Show eight −' : `Show all ${list.length} +`)}</div>` : ''}` : noData('No figure gives this measure.')}
    <p class="in-caveat">${caveat}</p></div>`;
}

// The full reading list, folded: every amount with its source, how often studies give one, and how figures were read.
function volumesDetail(ctx,q) {
  const studies = ctx.literature, groups = extractionRows(studies,ctx.basins), us = q.units === 'us';
  const options = [['','All basins and regions'],...groups.slice().sort(byName).map(g=>[g.id,g.name]),['global','Global, marine and other studies']];
  const basin = valid(options, q.basin), pool = studies.filter(r=>!basin || r.basins.includes(basin));
  const countries = [['','All countries'], ...unique(pool.flatMap(r=>r.countries)).sort().map(x=>[x,x])], country = valid(countries,q.country);
  const scope = pool.filter(r=>!country || r.countries.includes(country));
  const amounts = scope.filter(r=>r.reported?.amount).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const byRecord = new Map(); for (const f of figures(ctx)) { const k = 'literature:' + f.id; if (!byRecord.has(k)) byRecord.set(k,[]); byRecord.get(k).push(f); }
  const common = r => (byRecord.get(r.gid) || []).map(f => `${massRange(f.t, us)}${f.per ? ' a ' + f.per : ', no period stated'}`).join('<br>') || 'Not comparable';
  const rows = amounts.slice(0,q.all==='yes'?amounts.length:10).map(r=>`<tr><th scope="row">${esc(r.countries.join(', ') || 'Several regions')}<small>${esc(r.rivers.slice(0,3).join(', '))}</small></th><td>${esc(r.reported.amount)}${r.reported.method ? `<small>${esc(r.reported.method)}</small>` : ''}</td><td>${common(r)}</td><td><button class="link" type="button" data-gid="${esc(r.gid)}">${esc(r.titleEn || r.title)}</button><small>${esc(dateLabel(r))}</small></td></tr>`).join('');
  const shares = groups.filter(g=>g.n>=10).sort((a,b)=>b.rate-a.rate||b.n-a.n).map(g=>`<tr><th scope="row">${esc(g.name)}</th><td>${numberLink({layer:RESEARCH,basin:g.id},g.n,g.name)}</td><td>${fmt(g.figures)}</td><td>${pct(g.rate)}</td></tr>`).join('');
  const yearly = yearlyFigures(ctx), left = distinct(figures(ctx).filter(isExtraction)).filter(f => f.per !== 'year'), other = distinct(figures(ctx).filter(f => !isExtraction(f)));
  return folds(more('Every amount and its source', select('basin','Basin or region',options,basin) + select('country','Country',countries,country) +
      `<p>${fmt(amounts.length)} of ${fmt(scope.length)} studies state an amount. Several may repeat one estimate.</p>` +
      (rows?table(['Place','Amount as stated',us?'In short tons':'In tonnes','Study'],rows,'Reported amounts','in-volumes'):noData('No amount is stated for this selection.')) +
      (amounts.length>10?button('all',q.all==='yes'?'':'yes',q.all==='yes'?'Show ten −':`Show all ${fmt(amounts.length)} +`):''), 'id="lens-volumes"') +
    more('How often studies state an amount', `<p>Basins and regions with at least ten studies. An empty entry can also reflect how a paper was indexed.</p>` + table(['Basin or region','Studies','State an amount','Share'],shares,'Studies that state an amount, by basin'), 'id="lens-documented"') +
    more('How the figures were read', `<p><b>Read by hand.</b> Each figure keeps the words it was read from, and the site checks that they appear in the record. Studies that repeat one estimate count once.</p>
      <p><b>Common units.</b> ${fmt(count(yearly, f => f.assumed))} of ${fmt(yearly.length)} yearly estimates give only a volume and are shown at ${DENSITY} t/m³, the dry density Bravard et al. (2013) use for Mekong sand. Real densities differ. Tons not said to be metric are treated as tonnes; if they are short tons the true amount is 9% lower.</p>
      <p><b>Yearly amounts.</b> ${fmt(count(yearly, f => f.averaged))} are totals over a stated period, divided by its years. ${fmt(count(yearly, f => f.act && f.act !== 'mining'))} are dredging, licensed, illegal or export amounts, as the dot says. The middle estimate is the median.</p>
      <p><b>Left out.</b> ${fmt(count(left, f => f.per === 'day'))} estimates are per day or month and ${fmt(count(left, f => !f.per))} give no period, so they are not turned into yearly amounts. ${fmt(other.length)} measure sand demand or aggregate production, which include quarries. ${fmt(ctx.figureInfo?.excluded || 0)} were set aside because the text is not clear.</p>`, 'id="lens-figures-method"'));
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

// Four findings, each a headline, a small chart and its main limit. Every number and every choice of words that
// depends on a direction is computed from the records.
function findings(ctx) {
  const cards = [];
  const add = (title, chart, text, limit, link, label) => cards.push(`<article class="in-finding"><h3>${title}</h3><div class="in-mini">${chart}</div><p>${text}</p>
    <p class="in-caution">${limit}</p><a href="${esc(link)}">${label} →</a></article>`);
  const to = (tab, q) => href('/insights/' + tab, q);
  const row = (name, filter, n, total, what, top, cls = 'm1') => barRow({name, filter, x:share(n,total)/top*100, text:pct(share(n,total)), tip:`${name}\n${ofTotal(n,total,what)}`, cls});

  // 1. News and research describe different problems.
  const pair = compareThemes(ctx.news, ctx.research, ctx.themes);
  const news = pair.find(r => r.difference < 0), science = pair.find(r => r.difference > 0);
  if (news && science) { const top = Math.max(news.x, news.y, science.x, science.y);
    const group = r => `<h4>${esc(r.name)}</h4>${row('News',{...NEWS,theme:r.name},r.first,ctx.news.length,'news reports',top,'m0')}${row('Studies',{...sources.research.filter,theme:r.name},r.second,ctx.research.length,'studies',top)}`;
    add('News and research tell different stories', group(news) + group(science),
      'Share of news reports and of studies on the two topics that set them furthest apart.',
      'News follows events. Studies follow what can be measured.', to('sources'), 'Who reports it'); }

  // 2. How much is taken is the least covered topic.
  const stages = ctx.stages.map(s => [s, tally(ctx.watch,'stages',s)]).sort((a,b) => b[1]-a[1]);
  if (ctx.watch.length && ctx.literature.length && stages.at(-1)[0] === 'Extent') { const amounts = count(ctx.literature, r => r.reported?.amount), top = share(stages[0][1],ctx.watch.length);
    add('Few records say how much sand is taken', stages.map(([s,n]) => row(STAGE_TEXT[s]?.[0] || s,{...press,stage:s},n,ctx.watch.length,'press and official records',top,s === 'Extent' ? 'm0' : 'm3')).join(''),
      `Share of press and official records on each topic. Among studies, ${pct(share(amounts,ctx.literature.length))} state an amount.`,
      'The amounts use different periods and methods, so they cannot be added up.', to('volumes'), 'Extraction figures'); }

  // 3. The kind of harm the press mentions least.
  const kinds = ctx.domains.map(d => [d, tally(ctx.watch,'domains',d), tally(ctx.literature,'domains',d)]).sort((a,b) => b[1]-a[1]);
  if (kinds.length > 1 && ctx.watch.length && ctx.literature.length) { const low = kinds.at(-1), top = share(kinds[0][1],ctx.watch.length);
    add(`${esc(low[0])} harm gets the least press`, kinds.map(([d,n]) => row(d,{...press,domain:d},n,ctx.watch.length,'press and official records',top,d === low[0] ? 'm0' : 'm3')).join(''),
      `Share of press and official records on each kind of harm. Among studies, ${pct(share(low[2],ctx.literature.length))} cover ${esc(low[0].toLowerCase())} harm.`,
      'This shows what gets reported, not how much harm occurs.', to('reported'), 'What is reported'); }

  // 4. Where research lags behind the press record.
  const lag = researchLag(ctx);
  if (lag.length) add(`${fmt(lag.length)} ${lag.length === 1 ? 'country has' : 'countries have'} records but almost no research`,
    lag.slice(0,4).map(r => barRow({name:r.name, filter:{...press,country:r.name}, x:share(r.a,lag[0].a), text:fmt(r.a), tip:lagTip(r)})).join(''),
    'Number of press and official records. Each country has at most one study here.',
    'Studies missing from this archive may still exist.', to('gaps'), 'Where research is missing');

  const countries = unique(ctx.records.flatMap(r => r.countries)).length;
  const glance = [[fmt(countries),'countries',href('/archive')],[fmt(ctx.news.length),'news reports',href('/archive',NEWS)],[fmt(ctx.official.length),'official records',href('/archive',sources.official.filter)],[fmt(ctx.literature.length),'studies',href('/archive',{layer:RESEARCH})]]
    .map(([n,label,link]) => `<a href="${esc(link)}"><b>${n}</b><span>${label}</span></a>`).join('');
  return `<nav class="in-glance" aria-label="The archive at a glance">${glance}</nav><div class="in-findings">${cards.join('')}</div>`;
}
const lagTip = r => `${r.name}: ${fmt(r.a)} press and official records, ${r.b === 1 ? '1 study' : r.b ? r.b + ' studies' : 'no study'}`;

// What is reported: two charts that share one form, press and official records beside studies.
// Each row is a topic with a plain name, the archive filter behind it and the test that filter applies.
const press = {layer:WATCHED}, studies = {layer:RESEARCH};
const STAGE_TEXT = {Drivers:['Why sand is needed','drivers'], Extent:['How much is taken','extent'], Impacts:['What mining damages','impacts'], Management:['How mining is governed','management']};
// Two dots per row, one for each side. A row carries its counts (wn of wt, ln of lt), its shares (w, l) and the archive
// filter behind it; sides without a filter show counts but open nothing. A row can bring its own tips and a last cell.
const SIDES = [{name:'Press and official records', short:'Press', filter:press, what:'records'}, {name:'Research studies', short:'Studies', filter:studies, what:'studies'}];
function pairChart(rows, first, sides = SIDES, last = '') {
  const top = Math.min(100, Math.max(20, Math.ceil(Math.max(...rows.flatMap(r => [r.w, r.l]))/20)*20));
  const side = (r, i) => { const s = sides[i], n = i ? r.ln : r.wn;
    return {n, t: i ? r.lt : r.wt, x: i ? r.l : r.w, filter: s.filter && {...s.filter, ...r.filter}, tip: r.tips?.[i] || `${r.name}\n${s.name}: ${ofTotal(n, i ? r.lt : r.wt, s.what)}`}; };
  const cell = (r, i) => { const d = side(r, i); return `<b class="${i ? 'in-b' : 'in-a'}">${!d.t ? '<span>—</span>' : d.n && d.filter ? tipLink(d.filter, d.tip, pct(d.x)) : `<span data-tip="${esc(d.tip)}">${pct(d.x)}</span>`}</b>`; };
  const dot = (r, i) => { const d = side(r, i), at = `style="left:${d.x/top*100}%"`;
    return !d.t ? '' : d.n && d.filter ? tipLink(d.filter, d.tip, '', `in-marker m${i}`, `${at} tabindex="-1"`) : `<i class="in-marker m${i}" ${at} data-tip="${esc(d.tip)}"></i>`; };
  return `<div class="in-simple${last ? ' in-plus' : ''}"><div class="in-keyline">${sides.map((s,i) => mark(i, s.name)).join('')}</div>
    <div class="in-pair-row in-scale"><span>${first}</span>${axis(top)}<span class="in-a">${sides[0].short}</span><span class="in-b">${sides[1].short}</span>${last ? `<span>${last}</span>` : ''}</div>
    ${rows.map(r => `<div class="in-pair-row"><span>${esc(r.name)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</span>
      <span class="in-track${Math.abs(r.w-r.l)/top < .04 ? ' in-near' : ''}" aria-hidden="true">${r.lt && r.wt ? `<i class="in-range" style="left:${Math.min(r.w,r.l)/top*100}%;width:${Math.abs(r.w-r.l)/top*100}%"></i>` : ''}${dot(r,0)}${dot(r,1)}</span>${cell(r,0)}${cell(r,1)}${last ? r.extra : ''}</div>`).join('')}</div>`;
}
// Both charts can be read for one world region, chosen in either of them.
const inRegion = (ctx, q) => { const region = valid(regionOptions, q.region);
  return {region, watch: getRows(ctx.watch, region), literature: getRows(ctx.literature, region), pick: select('region','World region',regionOptions,region)}; };
const pairRow = (g, name, filter, test, note = '') => {
  const wn = count(g.watch, test), ln = count(g.literature, test), wt = g.watch.length, lt = g.literature.length;
  return {name, note, filter: g.region ? {...filter, region: g.region} : filter, wn, ln, wt, lt, w: share(wn, wt) || 0, l: share(ln, lt) || 0};
};
const maxBy = (rows, value) => rows.reduce((a, b) => value(b) > value(a) ? b : a);

function topicsView(ctx, q) {
  const g = inRegion(ctx, q);
  const rows = ctx.stages.map(s => pairRow(g, STAGE_TEXT[s]?.[0] || s, {stage:s}, r => has(r,'stages',s), STAGE_TEXT[s]?.[1]));
  const w = maxBy(rows, r => r.w), l = maxBy(rows, r => r.l), least = maxBy(rows, r => -r.w);
  const name = r => `<strong>${esc(r.name.toLowerCase())}</strong>`;
  return subTitle('What do the records talk about?', g.pick) + `<div id="lens-topics">
    ${answer(`${w === l ? `Press records and studies both talk most about ${name(w)} (${pct(w.w)} and ${pct(l.l)}).` : `Press and official records talk most about ${name(w)} (${pct(w.w)}). Studies talk most about ${name(l)} (${pct(l.l)}).`} The press says least about ${name(least)} (${pct(least.w)}).`)}
    ${pairChart(rows, 'Topic')}
    <p class="in-caveat">Share of ${fmt(g.watch.length)} press and official records and ${fmt(g.literature.length)} studies${g.region ? ` on ${esc(g.region)}` : ''}. A record can cover several topics. Select a dot or number to open its records. Topics follow <a href="https://doi.org/10.1029/2024RG000868">Park et al. (2026)</a>.</p></div>`;
}

// Deaths and injuries come from the list read by hand (lenses/casualties.json); the other kinds are matched by rule.
const DAMAGE = IMPACT_NAMES.map(name => name === 'Deaths and injuries' ? [name, {harm:'yes'}, r => r.harm.length] : [name, {impact:name}, r => has(r,'impacts',name)]);
function damageView(ctx, q) {
  const g = inRegion(ctx, q);
  const rows = DAMAGE.map(d => pairRow(g, ...d)).sort((a,b) => b.w - a.w);
  const enough = g.literature.length >= 20;   // too few studies to set beside the press
  const lean = maxBy(rows, r => r.l - r.w), away = maxBy(rows, r => r.w - r.l);
  const name = r => `<strong>${esc(r.name.toLowerCase())}</strong>`;
  return subTitle('What damage is reported?', g.pick) + `<div id="lens-damage">
    ${answer(`${enough && rows[0].l >= Math.max(...rows.map(r => r.l)) ? 'Both sources' : 'Press and official records'} name ${name(rows[0])} most.` +
      (enough && lean.l > lean.w && lean !== rows[0] ? ` Studies pay more attention to ${name(lean)} (${pct(lean.l)} against ${pct(lean.w)}).` : '') +
      (enough && away.w > away.l && away !== rows[0] ? ` The press pays more attention to ${name(away)} (${pct(away.w)} against ${pct(away.l)}).` : ''))}
    ${pairChart(rows, 'Damage')}
    <p class="in-caveat">A mention can be a risk or a repair as well as damage done. It does not show how often damage occurs.</p></div>`;
}

// One line per region: how much of its press record is about illegal mining and damage, and the damage named most.
const REGION_SORTS = [['n','Region'],['illegal','Illegal or unregulated'],['damage','Mentions damage'],['most','Damage named most']];
function regionView(ctx, q) {
  const sort = valid(REGION_SORTS, q.sort);
  const rows = WORLD_REGIONS.map(name => {
    const list = getRows(ctx.watch,name), rate = test => share(count(list,test),list.length) || 0;
    const [kind, filter, test] = maxBy(DAMAGE, d => rate(d[2]));
    return {name, n:list.length, illegal:rate(r => r.illicit), damage:rate(r => has(r,'stages','Impacts')), kind, filter, most:rate(test)};
  }).filter(r => r.n).sort((a,b) => b[sort] - a[sort]);
  const cell = (r, filter, x, label) => `<td>${tipLink({...press,region:r.name,...filter}, `${r.name}, ${label}: ${ofTotal(Math.round(x*r.n/100), r.n)}`, `<span class="in-meter" aria-hidden="true"><i class="m1" style="width:${x}%"></i></span><b>${pct(x)}</b>`)}</td>`;
  const body = rows.map(r => `<tr><th scope="row">${archive({...press,region:r.name},esc(r.name))}<small>${fmt(r.n)} records</small></th>
    ${cell(r,{illegal:'yes'},r.illegal,'illegal or unregulated')}${cell(r,{stage:'Impacts'},r.damage,'damage')}
    <td>${tipLink({...press,region:r.name,...r.filter}, `${r.name}, ${r.kind.toLowerCase()}: ${ofTotal(Math.round(r.most*r.n/100), r.n)}`, esc(r.kind))} <small>${pct(r.most)}</small></td></tr>`).join('');
  const big = rows.filter(r => r.n >= 200), ill = maxBy(big, r => r.illegal), dam = maxBy(big, r => r.damage);
  return subTitle('How do regions differ?') + `<div id="lens-by-region">
    ${answer(`Illegal or unregulated mining is mentioned most in <strong>${esc(ill.name)}</strong> (${pct(ill.illegal)}), and damage in <strong>${esc(dam.name)}</strong> (${pct(dam.damage)}).`)}
    ${table(REGION_SORTS.map(([key,label]) => button('sort', key, `${label}<span aria-hidden="true">${key === sort ? ' ↓' : ''}</span>`, key === sort ? 'in-sort on' : 'in-sort')),body,'Press and official records by region','in-regions')}
    <p class="in-caveat">Share of each region’s press and official records. Select a heading to sort, or a bar to open its records.</p></div>`;
}

// The full tables, folded under the charts.
const LENSES = [['framework','Topics and kinds of impact'],['impacts','Kinds of damage'],['compare','Themes']];
function detailView(ctx,q) {
  const unep = UNEP.map(u => `<tr><th scope="row">${u.n}. ${esc(u.label)}<small>“${esc(u.quote)}”</small></th>${[[press,ctx.watch],[studies,ctx.literature]].map(([f,rows]) => {
    const n = tally(rows,'unep',u.n); return `<td>${numberLink({...f,unep:u.n},n,u.label)}</td>`; }).join('')}</tr>`).join('');
  return subTitle('Full tables and methods') + `<div class="in-folds">` +
    more('Every topic by region', select('lens','Read the table by',LENSES,valid(LENSES,q.lens)) + matrix(ctx,valid(LENSES,q.lens)), 'id="lens-regions"') +
    enforcementTable(ctx) +
    more('Records by UNEP’s six fronts for action', `<p>Fronts and quotes are from UNEP’s ${UNEP_REPORT.year} report <a href="${esc(UNEP_REPORT.url)}"><cite>${esc(UNEP_REPORT.title)}</cite></a>. Counts are records whose topics or titles bear on a front. They do not assess whether any country acts on it.</p>` +
      table(['Front','Press and official','Studies'],unep,'Records by UNEP front','in-unep'), 'id="lens-unep"') +
    more('How the records are read', `<p><b>Topics and damage.</b> Press and official records are tagged by keyword rules in topics and titles. Study tags mix the coding of Park et al. (2026), machine-assisted coding and keyword rules. Deaths and injuries are read by hand.</p>
      <p><b>Benefits.</b> Read by hand, and the review is ongoing, so other records may also describe benefits. Neither the size of a benefit nor the net effect is estimated.</p>
      <p><b>Enforcement.</b> Seizure, arrest, case and fine are matched by rule in each record’s English title and summary, sentence by sentence. Wording that is negated (no arrests), possible (could be fined) or only asked for (demanded the seizure) is skipped. A hand check of 180 matches found about one in ten wrong. Convictions and sentences were read one by one${ctx.enforcement?.reviewed ? ` (list reviewed ${esc(dateLabel({date: ctx.enforcement.reviewed}))})` : ''}. ${esc(ctx.enforcement?.about || '')}</p>
      <p>A raid is reported the day it happens. A verdict comes years later and draws less coverage. The figures show what the records hold, not court statistics.</p>`, 'id="lens-methods"') + `</div>`;
}

// How far reported enforcement goes. Of the watch records that use illegal or unregulated wording, the share that
// report each step, from seizure to sentence, set beside what the laws on the Policies page allow. Seizure, arrest,
// case and fine are indexed by rule; convictions and sentences come from a list read by hand (lenses/enforcement.json).
const STEP_NOTES = {'Seizure': 'Equipment, vehicles or sand taken', 'Arrest': 'Arrest, detention or custody', 'Case or charge': 'Case filed, charge or prosecution', 'Fine': 'Fine or penalty imposed', 'Conviction or sentence': 'A court convicts or jails someone'};
const stepCount = (rows, steps) => ({n: rows.length, k: Object.fromEntries(steps.map(s => [s, count(rows, r => r.steps.includes(s))])), none: count(rows, r => !r.steps.length)});
function enforcementCountries(ctx) {
  const {steps, prison} = ctx.enforcement, groups = new Map();
  for (const r of ctx.watch) if (r.illicit) for (const c of r.countries) { if (!groups.has(c)) groups.set(c, []); groups.get(c).push(r); }
  return [...groups].filter(([, rows]) => rows.length >= 100).map(([name, rows]) => ({name, ...stepCount(rows, steps), prison: prison.includes(name)}))
    .sort((a, b) => b.n - a.n || byName(a, b));
}
function enforcementView(ctx, q) {
  const info = ctx.enforcement, title = 'How far does enforcement go?';
  const base = ctx.watch.filter(r => r.illicit);
  if (!info?.steps?.length || !base.length) return subTitle(title) + noData('No enforcement steps are indexed.');
  const steps = info.steps, countries = enforcementCountries(ctx), place = countries.find(c => c.name === q.where);
  const t = place || stepCount(base, steps), rate = s => share(t.k[s], t.n), lower = s => s.toLowerCase();
  const filter = {layer: WATCHED, illegal: 'yes', ...(place ? {country: place.name} : {})};
  const most = maxBy(steps, rate), least = maxBy(steps, s => -rate(s));
  const scale = Math.ceil(Math.max(...steps.map(rate), 1) / 10) * 10;
  const law = place ? (place.prison ? `The laws read for ${esc(place.name)} provide prison.` : `The laws read for ${esc(place.name)} do not mention prison; another law may.`)
    : `The laws of ${fmt(info.prison.length)} of ${fmt(info.lawsRead)} countries provide prison.`;
  const ladder = steps.map(s => { const row = `<span class="in-step">${esc(s)}<small>${esc(STEP_NOTES[s] || '')}</small></span>
    <span class="in-meter" aria-hidden="true"><i class="m1" style="width:${(rate(s) / scale * 100).toFixed(1)}%"></i></span><strong>${pct(rate(s))}</strong>`;
    return `<li>${t.k[s] ? tipLink({...filter, step: s}, `${s}${place ? ', ' + place.name : ''}: ${ofTotal(t.k[s], t.n)}`, row) : `<div>${row}</div>`}</li>`; }).join('');
  return subTitle(title, select('where', 'Country', [['', 'All countries'], ...countries.map(c => [c.name, c.name])], place?.name || '')) + `<div id="lens-steps">
    ${answer(`<strong>${esc(most)}</strong> is reported most (${pct(rate(most))}) and <strong>${esc(lower(least))}</strong> least (${pct(rate(least))}). ${pct(share(t.none, t.n))} of records report no step at all.`)}
    <div class="in-simple"><ol class="in-ladder" aria-label="Share of records reporting each enforcement step">${ladder}</ol></div>
    <p class="in-caveat">Share of ${fmt(t.n)} press and official records${place ? ` from ${esc(place.name)}` : ''} on illegal or unregulated mining. ${law} <a href="${esc(href('/policies/insights'))}">See the laws</a></p></div>`;
}
function enforcementTable(ctx) {
  if (!ctx.enforcement?.steps?.length) return '';
  const {steps} = ctx.enforcement, countries = enforcementCountries(ctx);
  const body = countries.map(c => `<tr><th scope="row">${archive({...press, illegal:'yes', country:c.name}, esc(c.name))}</th><td class="in-plain">${fmt(c.n)}</td>${steps.map(s => { const x = share(c.k[s], c.n);
    return `<td style="--intensity:${Math.min(1, x / 40).toFixed(3)}">${numberLink({...press, illegal:'yes', country:c.name, step:s}, c.k[s], `${c.name}, ${s}, out of ${fmt(c.n)}`, percent(x))}</td>`; }).join('')}<td class="in-plain">${c.prison ? 'Yes' : 'Not found'}</td></tr>`).join('');
  return countries.length ? more('Enforcement by country', `<p>Countries with at least 100 press and official records on illegal or unregulated mining. “Not found” means the laws read here do not mention prison; another law may.</p>` +
    table(['Country','Records',...steps.map(s => esc(s)),'Prison in the laws read'], body, 'Enforcement steps by country', 'in-matrix in-steps'), 'id="lens-steps-table"') : '';
}

// Share of each year's press and official records on four topics. Shares, not counts, so that years with more
// collected records do not look busier for that reason alone.
const YEAR_THEMES = [['Illegal extraction','Illegal mining'],['Enforcement & penalties','Enforcement'],['Livelihoods & community conflict','Community conflict'],['Violence & intimidation','Violence']];
function themeYears(ctx, q) {
  const region = valid(regionOptions, q.region), byYear = new Map();
  for (const r of getRows(ctx.watch, region)) { const y = year(r); if (y >= 2010) { if (!byYear.has(y)) byYear.set(y,[]); byYear.get(y).push(r); } }
  const ys = [...byYear.keys()].filter(y => byYear.get(y).length >= 25).sort();
  const head = subTitle('What does the press write about, year by year?', select('region','World region',regionOptions,region));
  if (ys.length < 3) return head + `<div id="lens-enforcement">${noData('Too few years with 25 or more records. Try another region.')}</div>`;
  const lines = YEAR_THEMES.map(([theme,name],i) => ({theme, name, i, pts: ys.map(y => { const list = byYear.get(y), n = stats(list,theme); return {y, n, total:list.length, p:share(n,list.length)}; })}));
  const full = ys.filter(y => y <= ctx.last), k = Math.min(5, Math.floor(full.length/2)), early = full.slice(0,k), late = full.slice(-k);
  const rate = (t, list) => share(list.reduce((n,y)=>n+stats(byYear.get(y),t),0), list.reduce((n,y)=>n+byYear.get(y).length,0));
  const change = k ? maxBy(lines.map(l => ({...l, a:rate(l.theme,early), b:rate(l.theme,late)})), l => Math.abs(l.b-l.a)) : null;
  const lead = maxBy(lines, l => rate(l.theme, full.length ? full : ys)), span = list => list.length > 1 ? `${list[0]}–${list.at(-1)}` : list[0];
  const said = `<strong>${esc(lead.name)}</strong> leads${lines.every(l => l === lead || l.pts.every((d,j) => d.p <= lead.pts[j].p)) ? ' every year' : ' overall'}. ` + (!change ? '' : Math.abs(change.b-change.a) < 5 ? `The mix has barely changed: no topic moved by more than ${Math.ceil(Math.abs(change.b-change.a))} percentage points between ${span(early)} and ${span(late)}.` :
    `${change.name === lead.name ? 'It' : `The largest change is in ${esc(change.name.toLowerCase())}, which`} went from ${pct(change.a)} in ${span(early)} to ${pct(change.b)} in ${span(late)}.`);
  const narrow = innerWidth < 620, W = narrow ? 360 : 1000, H = narrow ? 300 : 360, L = narrow ? 32 : 44, R = narrow ? 108 : 170, T = 12, B = 28, fs = narrow ? 11 : 13;
  const top = Math.max(10, Math.ceil(Math.max(...lines.flatMap(l => l.pts.map(d => d.p)))/10)*10), step = top > 50 ? 20 : 10;
  const X = y => L + (y-ys[0])/(ys.at(-1)-ys[0])*(W-L-R), Y = p => T + (1-p/top)*(H-T-B);
  const grid = Array.from({length:Math.floor(top/step)+1},(_,i)=>i*step).map(p => `<line x1="${L}" x2="${W-R}" y1="${Y(p)}" y2="${Y(p)}"/><text x="${L-7}" y="${Y(p)+4}" text-anchor="end">${p}%</text>`).join('') +
    ys.filter(y => y % (narrow ? 5 : 2) === 0).map(y => `<text x="${X(y)}" y="${H-6}" text-anchor="middle">${y}</text>`).join('');
  // End labels keep a line apart where two topics finish close together.
  const ends = lines.map(l => ({l, y:Y(l.pts.at(-1).p)+4})).sort((a,b) => a.y-b.y);
  ends.forEach((e,i) => { if (i && e.y < ends[i-1].y+fs+3) e.y = ends[i-1].y+fs+3; });
  const label = new Map(ends.map(e => [e.l, e.y]));
  const draw = l => `<g class="in-line l${l.i}"><path d="${l.pts.map((d,i) => `${i?'L':'M'}${X(d.y).toFixed(1)},${Y(d.p).toFixed(1)}`).join('')}"/>${l.pts.map(d => { const tip = `${l.name}, ${d.y}${d.y > ctx.last ? ' so far' : ''}\n${ofTotal(d.n,d.total)}`, at = `cx="${X(d.y).toFixed(1)}" cy="${Y(d.p).toFixed(1)}"`;
      return tipLink({...press,theme:l.theme,region,from:d.y,to:d.y}, tip, `<circle class="hit" ${at} r="${narrow ? 9 : 14}"/><circle ${at} r="${narrow ? 2.6 : 4}"/>`); }).join('')}
    <text x="${W-R+9}" y="${label.get(l).toFixed(1)}">${esc(narrow && l.name === 'Community conflict' ? 'Conflict' : l.name)} ${pct(Math.round(l.pts.at(-1).p))}</text></g>`;
  return head + `<div id="lens-enforcement">${answer(said)}
    <svg class="in-lines" viewBox="0 0 ${W} ${H}" style="font-size:${fs}px" role="group" aria-label="Share of each year’s press and official records on four topics"><g class="grid">${grid}</g>${lines.map(draw).join('')}</svg>
    <p class="in-caveat">Share of each year’s press and official records${region ? ` on ${esc(region)}` : ''}, for years with at least 25. A record can cover several topics. Select a point to open its records.</p></div>`;
}

// Rivers named in the most press and official records. Seas, coasts and lakes are left out.
function riversView(ctx, q) {
  const region = valid(regionOptions, q.region), rivers = new Map();
  for (const r of getRows(ctx.watch, region)) for (const v of unique(r.rivers)) {
    if (!v || NOT_RIVER.test(v)) continue;
    if (!rivers.has(v)) rivers.set(v,[]);
    rivers.get(v).push(r);
  }
  const all = q.rall === 'yes', ranked = m => [...m].sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
  const list = [...rivers].sort((a,b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).slice(0, all ? 30 : 10)
    .map(([name,rows]) => ({name, rows, n:rows.length, countries:ranked(tallyBy(rows, r => r.countries)), themes:ranked(tallyBy(rows, facets)).slice(0,2)}));
  const head = subTitle('Which rivers are named most?', select('region','World region',regionOptions,region));
  if (!list.length) return head + noData('No river is named for this selection.');
  const max = list[0].n, homes = tallyBy(list, r => r.countries.slice(0,1)), home = ranked(homes)[0], k = homes.get(home), next = list[1];
  const said = `The <strong>${esc(list[0].name)}</strong> is named in ${fmt(max)} records${next ? max/next.n >= 1.2 ? `, ${(max/next.n).toFixed(1)} times as many as the ${esc(next.name)}` : `, just ahead of the ${esc(next.name)} (${fmt(next.n)})` : ''}.${list.length > 2 && k > list.length/2 ? ` ${k === list.length ? `All ${k}` : `${fmt(k)} of these ${list.length}`} rivers are mostly reported from ${/^United/.test(home) ? 'the ' : ''}${esc(home)}.` : ''}`;
  return head + `<div id="lens-rivers">${answer(said)}
    <div class="in-simple">${list.map(r => barRow({name:r.name, note:r.countries.slice(0,3).join(', '), x:r.n/max*100, text:fmt(r.n), filter:{...press,river:r.name,region}, tip:`${r.name}: ${fmt(r.n)} records\nMostly on ${r.themes.map(t => tagLabel(t).toLowerCase()).join(' and ')}`})).join('')}</div>
    ${rivers.size > 10 ? `<div class="in-bottom">${button('rall', all?'':'yes', all?'Show ten rivers −':`Show ${Math.min(30,rivers.size)} rivers +`)}</div>` : ''}
    <p class="in-caveat">Press and official records that name each river. More records can mean more reporting, not more mining.</p></div>`;
}

function coverageView(ctx,q) {
  const choices = [['','All countries'],['watch','Watch records only'],['literature','Literature only'],['both','Both collections']];
  const mode = valid(choices,q.coverage);
  const rows = unique(ctx.records.flatMap(r => r.countries)).map(name => {
    const a = tally(ctx.watch,'countries',name), b = tally(ctx.literature,'countries',name);
    return {name,a,b,kind:a&&b?'both':a?'watch':'literature'};
  }).sort((x,y) => y.a+y.b-x.a-x.b || byName(x,y));
  const sub = rows.filter(r => !mode || mode === r.kind);
  const full = `<p>${fmt(count(rows,r => r.kind==='both'))} countries have both press or official records and studies, ${fmt(count(rows,r => r.kind==='watch'))} have press or official records only${count(rows,r => r.kind==='literature') ? ` and ${fmt(count(rows,r => r.kind==='literature'))} have studies only` : ''}.</p>${select('coverage','Country coverage',choices,mode)}` +
    (sub.length ? table(['Country','Press and official','Studies'],sub.map(r => `<tr><th scope="row">${esc(r.name)}</th><td>${numberLink({country:r.name,layer:WATCHED},r.a,r.name)}</td><td>${numberLink({country:r.name,layer:RESEARCH},r.b,r.name)}</td></tr>`).join(''),'Coverage by country') : noData('No countries in this group.'));
  return more('Every country, with its records and studies', full, 'id="lens-countries"');
}
function gapsView(ctx, q) {
  const lag = researchLag(ctx), all = q.gall === 'yes', head = subTitle('Where is research missing?');
  if (!lag.length) return head + noData('Every country with 30 or more records has at least two studies.');
  return head + `<div id="lens-gaps">${answer(`<strong>${fmt(lag.length)} ${lag.length === 1 ? 'country has' : 'countries have'}</strong> at least 30 press or official records and no more than one study.`)}
    <div class="in-simple">${lag.slice(0, all ? lag.length : 10).map(r => barRow({name:r.name, note:r.b === 1 ? '1 study' : 'no study', x:r.a/lag[0].a*100, text:fmt(r.a), filter:{...press,country:r.name}, tip:lagTip(r)})).join('')}</div>
    ${lag.length > 10 ? `<div class="in-bottom">${button('gall', all?'':'yes', all?'Show ten −':`Show all ${lag.length} +`)}</div>` : ''}
    <p class="in-caveat">Number of press and official records. A missing study can be a gap in this archive as well as in the science.</p></div>`;
}
function sourcesDetail(ctx, q) {
  const {region, a, b, rows} = pairOf(ctx, q), themes = rows.map(r => [r.name, tagLabel(r.name)]);
  let basins = '';
  if (rows.length) {
    const theme = valid(themes, q.topic);
    const body = ctx.basins.filter(x => x.id !== 'global').map(basin => ({basin, lists:[a,b].map(s => s.rows.filter(r => r.basins.includes(basin.id)))})).filter(x => x.lists.every(l => l.length >= 20)).map(({basin,lists}) => {
      const hits = lists.map(g => stats(g,theme)), rates = hits.map((k,i) => share(k,lists[i].length));
      return `<tr><th scope="row">${esc(basin.name)}</th>${[a,b].map((s,i) => `<td>${numberLink({...s.filter,basin:basin.id,theme},hits[i],s.name + ' · ' + basin.name,percent(rates[i]))} <small>${fmt(hits[i])} / ${fmt(lists[i].length)}</small></td>`).join('')}<td>${delta(rates[1]-rates[0])}</td></tr>`; }).join('');
    if (body) basins = more('One topic, basin by basin', select('topic','Topic',themes,theme) + `<p>${a.name} and ${b.name.toLowerCase()} records${region ? ` on ${esc(region)}` : ''}, in basins with at least 20 of each. The difference is in percentage points.</p>` + table(['Basin or region',a.name,b.name,'Difference'],body,'Comparison by basin'), 'id="lens-basins"');
  }
  return folds(coverageView(ctx, q) + basins + more('How sources are counted', `<p><b>Sources.</b> The countries listed are those a source’s records name, not where it is based. Names are read without the notes sometimes added to them (a news agency, a web address), so editions and syndicated reports count together.</p>
    <p><b>Topics.</b> Topic tags come from titles, topics and materials. News and official records come from the country and basin collections, research from the literature collection. Each share divides the records on a topic by all records of that kind. Dates, languages and places differ between the kinds, which can affect the comparison.</p>`, 'id="lens-sources-method"'));
}

// Every outlet, agency and journal the records come from (owner, 21 December 2026). An outlet's countries are the
// countries its records name, not where it is based, which the records do not state.
const OUTLET_TYPES = [['', 'All types'], ['News', 'News'], ['Official', 'Official'], ['Research', 'Research'], ['other', 'Other']];
const MAIN_TYPES = ['News', 'Official', 'Research'];
function outletsView(ctx, q) {
  const type = valid(OUTLET_TYPES, q.otype), region = valid(regionOptions, q.oregion);
  const ofKind = (r, v) => !v || (v === 'other' ? !MAIN_TYPES.includes(r.category) : r.category === v), ofType = r => ofKind(r, type);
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
  const total = all.reduce((t, o) => t + o.n, 0), single = count(all, o => o.n === 1);
  const inScope = r => r.outlet && (!region || r.regions.includes(region)) && (!country || r.countries.includes(country));
  const kinds = OUTLET_TYPES.map(([v,name]) => [v, `${name === 'All types' ? 'All' : name} <span>${fmt(count(ctx.records, r => inScope(r) && ofKind(r,v)))}</span>`]);
  const controls = select('oregion', 'World region', regionOptions, region) + select('ocountry', 'Country', countryList, country) +
    `<label class="in-choice in-find"><span class="sr">Find a source</span><input type="search" data-param="oq" value="${esc(q.oq || '')}" placeholder="Find a source" aria-label="Find a source"></label>`;
  const head = subTitle('Who are the sources?', controls) + `<div class="in-kinds">${choose('otype','Source type',kinds,type)}</div>`;
  if (!all.length) return head + noData('No records match. Try another type or region.');
  const lead = all[0];
  const said = answer(`${fmt(total)} records come from <strong>${fmt(all.length)} ${all.length === 1 ? 'source' : 'sources'}</strong>.${all.length > 1 ? ` The largest is ${esc(lead.name)} (${pct(share(lead.n, total))} of records).` : ''}${single > 1 ? ` ${fmt(single)} sources appear only once.` : ''}`);
  const limit = Math.max(10, Math.min(Number(q.on) || 10, shown.length)), max = shown[0]?.n || 1;
  const ranked = (m, k) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, k);
  const filters = name => ({source: name, country, region, ...(type && type !== 'other' ? {category: type} : {})});
  const row = o => {
    const cs = ranked(o.countries, 2).map(([c]) => c), extra = o.countries.size - cs.length;
    return barRow({name: o.name, note: [ranked(o.types, 1)[0][0], ranked(o.languages, 1).map(([l]) => l)[0], cs.join(', ') + (extra > 0 ? ` and ${extra} more` : '')].filter(Boolean).join(' · '), x: o.n / max * 100, text: fmt(o.n), filter: filters(o.name),
      tip: `${o.name}: ${fmt(o.n)} ${o.n === 1 ? 'record' : 'records'}${o.last ? `, ${o.first === o.last ? o.first : `${o.first}–${o.last}`}` : ''}\n${ranked(o.countries, 6).map(([c, n]) => `${c} ${fmt(n)}`).join(', ')}`});
  };
  const list = shown.length ? `<div class="in-simple">${shown.slice(0, limit).map(row).join('')}</div>` : noData(`No source name contains “${esc(q.oq)}”.`);
  const step = shown.length > limit ? button('on', String(limit + 50), `Show ${fmt(Math.min(50, shown.length - limit))} more of ${fmt(shown.length)} +`) : '';
  return head + `<div id="lens-outlets">${said}${list}<div class="in-bottom">${step}${limit > 10 ? button('on', '', 'Show ten −') : ''}</div>
    <p class="in-caveat">Number of records. The countries are those its records name. Select a source to open them.</p></div>`;
}

const SECTIONS = {
  findings: [findings],
  reported: [topicsView, damageView, benefitsView, benefitPlaces, enforcementView, regionView, detailView],
  sources: [outletsView, comparison, gapsView, sourcesDetail],
  time: [themeYears, trends, timeDetail],
  places: [riversView, placeHistory, placesDetail],
  volumes: [scaleView, agreeView, measuresView, volumesDetail],
  demand: [(ctx, q) => demandView(ctx, q, pairChart), overTime, demandTables],
  countries: []   // drawn by compare.js through the mount callback
};

export function insightsPage(view,state,stages,domains,downloadMix,mount={}) {
  const {anchor,params} = route();
  const moved = MOVED[anchor];
  const tab = moved ? moved[0] : valid(tabs,anchor);
  const i = tabs.findIndex(([key])=>key===tab), next = tabs[i+1];
  let q = moved ? {...(moved[2] || {})} : {...params};
  delete q.record;
  const {records,archive: data,benefits,registry} = state;
  const ctx = {records, benefits, canDownload: Boolean(downloadMix), stages, domains, basins: registry.basins, figureInfo: data.figures, demand: data.demand, enforcement: data.enforcement, last: Number(data.updated.slice(0,4))-1,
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
  const root=view.querySelector('.insights');
  const tip = document.createElement('div'); tip.className='in-tip'; tip.hidden=true; tip.setAttribute('aria-hidden','true'); root.append(tip);
  const showTip = e => { const el = e.target.closest?.('[data-tip]'); tip.hidden = !el; if (!el) return;
    tip.textContent = el.dataset.tip;
    const at = (el.querySelector('.in-meter i') || el).getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width/2 - w/2)) + 'px';
    tip.style.top = (at.top - h - 8 > 80 ? at.top - h - 8 : at.bottom + 8) + 'px'; };
  for (const type of ['pointerover','focusin']) root.addEventListener(type, showTip);
  for (const type of ['pointerleave','focusout']) root.addEventListener(type, () => { tip.hidden = true; });
  const sheet=root.querySelector('.in-sheet');
  // Folded tables stay open when a filter redraws the section, and an address that names one opens it.
  const unfold = ids => { for (const id of ids) sheet.querySelector(`details[id="${id}"]`)?.setAttribute('open',''); };
  const redraw=()=>{ const open=[...sheet.querySelectorAll('details[id][open]')].map(d=>d.id); sheet.innerHTML=draw(ctx,q); unfold(open); tip.hidden=true; };
  if (mount[tab]) { mount[tab](sheet); return; }
  redraw();
  unfold([moved?.[1], q.lens && 'lens-regions']);
  // The page scrolls to the top after drawing, so move to the figure once that is done.
  if (moved?.[1]) setTimeout(() => { const el = document.getElementById(moved[1]); (el?.closest('details') || el?.closest('.in-figure'))?.scrollIntoView(); });
  function update(key, value, previous) {
    if(key==='section'){ location.hash=tabLink(value); return; }
    if(key==='download'){
      if(!downloadMix)return;
      const theme = valid(ctx.themes.map(t=>[t,t]),q.theme||'Enforcement & penalties');
      const d = countryMix(ctx.news,theme,ctx.last,q.span==='3'?3:5);
      const data=d.rows.flatMap(r=>r.samples.flatMap((g,i)=>g.map(x=>[r.name,x.gid,year(x),x.themes.includes(theme)?1:0,r.weight[i],x.url])));
      downloadMix([['Country','Record ID','Year',theme,'Period country weight','Source URL'],...data]);return;
    }
    if(key==='pair'||key==='region'){delete q.topic;delete q.all;delete q.rall;}
    if(key==='basin'){delete q.country;delete q.all;}
    if(key==='country')delete q.all;
    if(key==='otype'||key==='oregion'){delete q.ocountry;delete q.on;}
    if(key==='ocountry'||key==='oq')delete q.on;
    if(key==='measure')delete q.mall;
    if(value) q[key]=value; else delete q[key];
    const control = previous.tagName==='SELECT'? '[data-param="'+key+'"]' : '[data-set="'+key+'"]';
    const nth = [...sheet.querySelectorAll(control)].indexOf(previous);
    const offset = previous.getBoundingClientRect().top;
    const oldY=window.scrollY;
    history.replaceState(null,'',href('/insights/'+tab,q));
    redraw();
    const options=[...sheet.querySelectorAll(control)];
    const active=options.find(el=>el.getAttribute('aria-pressed')==='true')||options.find(el=>el.dataset.value===value)||options[previous.tagName==='SELECT'?nth:0]||options[0];
    if(active){
      active.focus({preventScroll:true});
      if((/^[rgm]?all$/.test(key) && !value && oldY>200) || key==='region' || key==='sort')window.scrollBy(0,active.getBoundingClientRect().top-offset);
    }
  }
  root.addEventListener('change',e=>{if(e.target.dataset.param)update(e.target.dataset.param,e.target.value,e.target);});
  root.addEventListener('click',e=>{
    const el=e.target.closest('[data-set]');
    if(el)update(el.dataset.set,el.dataset.value,el);
  });
}
