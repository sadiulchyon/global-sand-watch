// World map: countries shaded by the number of records that name them. Three kinds of marker sit on top:
// a dot for each place records name, a dashed ring per country for its records that name no place,
// and a diamond for each river basin. Markers of one kind never overlap: basins that would are drawn as one
// stacked diamond that zooms in when selected, and a ring that would cover a larger one is left for a closer view.
// On the whole world only rings of 10 records or more are drawn; zoomed in, every ring is, with its count inside.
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
  const country = new Map(), basin = new Map(), rCountry = new Map(), rBasin = new Map(), noPlace = new Map(), bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const r of records) {
    if (layer && r.layer !== layer) continue;
    const research = r.layer === RESEARCH;
    for (const c of r.countries) { bump(country, c); if (research) bump(rCountry, c); if (!r.place) bump(noPlace, c); }
    for (const b of r.basins) { bump(basin, b); if (research) bump(rBasin, b); }
  }
  return {country, basin, rCountry, rBasin, noPlace};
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

// The frame's shape is kept, so a box drawn round a few markers fills the map the way the fixed views do.
function fit(x0, y0, x1, y1, min = 0) {
  const ratio = WORLD.width / WORLD.height;
  let w = Math.max(x1 - x0, min), h = Math.max(y1 - y0, min / ratio);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (w / h < ratio) w = h * ratio; else h = w / ratio;
  return [cx - w / 2, cy - h / 2, w, h];
}
// Basins whose diamonds would touch at this zoom share one stacked diamond, placed on the busiest of them.
function cluster(pins, count, reach, alone) {
  const groups = [];
  for (const b of [...pins].sort((a, b) => count(b) - count(a))) {
    const [x, y] = project(...b.pin);
    const g = b.id === alone ? null : groups.find(g => !g.alone && Math.hypot(g.x - x, g.y - y) < reach);
    if (g) g.items.push(b); else groups.push({x, y, items: [b], alone: b.id === alone});
  }
  return groups;
}
const RING_STEPS = [[100, 6.4], [10, 4.6], [1, 3]];   // records with no place in a country: ring radius in three steps

export function countryMap(host, {records, basins}, {layer = '', view = 'world', intro = false, tip = null, selected = null, onPick = null, keys = true, filtered = false, places = false, country = '', showBasins = true, showNoPlace = false, box = null, onFrame = null} = {}) {
  const t = tally(records, layer), named = new Set(records.flatMap(r => r.rivers || []));   // smaller rivers are drawn when zoomed in if a record names them
  const steps = layer === RESEARCH ? LEVELS.research : LEVELS.all;
  const level = n => n ? steps.filter(s => n >= s).length : 0;
  // Research-only basins are drawn first, so the watched basins sit on top of them. When the records are filtered
  // (a search, a theme, a year...), basins with no matching record are left out rather than drawn as 'in preparation'.
  const pins = basins.filter(b => b.pin && (t.basin.get(b.id) || (!filtered && !b.layer && layer !== RESEARCH) || (selected?.kind === 'basin' && selected.id === b.id))).sort((a, b) => (b.layer ? 1 : 0) - (a.layer ? 1 : 0));
  const sites = places ? sitesOf(records, layer, country) : [];
  const onRiver = places && country ? riversOf(records, layer, country) : new Map();
  const vb = box || (places && country && countryBox(country, sites)) || VIEWS[view] || VIEWS.world, zoom = Math.pow(vb[2] / WORLD.width, .7);   // pins keep a similar size on screen when zoomed in
  const zoomed = vb[2] < WORLD.width;
  const tab = keys ? ' tabindex="0"' : '';
  const D = 2.7 * zoom;   // half the width of a basin diamond
  const groups = showBasins ? cluster(pins, b => t.basin.get(b.id) || 0, D * 2.25, selected?.kind === 'basin' ? selected.id : '') : [];
  const diamond = r => `M0,${(-r).toFixed(2)}L${r.toFixed(2)},0L0,${r.toFixed(2)}L${(-r).toFixed(2)},0Z`;
  // Rings: the largest counts first; one that would touch a ring already drawn is tried at the smallest size, then left out.
  const rings = [];
  if (showNoPlace) for (const [name, n] of [...t.noPlace.entries()].sort((a, b) => b[1] - a[1])) {
    const a = anchor(name, countryShapes[name] || '');
    const chosen = selected?.kind === 'noplace' && selected.id === name;
    if (!a || (!zoomed && n < 10 && !chosen)) continue;
    const want = RING_STEPS.find(([min]) => n >= min)[1] * zoom, small = RING_STEPS[2][1] * zoom;
    const free = (r, x = a.x, y = a.y) => !rings.some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + .6 * zoom);
    const r = free(want) || chosen ? want : free(small) ? small : 0;
    if (!r) continue;
    // Step off a basin diamond the ring would sit on, staying inside the country and clear of other rings.
    const clear = (x, y) => !groups.some(g => Math.hypot(g.x - x, g.y - y) < r + D * 1.3), step = r + D * 1.6;
    const spot = clear(a.x, a.y) ? [a.x, a.y] : [[step, 0], [-step, 0], [0, step], [0, -step], [step * .7, step * .7], [-step * .7, step * .7], [step * .7, -step * .7], [-step * .7, -step * .7]]
      .map(([dx, dy]) => [a.x + dx, a.y + dy]).find(([x, y]) => clear(x, y) && free(r, x, y) && inside(a.pts, x, y)) || [a.x, a.y];
    rings.push({name, n, x: spot[0], y: spot[1], r});
  }
  const marks = [...groups.map(g => [g.x, g.y, D * 1.5]), ...rings.map(o => [o.x, o.y, o.r])];
  host.innerHTML = `<svg class="cmap${intro && !REDUCED ? ' intro' : ''}${sites.length && country ? ' sites-on' : ''}" data-view="${box ? 'box' : esc(view)}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="World map: countries shaded by the number of records that name them, with dots for named places, rings for records with no place and diamonds for river basins">
    <g class="lands">${Object.entries(countryShapes).map(([name, p]) => {
      const n = t.country.get(name) || 0;
      return `<path d="${p}" class="l${level(n)}${n ? ' has' : ''}" data-kind="country" data-id="${esc(name)}" data-n="${n}" data-r="${t.rCountry.get(name) || 0}" data-u="${t.noPlace.get(name) || 0}" style="--x:${(startX(p) / WORLD.width).toFixed(3)}"${n ? `${tab} role="button" aria-label="${esc(name)}: ${fmt(n)} records"` : ''}/>`;
    }).join('')}</g>
    <g class="rivers" aria-hidden="true">${rivers.filter(([rank, name]) => rank <= (zoomed ? 5 : 3) || (zoomed && named.has(name))).map(([rank, , d]) => `<path d="${d}" class="r${Math.min(rank, 4)}"/>`).join('')}</g>
    <g class="river-recs">${rivers.filter(([, name]) => onRiver.has(name)).map(([, name, d]) => `<path d="${d}" class="rrec" data-kind="river" data-id="${esc(name)}" data-name="${esc(name)}" data-n="${onRiver.get(name)}" data-r="0"${tab} role="button" aria-label="${esc(name)}: ${fmt(onRiver.get(name))} records name the river but no place"/>`).join('')}</g>
    <g class="labels" aria-hidden="true">${labels(vb, marks, t, level)}</g>
    <g class="sites">${sites.map(s => {
      const [x, y] = project(s.lon, s.lat), r = (.55 + Math.sqrt(s.n) * .32) * zoom;
      return `<circle class="site" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" data-kind="site" data-id="${s.k}" data-name="${esc(s.name)}" data-level="${esc(s.level)}" data-n="${s.n}" data-r="0"${tab} role="button" aria-label="${esc(s.name)}: ${fmt(s.n)} records"/>`;
    }).join('')}</g>
    <g class="rings">${rings.map(o => `<g class="noplace" data-kind="noplace" data-id="${esc(o.name)}" data-name="${esc(o.name)}" data-n="${o.n}" data-r="0" transform="translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})"${tab} role="button" aria-label="${esc(o.name)}: ${fmt(o.n)} records name no place"><circle class="hit" r="${o.r.toFixed(2)}"/><circle class="ring" r="${o.r.toFixed(2)}"/>${zoomed ? `<text font-size="${(o.r * (o.n > 999 ? .58 : o.n > 99 ? .72 : o.n > 9 ? .9 : 1.05)).toFixed(2)}">${o.n}</text>` : ''}</g>`).join('')}</g>
    <g class="pins">${groups.map(g => {
      const b = g.items[0], many = g.items.length > 1, n = g.items.reduce((sum, x) => sum + (t.basin.get(x.id) || 0), 0), lit = g.items.every(x => x.layer);
      const names = g.items.slice(0, 3).map(x => x.short || x.name).join(', ') + (g.items.length > 3 ? ` and ${g.items.length - 3} more` : '');
      const xs = g.items.map(x => project(...x.pin)[0]), ys = g.items.map(x => project(...x.pin)[1]), pad = D * 5;
      const zoomTo = many ? fit(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, Math.min(vb[2] * .45, 60)).map(v => v.toFixed(1)).join(' ') : '';
      return many
        ? `<g class="pin stack${lit ? ' lit' : ''}" data-kind="stack" data-id="${esc(g.items.map(x => x.id).join(' '))}" data-name="${g.items.length} river basins" data-names="${esc(names)}" data-box="${zoomTo}" data-n="${n}" data-r="0" style="--x:${(g.x / WORLD.width).toFixed(3)}" transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})"${tab} role="button" aria-label="${g.items.length} river basins close together (${esc(names)}): select to zoom in"><path class="under" d="${diamond(D * 1.25)}" transform="translate(${(D * .55).toFixed(2)} ${(-D * .55).toFixed(2)})"/><path class="core" d="${diamond(D * 1.25)}"/></g>`
        : `<g class="pin${b.layer ? ' lit' : ''}${n ? '' : ' planned'}" data-kind="basin" data-id="${esc(b.id)}" data-name="${esc(b.name)}" data-n="${n}" data-r="${t.rBasin.get(b.id) || 0}" style="--x:${(g.x / WORLD.width).toFixed(3)}" transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})"${tab} role="button" aria-label="${esc(b.name)}: ${n ? `${fmt(n)} records` : 'watch in preparation'}"><path class="core" d="${diamond(D)}"/></g>`;
    }).join('')}</g>
  </svg>`;
  const svg = host.querySelector('svg');
  if (svg.classList.contains('intro')) setTimeout(() => svg.classList.remove('intro'), 2600);   // a later re-ordering must not replay the fade
  const target = el => el?.closest?.('.pin, .noplace, .site, .rrec, path.has');
  const label = el => el.dataset.kind === 'country' ? el.dataset.id : el.dataset.name;
  const pick = el => {
    svg.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
    if (el?.dataset.kind === 'stack') { onPick?.({kind: 'stack', box: el.dataset.box.split(' ').map(Number)}); return; }
    if (el) { el.classList.add('sel'); el.parentNode.append(el); }   // drawn last, so its outline shows
    onPick?.(el ? {kind: el.dataset.kind, id: el.dataset.id, name: label(el)} : null);
  };
  if (tip) {
    const show = (el, x, y) => {
      const n = +el.dataset.n, r = +el.dataset.r, u = +el.dataset.u, kind = el.dataset.kind, recs = n === 1 ? 'record' : 'records';
      const what = kind === 'noplace' ? `${fmt(n)} ${recs} with no place named · country level only` :
        kind === 'stack' ? `${esc(el.dataset.names)} · ${fmt(n)} records · select to zoom in` :
        kind === 'country' && places && layer !== RESEARCH ? `${fmt(n)} ${recs}${!layer && r ? ` · ${fmt(r)} research` : ''}<br>${fmt(n - u)} at named places · ${fmt(u)} with no place named` :
        kind === 'basin' && n ? `River basin · ${fmt(n)} ${layer === RESEARCH ? (n === 1 ? 'study' : 'studies') : recs}${!layer && r ? ` · ${fmt(r)} research` : ''}` :
        el.dataset.kind === 'site' ? `${fmt(n)} ${n === 1 ? 'record' : 'records'} · ${esc(el.dataset.level)}, approximate` :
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
  // Free zoom: the frame is moved on the drawn map straight away, then handed to onFrame, which redraws the markers
  // for the new scale (null: back to the whole world). Buttons, Ctrl or ⌘ + scroll, a trackpad or two-finger pinch,
  // a double click, and dragging to pan.
  let cur = [...vb], dragged = false, timer;
  const MIN_W = 9;
  const commit = now => { clearTimeout(timer); const send = () => onFrame?.(cur[2] >= WORLD.width - .5 ? null : cur.map(v => +v.toFixed(2))); if (now) send(); else timer = setTimeout(send, 220); };
  const setFrame = ([x, y, w, h]) => {
    x = Math.min(Math.max(x, -w * .35), WORLD.width - w * .65); y = Math.min(Math.max(y, -h * .35), WORLD.height - h * .65);   // some of the map stays in the frame
    cur = [x, y, w, h]; svg.setAttribute('viewBox', cur.join(' ')); if (tip) tip.hidden = true;
  };
  const toMap = (cx, cy) => { const b = svg.getBoundingClientRect(), s = Math.max(cur[2] / b.width, cur[3] / b.height);   // the frame is centred in the element
    return [cur[0] + cur[2] / 2 + (cx - b.left - b.width / 2) * s, cur[1] + cur[3] / 2 + (cy - b.top - b.height / 2) * s, s]; };
  const zoomAt = (factor, mx = cur[0] + cur[2] / 2, my = cur[1] + cur[3] / 2) => {
    if (factor > 1 && (cur[2] * factor >= WORLD.width || cur[3] * factor >= WORLD.height * 1.1)) { cur = [...VIEWS.world]; return; }
    const w = Math.max(cur[2] * factor, MIN_W), k = w / cur[2];
    setFrame([mx - (mx - cur[0]) * k, my - (my - cur[1]) * k, w, cur[3] * k]);
  };
  if (onFrame) {
    svg.addEventListener('wheel', e => {
      if (!e.ctrlKey && !e.metaKey) return;   // a plain scroll moves the page
      e.preventDefault();
      const [mx, my] = toMap(e.clientX, e.clientY);
      zoomAt(Math.exp(Math.max(-100, Math.min(100, e.deltaY)) * .004), mx, my); commit();
    }, {passive: false});
    svg.addEventListener('dblclick', e => { if (target(e.target)?.matches('.pin, .noplace, .site, .rrec')) return; const [mx, my] = toMap(e.clientX, e.clientY); zoomAt(.5, mx, my); commit(true); });
    const touches = new Map(); let last = null, gap = 0;
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    svg.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      touches.set(e.pointerId, {x: e.clientX, y: e.clientY}); last = {x: e.clientX, y: e.clientY}; dragged = false;
      if (touches.size === 2) gap = spread();
    });
    svg.addEventListener('pointermove', e => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, {x: e.clientX, y: e.clientY});
      if (touches.size === 2) {
        const now = spread(), [a, b] = [...touches.values()], [mx, my] = toMap((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (gap && Math.abs(now - gap) > 2) { zoomAt(gap / now, mx, my); gap = now; dragged = true; }
        return;
      }
      if (e.pointerType !== 'mouse' && svg.dataset.view === 'world') return;   // on a phone the whole-world map scrolls sideways instead
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      if (!dragged && Math.hypot(dx, dy) < 5) return;
      if (!dragged) { dragged = true; svg.setPointerCapture?.(e.pointerId); svg.classList.add('dragging'); }
      const s = toMap(0, 0)[2];
      setFrame([cur[0] - dx * s, cur[1] - dy * s, cur[2], cur[3]]); last = {x: e.clientX, y: e.clientY};
    });
    const lift = e => {
      if (!touches.delete(e.pointerId)) return;
      svg.classList.remove('dragging');
      if (dragged && !touches.size && cur.some((v, i) => Math.abs(v - vb[i]) > .01)) commit(true);
    };
    svg.addEventListener('pointerup', lift); svg.addEventListener('pointercancel', lift);
    svg.addEventListener('click', e => { if (dragged) { e.stopImmediatePropagation(); dragged = false; } }, true);
  }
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
  const inLayer = records.filter(r => !layer || r.layer === layer);
  return {steps, clear: () => pick(null), zoom: factor => { zoomAt(factor); commit(true); }, stats: {placed: inLayer.filter(r => r.place).length, places: new Set(inLayer.filter(r => r.place).map(siteKey)).size,
    noPlace: inLayer.filter(r => !r.place).length, basins: pins.filter(b => t.basin.get(b.id)).length, hiddenRings: showNoPlace ? [...t.noPlace.keys()].filter(c => countryShapes[c]).length - rings.length : 0}};
}
