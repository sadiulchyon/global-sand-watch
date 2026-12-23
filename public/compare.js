// Compare two countries (J. Best, 21 December 2026): everything the site holds on one country set beside another,
// in the order of the site's own pages: records, what they report, enforcement, sources, time, places, research,
// policies and sand demand. Every number and sentence is computed from the archive and the public policy list;
// nothing private from the policy analysis is shown (only document lists and the tool counts already on Policies).
import {esc, fmt, clip, href, WATCHED, RESEARCH} from './util.js';
import {IMPACT_NAMES, ENFORCEMENT_STEPS} from './core.js';
import {subjects as SUBJECTS} from './policy-data.js';

const STAGES = ['Drivers', 'Extent', 'Impacts', 'Management'];
const ENVIRONMENTS = ['River', 'Estuary & delta', 'Coast & sea', 'Lake & wetland', 'Land pit'];
const LAYERS = [['', 'All records'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];
// The policy list spells three countries differently from the records.
const POLICY_NAME = {'Cabo Verde': 'Cape Verde', 'Laos': 'Lao PDR', 'The Gambia': 'Gambia'};
const TOOLS = {prison: 'Prison terms', assessment: 'Environmental assessment first', seizure: 'Seizure of equipment',
  substitutes: 'Substitutes and recycling', export: 'Limits on sand exports', tracking: 'Electronic tracking', replenishment: 'Replenishment or sand budget study'};
const NOT_RIVER = /coast|ocean|\bsea\b|marine|lake|lagoon|gulf|bay\b|\bbank\b|shoal|strait|reef|harbou?r|beach|island|not named|unspecified|various|multiple|rivers\b/i;
const FEW = 30;   // below this many records, a country's shares are flagged as uncertain
const TYPE_ORDER = ['Statute', 'Amendment', 'Rules', 'Order', 'Gazette notice', 'Guideline', 'Court judgment', 'Audit', 'Report'];

const share = (n, d) => d ? 100 * n / d : 0;
const pct = v => v === 0 ? '0%' : v < .1 ? '<0.1%' : v < 10 ? v.toFixed(1) + '%' : Math.round(v) + '%';
const yearOf = r => Number((r.date || '').slice(0, 4)) || null;
const count = (rows, test) => rows.reduce((n, r) => n + (test(r) ? 1 : 0), 0);
const tally = (rows, values) => { const m = new Map(); for (const r of rows) for (const v of new Set(values(r))) if (v) m.set(v, (m.get(v) || 0) + 1); return m; };
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
const archiveLink = (filters, text, title) => `<a href="${esc(href('/archive', filters))}"${title ? ` title="${esc(title)}"` : ''}>${text}</a>`;
const big = v => v >= 1e9 ? (v / 1e9).toFixed(v >= 1e10 ? 0 : 1) + ' bn' : v >= 1e6 ? (v / 1e6).toFixed(v >= 1e7 ? 0 : 1) + ' m' : fmt(Math.round(v));
const opts = (list, value) => list.map(([id, name]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(name)}</option>`).join('');

// One country's facts, from the records and the policy list.
function profile(name, ctx, layer) {
  const all = ctx.records.filter(r => r.countries.includes(name));
  const rows = layer ? all.filter(r => r.layer === layer) : all;
  const watch = all.filter(r => r.layer === WATCHED), papers = all.filter(r => r.layer === RESEARCH);
  const illicit = watch.filter(r => r.illicit);
  const policy = ctx.policy.find(c => (POLICY_NAME[c.country] || c.country) === name);
  const docs = policy?.documents || [];
  const years = all.map(yearOf).filter(Boolean);
  const tools = Object.keys(TOOLS).filter(id => ctx.tools[id]?.has(policy?.id));
  return {name, all, rows, watch, papers, illicit, policy, docs, tools,
    first: years.length ? Math.min(...years) : null, last: years.length ? Math.max(...years) : null,
    placed: count(rows, r => r.place), outlets: new Set(all.map(r => r.outlet).filter(Boolean)).size,
    demand: ctx.demand?.countries?.[name] || null, prison: ctx.prison.has(name)};
}

// A row of the butterfly: country A's bar grows to the left of the label, country B's to the right.
function pair(label, a, b, {max, text = pct, linkA, linkB, note = ''} = {}) {
  const m = max ?? Math.max(a.v, b.v, 1e-9);
  const w = v => Math.min(100, 100 * v / m).toFixed(1);
  const value = (x, link) => { const t = x.t ?? text(x.v); return link && x.n ? archiveLink(link, t, x.title) : `<span>${t}</span>`; };
  return `<li class="cx-row"><span class="cx-v cx-va">${value(a, linkA)}</span><span class="cx-bar cx-ba"><i style="width:${w(a.v)}%"></i></span>
    <span class="cx-label">${label}${note ? `<small>${note}</small>` : ''}</span><span class="cx-bar cx-bb"><i style="width:${w(b.v)}%"></i></span><span class="cx-v cx-vb">${value(b, linkB)}</span></li>`;
}
const pairs = (items, caption) => `<ol class="cx-pairs"${caption ? ` aria-label="${esc(caption)}"` : ''}>${items.join('')}</ol>`;
const answer = html => `<p class="cx-answer">${html}</p>`;
const section = (id, title, body, note = '') => `<section class="cx-section" id="cx-${id}"><h2>${title}</h2>${body}${note ? `<p class="cx-note">${note}</p>` : ''}</section>`;

// Shares of each country's records that carry a value, and a sentence on the widest gap.
function shareRows(A, B, values, list, filterKey, layer, {noun = 'records', extra = {}} = {}) {
  const rate = (P, v) => ({n: count(P.rows, r => values(r).includes(v)), d: P.rows.length});
  const data = list.map(v => ({v, a: rate(A, v), b: rate(B, v)}));
  const gap = data.map(x => ({...x, g: share(x.a.n, x.a.d) - share(x.b.n, x.b.d)})).sort((x, y) => Math.abs(y.g) - Math.abs(x.g))[0];
  const max = Math.max(...data.flatMap(x => [share(x.a.n, x.a.d), share(x.b.n, x.b.d)]), 10);
  const link = (P, v) => ({country: P.name, [filterKey]: v, ...(layer ? {layer} : {}), ...extra});
  const items = data.map(x => pair(esc(x.v),
    {v: share(x.a.n, x.a.d), n: x.a.n, title: `${fmt(x.a.n)} of ${fmt(x.a.d)} ${noun}`},
    {v: share(x.b.n, x.b.d), n: x.b.n, title: `${fmt(x.b.n)} of ${fmt(x.b.d)} ${noun}`},
    {max, linkA: filterKey && link(A, x.v), linkB: filterKey && link(B, x.v)}));
  return {items, gap, data};
}
const gapSentence = (A, B, gap, what) => {
  if (!gap || Math.abs(gap.g) < 1) return `${esc(A.name)} and ${esc(B.name)} differ by less than one point on every ${what}.`;
  const [hi, lo, h, l] = gap.g > 0 ? [A, B, gap.a, gap.b] : [B, A, gap.b, gap.a];
  return `The widest gap is <strong>${esc(gap.v.toLowerCase())}</strong>: ${pct(share(h.n, h.d))} of ${esc(hi.name)}’s records against ${pct(share(l.n, l.d))} of ${esc(lo.name)}’s.`;
};

function glance(A, B) {
  const n = (P, v, filters, t) => ({v, n: v, t: t ?? fmt(v), title: `${P.name}: ${fmt(v)}`, filters});
  const row = (label, a, b, note) => pair(label, a, b, {text: fmt, linkA: a.filters, linkB: b.filters, note});
  const items = [
    row('Records', n(A, A.all.length, {country: A.name}), n(B, B.all.length, {country: B.name})),
    row('Press and official', n(A, A.watch.length, {country: A.name, layer: WATCHED}), n(B, B.watch.length, {country: B.name, layer: WATCHED})),
    row('Research papers', n(A, A.papers.length, {country: A.name, layer: RESEARCH}), n(B, B.papers.length, {country: B.name, layer: RESEARCH})),
    row('Policy documents', {v: A.docs.length, t: fmt(A.docs.length)}, {v: B.docs.length, t: fmt(B.docs.length)}),
    row('Sources', {v: A.outlets, t: fmt(A.outlets)}, {v: B.outlets, t: fmt(B.outlets)}, 'outlets, agencies and journals')
  ];
  const ratio = (x, y) => y ? x / y : Infinity;
  const press = P => P.papers.length ? `${fmt(Math.round(P.watch.length / P.papers.length))} press and official records per paper` : 'no research papers';
  const span = P => P.first ? `${P.first}–${P.last}` : 'no dated records';
  const more = A.all.length >= B.all.length ? [A, B] : [B, A], r = ratio(more[0].all.length, more[1].all.length);
  const said = `${esc(more[0].name)} has ${r === Infinity ? 'records where ' + esc(more[1].name) + ' has none' : r >= 1.05 ? `${r.toFixed(1)} times as many records as ${esc(more[1].name)}` : `about as many records as ${esc(more[1].name)}`}. ${esc(A.name)} has ${press(A)}; ${esc(B.name)} has ${press(B)}. Dated records run ${span(A)} for ${esc(A.name)} and ${span(B)} for ${esc(B.name)}.`;
  return section('glance', 'At a glance', answer(said) + pairs(items, 'Counts for each country'),
    'Bars on this row compare counts; all other bars compare each country’s shares, so a large and a small archive can be read side by side.');
}

// Detail that not every reader needs, folded inside its section.
const fold = (id, label, body) => `<details class="in-more" id="cx-fold-${id}"><summary>${label}</summary>${body}</details>`;

function reported(A, B, layer) {
  const stages = shareRows(A, B, r => r.stages || [], STAGES, 'stage', layer);
  const impacts = shareRows(A, B, r => r.impacts || [], IMPACT_NAMES, 'impact', layer);
  const env = shareRows(A, B, r => r.environments || [], ENVIRONMENTS, 'env', layer);
  const mat = shareRows(A, B, r => r.materialKinds || [], ['Sand', 'Gravel'], 'material', layer);
  const ben = shareRows(A, B, r => r.benefits?.length ? ['Benefit reported'] : [], ['Benefit reported'], '', layer);
  ben.items = ben.data.map(x => pair('Any benefit', {v: share(x.a.n, x.a.d)}, {v: share(x.b.n, x.b.d)}, {max: Math.max(10, ...ben.data.flatMap(x => [share(x.a.n, x.a.d), share(x.b.n, x.b.d)]))}));
  const block = (title, rows) => `<h3>${title}</h3>${pairs(rows.items, title)}`;
  return section('reported', 'What is reported',
    answer(`${gapSentence(A, B, impacts.gap, 'impact')} ${gapSentence(A, B, stages.gap, 'stage of the Park et al. (2026) pathway').replace('The widest gap is', 'Among pathway stages, it is')}`) +
    block('Pathway stage', stages) + block('Reported impacts', impacts) + fold('more', 'Environment, material and benefits', block('Environment', env) + block('Sand or gravel', mat) + block('Benefits', ben)),
    'Share of each country’s records. Stages, impacts, environments and materials are indexed by rule; benefits are a reviewed list. A record can carry several values.');
}

function enforcement(A, B) {
  const rate = (P, test, base) => ({v: share(count(base, test), base.length), n: count(base, test), title: `${fmt(count(base, test))} of ${fmt(base.length)}`});
  const base = {layer: WATCHED};
  const items = [
    pair('Illegal or unregulated', rate(A, r => r.illicit, A.watch), rate(B, r => r.illicit, B.watch),
      {max: 100, linkA: {...base, country: A.name, illegal: 'yes'}, linkB: {...base, country: B.name, illegal: 'yes'}, note: 'share of press and official records'}),
    pair('Deaths or injuries', rate(A, r => r.harm?.length, A.watch), rate(B, r => r.harm?.length, B.watch),
      {max: Math.max(10, rate(A, r => r.harm?.length, A.watch).v, rate(B, r => r.harm?.length, B.watch).v), linkA: {...base, country: A.name, harm: 'yes'}, linkB: {...base, country: B.name, harm: 'yes'}, note: 'share of press and official records'})
  ];
  const steps = ENFORCEMENT_STEPS.map(s => ({s, a: rate(A, r => r.steps?.includes(s), A.illicit), b: rate(B, r => r.steps?.includes(s), B.illicit)}));
  const max = Math.max(...steps.flatMap(x => [x.a.v, x.b.v]), 10);
  const ladder = steps.map(x => pair(esc(x.s), x.a, x.b, {max, linkA: {...base, country: A.name, illegal: 'yes', step: x.s}, linkB: {...base, country: B.name, illegal: 'yes', step: x.s}}));
  const last = ENFORCEMENT_STEPS.at(-1).toLowerCase(), first = ENFORCEMENT_STEPS[0].toLowerCase();
  const line = P => P.illicit.length ? `${pct(steps[0][P === A ? 'a' : 'b'].v)} report a ${first} and ${pct(steps.at(-1)[P === A ? 'a' : 'b'].v)} a ${last}` : 'no such records';
  const law = P => !P.policy ? `${esc(P.name)}’s laws are not yet in the Policies library` : P.prison ? `${esc(P.name)}’s laws provide prison` : `prison is not found in the laws read for ${esc(P.name)}`;
  const laws = A.policy && B.policy && A.prison === B.prison ? (A.prison ? 'Both countries’ laws provide prison.' : 'Prison is not found in the laws read for either country.') : `${law(A)}; ${law(B)}.`.replace(/^p/, 'P');
  const said = `Of ${esc(A.name)}’s records on illegal or unregulated mining, ${line(A)}; of ${esc(B.name)}’s, ${line(B)}. ${laws}`;
  return section('enforcement', 'Illegal mining and enforcement', answer(said) + pairs(items, 'Illegal mining and harm') +
    `<h3>How far enforcement goes</h3>` + pairs(ladder, 'Enforcement steps'),
    'Steps are shares of the records using illegal, unregulated or similar words. Seizure, arrest, case and fine are indexed by rule; convictions and deaths or injuries were read by hand. These are what the sources report, not court or health statistics.');
}

function sources(A, B) {
  const cats = ['News', 'Official', 'Research'];
  const mix = shareRows({...A, rows: A.all}, {...B, rows: B.all}, r => [r.category], cats, 'category', '');
  const list = (P, m, label) => `<div><h4 class="cx-${P === 'a' ? 'a' : 'b'}">${label}</h4><ol class="cx-list">${m.length ? m.map(([k, n]) => `<li><span>${esc(clip(k, 48))}</span><b>${fmt(n)}</b></li>`).join('') : '<li class="cx-none">None</li>'}</ol></div>`;
  const outs = P => top(tally(P.all, r => [r.outlet]), 5), langs = P => top(tally(P.all, r => [r.language]), 4);
  const lead = P => { const o = outs(P)[0]; return o ? `${esc(o[0])} (${fmt(o[1])})` : 'none'; };
  const said = `The largest single source is ${lead(A)} for ${esc(A.name)} and ${lead(B)} for ${esc(B.name)}. ${gapSentence({...A}, {...B}, mix.gap, 'source type')}`;
  return section('sources', 'Who reports it', answer(said) + pairs(mix.items, 'Source types') +
    fold('sources', 'Top sources and languages', `<div class="cx-cols"><div class="cx-col">${list('a', outs(A), `${esc(A.name)}: top sources`)}${list('a', langs(A), 'Languages')}</div>
      <div class="cx-col">${list('b', outs(B), `${esc(B.name)}: top sources`)}${list('b', langs(B), 'Languages')}</div></div>`));
}

function overTime(A, B, last) {
  const from = 2000, span = Array.from({length: last - from + 1}, (_, i) => from + i);
  const per = P => { const m = new Map(span.map(y => [y, 0])); for (const r of P.rows) { const y = yearOf(r); if (m.has(y)) m.set(y, m.get(y) + 1); } return span.map(y => m.get(y)); };
  const a = per(A), b = per(B), max = Math.max(...a, ...b, 1);
  const W = 720, H = 210, L = 40, R = 10, T = 10, Bm = 26, x = i => L + i * (W - L - R) / (span.length - 1), y = v => T + (1 - v / max) * (H - T - Bm);
  const path = s => s.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const grid = [0, .5, 1].map(f => Math.round(max * f)).map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${fmt(v)}</text>`).join('');
  const ticks = span.filter(yr => yr % 5 === 0).map(yr => `<text x="${x(yr - from)}" y="${H - 6}" text-anchor="middle">${yr}</text>`).join('');
  const peak = (s, P) => { const m = Math.max(...s); return m ? `${esc(P.name)} peaks in ${span[s.indexOf(m)]} (${fmt(m)})` : `${esc(P.name)} has no dated records since ${from}`; };
  const recent = s => s.slice(-5).reduce((t, v) => t + v, 0), whole = s => s.reduce((t, v) => t + v, 0);
  const late = (s, P) => whole(s) ? `${pct(share(recent(s), whole(s)))} of ${esc(P.name)}’s are from ${last - 4}–${last}` : '';
  const said = `${peak(a, A)}; ${peak(b, B)}. ${[late(a, A), late(b, B)].filter(Boolean).join(', and ')}.`;
  const svg = `<svg class="cx-time" viewBox="0 0 ${W} ${H}" role="img" aria-label="Records per year, ${esc(A.name)} and ${esc(B.name)}">
    <g class="cx-grid">${grid}${ticks}</g><path class="cx-la" d="${path(a)}"/><path class="cx-lb" d="${path(b)}"/></svg>`;
  return section('time', 'Over time', answer(said) + svg, 'Records per year of publication, from 2000. Years with more collecting look busier for that reason alone.');
}

function places(A, B, basinName) {
  const rivers = P => top(tally(P.rows, r => r.rivers.filter(v => !NOT_RIVER.test(v))), 6);
  const basins = P => top(tally(P.rows, r => r.basins), 4);
  const list = (P, m, cls, link) => `<ol class="cx-list">${m.length ? m.map(([k, n]) => `<li><a href="${esc(href('/archive', link(k)))}">${esc(clip(basinName(k), 40))}</a><b>${fmt(n)}</b></li>`).join('') : '<li class="cx-none">None named</li>'}</ol>`;
  const items = [pair('Placed on the map', {v: share(A.placed, A.rows.length), t: pct(share(A.placed, A.rows.length))}, {v: share(B.placed, B.rows.length), t: pct(share(B.placed, B.rows.length))},
    {max: 100, note: 'share of records with a local named site'})];
  const r = P => rivers(P)[0];
  const said = [A, B].map(P => r(P) ? `${esc(r(P)[0])} is the river named most for ${esc(P.name)} (${fmt(r(P)[1])} records)` : `no river is named for ${esc(P.name)}`).join('; ') + '.';
  const cols = (title, of, link) => `<div class="cx-cols">${[[A, 'a'], [B, 'b']].map(([P, cls]) => `<div class="cx-col"><h4 class="cx-${cls}">${esc(P.name)}: ${title}</h4>${list(P, of(P), cls, link(P))}</div>`).join('')}</div>`;
  return section('places', 'Places and rivers', answer(said) + cols('rivers named most', rivers, P => k => ({country: P.name, river: k})) +
    fold('basins', 'Basins and mapped records', pairs(items, 'Mapped records') + cols('basins', basins, P => k => ({country: P.name, basin: k}))));
}

function research(A, B) {
  const cited = P => P.papers.filter(r => Number.isFinite(r.citedBy)).sort((x, y) => y.citedBy - x.citedBy).slice(0, 3);
  const figs = P => count(P.papers, r => r.reported?.amount);
  const span = P => { const y = P.papers.map(yearOf).filter(Boolean); return y.length ? `${Math.min(...y)}–${Math.max(...y)}` : '—'; };
  const items = [
    pair('Papers', {v: A.papers.length, n: A.papers.length, t: fmt(A.papers.length)}, {v: B.papers.length, n: B.papers.length, t: fmt(B.papers.length)},
      {linkA: {country: A.name, layer: RESEARCH}, linkB: {country: B.name, layer: RESEARCH}}),
    pair('Report an extraction amount', {v: share(figs(A), A.papers.length), n: figs(A), title: `${figs(A)} of ${A.papers.length}`}, {v: share(figs(B), B.papers.length), n: figs(B), title: `${figs(B)} of ${B.papers.length}`},
      {note: 'share of papers'}),
    pair('Years published', {v: 0, t: span(A)}, {v: 0, t: span(B)})
  ];
  const list = (P, cls) => `<div class="cx-col"><h4 class="cx-${cls}">${esc(P.name)}: most cited</h4><ol class="cx-papers">${cited(P).map(r =>
    `<li><button type="button" class="link" data-gid="${esc(r.gid)}">${esc(clip(r.titleEn || r.title, 110))}</button><span>${esc(yearOf(r) || '')} · ${fmt(r.citedBy)} citations</span></li>`).join('') || '<li class="cx-none">No papers</li>'}</ol></div>`;
  const per = P => P.watch.length && P.papers.length ? P.papers.length / P.watch.length * 100 : 0;
  const said = A.papers.length + B.papers.length ? `For every 100 press and official records there are ${per(A).toFixed(1)} research papers on ${esc(A.name)} and ${per(B).toFixed(1)} on ${esc(B.name)}.` : 'Neither country has research papers in the archive yet.';
  return section('research', 'Research', answer(said) + pairs(items, 'Research papers') + fold('papers', 'Most cited papers', `<div class="cx-cols">${list(A, 'a')}${list(B, 'b')}</div>`),
    'Citation counts are from OpenAlex. A paper naming several countries counts for each.');
}

function policies(A, B) {
  const lib = P => href('/policies/library', {country: P.policy?.id});
  const by = (P, key) => tally(P.docs, d => key(d));
  const types = TYPE_ORDER.filter(t => A.docs.concat(B.docs).some(d => d.docType === t));
  const max = Math.max(1, ...types.flatMap(t => [by(A, d => [d.docType]).get(t) || 0, by(B, d => [d.docType]).get(t) || 0]));
  const typeRows = types.map(t => { const a = by(A, d => [d.docType]).get(t) || 0, b = by(B, d => [d.docType]).get(t) || 0;
    return pair(esc(t), {v: a, t: fmt(a)}, {v: b, t: fmt(b)}, {max}); });
  const subj = SUBJECTS.filter(([id]) => id !== 'enforcement');
  const sMax = Math.max(1, ...subj.flatMap(([id]) => [by(A, d => d.subjects || []).get(id) || 0, by(B, d => d.subjects || []).get(id) || 0]));
  const subjRows = subj.map(([id, label]) => { const a = by(A, d => d.subjects || []).get(id) || 0, b = by(B, d => d.subjects || []).get(id) || 0;
    return pair(esc(label), {v: a, t: fmt(a)}, {v: b, t: fmt(b)}, {max: sMax}); });
  const mark = (P, id) => P.policy ? (P.tools.includes(id) ? '<b class="cx-yes">Yes</b>' : '<span class="cx-no">Not found</span>') : '<span class="cx-no">—</span>';
  const tools = `<table class="cx-tools"><thead><tr><th scope="col">${esc(A.name)}</th><th scope="col">Tool in the rules</th><th scope="col">${esc(B.name)}</th></tr></thead><tbody>${Object.entries(TOOLS).map(([id, label]) =>
    `<tr><td>${mark(A, id)}</td><th scope="row">${esc(label)}</th><td>${mark(B, id)}</td></tr>`).join('')}</tbody></table>`;
  const dates = P => { const y = P.docs.map(d => Number((d.date || '').slice(0, 4))).filter(Boolean); return y.length ? `from ${Math.min(...y)} to ${Math.max(...y)}` : ''; };
  const line = P => P.policy ? `${esc(P.name)} has ${fmt(P.docs.length)} documents ${dates(P)} and ${P.tools.length} of ${Object.keys(TOOLS).length} tools` : `${esc(P.name)} is not yet in the policy library`;
  const head = `<p class="cx-links">${[A, B].map((P, i) => P.policy ? `<a class="cx-${i ? 'b' : 'a'}" href="${esc(lib(P))}">${esc(P.name)}’s documents →</a>` : '').join('')}</p>`;
  return section('policies', 'Policies', answer(line(A) + '; ' + line(B) + '.') + head +
    (types.length ? `<h3>Tools written into the rules</h3>${tools}` + fold('documents', 'Documents by type and subject', `<h3>Document types</h3>${pairs(typeRows, 'Document types')}<h3>Subjects covered</h3>${pairs(subjRows, 'Subjects')}`) : ''),
    'Counts of documents in the Policies library. “Not found” means the tool was not found in the documents read; it may sit in a law outside the library.');
}

function demand(A, B, data) {
  const d = P => P.demand && !P.demand.doubt ? P.demand : null;
  const f = data?.concreteFactor || 6.5;
  const val = (P, k) => { const x = d(P); if (!x) return null; if (k === 'per') return x.minerals && x.pop ? x.minerals / x.pop : null;
    if (k === 'concrete') return x.cement && x.kilns ? x.cement * f : null; if (k === 'recs') return x.minerals ? P.all.length / (x.minerals / 1e6) : null; return x[k] ?? null; };
  const rows = [
    ['minerals', 'Non-metallic minerals used', v => big(v) + ' t', 'a year; mostly sand, gravel and crushed rock'],
    ['per', 'Per person', v => v.toFixed(1) + ' t', 'non-metallic minerals a year'],
    ['concrete', 'Sand and gravel in concrete', v => big(v) + ' t', `a year; cement × ${f}`],
    ['gdp', 'GDP per person', v => '$' + fmt(Math.round(v)), 'US dollars'],
    ['urban', 'Urban population', v => v.toFixed(0) + '%', ''],
    ['recs', 'Records per million tonnes used', v => v.toFixed(v < 1 ? 2 : 1), 'how much reporting per unit of demand']
  ].map(([k, label, text, note]) => { const a = val(A, k), b = val(B, k);
    return pair(esc(label), {v: a ?? 0, t: a == null ? 'No data' : text(a)}, {v: b ?? 0, t: b == null ? 'No data' : text(b)}, {note}); });
  const pa = val(A, 'per'), pb = val(B, 'per'), ra = val(A, 'recs'), rb = val(B, 'recs');
  let said = 'Demand data are missing for one or both countries.';
  if (pa && pb) {
    const [hi, lo, h, l] = pa >= pb ? [A, B, pa, pb] : [B, A, pb, pa];
    said = `Each person in ${esc(hi.name)} uses ${h.toFixed(1)} t of non-metallic minerals a year, against ${l.toFixed(1)} t in ${esc(lo.name)}.`;
    if (ra && rb) { const [m, n, x, y] = ra >= rb ? [A, B, ra, rb] : [B, A, rb, ra]; said += ` Per tonne used, ${esc(m.name)} draws ${(x / y).toFixed(1)} times as many records as ${esc(n.name)}.`; }
  }
  return section('demand', 'Sand demand', answer(said) + pairs(rows, 'Sand demand'),
    `UN SDG indicator 12.2.2 (mean of 2019–2022), cement production and World Bank figures, as on the Insights <a href="${esc(href('/insights/demand'))}">Sand demand</a> tab.`);
}

export function showCompare(host, state, params, setParam) {
  const policy = state.policy;
  const ctx = {records: state.records, demand: state.archive.demand, policy: policy?.countries || [],
    prison: new Set((state.archive.enforcement?.prison || []).map(n => POLICY_NAME[n] || n)),
    tools: Object.fromEntries((policy?.insights?.tools || []).map(t => [t.id, new Set(t.countries)]))};
  const counts = top(tally(state.records, r => r.countries), 1000);
  const names = counts.map(([n]) => n);
  const choice = counts.slice().sort((a, b) => a[0].localeCompare(b[0])).map(([n, k]) => [n, `${n} (${fmt(k)})`]);
  const last = Number(state.archive.updated.slice(0, 4));
  const basinName = id => state.basinById[id]?.name || id;
  let a = names.includes(params.a) ? params.a : names[0], b = names.includes(params.b) && params.b !== a ? params.b : names.find(n => n !== a);
  let layer = LAYERS.some(([v]) => v === params.layer) ? params.layer : '';
  const root = document.createElement('div');
  root.className = 'compare';
  host.replaceChildren(root);
  const draw = () => {
    const A = profile(a, ctx, layer), B = profile(b, ctx, layer), open = [...root.querySelectorAll('details[open]')].map(d => d.id);
    root.innerHTML = `<header class="in-figure-head"><h2>Two countries side by side</h2></header>
      <form class="cx-pick" aria-label="Countries to compare">
        <label class="cx-a"><span>Country A</span><select name="a">${opts(choice, a)}</select></label>
        <button type="button" class="cx-swap" aria-label="Swap the two countries" title="Swap">⇄</button>
        <label class="cx-b"><span>Country B</span><select name="b">${opts(choice, b)}</select></label>
        <label class="cx-layer"><span>Records</span><select name="layer">${opts(LAYERS, layer)}</select></label>
      </form>
      <nav class="cx-jump" aria-label="Sections">${[['glance', 'At a glance'], ['reported', 'What is reported'], ['enforcement', 'Enforcement'], ['sources', 'Sources'], ['time', 'Over time'], ['places', 'Places'], ['research', 'Research'], ['policies', 'Policies'], ['demand', 'Sand demand']]
        .map(([id, t]) => `<a href="#cx-${id}" data-jump="${id}">${t}</a>`).join('')}</nav>
      <div class="cx-legend" aria-hidden="true"><span class="cx-a">${esc(a)}</span><span class="cx-b">${esc(b)}</span></div>
      ${[A, B].filter(P => P.rows.length < FEW).map(P => `<p class="cx-few">${esc(P.name)} has ${P.rows.length ? 'only ' + fmt(P.rows.length) : 'no'} ${layer === RESEARCH ? 'research papers' : layer === WATCHED ? 'press and official records' : 'records'} here, so its shares can swing widely.</p>`).join('')}
      ${glance(A, B)}${reported(A, B, layer)}${enforcement(A, B)}${sources(A, B)}${overTime(A, B, last)}${places(A, B, basinName)}${research(A, B)}${policies(A, B)}${demand(A, B, ctx.demand)}
      <p class="cx-foot">Counts refer to archive records; several sources can cover the same event. The Records menu applies to What is reported, Over time and Places.</p>`;
    for (const id of open) root.querySelector('#' + id)?.setAttribute('open', '');
  };
  draw();
  root.addEventListener('change', e => {
    const {name, value} = e.target;
    if (name === 'a') { if (value === b) b = a; a = value; }
    else if (name === 'b') { if (value === a) a = b; b = value; }
    else if (name === 'layer') layer = value;
    else return;
    const y = scrollY; draw(); scrollTo(0, y);
    setParam('a', a); setParam('b', b); setParam('layer', layer);
    root.querySelector(`[name="${name}"]`)?.focus({preventScroll: true});
  });
  root.addEventListener('click', e => {
    if (e.target.closest('.cx-swap')) { [a, b] = [b, a]; draw(); setParam('a', a); setParam('b', b); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) { e.preventDefault(); document.getElementById('cx-' + jump.dataset.jump)?.scrollIntoView({behavior: 'smooth', block: 'start'}); }
  });
}
