// Puts the reviewed extraction figures (lenses/extraction-figures.json) on common units.
// Only arithmetic on what each source states: no figure is estimated. The one assumption,
// a dry bulk density for sources that give only volume, is flagged on every figure that uses it.
export const DENSITY = 1.6;                     // t/m3, as Bravard et al. (2013) state for the Mekong
export const FT3 = 0.028316846592;              // m3 per cubic foot
export const SHORT_TON = 1.102311311;           // short tons per tonne
export const YD3 = 1.307950619;                 // cubic yards per m3
export const FOOT = 3.280839895;                // feet per metre
export const MILE = 1.609344;                   // km per mile
export const MONTH = 365.25 / 12;               // days
export const SCALES = [
  ['site','One site or group of sites'], ['reach','River reach'], ['river','Whole river'], ['lake','Lake'],
  ['delta','Delta or estuary'], ['region','State, province or district'], ['country','Country'], ['world','World']
];
export const NOT_EXTRACTION = ['demand', 'production'];   // sand needed or aggregate produced, including quarries

const pair = v => Array.isArray(v) ? v : [v, v];
const geo = ([a, b]) => Math.sqrt(a * b);

// One figure on common units: tonnes [low, high] per year (per: 'year'), per day (per: 'day'),
// or for no stated period (per: null); depth removed in metres where an area is given.
export function normalize(f, density = DENSITY) {
  let volume = f.unit === 'm3' ? pair(f.v) : f.unit === 'ft3' ? pair(f.v).map(x => x * FT3) : null;
  let mass, assumed = false;
  if (f.t) mass = pair(f.t);
  else if (f.unit === 't' || f.unit === 'ton') mass = pair(f.v);
  else { mass = volume.map(x => x * (f.rho || density)); assumed = !f.rho; }
  if (f.range && !Array.isArray(f.v)) {           // a stated range or ± around one value
    const k = f.range.map(x => x / f.v);
    mass = k.map(x => mass[0] * x);
    if (volume) volume = k.map(x => volume[0] * x);
  }
  let per = null, divide = 1, years = null;
  const span = f.years?.[0] && f.years[1] ? f.years[1] - f.years[0] + 1 : null;   // inclusive, as LIT-0055 counts 2004-2020
  if (f.kind === 'rate') per = 'year';
  else if (f.kind === 'day') per = 'day';
  else if (f.kind === 'month') { per = 'day'; divide = MONTH; }
  else if (f.kind === 'total') {
    if (f.over?.days) { per = 'day'; divide = f.over.days; }
    else if (f.over?.months) { per = 'day'; divide = f.over.months * MONTH; }
    else if (f.over?.years || span) { per = 'year'; divide = years = f.over?.years || span; }
  }
  const t = mass.map(x => x / divide);
  const out = {...f, t, mid: geo(t), per, assumed, averaged: f.kind === 'total' && per !== null, n: years};
  if (f.years?.[0] && f.years[1]) out.year = (f.years[0] + f.years[1]) / 2;
  if (f.area) {
    const m3 = volume || mass.map(x => x / density);
    out.depth = m3.map(x => x / f.area);
    out.depthAssumed = !volume;
  }
  if (f.km && per === 'year') out.perKm = t.map(x => x / f.km);
  return out;
}

// Figures that repeat one estimate share a `same` key: keep one, preferring a dated yearly figure,
// and count the records that give it.
export function distinct(list) {
  const groups = new Map();
  for (const f of list) {
    const key = f.same || `${f.id}|${f.text}|${f.place}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  return [...groups.values()].map(g => {
    const best = g.find(f => f.per === 'year' && f.year) || g.find(f => f.per === 'year') || g[0];
    return {...best, records: [...new Set(g.map(f => f.id))]};
  });
}

export const isExtraction = f => !NOT_EXTRACTION.includes(f.act);

// Plain-language amounts: "34 million t", or "37 million short tons" in US units.
export function mass(t, us = false) {
  const x = us ? t * SHORT_TON : t, unit = us ? 'short tons' : 't';
  const scale = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']].find(([k]) => x >= k);
  const n = scale ? x / scale[0] : x;
  const digits = n >= 100 ? 0 : n >= 10 ? 0 : n >= 1 ? 1 : 2;
  return `${Number(n.toFixed(digits)).toLocaleString('en-US')}${scale ? ' ' + scale[1] : ''} ${unit}`;
}
export function massRange([a, b], us = false) {
  if (Math.abs(b - a) / b < .005) return mass(a, us);
  const [x, y] = [mass(a, us), mass(b, us)].map(s => s.match(/^([\d.,]+)(?: (thousand|million|billion))? (.+)$/));
  return x[2] === y[2] ? `${x[1]}–${y[1]}${y[2] ? ' ' + y[2] : ''} ${y[3]}` : `${x[1]}${x[2] ? ' ' + x[2] : ''}–${mass(b, us)}`;
}
export const depth = (m, us) => us ? `${(m * FOOT).toFixed(m * FOOT < 10 ? 1 : 0)} ft` : `${m.toFixed(m < 10 ? 1 : 0)} m`;
