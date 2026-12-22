// Insights, What is reported: where benefits are reported (22 December 2026). One map with two readings:
// sand added to coasts or taken from beaches, over income per person; and records that mention work or income
// from sand, as a share of each country's records. Every number is computed from the records.
import {esc, fmt, href} from './util.js';
import {WORLD_REGIONS} from './core.js';
import {share, has, count} from './analysis.js';
import {WORLD, countryShapes, prepareMap, project} from './projection.js';

const JOBS = 'Jobs and income', COAST = 'Coastal protection with dredged sand';
// Upper bounds of GDP per person (US dollars) for the four income groups.
const INCOME = [[1500, 'Under $1,500'], [4500, '$1,500–4,500'], [14000, '$4,500–14,000'], [Infinity, 'Over $14,000']];
// Shares of a country's records, for the shading of the second map.
const SHARES = [[1, 'Under 1%'], [3, '1–3%'], [10, '3–10%'], [20, '10–20%'], [Infinity, 'Over 20%']];
const MIN_RECORDS = 20;
// Beaches in these countries are river or lake beaches.
const LANDLOCKED = new Set(['Paraguay', 'Azerbaijan', 'Malawi', 'Uganda', 'Kyrgyzstan', 'Bolivia', 'Zambia', 'Rwanda', 'Kazakhstan', 'Hungary', 'Switzerland', 'Austria']);

export const VIEWS = [['', 'Beach sand'], ['income', 'Work and income']];
const added = r => has(r, 'benefits', COAST);
const taken = r => /beach|dune/i.test(r.siteType || '') && !/river/i.test(r.siteType) && !added(r) && !(r.countries.length && r.countries.every(c => LANDLOCKED.has(c)));
// A state's centre can lie far from its coast, so records placed only by state are counted but not drawn.
const mapped = r => r.place && !/^state/.test(r.place[2]);
const trouble = r => r.illicit || r.impacts.length;
const group = (steps, v) => v == null ? -1 : steps.findIndex(([top]) => v < top);
const pct = n => n > 0 && n < 9.95 ? n.toFixed(1) + '%' : Math.round(n || 0) + '%';
const plural = (n, word = 'record') => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

function byCountry(records, tests) {
  const out = new Map();
  for (const r of records) for (const c of r.countries) {
    if (!out.has(c)) out.set(c, {n: 0, k: tests.map(() => 0)});
    const o = out.get(c); o.n++;
    tests.forEach((t, i) => { if (t(r)) o.k[i]++; });
  }
  return out;
}

// Dots are zero-length lines with a fixed stroke width, so they keep their size on any screen.
const dots = (rows, cls) => {
  const at = rows.filter(mapped).map(r => [r, project(r.place[1], r.place[0]).map(v => v.toFixed(1)).join(' ')]);
  return `<path class="bm-halo ${cls}" d="${at.map(([, p]) => `M${p}h0`).join('')}"/>` +
    at.map(([r, p]) => `<path class="bm-dot ${cls}" d="M${p}h0" data-gid="${esc(r.gid)}" data-tip="${esc(`${r.titleEn || r.title}\n${r.place[3]}, ${r.countries.join(', ')}`)}"/>`).join('');
};
const map = (cls, label, shade, points) => `<svg class="bm-map ${cls}" viewBox="0 0 ${WORLD.width} ${WORLD.height.toFixed(1)}" role="img" aria-label="${esc(label)}">
  <g>${Object.entries(countryShapes).filter(([name]) => name !== 'Antarctica').map(([name, d]) => { const s = shade(name); return `<path class="bm-land s${s.step}" d="${d}" data-tip="${esc(s.tip)}"/>`; }).join('')}</g><g>${points}</g></svg>`;
const swatches = (steps, extra) => steps.map(([, label], i) => `<span class="in-key"><i class="bm-swatch s${i}"></i>${label}</span>`).join('') + `<span class="in-key"><i class="bm-swatch s-1"></i>${extra}</span>`;
const bar = (name, n, total, tip, link) => {
  const inner = `<span>${esc(name)}</span><span class="in-meter" aria-hidden="true"><i class="m1" style="width:${share(n, total) || 0}%"></i></span><b>${pct(share(n, total))}</b>`;
  return link ? `<a class="in-bar" href="${esc(link)}" data-tip="${esc(tip)}">${inner}</a>` : `<div class="in-bar" tabindex="0" data-tip="${esc(tip)}">${inner}</div>`;
};

function beachView(ctx) {
  const gdp = c => ctx.demand?.countries?.[c]?.gdp ?? null;
  const plus = ctx.records.filter(added), minus = ctx.records.filter(taken);
  const tally = byCountry(ctx.records, [added, taken]);
  const groups = INCOME.map(([, label], i) => {
    const inside = r => r.countries.some(c => group(INCOME, gdp(c)) === i);
    const a = count(plus, inside), b = count(minus, inside);
    return {label, a, n: a + b, x: share(a, a + b) || 0};
  });
  const rich = groups[3], poor = {a: groups[0].a + groups[1].a, n: groups[0].n + groups[1].n};
  const china = tally.get('China')?.k[0] || 0;
    return {
    answer: `In countries above $14,000 a person, <strong>${pct(rich.x)}</strong> of beach records are about adding sand. Below $4,500, <strong>${pct(share(poor.a, poor.n))}</strong> are, and the rest are about sand being taken.`,
    key: `<div class="in-keyline"><span class="in-key"><i class="bm-pin added"></i>Sand added to a coast (${fmt(count(plus, mapped))})</span><span class="in-key"><i class="bm-pin taken"></i>Sand taken from a beach or dune (${fmt(count(minus, mapped))})</span></div>`,
    map: map('bm-beach', 'World map of records of sand added to coasts and sand taken from beaches, over GDP per person. The bars below give the shares.', name => {
      const g = gdp(name), t = tally.get(name);
      return {step: group(INCOME, g), tip: `${name}${g == null ? '' : `, GDP per person $${fmt(Math.round(g))}`}\nSand added: ${plural(t?.k[0] || 0)}\nSand taken: ${plural(t?.k[1] || 0)}`};
    }, dots(minus, 'taken') + dots(plus, 'added')),
    legend: `<b>GDP per person</b>${swatches(INCOME, 'No data')}`,
    head: 'Share of beach records about adding sand, by GDP per person',
    bars: groups.map(g => bar(g.label, g.a, g.n, `${g.label}: ${fmt(g.a)} of ${plural(g.n, 'beach record')}`)).join(''),
    caveat: `Dots mark records with a known place. Our searches looked for beach nourishment mostly in Europe and the United States, so the real gap may be smaller. China had <a href="https://www.mdpi.com/2073-4441/18/2/283">about 113 projects by 2020</a>, and the archive holds ${china ? plural(china) : 'no record'} of them.`
  };
}

function incomeView(ctx) {
  const jobs = r => has(r, 'benefits', JOBS), rows = ctx.records.filter(jobs), tally = byCountry(ctx.records, [jobs]);
  const regions = WORLD_REGIONS.map(name => { const all = ctx.records.filter(r => r.regions.includes(name)); return {name, a: count(all, jobs), n: all.length}; })
    .filter(r => r.n).map(r => ({...r, x: share(r.a, r.n)})).sort((a, b) => b.x - a.x);
  const top = regions[0], asia = regions.filter(r => /Asia/.test(r.name) && r.n >= 1000).sort((a, b) => b.x - a.x);
  const rest = asia.map(r => `${pct(r.x)} from ${esc(r.name)}`);
  return {
    answer: `<strong>${pct(top.x)}</strong> of records from ${esc(top.name)} mention work or income from sand${rest.length ? `, against ${rest.slice(0, -1).join(', ')}${rest.length > 1 ? ' and ' : ''}${rest.at(-1)}` : ''}.`,
    key: `<div class="in-keyline"><span class="in-key"><i class="bm-pin work"></i>Record that mentions work or income (${fmt(count(rows, mapped))})</span></div>`,
    map: map('bm-income', 'World map of the share of each country’s records that mention work or income from sand. The bars below give the shares by region.', name => {
      const t = tally.get(name), n = t?.n || 0, k = t?.k[0] || 0;
      return {step: n < MIN_RECORDS ? -1 : group(SHARES, share(k, n)), tip: `${name}\n${n ? `${fmt(k)} of ${plural(n)}${n < MIN_RECORDS ? '' : ` (${pct(share(k, n))})`}` : 'No records'}`};
    }, dots(rows, 'work')),
    legend: `<b>Share of a country’s records</b>${swatches(SHARES, `Under ${MIN_RECORDS} records`)}`,
    head: 'Share of records that mention work or income from sand, by region',
    bars: regions.map(r => bar(r.name, r.a, r.n, `${r.name}: ${fmt(r.a)} of ${plural(r.n)}`, href('/archive', {region: r.name, benefit: JOBS}))).join(''),
    caveat: `Includes work lost through bans. ${pct(share(count(ctx.records, trouble), ctx.records.length))} of all records describe illegal mining or damage, so a low share does not mean that few people live from sand.`
  };
}

export function benefitMapView(ctx, q, subTitle, answer) {
  prepareMap();
  const pick = q.bmap === 'income' ? 'income' : '', v = pick ? incomeView(ctx) : beachView(ctx);
  const switches = `<div class="bm-switch" role="group" aria-label="Map">${VIEWS.map(([value, label]) => `<button type="button" data-set="bmap" data-value="${value}" aria-pressed="${value === pick}">${label}</button>`).join('')}</div>`;
  return subTitle('Where are benefits reported?', switches) + `<div id="lens-benefit-map">${answer(v.answer)}
    ${v.key}${v.map}<div class="bm-legend ${pick ? 'bm-income' : 'bm-beach'}">${v.legend}</div>
    <div class="in-simple"><h3 class="bm-head">${v.head}</h3>${v.bars}</div>
    <p class="in-caveat">${v.caveat}</p></div>`;
}
