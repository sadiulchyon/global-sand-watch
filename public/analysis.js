// All counts are archive records. Theme and place counts do not identify independent events.
export const share = (n, base) => base ? 100 * n / base : null;
export const has = (r, field, value) => r[field]?.includes(value);
export const count = (rows, predicate) => rows.reduce((n, r) => n + Number(Boolean(predicate(r))), 0);
export const tally = (rows, field, value) => count(rows, r => has(r, field, value));
export const unique = items => [...new Set(items)];
export const byName = (a, b) => a.name.localeCompare(b.name, 'en');
export const year = r => Number(r.date?.slice(0, 4)) || null;

// Sort by the absolute difference between two proportions, never by the difference in counts.
export function compareThemes(a, b, themes) {
  if (!a.length || !b.length) return [];
  return themes.map(name => {
    const first = tally(a, 'themes', name), second = tally(b, 'themes', name);
    const x = share(first, a.length), y = share(second, b.length);
    return {name, first, second, x, y, difference: y - x};
  }).sort((u, v) => Math.abs(v.difference) - Math.abs(u.difference) || byName(u, v));
}

// Direct standardization. A report naming more than one country cannot be placed
// in a single mutually exclusive stratum, so exclude it from both periods.
export function countryMix(news, theme, last, span = 5, minimum = 10) {
  const start = last - 2 * span + 1, mid = start + span;
  const groups = new Map();
  for (const r of news) {
    const y = year(r);
    if (!y || y < start || y > last || r.countries.length !== 1) continue;
    const name = r.countries[0];
    if (!groups.has(name)) groups.set(name, {name, samples: [[], []]});
    groups.get(name).samples[Number(y >= mid)].push(r);
  }
  const rows = [...groups.values()].filter(c => c.samples.every(list => list.length >= minimum));
  const totals = [0, 1].map(i => rows.reduce((s, r) => s + r.samples[i].length, 0));
  const tagged = [0, 0];
  let fixed = 0;
  for (const r of rows) {
    r.n = r.samples.map(list => list.length);
    r.hit = r.samples.map((list, i) => {
      const k = tally(list, 'themes', theme);
      tagged[i] += k;
      return k;
    });
    r.rate = r.hit.map((k, i) => share(k, r.n[i]));
    r.weight = r.n.map((n, i) => n / totals[i]);
    fixed += r.weight[0] * r.rate[1];
  }
  rows.sort((a, b) => b.n[0] + b.n[1] - a.n[0] - a.n[1] || byName(a, b));
  const rates = tagged.map((k, i) => share(k, totals[i]));
  // Recalculate the pooled change after dropping one country at a time.
  // Keep the same eligibility rule and the other countries' reports intact.
  let influence = null;
  if (rows.length > 1) for (const r of rows) {
    const rest = r.n.map((n,i) => share(tagged[i] - r.hit[i], totals[i] - n));
    r.without = rest[1] - rest[0];
    const effect = Math.abs(r.without - (rates[1] - rates[0]));
    if (!influence || effect > influence.effect) influence = {row:r, effect};
  }
  return {start, mid, last, totals, tagged, rates, fixed, rows, minimum, influence};
}

// Reuse the Archive's coordinate key. No interpolation between publication years.
export function histories(news, first, last) {
  const places = new Map();
  for (const r of news) {
    const y = year(r);
    if (!r.place || !y || y < first || y > last) continue;
    const [lat, lon, level, name] = r.place, site = `${lat},${lon}`;
    if (!places.has(site)) places.set(site, {site, level, names: new Set(), countries: [...r.countries], years: new Map(), n: 0});
    const p = places.get(site);
    p.names.add(name);
    // A cross-border story can also name countries outside the mapped location.
    p.countries = p.countries.filter(c => r.countries.includes(c));
    p.years.set(y, (p.years.get(y) || 0) + 1);
    p.n++;
  }
  return [...places.values()].map(p => ({...p, name: [...p.names].join(' / ')}))
    .sort((a, b) => b.years.size - a.years.size || b.n - a.n || byName(a, b));
}

export function benefitRows(records, categories) {
  const reviewed = records.filter(r => r.benefits?.length);
  const sourceCounts = list => {
    const parts = ['News', 'Official', 'Research'].map(t => count(list, r => r.category === t));
    return [...parts, list.length - parts.reduce((a, b) => a + b, 0)];
  };
  const totals = sourceCounts(reviewed);
  const rows = categories.map(({name, description}) => {
    const list = reviewed.filter(r => has(r, 'benefits', name));
    const parts = sourceCounts(list);
    const other = reviewed.length - list.length;
    const contrast = list.length && other ? parts.map((n,i)=>{
      const selected = share(n,list.length), rest = share(totals[i]-n,other);
      return {i, selected, rest, gap:Math.abs(selected-rest)};
    }).sort((a,b)=>b.gap-a.gap)[0] : null;
    return {name, description, list, n: list.length, parts, contrast, overlap: count(list, r => r.impacts?.length)};
  }).filter(r => r.n).sort((a, b) => b.n - a.n || byName(a, b));
  return {reviewed, rows};
}

export function extractionRows(literature, basins) {
  return basins.filter(b => b.id !== 'global').map(b => {
    const list = literature.filter(r => has(r, 'basins', b.id));
    const figures = count(list, r => r.reported?.amount);
    return {id: b.id, name: b.name, short: b.short || b.name, n: list.length, figures, rate: share(figures, list.length)};
  }).filter(b => b.n).sort((a, b) => b.n - a.n || byName(a, b));
}
