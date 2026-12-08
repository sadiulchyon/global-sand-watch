// World map: countries shaded by the number of records that name them, a dot for every river basin.
// Hovering shows a country's or basin's counts; selecting one keeps it highlighted.
import {WORLD, countryShapes} from './world-shapes.js';
import {rivers} from './world-rivers.js';
import {esc, fmt, RESEARCH, REDUCED} from './util.js';

export const LEVELS = {all: [1, 25, 100, 300, 1000], research: [1, 5, 15, 30, 50]};
export const SHADES = ['#2b3426', '#4c4b36', '#72674a', '#9b875f', '#c8aa78'];   // same steps as .cmap path.l1 to .l5

const project = (lon, lat) => [(lon + 180) * WORLD.k, (WORLD.lat0 - lat) * WORLD.k];
function box(lon0, lat1, lon1, lat0) { const [x0, y0] = project(lon0, lat1), [x1, y1] = project(lon1, lat0); return [x0, y0, x1 - x0, y1 - y0]; }
export const VIEWS = {world: [0, 0, WORLD.width, WORLD.height], asia: box(62, 40, 122, 2), africa: box(22, 9, 48, -10), europe: box(-12, 60, 32, 35)};
export const VIEW_NAMES = [['world', 'World'], ['asia', 'South & Southeast Asia'], ['africa', 'East Africa'], ['europe', 'Europe']];
// Country labels for the zoomed views: one per country big enough to hold it, at the centroid of its largest outline.
const SHORT = {'Republic of Serbia': 'Serbia', 'Bosnia and Herzegovina': 'Bosnia', 'United Kingdom': 'UK', 'North Macedonia': 'N. Macedonia', 'Lao PDR': 'Laos',
  'Democratic Republic of the Congo': 'DR Congo', 'Central African Republic': 'CAR', 'United Republic of Tanzania': 'Tanzania'};
const anchors = new Map();
function anchor(name, p) {
  if (anchors.has(name)) return anchors.get(name);
  let best = null;
  for (const ring of p.split('Z')) {
    const pts = [...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(m => [+m[1], +m[2]]);
    if (pts.length < 3) continue;
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length], c = x0 * y1 - x1 * y0;
      a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
    }
    if (a && (!best || Math.abs(a) > best.area)) best = {area: Math.abs(a) / 2, x: cx / (3 * a), y: cy / (3 * a), pts};
  }
  anchors.set(name, best);
  return best;
}
function inside(pts, x, y) {
  let in_ = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}
function labels(vb, pins, t, level) {
  const [x0, y0, w, h] = vb, size = w * (w >= WORLD.width ? .0085 : .0105), out = [];
  for (const [name, p] of Object.entries(countryShapes)) {
    const a = anchor(name, p), text = SHORT[name] || name;
    if (!a || a.area < (text.length * size * .62) * size * 2.2) continue;   // too small to hold its name
    if (a.x < x0 + w * .03 || a.x > x0 + w * .97 || a.y < y0 + h * .04 || a.y > y0 + h * .96) continue;
    // Keep the label off the basin dots: try the centroid, then below, above or beside a dot it would cover, staying inside the country.
    const half = text.length * size * .3, hits = (x, y) => pins.some(([px, py, r]) => Math.abs(px - x) < half + r && Math.abs(py - y) < size * .6 + r);
    let spot = [a.x, a.y];
    if (hits(...spot)) {
      const near = pins.filter(([px, py, r]) => Math.abs(px - a.x) < half + r && Math.abs(py - a.y) < size * .6 + r);
      const tries = near.flatMap(([px, py, r]) => [[px, py + r + size * .95], [px, py - r - size * .95], [px + r + half + size * .4, py], [px - r - half - size * .4, py]]);
      spot = tries.find(([x, y]) => !hits(x, y) && inside(a.pts, x, y));
      if (!spot) continue;
    }
    const [x, y] = spot, n = t.country.get(name) || 0;
    out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${!n ? 'none' : level(n) >= 4 ? 'dark' : ''}" font-size="${size.toFixed(2)}">${esc(text)}</text>`);
  }
  return out.join('');
}
const startX = p => +(/M\s*(-?[\d.]+)/.exec(p)?.[1] || 0);

export function tally(records, layer = '') {
  const country = new Map(), basin = new Map(), rCountry = new Map(), rBasin = new Map(), bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const r of records) {
    if (layer && r.layer !== layer) continue;
    const research = r.layer === RESEARCH;
    for (const c of r.countries) { bump(country, c); if (research) bump(rCountry, c); }
    for (const b of r.basins) { bump(basin, b); if (research) bump(rBasin, b); }
  }
  return {country, basin, rCountry, rBasin};
}

// Reported places: records placed at the admin unit or town their location text names (lenses/places.json).
// Records at the same point share one dot.
export const siteKey = r => r.place ? `${r.place[0]},${r.place[1]}` : '';
function sitesOf(records, layer, country) {
  const sites = new Map();
  for (const r of records) {
    if (!r.place || (layer && r.layer !== layer) || (country && !r.countries.includes(country))) continue;
    const k = siteKey(r), s = sites.get(k) || {k, lat: r.place[0], lon: r.place[1], name: r.place[3], level: r.place[2], n: 0};
    s.n++; sites.set(k, s);
  }
  return [...sites.values()].sort((a, b) => b.n - a.n);
}
// Records in the country that name a river but no place: the river line is drawn for them, since the text gives no point.
const riverNames = new Set(rivers.map(r => r[1]));
function riversOf(records, layer, country) {
  const n = new Map();
  for (const r of records) {
    if (r.place || (layer && r.layer !== layer) || !r.countries.includes(country)) continue;
    for (const v of new Set(r.rivers || [])) if (riverNames.has(v)) n.set(v, (n.get(v) || 0) + 1);
  }
  return n;
}
// A country selected with places shown: frame the country's main outline and its places.
function countryBox(name, sites) {
  const a = anchor(name, countryShapes[name] || '');
  if (!a) return null;
  const xs = a.pts.map(p => p[0]), ys = a.pts.map(p => p[1]);
  for (const s of sites) { const [x, y] = project(s.lon, s.lat); xs.push(x); ys.push(y); }
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(x1 - x0, y1 - y0) * .08 + 1.5;
  x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
  const ratio = WORLD.width / WORLD.height, w = x1 - x0, h = y1 - y0;   // keep the frame's shape
  if (w / h < ratio) { const nw = h * ratio; x0 -= (nw - w) / 2; x1 = x0 + nw; } else { const nh = w / ratio; y0 -= (nh - h) / 2; y1 = y0 + nh; }
  return [x0, y0, x1 - x0, y1 - y0];
}

export function countryMap(host, {records, basins}, {layer = '', view = 'world', intro = false, tip = null, selected = null, onPick = null, keys = true, filtered = false, places = false, country = ''} = {}) {
  const t = tally(records, layer), named = new Set(records.flatMap(r => r.rivers || []));   // smaller rivers are drawn when zoomed in if a record names them
  const steps = layer === RESEARCH ? LEVELS.research : LEVELS.all;
  const level = n => n ? steps.filter(s => n >= s).length : 0;
  // Research-only basins are drawn first, so the watched basins sit on top of them. When the records are filtered
  // (a search, a theme, a year...), basins with no matching record are left out rather than drawn as 'in preparation'.
  const pins = basins.filter(b => b.pin && (t.basin.get(b.id) || (!filtered && !b.layer && layer !== RESEARCH) || (selected?.kind === 'basin' && selected.id === b.id))).sort((a, b) => (b.layer ? 1 : 0) - (a.layer ? 1 : 0));
  const busiest = new Set(pins.filter(b => !b.layer).sort((a, b) => (t.basin.get(b.id) || 0) - (t.basin.get(a.id) || 0)).slice(0, 8).map(b => b.id));
  const sites = places ? sitesOf(records, layer, country) : [];
  const onRiver = places && country ? riversOf(records, layer, country) : new Map();
  const vb = (places && country && countryBox(country, sites)) || VIEWS[view] || VIEWS.world, zoom = Math.pow(vb[2] / WORLD.width, .7);   // pins keep a similar size on screen when zoomed in
  const zoomed = vb[2] < WORLD.width;
  const tab = keys ? ' tabindex="0"' : '';
  host.innerHTML = `<svg class="cmap${intro && !REDUCED ? ' intro' : ''}${sites.length && country ? ' sites-on' : ''}" data-view="${esc(view)}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="World map: countries shaded by the number of records that name them, with a dot for each river basin">
    <g class="lands">${Object.entries(countryShapes).map(([name, p]) => {
      const n = t.country.get(name) || 0;
      return `<path d="${p}" class="l${level(n)}${n ? ' has' : ''}" data-kind="country" data-id="${esc(name)}" data-n="${n}" data-r="${t.rCountry.get(name) || 0}" style="--x:${(startX(p) / WORLD.width).toFixed(3)}"${n ? `${tab} role="button" aria-label="${esc(name)}: ${fmt(n)} records"` : ''}/>`;
    }).join('')}</g>
    <g class="rivers" aria-hidden="true">${rivers.filter(([rank, name]) => rank <= (zoomed ? 5 : 3) || (zoomed && named.has(name))).map(([rank, , d]) => `<path d="${d}" class="r${Math.min(rank, 4)}"/>`).join('')}</g>
    <g class="river-recs">${rivers.filter(([, name]) => onRiver.has(name)).map(([, name, d]) => `<path d="${d}" class="rrec" data-kind="river" data-id="${esc(name)}" data-name="${esc(name)}" data-n="${onRiver.get(name)}" data-r="0"${tab} role="button" aria-label="${esc(name)}: ${fmt(onRiver.get(name))} records name the river but no place"/>`).join('')}</g>
    <g class="labels" aria-hidden="true">${labels(vb, pins.map(b => [...project(...b.pin), (b.layer ? 2.5 : 3 + Math.sqrt(t.basin.get(b.id) || 0) / 7) * zoom * 1.3]), t, level)}</g>
    <g class="sites">${sites.map(s => {
      const [x, y] = project(s.lon, s.lat), r = (.55 + Math.sqrt(s.n) * .32) * zoom;
      return `<circle class="site" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" data-kind="site" data-id="${s.k}" data-name="${esc(s.name)}" data-level="${esc(s.level)}" data-n="${s.n}" data-r="0"${tab} role="button" aria-label="${esc(s.name)}: ${fmt(s.n)} records"/>`;
    }).join('')}</g>
    <g class="pins">${pins.map(b => {
      const [x, y] = project(...b.pin), n = t.basin.get(b.id) || 0;
      const r = (!n ? 2.6 : b.layer ? 1.6 + Math.sqrt(n) / 3 : 3 + Math.sqrt(n) / 7) * zoom;
      return `<g class="pin${b.layer ? ' lit' : ''}${n ? '' : ' planned'}" data-kind="basin" data-id="${esc(b.id)}" data-name="${esc(b.name)}" data-n="${n}" data-r="${t.rBasin.get(b.id) || 0}" style="--x:${(x / WORLD.width).toFixed(3)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"${tab} role="button" aria-label="${esc(b.name)}: ${n ? `${fmt(n)} records` : 'watch in preparation'}">${busiest.has(b.id) ? `<circle class="ring" r="${r.toFixed(2)}"/>` : ''}<circle class="core" r="${r.toFixed(2)}"/></g>`;
    }).join('')}</g>
  </svg>`;
  const svg = host.querySelector('svg');
  if (svg.classList.contains('intro')) setTimeout(() => svg.classList.remove('intro'), 2600);   // a later re-ordering must not replay the fade
  const target = el => el?.closest?.('.pin, .site, .rrec, path.has');
  const label = el => el.dataset.kind === 'country' ? el.dataset.id : el.dataset.name;
  const pick = el => {
    svg.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
    if (el) { el.classList.add('sel'); el.parentNode.append(el); }   // drawn last, so its outline shows
    onPick?.(el ? {kind: el.dataset.kind, id: el.dataset.id, name: label(el)} : null);
  };
  if (tip) {
    const show = (el, x, y) => {
      const n = +el.dataset.n, r = +el.dataset.r;
      const what = el.dataset.kind === 'site' ? `${fmt(n)} ${n === 1 ? 'record' : 'records'} · ${esc(el.dataset.level)}, approximate` :
        el.dataset.kind === 'river' ? `${fmt(n)} ${n === 1 ? 'record names' : 'records name'} the river but no place along it` : !n ? 'Watch in preparation' : layer ? `${fmt(n)} ${layer === RESEARCH ? (n === 1 ? 'study' : 'studies') : 'records'}` : `${fmt(n)} records${r ? ` · ${fmt(r)} research` : ''}`;
      tip.innerHTML = `<strong>${esc(label(el))}</strong>${what}`;
      const frame = tip.parentElement.getBoundingClientRect();
      tip.style.left = `${x - frame.left}px`; tip.style.top = `${y - frame.top}px`; tip.hidden = false;
    };
    svg.addEventListener('pointermove', e => { const el = target(e.target); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.addEventListener('focusin', e => { const el = target(e.target); if (!el) return; const b = el.getBoundingClientRect(); show(el, b.left + b.width / 2, b.top); });
    svg.addEventListener('focusout', () => { tip.hidden = true; });
  }
  const choose = el => { if (el && !el.classList.contains('planned')) pick(el.classList.contains('sel') ? null : el); };
  svg.addEventListener('click', e => choose(target(e.target)));
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(target(e.target)); } });
  if (selected) {
    const el = svg.querySelector(`[data-kind="${selected.kind}"][data-id="${CSS.escape(selected.id)}"]`);
    if (el) { el.classList.add('sel'); el.parentNode.append(el); }
  }
  // On a phone the world map is wider than the screen and scrolls sideways: start on the selection, or on Africa and Asia.
  if (host.scrollWidth > host.clientWidth + 4) {
    const el = svg.querySelector('.sel'), b = el?.getBoundingClientRect(), frame = host.getBoundingClientRect();
    host.scrollLeft = (b ? b.left - frame.left + b.width / 2 : host.scrollWidth * .62) - host.clientWidth / 2;
  }
  return {steps, clear: () => pick(null)};
}
