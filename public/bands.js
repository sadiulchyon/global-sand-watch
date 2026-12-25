// Records by latitude and longitude (J. Best, 24 December 2026): the records in view, counted in 5-degree bands,
// as a number or as a share of the mapped records in view. Opened by a button beside the map guide.
import {esc, fmt, RESEARCH} from './util.js';
import {GLOBAL_NORTH} from './core.js';

export const STEP = 5;
const AXES = {
  lat: {title: 'Latitude', at: 0, whole: [-60, 85], limit: [-90, 90], signs: ['S', 'N'], zero: 'Equator'},
  lon: {title: 'Longitude', at: 1, whole: [-180, 180], limit: [-180, 180], signs: ['W', 'E'], zero: 'Greenwich'}
};
const degree = (v, axis) => `${Math.abs(v)}°${v === 0 || Math.abs(v) === 180 ? '' : ' ' + AXES[axis].signs[+(v > 0)]}`;
export const bandName = (v, axis) => {
  const a = Math.abs(v), b = Math.abs(v + STEP);
  return `${Math.min(a, b)}–${Math.max(a, b)}° ${AXES[axis].signs[+(v >= 0)]}`;
};

// A record counts once in each band it names a place in, so a paper with several study sites can count in several.
export function countBands(records, site = '') {
  const out = {lat: new Map(), lon: new Map(), n: 0, north: 0};
  for (const r of records) {
    let points = r.sites || (r.place ? [r.place] : []);
    if (site && site !== 'none') points = points.filter(p => `${p[0]},${p[1]}` === site);
    if (!points.length) continue;
    out.n++;
    if (points.some(p => p[0] >= 0)) out.north++;
    for (const [axis, {at, limit}] of Object.entries(AXES)) {
      for (const v of new Set(points.map(p => Math.min(limit[1] - STEP, Math.floor(p[at] / STEP) * STEP)))) {
        const e = out[axis].get(v) || {n: 0, studies: 0};
        e.n++;
        if (r.layer === RESEARCH) e.studies++;
        out[axis].set(v, e);
      }
    }
  }
  return out;
}

// Records naming a country in the Global South, the North, or both (then counted in each), with or without a mapped place.
export function countHalves(records) {
  const out = {n: 0, south: {n: 0, studies: 0}, north: {n: 0, studies: 0}};
  for (const r of records) {
    if (!r.countries.length) continue;
    out.n++;
    for (const half of new Set(r.countries.map(c => GLOBAL_NORTH.has(c) ? 'north' : 'south'))) {
      out[half].n++;
      if (r.layer === RESEARCH) out[half].studies++;
    }
  }
  return out;
}

// The bands drawn: the whole world, or the bands around the selection.
function range(bands, axis, local) {
  const {whole, limit} = AXES[axis], keys = [...bands.keys()];
  let [lo, hi] = local && keys.length ? [Math.min(...keys) - STEP, Math.max(...keys) + 2 * STEP]
    : [Math.min(whole[0], ...keys), Math.max(whole[1], ...keys.map(k => k + STEP))];
  while (hi - lo < 6 * STEP) { hi += STEP; if (hi - lo < 6 * STEP) lo -= STEP; }
  return [Math.max(limit[0], lo), Math.min(limit[1], hi)];
}
const round = x => { const p = 10 ** Math.floor(Math.log10(x)); return [1, 2, 3, 4, 5, 6, 8, 10].map(m => m * p).find(m => m >= x * .999); };
const share = x => x > 0 && x < .1 ? '<0.1%' : `${x < 10 ? +x.toFixed(1) : Math.round(x)}%`;

function chart(axis, now, full, all, {percent, local}) {
  const bands = now[axis], [lo, hi] = range(full[axis], axis, local), size = hi - lo;
  const value = (e, n) => percent ? 100 * (e || 0) / (n || 1) : e || 0;
  // In numbers the scale is that of all years, so the bars grow while the years play.
  const scale = percent ? now : full;
  const top = round(Math.max(percent ? .1 : 1, ...[...scale[axis].values()].map(e => value(e.n, scale.n)), ...(all ? [...all[axis].values()].map(e => value(e.n, all.n)) : [])));
  const rows = [], table = [];
  for (let v = lo; v < hi; v += STEP) {
    const e = bands.get(v) || {n: 0, studies: 0}, a = all?.[axis].get(v)?.n || 0;
    const pct = share(100 * e.n / (now.n || 1)), name = bandName(v, axis);
    const parts = [[e.n - e.studies, 'press'], [e.studies, 'study']].filter(([n]) => n);
    const tip = `${name}|${fmt(e.n)} ${e.n === 1 ? 'record' : 'records'} · ${e.n ? pct : '0%'}|${fmt(e.n - e.studies)} press & official · ${fmt(e.studies)} research${all ? `|All records: ${share(100 * a / all.n)}` : ''}`;
    rows.push(`<div class="bn" data-tip="${esc(tip)}">${parts.map(([n, k]) => `<i class="${k}" style="--v:${(100 * value(n, now.n) / top).toFixed(2)}%"></i>`).join('')}${all && a ? `<u style="--v:${(100 * value(a, all.n) / top).toFixed(2)}%"></u>` : ''}</div>`);
    if (e.n) table.push(`<tr><th scope="row">${name}</th><td>${fmt(e.n)}</td><td>${pct}</td></tr>`);
  }
  const every = size > 200 ? 60 : size > 90 ? 30 : size > 40 ? 10 : 5, ticks = [];
  for (let v = Math.ceil(lo / every) * every; v <= hi; v += every) ticks.push(`<span style="--p:${(100 * (v - lo) / size).toFixed(2)}%">${degree(v, axis)}</span>`);
  const label = v => percent ? `${+v.toFixed(2)}%` : fmt(v);
  const marks = (percent || top >= 2 ? [0, .5, 1] : [0, 1]).map(k => `<span style="--p:${100 * k}%">${label(top * k)}</span>`);
  const zero = lo < 0 && hi > 0 ? `<b class="bn-zero" style="--p:${(100 * -lo / size).toFixed(2)}%"><em>${AXES[axis].zero}</em></b>` : '';
  return `<figure class="bands-fig ${axis}">
    <figcaption>${AXES[axis].title}</figcaption>
    <div class="bn-plot" aria-hidden="true"><div class="bn-grid">${marks.map(m => m.replace(/>.*</, '><')).join('')}</div>${zero}<div class="bn-rows">${rows.join('')}</div>
      <div class="bn-deg">${ticks.join('')}</div><div class="bn-val">${marks.join('')}</div></div>
    <table class="sr"><caption>Records by ${AXES[axis].title.toLowerCase()}</caption><tr><th scope="col">Band</th><th scope="col">Records</th><th scope="col">Share of mapped records in view</th></tr>${table.join('')}</table>
  </figure>`;
}

function split(now, full, all, percent) {
  const base = (percent ? now.n : full.n) || 1;
  const rows = [['south', 'Global South'], ['north', 'Global North']].map(([k, name]) => {
    const e = now[k], a = all?.[k].n || 0, press = e.n - e.studies, pct = share(100 * e.n / (now.n || 1));
    const tip = `${name}|${fmt(e.n)} ${e.n === 1 ? 'record' : 'records'} · ${pct}|${fmt(press)} press & official · ${fmt(e.studies)} research${all ? `|All records: ${share(100 * a / all.n)}` : ''}`;
    return `<div class="hv bn" data-tip="${esc(tip)}"><span>${name}</span><div class="hv-bar" aria-hidden="true">${[[press, 'press'], [e.studies, 'study']].filter(([n]) => n).map(([n, c]) => `<i class="${c}" style="--v:${(100 * n / base).toFixed(2)}%"></i>`).join('')}${all ? `<u style="--v:${(100 * a / all.n).toFixed(2)}%"></u>` : ''}</div><b>${percent ? pct : fmt(e.n)}</b></div>`;
  });
  return `<div class="bands-split">${rows.join('')}</div>`;
}

const peak = bands => [...bands].reduce((a, b) => b[1].n > a[1].n ? b : a);
let everything;   // the whole archive, counted once: the reference marks

/* records: those in view. year: the year shown by the records-over-time layer, or null.
   narrowed: a filter is on. local: a country, region or place is selected, so the axes follow it. */
export function drawBands(host, {records, archive, yearOf, year = null, site = '', percent = false, narrowed = false, local = false, halves = true}) {
  const full = countBands(records, site);
  const dated = year == null ? records : records.filter(r => { const y = yearOf(r); return y && y <= year; });
  const now = year == null ? full : countBands(dated, site), sides = halves ? countHalves(dated) : null;
  if (everything?.from !== archive) everything = {from: archive, ...countBands(archive), halves: countHalves(archive)};
  const all = percent && narrowed && !local ? everything : null;
  const modes = [['number', 'Number'], ['percent', 'Percent']].map(([k, t]) => `<button type="button" data-bands="${k}" aria-pressed="${(k === 'percent') === percent}">${t}</button>`).join('');
  let answer = 'No mapped records in this selection.';
  const south = sides?.n ? `${share(100 * sides.south.n / sides.n)} name a Global South country.` : '';
  if (now.n) {
    const [la, a] = peak(now.lat), [lo, b] = peak(now.lon);
    answer = `Most records: ${bandName(la, 'lat')} (${share(100 * a.n / now.n)}) and ${bandName(lo, 'lon')} (${share(100 * b.n / now.n)}).${local ? '' : ` ${share(100 * now.north / now.n)} name a place north of the Equator.`}`;
  }
  if (south) answer = `${south} ${answer}`;
  const kinds = [['press', 'Press &amp; official', records.some(r => r.layer !== RESEARCH)], ['study', 'Research', records.some(r => r.layer === RESEARCH)]].filter(k => k[2]);
  const focused = host.contains(document.activeElement) && document.activeElement.dataset.bands;
  host.innerHTML = `<div class="bands-head"><div><h3>Records by latitude and longitude${year == null ? '' : `, to ${year}`}</h3><p>${answer}</p></div>
      <div class="bands-mode" role="group" aria-label="Show as">${modes}</div></div>
    ${sides?.n ? split(sides, year == null ? sides : countHalves(records), all?.halves, percent) : ''}
    ${full.n ? `<div class="bands-figs">${chart('lat', now, full, all, {percent, local})}${chart('lon', now, full, all, {percent, local})}</div>` : ''}
    ${full.n || sides?.n ? `<p class="bands-key">${kinds.map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('')}${all ? '<span><u></u>All records in the archive</span>' : ''}</p>` : ''}
    <p class="bands-note">${STEP}° bands. ${fmt(now.n)} of ${fmt(dated.length)} records have a mapped place.${sides?.n ? ' Global North: UNCTAD’s developed economies; South: all other countries.' : ''} Shows where records come from, not how much is mined.</p>
    <div class="bands-tip" hidden></div>`;
  if (focused) host.querySelector(`[data-bands=${focused}]`)?.focus({preventScroll: true});
}

export function bandTips(host) {
  const show = e => {
    const tip = host.querySelector('.bands-tip'), row = e.target.closest?.('.bn');
    if (!tip) return;
    host.querySelector('.bn.on')?.classList.remove('on');
    tip.hidden = !row;
    if (!row) return;
    row.classList.add('on');
    const [name, ...lines] = row.dataset.tip.split('|');
    tip.innerHTML = `<b>${esc(name)}</b>${lines.map(l => `<span>${esc(l)}</span>`).join('')}`;
    const box = host.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    tip.style.left = `${Math.max(8, Math.min(box.width - tip.offsetWidth - 8, x + 14))}px`;
    tip.style.top = `${Math.max(8, y - tip.offsetHeight - 12)}px`;
  };
  host.addEventListener('pointermove', show);
  host.addEventListener('pointerdown', show);
  host.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') show({target: host}); });
}
