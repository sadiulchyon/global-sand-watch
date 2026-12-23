// Sand demand: outside data on construction minerals by country (lenses/sand-demand.json, via archive.demand),
// set beside the archive's record counts. Every sentence is computed from the data; nothing is hand-written.
import {esc, fmt, href, WATCHED, RESEARCH} from './util.js';

const answer = html => `<p class="in-takeaway">${html}</p>`;
const subTitle = (title, controls = '') => `<header class="in-figure-head"><h2>${title}</h2><div class="in-controls">${controls}</div></header>`;
const more = (label, body, id) => `<details class="in-more" id="${id}"><summary>${label}</summary><div class="in-notes">${body}</div></details>`;
const opts = (list, value) => list.map(([id, name]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(name)}</option>`).join('');
const select = (param, label, list, value) => `<label class="in-choice"><span class="sr">${label}</span><select data-param="${param}" aria-label="${label}">${opts(list, value)}</select></label>`;
const valid = (list, value) => list.some(([v]) => v === value) ? value : list[0][0];
const link = (country, text, layer = '') => `<a href="${esc(href('/archive', {country, ...(layer ? {layer} : {})}))}">${text}</a>`;
const pc = n => n === 0 ? '0%' : n < .05 ? '<0.1%' : n.toFixed(n < 10 ? 1 : 0) + '%';
const one = n => n < 10 ? n.toFixed(1) : fmt(Math.round(n));

const MEASURES = [['minerals', 'Construction minerals'], ['cement', 'Sand and gravel in concrete']];
const LAYERS = [['', 'All records'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];

function ranks(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2;
    i = j + 1;
  }
  return r;
}
function pearson(x, y) {
  const n = x.length, mx = x.reduce((s, v) => s + v, 0) / n, my = y.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return {r: sxy / Math.sqrt(sxx * syy), slope: sxy / sxx, icpt: my - sxy / sxx * mx};
}
export const spearman = (x, y) => pearson(ranks(x), ranks(y)).r;

// Rows: one per country with demand data, with its record counts in the chosen layer.
function rows(ctx, measure, layer) {
  const d = ctx.demand, count = new Map();
  for (const r of ctx.records) {
    if (layer && r.layer !== layer) continue;
    for (const c of new Set(r.countries || [])) count.set(c, (count.get(c) || 0) + 1);
  }
  const f = d.concreteFactor || 6.5;
  return Object.entries(d.countries).map(([name, c]) => {
    const total = measure === 'cement' ? (c.cement && c.kilns ? c.cement * f : null) : c.minerals;
    return {name, ...c, rec: count.get(name) || 0, total, per: total && c.pop ? total / c.pop : null};
  }).filter(r => r.total > 0 && !r.doubt);
}

// A log-log scatter in SVG. Points: {x, y, r, name, title, href, label}.
function scatter(points, {xLabel, yLabel, xFmt = v => fmt(v), yFmt = v => fmt(v), fit = null, logX = true, logY = true, narrow}) {
  const W = narrow ? 360 : 680, H = narrow ? 300 : 380, L = narrow ? 44 : 58, R = 14, T = 12, B = narrow ? 38 : 44;
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const tx = logX ? Math.log10 : v => v, ty = logY ? Math.log10 : v => v;
  const pad = (a, b, k) => [a - (b - a) * k, b + (b - a) * k];
  const [x0, x1] = pad(tx(Math.min(...xs)), tx(Math.max(...xs)), .04), [y0, y1] = pad(ty(Math.min(...ys)), ty(Math.max(...ys)), .06);
  const X = v => L + (tx(v) - x0) / (x1 - x0) * (W - L - R), Y = v => T + (1 - (ty(v) - y0) / (y1 - y0)) * (H - T - B);
  const ticks = (a, b, log) => {
    if (!log) { const step = (b - a) > 60 ? 20 : 10, out = []; for (let v = Math.ceil(a / step) * step; v <= b; v += step) out.push(v); return out; }
    const out = []; for (let e = Math.floor(a); e <= Math.ceil(b); e++) for (const m of [1, 3]) { const v = m * 10 ** e; if (Math.log10(v) >= a && Math.log10(v) <= b) out.push(v); }
    return out;
  };
  const fs = narrow ? 10 : 11;
  const gx = ticks(x0, x1, logX).map(v => `<g><line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}"/><text x="${X(v)}" y="${H - B + fs + 4}" text-anchor="middle">${xFmt(v)}</text></g>`).join('');
  const gy = ticks(y0, y1, logY).map(v => `<g><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 5}" y="${Y(v) + 3.5}" text-anchor="end">${yFmt(v)}</text></g>`).join('');
  const line = fit ? (() => {
    const a = 10 ** x0, b = 10 ** x1, f = v => 10 ** (fit.icpt + fit.slope * Math.log10(v));
    return `<clipPath id="dm-clip"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath><line class="dm-fit" clip-path="url(#dm-clip)" x1="${X(a)}" y1="${Y(f(a))}" x2="${X(b)}" y2="${Y(f(b))}"/>`;
  })() : '';
  const dots = points.slice().sort((a, b) => b.r - a.r).map(p => `<a href="${esc(p.href)}" data-tip="${esc(p.title)}" aria-label="${esc(p.title)}"><circle class="dm-dot${p.cls ? ' ' + p.cls : ''}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.r.toFixed(1)}"></circle></a>`).join('');
  const labels = points.filter(p => p.label).map(p => {
    const x = X(p.x), right = x < W - 90;
    return `<text class="dm-label" x="${(x + (right ? p.r + 3 : -p.r - 3)).toFixed(1)}" y="${(Y(p.y) + 3.5).toFixed(1)}" text-anchor="${right ? 'start' : 'end'}">${esc(p.label)}</text>`;
  }).join('');
  return `<svg class="dm-plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(yLabel)} against ${esc(xLabel)}" style="font-size:${fs}px">
    <g class="dm-grid">${gx}${gy}</g>${line}<g>${dots}</g><g>${labels}</g>
    <text class="dm-axis" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${esc(xLabel)}</text>
    <text class="dm-axis" transform="translate(${fs + 1} ${(T + H - B) / 2}) rotate(-90)" text-anchor="middle">${esc(yLabel)}</text></svg>`;
}

const size = n => 2.2 + Math.sqrt(n) * .32;
const short = name => ({'United States': 'US', 'Republic of Serbia': 'Serbia', 'United Arab Emirates': 'UAE', 'DR Congo': 'DR Congo', 'United Kingdom': 'UK'}[name] || name);

const WHAT = {'': 'records', [WATCHED]: 'press and official records', [RESEARCH]: 'studies'};
const USE = {minerals: 'construction minerals', cement: 'sand and gravel in concrete'};

// Figure 1: the ten largest users of construction minerals, each with its share of the world's use and of the archive.
export function demandView(ctx, q, pairChart) {
  if (!ctx.demand) return '';
  const measure = valid(MEASURES, q.measure), layer = valid(LAYERS, q.dlayer ?? '');
  const all = rows(ctx, measure, layer).sort((a, b) => b.total - a.total), world = all.reduce((s, r) => s + r.total, 0);
  const named = ctx.records.filter(r => (!layer || r.layer === layer) && r.countries?.length).length;
  const list = all.slice(0, 10).map(r => ({name: r.name, w: r.total / world * 100, l: r.rec / named * 100, wn: r.total, ln: r.rec, wt: world, lt: named, filter: {country: r.name},
    tips: [`${r.name} uses ${one(r.total / 1e6)} million t a year\n${pc(r.total / world * 100)} of all countries with data`, `${r.name}: ${fmt(r.rec)} of ${fmt(named)} ${WHAT[layer]} that name a country (${pc(r.rec / named * 100)})`]}));
  const lead = list[0], gap = list.reduce((a, b) => b.l - b.w > a.l - a.w ? b : a);
  const said = `<strong>${esc(lead.name)}</strong> uses ${pc(lead.w)} of the world’s ${USE[measure]} and is named in ${pc(lead.l)} of the ${WHAT[layer]}.${gap !== lead && gap.l > gap.w ? ` <strong>${esc(gap.name)}</strong> uses ${pc(gap.w)} and is named in ${pc(gap.l)}.` : ''}`;
  return subTitle('Is sand reported where it is used?', select('measure', 'Demand measure', MEASURES, measure) + select('dlayer', 'Records', LAYERS, layer)) + `<div id="lens-demand">${answer(said)}
    ${pairChart(list, 'Ten largest users', [{name: `Share of the world’s ${USE[measure]}`, short: 'Use'}, {name: `Share of ${WHAT[layer]}`, short: 'Records', filter: layer ? {layer} : {}}])}
    <p class="in-caveat">${measure === 'cement' ? `Estimated as ${ctx.demand.concreteFactor} t of sand and gravel per tonne of cement.` : 'Construction minerals are mostly sand, gravel and crushed rock, with some limestone and clay.'} Records show how much is reported, not how much is mined.</p></div>`;
}

// Every country on one chart, folded under the figures.
function recordsVsDemand(ctx, q) {
  const measure = valid(MEASURES, q.measure), layer = valid(LAYERS, q.dlayer ?? ''), narrow = innerWidth < 620;
  const all = rows(ctx, measure, layer), withRec = all.filter(r => r.rec > 0), none = all.length - withRec.length;
  if (withRec.length < 10) return `<p class="in-empty">Too few countries with records for this choice.</p>`;
  const lx = withRec.map(r => Math.log10(r.total / 1e6)), ly = withRec.map(r => Math.log10(r.rec));
  const fit = pearson(lx, ly), rho = spearman(withRec.map(r => r.total), withRec.map(r => r.rec)), rhoPop = spearman(withRec.map(r => r.pop), withRec.map(r => r.rec));
  withRec.forEach((r, i) => { r.resid = ly[i] - (fit.icpt + fit.slope * lx[i]); });
  const big = withRec.filter(r => r.rec >= 5), what = WHAT[layer];
  const over = big.slice().sort((a, b) => b.resid - a.resid).slice(0, 6), under = big.slice().sort((a, b) => a.resid - b.resid).slice(0, 6);
  const k = narrow ? 2 : 4, named = new Set([...over.slice(0, k), ...under.slice(0, 2)].map(r => r.name).concat(narrow ? ['China', 'India'] : ['China', 'India', 'United States']));
  const pts = withRec.map(r => ({x: r.total / 1e6, y: r.rec, r: size(r.rec) * .6 + 1.4, name: r.name, href: href('/archive', {country: r.name, ...(layer ? {layer} : {})}),
    cls: r.resid > .5 ? 'over' : r.resid < -.5 ? 'under' : '',
    title: `${r.name}: ${fmt(r.rec)} ${what}\n${one(r.total / 1e6)} million t of ${USE[measure]} a year`, label: named.has(r.name) ? short(r.name) : ''}));
  const list = rs => rs.map(r => link(r.name, esc(r.name), layer)).join(', ');
  return `<p>Ten times the demand comes with about ${(10 ** fit.slope).toFixed(1)} times the ${what}. Records follow population ${rhoPop > rho + .05 ? 'more closely than' : rhoPop < rho - .05 ? 'less closely than' : 'about as closely as'} demand (rank correlation ${rhoPop.toFixed(2)} and ${rho.toFixed(2)}, ${fmt(withRec.length)} countries).${none ? ` ${fmt(none)} ${none === 1 ? 'country' : 'countries'} with demand data and no ${what} ${none === 1 ? 'is' : 'are'} not drawn.` : ''}</p>
    <div class="dm-wrap">${scatter(pts, {xLabel: `${measure === 'cement' ? 'Sand and gravel in concrete' : 'Construction minerals'} (million t a year, log scale)`, yLabel: `${what[0].toUpperCase() + what.slice(1)} (log scale)`, fit, narrow,
      xFmt: v => v >= 1000 ? fmt(v / 1000) + 'k' : String(+v.toPrecision(2)), yFmt: v => fmt(v)})}
      <p class="dm-keyline"><span><i class="dm-k over"></i>More ${what} than demand predicts</span><span><i class="dm-k under"></i>Fewer</span><span><i class="dm-k fitk"></i>Fitted line</span></p></div>
    <p><b>More than demand predicts:</b> ${list(over)}.</p><p><b>Fewer:</b> ${list(under)}.</p>`;
}

// Figure 0: over time, country by country — records per year beside GDP and cement.
const KEY = ['China', 'India', 'Viet Nam', 'Indonesia', 'Cambodia', 'United States'];
const START = 2000;
const diffs = a => a.slice(1).map((v, i) => v - a[i]);

function yearly(ctx, layer) {
  const m = new Map();
  for (const r of ctx.records) {
    if (layer && r.layer !== layer) continue;
    const y = Number((r.date || '').slice(0, 4));
    if (!y) continue;
    for (const c of new Set(r.countries || [])) {
      if (!m.has(c)) m.set(c, new Map());
      m.get(c).set(y, (m.get(c).get(y) || 0) + 1);
    }
  }
  return m;
}

// One country's years with all three values, and the correlations.
function track(name, c, recs, first, end) {
  const years = [], rec = [], gdp = [], cem = [];
  for (let y = START; y <= end; y++) {
    const g = c.gdpYears?.[y - first], k = c.cementYears?.[y - first];
    years.push(y); rec.push(recs?.get(y) || 0); gdp.push(g ?? null); cem.push(k ?? null);
  }
  const corr = vals => {
    const idx = vals.map((v, i) => v == null ? -1 : i).filter(i => i >= 0);
    if (idx.length < 8 || idx.every(i => rec[i] === rec[idx[0]])) return null;
    const x = idx.map(i => vals[i]), r = idx.map(i => rec[i]);
    return {level: spearman(x, r), change: spearman(diffs(x), diffs(r)), n: idx.length};
  };
  return {name, years, rec, gdp, cem, total: rec.reduce((s, v) => s + v, 0), g: corr(gdp), k: corr(cem)};
}

function panel(t, big, layer) {
  const wide = big && innerWidth >= 620, W = wide ? 1000 : big ? 360 : 320, H = wide ? 320 : big ? 230 : 178, L = wide ? 44 : big ? 34 : 26, R = 8, T = 22, B = 22, n = t.years.length;
  const bw = (W - L - R) / n, X = i => L + i * bw, Y = (v, max) => T + (1 - v / max) * (H - T - B);
  const mr = Math.max(1, ...t.rec), mg = Math.max(...t.gdp.filter(v => v != null)), mc = Math.max(...t.cem.filter(v => v != null));
  const bars = t.rec.map((v, i) => v ? `<rect class="ts-bar" x="${(X(i) + bw * .12).toFixed(1)}" y="${Y(v, mr).toFixed(1)}" width="${(bw * .76).toFixed(1)}" height="${(H - B - Y(v, mr)).toFixed(1)}"/>` : '').join('');
  const of = (v, max, name) => v == null ? '' : `\n${name}: ${Math.round(v / max * 100)}% of its highest year`;
  const hits = t.years.map((y, i) => { const tip = `${t.name}, ${y}: ${fmt(t.rec[i])} records${of(t.gdp[i], mg, 'GDP')}${of(t.cem[i], mc, 'Cement')}`;
    return `<a href="${esc(href('/archive', {...(t.all ? {} : {country: t.name}), ...(layer ? {layer} : {}), from: y, to: y}))}" data-tip="${esc(tip)}" aria-label="${esc(tip)}"${big ? '' : ' tabindex="-1"'}><rect class="ts-hit" x="${X(i).toFixed(1)}" y="${T}" width="${bw.toFixed(1)}" height="${H - B - T}"/></a>`; }).join('');
  const path = (vals, max) => isFinite(max) && max > 0 ? vals.map((v, i) => v == null ? null : `${(X(i) + bw / 2).toFixed(1)},${Y(v, max).toFixed(1)}`).filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p).join('') : '';
  const fs = wide ? 13 : big ? 11 : 9.5;
  const xt = t.years.map((y, i) => y % (big ? 5 : 10) === 0 ? `<text x="${(X(i) + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${y}</text>` : '').join('');
  const yt = `<text x="${L - 4}" y="${T + 3}" text-anchor="end">${fmt(mr)}</text><text x="${L - 4}" y="${H - B}" text-anchor="end">0</text>`;
  return `<figure class="ts-panel${big ? ' big' : ''}"><figcaption>${t.all ? `<a href="${esc(href('/archive', {}))}">${esc(t.name)}</a>` : `<a href="${esc(href('/archive', {country: t.name}))}">${esc(t.name)}</a>`} <span>${fmt(t.total)} records</span></figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(t.name)}: records per year, GDP and cement, ${t.years[0]}–${t.years[n - 1]}" style="font-size:${fs}px">
      <g class="dm-grid"><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/><line x1="${L}" x2="${W - R}" y1="${T}" y2="${T}"/>${xt}${yt}</g>
      <g>${bars}</g><path class="ts-cem" d="${path(t.cem, mc)}"/><path class="ts-gdp" d="${path(t.gdp, mg)}"/>${hits}</svg></figure>`;
}

// Countries with enough dated records, and all countries combined.
function tracks(ctx, q) {
  const d = ctx.demand;
  const layer = valid(LAYERS, q.dlayer ?? ''), end = ctx.last, by = yearly(ctx, layer);
  const pool = Object.entries(d.countries).filter(([n, c]) => c.gdpYears && c.cementYears && (by.get(n) ? [...by.get(n)].filter(([y]) => y >= START && y <= end).reduce((s, [, v]) => s + v, 0) : 0) >= 40)
    .map(([n, c]) => track(n, c, by.get(n), d.firstYear, end)).sort((a, b) => b.total - a.total);
  // All countries combined: every dated record once, beside GDP and cement summed over all countries with data.
  const allRec = new Map(), sum = key => {
    const out = [];
    for (const c of Object.values(d.countries)) (c[key] || []).forEach((v, i) => { if (v != null) out[i] = (out[i] || 0) + v; });
    return out;
  };
  for (const r of ctx.records) {
    if (layer && r.layer !== layer) continue;
    const y = Number((r.date || '').slice(0, 4));
    if (y) allRec.set(y, (allRec.get(y) || 0) + 1);
  }
  const world = track('All countries combined', {gdpYears: sum('gdpYears'), cementYears: sum('cementYears')}, allRec, d.firstYear, end);
  world.all = true;
  return {pool, world, layer, end};
}

export function overTime(ctx, q) {
  if (!ctx.demand?.firstYear) return '';
  const {pool, world, layer, end} = tracks(ctx, q), what = WHAT[layer];
  const choices = [['all', 'All countries combined'], ['key', 'Six key countries'], ['grid', `All ${pool.length} countries side by side`], ...pool.map(t => [t.name, t.name])];
  const pick = valid(choices, q.tsc ?? 'all');
  const shown = pick === 'all' ? [world] : pick === 'key' ? KEY.map(n => pool.find(t => t.name === n)).filter(Boolean) : pick === 'grid' ? pool : pool.filter(t => t.name === pick);
  const head = subTitle('Do records grow with building?', select('tsc', 'Countries', choices, pick) + select('dlayer', 'Records', LAYERS, layer));
  if (!shown.length) return head + `<p class="in-empty">Too few dated ${what} for this choice.</p>`;
  // Plain words for the correlations: rising together over the period, and moving together from year to year.
  const names = t => [t.g?.level >= .5 && 'GDP', t.k?.level >= .5 && 'cement'].filter(Boolean).join(' and ');
  const step = t => Math.max(t.g?.change ?? 0, t.k?.change ?? 0) >= .3;
  const n = pool.filter(t => t.g?.level >= .5).length, m = pool.filter(t => t.k?.level >= .5).length;
  const lead = shown.length === 1 ? (t => `${t.all ? 'Worldwide' : `In ${esc(t.name)}`}, ${what} ${names(t) ? `have grown along with <strong>${names(t)}</strong>` : 'do not follow GDP or cement'} since ${START}. ${step(t) ? 'They also tend to rise in the same years.' : names(t) ? 'But they do not jump in the same years, so growth in building does not explain when sand makes the news.' : ''}`)(shown[0])
    : `${what[0].toUpperCase() + what.slice(1)} have grown along with GDP in <strong>${fmt(n)} of ${fmt(pool.length)} countries</strong>, and with cement in ${fmt(m)}.`;
  return head + `<div id="lens-demand-years">${answer(lead)}
    <p class="dm-keyline"><span><i class="ts-k bar"></i>${what[0].toUpperCase() + what.slice(1)} a year</span><span><i class="ts-k gdp"></i>GDP</span><span><i class="ts-k cem"></i>Cement</span></p>
    <div class="ts-grid${shown.length === 1 ? ' one' : pick === 'grid' ? ' many' : ''}">${shown.map(t => panel(t, shown.length === 1, layer)).join('')}</div>
    <p class="in-caveat">Each line is drawn against its own highest year, so compare shapes, not heights. Older reports are harder to find online, which makes early years look quieter.</p></div>`;
}

// The full tables, folded.
export function demandTables(ctx, q) {
  if (!ctx.demand) return '';
  const d = ctx.demand, src = d.sources, measure = valid(MEASURES, q.measure), {pool, layer, end} = tracks(ctx, q), what = WHAT[layer];
  const doubt = Object.entries(d.countries).filter(([, c]) => c.doubt), num = (c, k) => c ? c[k].toFixed(2) : '—', title = what[0].toUpperCase() + what.slice(1);
  const box = (label, head, body) => `<div class="in-scroll" tabindex="0" role="region" aria-label="${label}"><table class="in-table"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  const use = rows(ctx, measure, layer).sort((a, b) => b.total - a.total).map(r =>
    `<tr><th scope="row">${link(r.name, esc(r.name), layer)}</th><td>${one(r.total / 1e6)}</td><td>${one(r.per)}</td><td>${r.gdp ? fmt(Math.round(r.gdp)) : '—'}</td><td>${r.urban ? Math.round(r.urban) + '%' : '—'}</td><td>${fmt(r.rec)}</td></tr>`).join('');
  const corr = pool.map(t => `<tr><th scope="row">${link(t.name, esc(t.name), layer)}</th><td>${fmt(t.total)}</td><td>${num(t.g, 'level')}</td><td>${num(t.g, 'change')}</td><td>${num(t.k, 'level')}</td><td>${num(t.k, 'change')}</td></tr>`).join('');
  return subTitle('Full tables and methods') + `<div class="in-folds">` +
    more('Every country on one chart', recordsVsDemand(ctx, q), 'lens-demand-chart') +
    more('Demand and records by country', box('Demand and records by country', ['Country', 'Million t a year', 't per person', 'GDP per person (US$)', 'Urban', title], use), 'lens-demand-table') +
    more('Growth in records, GDP and cement by country', `<p>Rank correlation (Spearman) of yearly values, ${START}–${end}, for countries with at least 40 dated ${what}. 1 means they rise together, 0 no link. “Changes” compares year-to-year differences, which takes out the shared upward trend.</p>` +
      box('Correlation by country', ['Country', title, 'GDP', 'GDP, changes', 'Cement', 'Cement, changes'], corr), 'lens-demand-corr') +
    more('Data and limits', `<p><b>Construction minerals.</b> ${esc(src.minerals)} The UN calls them non-metallic minerals. They also include limestone, clay and others, so they are an upper bound on sand and gravel.</p>
      <p><b>Sand and gravel in concrete.</b> Cement × ${d.concreteFactor}. ${esc(src.cement)} Concrete takes about 6–7 t of sand and gravel per tonne of cement (Peduzzi 2014, UNEP). Countries with no clinker kilns are left out.</p>
      <p><b>Yearly data.</b> ${esc(src.gdpYears)} ${esc(src.cementYears)} The combined chart adds GDP and cement over all ${fmt(Object.keys(d.countries).length)} countries with data.</p>
      <p><b>Income and population.</b> ${esc(src.gdp)} ${esc(src.urban)}</p>
      ${doubt.map(([n, c]) => `<p><b>Left out:</b> ${esc(n)}. ${esc(c.doubt)}</p>`).join('')}
      <p>Countries of more than half a million people. Taiwan has no World Bank series. A record naming several countries counts for each.</p>`, 'lens-demand-method') + `</div>`;
}
