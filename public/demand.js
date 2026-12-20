// Sand demand: outside data on construction minerals by country (lenses/sand-demand.json, via archive.demand),
// set beside the archive's record counts. Every sentence is computed from the data; nothing is hand-written.
import {esc, fmt, href, WATCHED, RESEARCH} from './util.js';

const answer = html => `<p class="in-takeaway">${html}</p>`;
const subTitle = (title, controls = '') => `<header class="in-figure-head"><h2>${title}</h2><div class="in-controls">${controls}</div></header>`;
const more = (label, body, open = false) => `<details class="in-more"${open ? ' open' : ''}><summary>${label}</summary><div class="in-notes">${body}</div></details>`;
const opts = (list, value) => list.map(([id, name]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(name)}</option>`).join('');
const select = (param, label, list, value) => `<label class="in-choice"><span class="sr">${label}</span><select data-param="${param}" aria-label="${label}">${opts(list, value)}</select></label>`;
const valid = (list, value) => list.some(([v]) => v === value) ? value : list[0][0];
const link = (country, text, layer = '') => `<a href="${esc(href('/archive', {country, ...(layer ? {layer} : {})}))}">${text}</a>`;
const one = n => n < 10 ? n.toFixed(1) : fmt(Math.round(n));

const MEASURES = [['minerals', 'Non-metallic minerals used (UN)'], ['cement', 'Cement × 6.5 (sand and gravel in concrete)']];
const LAYERS = [['', 'All records'], [WATCHED, 'Press & official'], [RESEARCH, 'Research']];
const AXES = [['gdp', 'GDP per person'], ['urban', 'Urban share']];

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
const strength = r => r >= .7 ? 'closely' : r >= .5 ? 'clearly' : r >= .3 ? 'loosely' : 'hardly';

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
  const dots = points.slice().sort((a, b) => b.r - a.r).map(p => `<a href="${esc(p.href)}" aria-label="${esc(p.title)}"><circle class="dm-dot${p.cls ? ' ' + p.cls : ''}" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${p.r.toFixed(1)}"><title>${esc(p.title)}</title></circle></a>`).join('');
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

// Figure 1: does the archive follow demand?
export function recordsVsDemand(ctx, q) {
  if (!ctx.demand) return '';
  const measure = valid(MEASURES, q.measure), layer = valid(LAYERS, q.dlayer ?? ''), narrow = innerWidth < 620;
  const all = rows(ctx, measure, layer), withRec = all.filter(r => r.rec > 0), none = all.length - withRec.length;
  const head = subTitle('Does the archive follow the demand for sand?', select('measure', 'Demand measure', MEASURES, measure) + select('dlayer', 'Records', LAYERS, layer));
  if (withRec.length < 10) return head + `<p class="in-empty">Too few countries with records for this choice.</p>`;
  const lx = withRec.map(r => Math.log10(r.total / 1e6)), ly = withRec.map(r => Math.log10(r.rec));
  const fit = pearson(lx, ly), rho = spearman(withRec.map(r => r.total), withRec.map(r => r.rec)), rhoPop = spearman(withRec.map(r => r.pop), withRec.map(r => r.rec));
  withRec.forEach((r, i) => { r.resid = ly[i] - (fit.icpt + fit.slope * lx[i]); });
  const big = withRec.filter(r => r.rec >= 5);
  const over = big.slice().sort((a, b) => b.resid - a.resid).slice(0, 6), under = big.slice().sort((a, b) => a.resid - b.resid).slice(0, 6);
  const k = narrow ? 2 : 4, named = new Set([...over.slice(0, k), ...under.slice(0, k)].map(r => r.name).concat(narrow ? ['China', 'India'] : ['China', 'India', 'United States']));
  const what = layer === RESEARCH ? 'research papers' : layer === WATCHED ? 'press and official records' : 'records';
  const unit = measure === 'cement' ? 'implied concrete sand and gravel' : 'non-metallic minerals used';
  const times = 10 ** fit.slope;
  const pts = withRec.map(r => ({x: r.total / 1e6, y: r.rec, r: size(r.rec) * .6 + 1.4, name: r.name, href: href('/archive', {country: r.name, ...(layer ? {layer} : {})}),
    cls: r.resid > .5 ? 'over' : r.resid < -.5 ? 'under' : '',
    title: `${r.name}: ${fmt(r.rec)} ${what}; ${one(r.total / 1e6)} Mt of ${unit} a year`, label: named.has(r.name) ? short(r.name) : ''}));
  const list = rs => rs.map(r => link(r.name, esc(r.name), layer)).join(', ');
  return head + answer(`Across ${fmt(withRec.length)} countries, ${what} rise with ${unit}, but ${strength(rho)} (Spearman ρ ${rho.toFixed(2)}): ten times the demand comes with about ${times.toFixed(1)} times the ${what}. They follow population ${rhoPop > rho + .05 ? 'more closely' : rhoPop < rho - .05 ? 'less closely' : 'about as closely'} (ρ ${rhoPop.toFixed(2)}).`) +
    `<div class="dm-wrap">${scatter(pts, {xLabel: `${measure === 'cement' ? 'Implied concrete sand and gravel' : 'Non-metallic minerals used'} (Mt a year, log scale)`, yLabel: `${what[0].toUpperCase() + what.slice(1)} (log scale)`, fit, narrow,
      xFmt: v => v >= 1000 ? fmt(v / 1000) + 'k' : String(+v.toPrecision(2)), yFmt: v => fmt(v)})}
      <p class="dm-keyline"><span><i class="dm-k over"></i>More ${what} than demand predicts</span><span><i class="dm-k under"></i>Fewer</span><span><i class="dm-k fitk"></i>Fitted line (log–log)</span></p></div>
    <div class="dm-lists"><p><strong>More ${what} than demand predicts:</strong> ${list(over)}.</p><p><strong>Fewer than demand predicts:</strong> ${list(under)}.</p></div>
    <p class="in-caveat">Each dot is a country; select one to open its records. ${fmt(none)} ${none === 1 ? 'country' : 'countries'} with demand data ${none === 1 ? 'has' : 'have'} no ${what} and ${none === 1 ? 'is' : 'are'} not drawn. Record counts measure how much is reported and studied, not how much is mined.</p>
    ${notes(ctx, measure)}`;
}

// Figure 2: how does use per person relate to income or urban share?
export function useVsIncome(ctx, q) {
  if (!ctx.demand) return '';
  const measure = valid(MEASURES, q.measure), axis = valid(AXES, q.axis), narrow = innerWidth < 620;
  const all = rows(ctx, measure, '').filter(r => r.per && r[axis]);
  const rho = spearman(all.map(r => r[axis]), all.map(r => r.per));
  const other = AXES.find(([k]) => k !== axis)[0], rho2 = spearman(all.map(r => r[other]), all.map(r => r.per));
  const top = all.slice().sort((a, b) => b.per - a.per).slice(0, 3);
  const named = new Set((narrow ? ['China', 'India', 'United States', 'Nigeria'] : ['China', 'India', 'Bangladesh', 'United States', 'Viet Nam', 'Nigeria', 'Saudi Arabia', 'Cambodia']).concat(top.slice(0, narrow ? 1 : 3).map(r => r.name)));
  const unit = measure === 'cement' ? 'implied concrete sand and gravel' : 'non-metallic minerals used';
  const pts = all.map(r => ({x: r[axis], y: r.per, r: size(r.rec) * .55 + 1.6, name: r.name, href: href('/archive', {country: r.name}),
    title: `${r.name}: ${one(r.per)} t of ${unit} per person a year; ${axis === 'gdp' ? `GDP $${fmt(Math.round(r.gdp))}` : `${Math.round(r.urban)}% urban`}; ${fmt(r.rec)} records`, label: named.has(r.name) ? short(r.name) : ''}));
  return subTitle('Where is sand used most, per person?', select('axis', 'Compare with', AXES, axis)) +
    answer(`${unit[0].toUpperCase() + unit.slice(1)} per person rise with ${axis === 'gdp' ? 'income' : 'urban share'} ${strength(rho)} (ρ ${rho.toFixed(2)}, ${fmt(all.length)} countries), and with ${other === 'gdp' ? 'income' : 'urban share'} ${strength(rho2)} (ρ ${rho2.toFixed(2)}). The highest are ${top.map(r => `${esc(r.name)} (${one(r.per)} t)`).join(', ')}.`) +
    `<div class="dm-wrap">${scatter(pts, {xLabel: axis === 'gdp' ? 'GDP per person (constant 2015 US$, log scale)' : 'Urban population (% of total)', yLabel: `${measure === 'cement' ? 'Concrete sand and gravel' : 'Minerals used'} (t per person a year)`, logX: axis === 'gdp', narrow,
      xFmt: axis === 'gdp' ? v => v >= 1000 ? fmt(v / 1000) + 'k' : fmt(v) : v => v + '%', yFmt: v => String(+v.toPrecision(2))})}
      <p class="dm-keyline"><span>Dot size: archive records naming the country</span></p></div>
    <p class="in-caveat">Each dot is a country of more than half a million people; select one to open its records.</p>`;
}

function notes(ctx, measure) {
  const d = ctx.demand, src = d.sources, doubt = Object.entries(d.countries).filter(([, c]) => c.doubt);
  const tableRows = rows(ctx, measure, '').sort((a, b) => b.total - a.total).map(r =>
    `<tr><th scope="row">${link(r.name, esc(r.name))}</th><td>${one(r.total / 1e6)}</td><td>${one(r.per)}</td><td>${r.gdp ? fmt(Math.round(r.gdp)) : '—'}</td><td>${r.urban ? Math.round(r.urban) + '%' : '—'}</td><td>${fmt(r.rec)}</td></tr>`).join('');
  const table = `<div class="in-scroll" tabindex="0" role="region" aria-label="Demand and records by country"><table class="in-table"><thead><tr><th scope="col">Country</th><th scope="col">Mt a year</th><th scope="col">t per person</th><th scope="col">GDP per person (US$)</th><th scope="col">Urban</th><th scope="col">Records</th></tr></thead><tbody>${tableRows}</tbody></table></div>`;
  return more('Sources, limits and the full table', `<p><strong>Non-metallic minerals.</strong> ${esc(src.minerals)} They are mostly sand, gravel and crushed rock, but also limestone, clay and other minerals, so they are an upper bound on sand and gravel.</p>
    <p><strong>Cement × ${d.concreteFactor}.</strong> ${esc(src.cement)} Concrete takes about 6–7 t of sand and gravel per tonne of cement (Peduzzi 2014, UNEP), so this counts only sand and gravel in concrete; countries with no clinker kilns are left out.</p>
    <p><strong>Income and population.</strong> ${esc(src.gdp)} ${esc(src.urban)}</p>
    ${doubt.map(([n, c]) => `<p><strong>Left out:</strong> ${esc(n)}. ${esc(c.doubt)}</p>`).join('')}
    <p>Countries of more than half a million people; Taiwan has no World Bank series. Archive counts are live and include every year; demand is a recent average. Spearman ρ is a rank correlation; the fitted line is least squares on log scales.</p>${table}`);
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

function panel(t, big) {
  const W = big ? 680 : 320, H = big ? 300 : 178, L = big ? 34 : 26, R = 8, T = 22, B = 22, n = t.years.length;
  const bw = (W - L - R) / n, X = i => L + i * bw, Y = (v, max) => T + (1 - v / max) * (H - T - B);
  const mr = Math.max(1, ...t.rec), mg = Math.max(...t.gdp.filter(v => v != null)), mc = Math.max(...t.cem.filter(v => v != null));
  const bars = t.rec.map((v, i) => v ? `<rect class="ts-bar" x="${(X(i) + bw * .12).toFixed(1)}" y="${Y(v, mr).toFixed(1)}" width="${(bw * .76).toFixed(1)}" height="${(H - B - Y(v, mr)).toFixed(1)}"><title>${t.years[i]}: ${fmt(v)} records</title></rect>` : '').join('');
  const path = (vals, max) => isFinite(max) ? vals.map((v, i) => v == null ? null : `${(X(i) + bw / 2).toFixed(1)},${Y(v, max).toFixed(1)}`).filter(Boolean).map((p, i) => (i ? 'L' : 'M') + p).join('') : '';
  const fs = big ? 11 : 9.5;
  const xt = t.years.map((y, i) => y % (big ? 5 : 10) === 0 ? `<text x="${(X(i) + bw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${y}</text>` : '').join('');
  const yt = `<text x="${L - 4}" y="${T + 3}" text-anchor="end">${fmt(mr)}</text><text x="${L - 4}" y="${H - B}" text-anchor="end">0</text>`;
  const rho = (c, what) => c ? `${what} ρ ${c.level.toFixed(2)}` : `${what} —`;
  return `<figure class="ts-panel${big ? ' big' : ''}"><figcaption>${t.all ? `<a href="${esc(href('/archive', {}))}">${esc(t.name)}</a>` : `<a href="${esc(href('/archive', {country: t.name}))}">${esc(t.name)}</a>`} <span>${fmt(t.total)} records · ${rho(t.g, 'GDP')} · ${rho(t.k, 'cement')}</span></figcaption>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.name)}: records per year, GDP and cement, ${t.years[0]}–${t.years[n - 1]}" style="font-size:${fs}px">
      <g class="dm-grid"><line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/><line x1="${L}" x2="${W - R}" y1="${T}" y2="${T}"/>${xt}${yt}</g>
      <g>${bars}</g><path class="ts-cem" d="${path(t.cem, mc)}"/><path class="ts-gdp" d="${path(t.gdp, mg)}"/></svg></figure>`;
}

export function overTime(ctx, q) {
  const d = ctx.demand;
  if (!d?.firstYear) return '';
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
  const choices = [['all', 'All countries combined'], ['key', 'Six key countries'], ['grid', `All ${pool.length} countries side by side`], ...pool.map(t => [t.name, t.name])];
  const pick = valid(choices, q.tsc ?? 'all');
  const shown = pick === 'all' ? [world] : pick === 'key' ? KEY.map(n => pool.find(t => t.name === n)).filter(Boolean) : pick === 'grid' ? pool : pool.filter(t => t.name === pick);
  const what = layer === RESEARCH ? 'research papers' : layer === WATCHED ? 'press and official records' : 'records';
  const head = subTitle('Do records grow with the economy and with cement?', select('tsc', 'Countries', choices, pick) + select('dlayer', 'Records', LAYERS, layer));
  if (!shown.length) return head + `<p class="in-empty">Too few dated ${what} for this choice.</p>`;
  const med = a => { const s = a.filter(v => v != null).sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
  const gL = pool.map(t => t.g?.level), kL = pool.map(t => t.k?.level), gC = pool.map(t => t.g?.change), kC = pool.map(t => t.k?.change);
  const ok = a => a.filter(v => v != null && v >= .5).length, has = a => a.filter(v => v != null).length;
  const lead = pick === 'all'
    ? (() => { const t = world; return `Taken together, ${what} a year follow world GDP ${strength(t.g.level)} (ρ ${t.g.level.toFixed(2)}) and cement ${strength(t.k.level)} (ρ ${t.k.level.toFixed(2)}), ${START}–${end}. Country by country, counts rise with GDP in ${fmt(ok(gL))} of ${fmt(has(gL))} countries with at least 40 dated ${what} and with cement in ${fmt(ok(kL))}; year-to-year changes hardly line up (median ρ ${med(gC).toFixed(2)} with GDP, ${med(kC).toFixed(2)} with cement), so much of the match is a shared upward trend.`; })()
    : shown.length === 1
    ? (() => { const t = shown[0]; return `In ${esc(t.name)}, ${what} a year ${t.g ? `follow GDP ${strength(t.g.level)} (ρ ${t.g.level.toFixed(2)})` : 'have no GDP series to compare'} and ${t.k ? `cement ${strength(t.k.level)} (ρ ${t.k.level.toFixed(2)})` : 'no cement series'}, ${START}–${end}. Year-to-year changes line up ${t.g ? strength(t.g.change) : '—'} with GDP (ρ ${t.g ? t.g.change.toFixed(2) : '—'}) and ${t.k ? strength(t.k.change) : '—'} with cement (ρ ${t.k ? t.k.change.toFixed(2) : '—'}).`; })()
    : `Across the ${fmt(pool.length)} countries with at least 40 dated ${what}, yearly counts rise with GDP in ${fmt(ok(gL))} of ${fmt(has(gL))} (ρ ≥ 0.5; median ρ ${med(gL).toFixed(2)}) and with cement in ${fmt(ok(kL))} of ${fmt(has(kL))} (median ρ ${med(kL).toFixed(2)}), ${START}–${end}. Year-to-year changes line up much less (median ρ ${med(gC).toFixed(2)} with GDP, ${med(kC).toFixed(2)} with cement), so much of the match is a shared upward trend.`;
  const table = pool.map(t => `<tr><th scope="row">${link(t.name, esc(t.name), layer)}</th><td>${fmt(t.total)}</td><td>${t.g ? t.g.level.toFixed(2) : '—'}</td><td>${t.g ? t.g.change.toFixed(2) : '—'}</td><td>${t.k ? t.k.level.toFixed(2) : '—'}</td><td>${t.k ? t.k.change.toFixed(2) : '—'}</td></tr>`).join('');
  return head + answer(lead) +
    `<div class="ts-grid${shown.length === 1 ? ' one' : pick === 'grid' ? ' many' : ''}">${shown.map(t => panel(t, shown.length === 1)).join('')}</div>
    <p class="dm-keyline"><span><i class="ts-k bar"></i>${what[0].toUpperCase() + what.slice(1)} per year (by publication date)</span><span><i class="ts-k gdp"></i>GDP (constant US$)</span><span><i class="ts-k cem"></i>Cement production</span></p>
    <p class="in-caveat">Each line is scaled to its own highest year, so the chart compares shapes, not amounts; the bar scale is printed on the left. ρ is the Spearman rank correlation of yearly values, ${START}–${end}. Counts depend on what was published and is still online, which also grows year by year, and on when the archive's collections were run.</p>
    ${more('Sources and all countries', `<p><strong>GDP.</strong> ${esc(d.sources.gdpYears)}</p><p><strong>Cement.</strong> ${esc(d.sources.cementYears)}</p><p>The combined chart counts every dated record once and adds GDP and cement over all ${fmt(Object.keys(d.countries).length)} countries with data.</p><p>“Changes” correlates the year-to-year differences, which removes the shared trend.</p>
      <div class="in-scroll" tabindex="0" role="region" aria-label="Correlation by country"><table class="in-table"><thead><tr><th scope="col">Country</th><th scope="col">${esc(what[0].toUpperCase() + what.slice(1))}, ${START}–${end}</th><th scope="col">GDP ρ</th><th scope="col">GDP changes ρ</th><th scope="col">Cement ρ</th><th scope="col">Cement changes ρ</th></tr></thead><tbody>${table}</tbody></table></div>`)}`;
}
