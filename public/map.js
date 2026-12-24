// Country fill represents archive coverage. Optional overlays use the same geographic frame.
import {WORLD, countryShapes, rivers, prepareMap, project, unproject, extent, graticule} from './projection.js';
import {esc, fmt, RESEARCH} from './util.js';

export const LEVELS = {all: [1, 25, 100, 300, 1000], research: [1, 5, 15, 30, 50]};
export const SHADES = ['#c7ded2', '#90c5b6', '#50a49e', '#237577', '#104850'];
export const VIEWS = {
  world: [0, 0, WORLD.width, WORLD.height],
  // Continents, each framed to hold every country its basins are filed under (watches.json), islands included.
  africa: extent(-26, 40, 60, -36),
  asia: extent(25, 56, 150, -11),
  europe: extent(-25, 72, 45, 34),
  namerica: extent(-168, 72, -52, 7),
  samerica: extent(-84, 13, -33, -56),
  oceania: extent(110, 3, 180, -48)
};
export const VIEW_NAMES = [['world', 'World'], ['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['namerica', 'North America'], ['samerica', 'South America'], ['oceania', 'Oceania']];
// The continent a basin belongs to, from its registry region; Latin America splits by country.
const SOUTH_AMERICA = new Set(['Brazil', 'Argentina', 'Chile', 'Colombia', 'Ecuador', 'Peru', 'Bolivia', 'Paraguay', 'Uruguay', 'Guyana', 'Suriname', 'Venezuela']);
const CONTINENT = {'Europe': 'europe', 'North America': 'namerica', 'Oceania': 'oceania', 'Africa': 'africa', 'East Africa': 'africa', 'West & Central Africa': 'africa',
  'Southern Africa': 'africa', 'North Africa': 'africa', 'South Asia': 'asia', 'Southeast Asia': 'asia', 'East Asia': 'asia', 'West Asia': 'asia', 'North & Central Asia': 'asia'};
export function continentOf(basin) {
  if (!basin) return '';
  if (basin.region === 'Latin America & Caribbean') return basin.id === 'fr-guiana' || basin.countries?.some(c => SOUTH_AMERICA.has(c)) && basin.id !== 'mx-ca-caribbean' ? 'samerica' : 'namerica';
  return CONTINENT[basin.region] || '';
}
export const REGION_CONTINENT = CONTINENT;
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
  const [x0, y0, w, h] = vb, world = w >= WORLD.width, size = w * (world ? .0125 : .014), out = [];
  const occupied = [];
  for (const [name, p] of Object.entries(countryShapes)) {
    const a = anchor(name, p), text = SHORT[name] || name;
    if (!a || !t.country.has(name) || a.area < text.length * size * size * (world ? 1.85 : 1.1)) continue;   // too small to hold its name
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
    const [x, y] = spot;
    if (x - half <= x0 || x + half >= x0 + w) continue;
    const n = t.country.get(name) || 0;
    if (occupied.some(([px, py, width]) => Math.abs(px - x) < width + half && Math.abs(py - y) < size * 1.5)) continue;
    occupied.push([x, y, half]);
    out.push(`<text data-c="${esc(name)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" class="${!n ? 'none' : level(n) >= 4 ? 'dark' : ''}" font-size="${size.toFixed(2)}">${esc(text)}</text>`);
  }
  return out.join('');
}


export function tally(records, layer = '') {
  const country = new Map(), basin = new Map(), rCountry = new Map(), rBasin = new Map(), noPlace = new Map(), rNoPlace = new Map(), bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const r of records) {
    if (layer && r.layer !== layer) continue;
    const research = r.layer === RESEARCH;
    for (const c of new Set(r.countries)) { bump(country, c); if (research) bump(rCountry, c); if (!r.place) { bump(noPlace, c); if (research) bump(rNoPlace, c); } }
    for (const b of new Set(r.basins)) { bump(basin, b); if (research) bump(rBasin, b); }
  }
  return {country, basin, rCountry, rBasin, noPlace, rNoPlace};
}

// Reported places: records placed at the admin unit or town their location text names (lenses/places.json), and
// research papers at the study sites they name (lenses/study-sites.json).
// Records at the same point share one dot.
export const siteKey = r => r.place ? `${r.place[0]},${r.place[1]}` : '';
function sitesOf(records) {
  const sites = new Map();
  for (const r of records) {
    if (!r.place) continue;
    for (const p of r.sites || [r.place]) {   // a research paper can name several study sites
      const k = `${p[0]},${p[1]}`, s = sites.get(k) || {k, lat: p[0], lon: p[1], names: new Set(), levels: new Set(), n: 0, studies: 0};
      s.names.add(p[3]);
      s.levels.add(p[2]);
      s.n++;
      if (r.layer === RESEARCH) s.studies++;
      sites.set(k, s);
    }
  }
  // Research study sites are drawn last, so the fewer blue dots stay visible among the press places.
  return [...sites.values()].sort((a, b) => Number(Boolean(a.studies)) - Number(Boolean(b.studies)) || b.n - a.n);
}
// Records in the country that name a river but no place: the river line is drawn for them, since the text gives no point.
const riverNames = new Set();
function riversOf(records) {
  if (!riverNames.size) for (const [, name] of rivers) riverNames.add(name);
  const n = new Map();
  for (const r of records) {
    if (r.place) continue;
    for (const v of new Set(r.rivers || [])) if (riverNames.has(v)) n.set(v, (n.get(v) || 0) + 1);
  }
  return n;
}
// Keep every distinct coordinate in its original position at every scale.
// Repeated reports at the same location increase its radius slightly.
const dotSize = (n, width) => Math.min(3.8, 1.3 + .32 * Math.log2(WORLD.width / width)) * Math.min(1.8, 1 + .18 * Math.log2(n));
export const yearOf = r => +(r.date || '').slice(0, 4) || 0;
function placeDots(sites, frame, pixel, selected) {
  const [left, top, width, height] = frame;
  return sites.map(site => {
    const [x, y] = project(site.lon, site.lat);
    const visible = x >= left && x <= left + width && y >= top && y <= top + height;
    const picked = selected?.kind === 'site' && selected.id === site.k;
    const radius = pixel * (picked ? 5 : dotSize(site.n, width));
    return {site, x, y, radius, visible, picked};
  });
}

function countryBox(name, sites, ratio) {
  const a = anchor(name, countryShapes[name] || '');
  if (!a && !sites.length) return null;
  const xs = a ? a.pts.map(p => p[0]) : [], ys = a ? a.pts.map(p => p[1]) : [];
  for (const s of sites) { const [x, y] = project(s.lon, s.lat); xs.push(x); ys.push(y); }
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = Math.max(x1 - x0, y1 - y0) * .08 + 1.5;
  return fit(x0 - pad, y0 - pad, x1 + pad, y1 + pad, 0, ratio);
}

function fit(x0, y0, x1, y1, min, ratio) {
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
const RING_STEPS = [[100, 11], [10, 8], [1, 6]];   // records with no place in a country: ring radius in three steps

// Street map: once a country is selected, or past about one country's size in free zoom, OpenStreetMap street tiles are drawn
// under the outlines (J. Best, 17 December 2026). The tiles are Web Mercator and this map is Equal Earth, so each tile is
// placed by the affine map through three of its projected corners; at these scales that is within a pixel or so.
// The street tiles are EOX::Maps' OpenStreetMap rendering, labelled in English (owner, 21 December 2026; OSM's own tiles use
// local scripts). Hillshade is EOX::Maps Terrain Light, a plain light relief. EOX asks only for attribution and a link
// back (https://maps.eox.at). Both stop sharpening past zoom 15.
// A selected country shows it at any scale (owner, 18 December 2026); free zoom brings it in at about one country's size.
// Terrain and satellite basemaps (owner, 19 December 2026) use the same placement. Terrain: OpenTopoMap (CC BY-SA, name
// opentopomap.org; https://opentopomap.org/about). Satellite: EOxCloudless Sentinel-2 mosaic, 10 m pixels, free for
// non-commercial use with the attribution below (CC BY-NC-SA 4.0; https://cloudless.eox.at/license-non-commercial).
// Satellite uses Esri World Imagery (sub-metre in many places) instead when ESRI_KEY holds an ArcGIS Location Platform
// API key, which Esri's terms require for that service (restrict the key to this site's address in the Esri dashboard).
export const STREET_MIN_ZOOM = 6, STREET_COUNTRY_ZOOM = 3;
export const ESRI_KEY = '';
const EOX = 'EOxCloudless 2024 <a href="https://cloudless.eox.at" target="_blank" rel="noopener">cloudless.eox.at</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024)';
const EOXMAPS = '© <a href="https://maps.eox.at" target="_blank" rel="noopener">EOX::Maps</a>';
const OSM = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
export const BASEMAPS = {
  street: {name: 'Street map', max: 15, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/osm_3857/default/GoogleMapsCompatible/${z}/${y}/${x}.jpg`, credit: `Street map: data ${OSM}; rendering ${EOXMAPS}`},
  hillshade: {name: 'Hillshade', max: 15, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/GoogleMapsCompatible/${z}/${y}/${x}.jpg`, credit: `Hillshade: Terrain Light, data ${OSM} and others; rendering ${EOXMAPS}`},
  terrain: {name: 'Terrain', max: 17, url: (z, x, y) => `https://tile.opentopomap.org/${z}/${x}/${y}.png`, credit: `Terrain: map data ${OSM}, SRTM; style © <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC BY-SA)`},
  satellite: ESRI_KEY
    ? {name: 'Satellite', max: 19, url: (z, x, y) => `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?token=${ESRI_KEY}`, credit: 'Satellite: Esri, Maxar, Earthstar Geographics, and the GIS User Community'}
    : {name: 'Satellite', max: 17, url: (z, x, y) => `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/${z}/${y}/${x}.jpg`, credit: `Satellite: ${EOX}`}
};
const MAX_TILES = 60, RAD = Math.PI / 180;
const tileX = (lon, z) => (lon + 180) / 360 * 2 ** z;
const tileY = (lat, z) => { const s = Math.sin(Math.max(-85.05, Math.min(85.05, lat)) * RAD); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z; };
const tileLon = (x, z) => x / 2 ** z * 360 - 180;
const tileLat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / 2 ** z))) / RAD;
function streetTiles([x0, y0, w, h], pixel, min = STREET_MIN_ZOOM, base = BASEMAPS.street) {
  const n = unproject(x0 + w / 2, y0)[1], s = unproject(x0 + w / 2, y0 + h)[1];
  if (n < -85 || s > 85) return {z: 0, tiles: []};
  const mid = unproject(x0 + w / 2, y0 + h / 2);
  const perDegree = (project(mid[0] + .01, mid[1])[0] - project(mid[0], mid[1])[0]) / .01 / pixel;   // screen pixels per degree of longitude
  let z = Math.min(base.max, Math.ceil(Math.log2(perDegree * 360 / 256 * Math.min(2, devicePixelRatio || 1))));
  if (z < min) return {z, tiles: []};
  // Bounds of the frame, padded by a quarter on each side so a short pan does not show bare edges before the redraw.
  const px = w * .25, py = h * .25, corners = [[x0 - px, y0 - py], [x0 + w + px, y0 - py], [x0 - px, y0 + h + py], [x0 + w + px, y0 + h + py], [x0 + w / 2, y0 - py], [x0 + w / 2, y0 + h + py]].map(([x, y]) => unproject(x, y));
  const west = Math.max(-180, Math.min(...corners.map(c => c[0]))), east = Math.min(180, Math.max(...corners.map(c => c[0])));
  const north = Math.min(85, Math.max(...corners.map(c => c[1]))), south = Math.max(-85, Math.min(...corners.map(c => c[1])));
  let range;
  for (; z >= min; z--) {
    range = [Math.floor(tileX(west, z)), Math.min(2 ** z - 1, Math.floor(tileX(east, z))), Math.floor(tileY(north, z)), Math.min(2 ** z - 1, Math.floor(tileY(south, z)))];
    if ((range[1] - range[0] + 1) * (range[3] - range[2] + 1) <= MAX_TILES) break;
  }
  if (z < min) return {z, tiles: []};
  const tiles = [];
  for (let ty = range[2]; ty <= range[3]; ty++) for (let tx = range[0]; tx <= range[1]; tx++) {
    const [ax, ay] = project(tileLon(tx, z), tileLat(ty, z)), [bx, by] = project(tileLon(tx + 1, z), tileLat(ty, z)), [cx, cy] = project(tileLon(tx, z), tileLat(ty + 1, z));
    tiles.push({url: base.url(z, tx, ty), m: [bx - ax, by - ay, cx - ax, cy - ay, ax, ay].map(v => +v.toFixed(5))});
  }
  return {z, tiles};
}

// A plain scroll over the map zooms it (J. Best, 23 December 2026), without trapping the page: scrolling down on the
// whole world moves the page, sideways scrolls are left alone, and a scroll keeps what it started with, so neither a page
// scroll that passes over the map nor a zoom that reaches the whole world changes over halfway. Kept outside the map
// because each redraw makes a new one.
let wheelAt = -1e9, wheelOwner = 'page';
const WHEEL_PAUSE = 250;   // milliseconds without a wheel event that end a scroll
function wheelZooms(e, zoomedIn) {
  if (e.timeStamp - wheelAt > WHEEL_PAUSE) wheelOwner = e.deltaY && Math.abs(e.deltaY) >= Math.abs(e.deltaX) && !e.shiftKey && (e.deltaY < 0 || zoomedIn) ? 'map' : 'page';
  wheelAt = e.timeStamp;
  return wheelOwner === 'map';
}
addEventListener('wheel', e => {   // scrolls that begin elsewhere on the page
  if (e.target.closest?.('.cmap')) return;
  wheelAt = e.timeStamp; wheelOwner = 'page';
}, {passive: true, capture: true});

export function countryMap(host, {records, basins}, {layer = '', view = 'world', tip = null, selected = null, onPick = null, keys = true, places = false, placeLayers = {press: true, studies: true}, country = '', showBasins = true, showNoPlace = false, box = null, onFrame = null, streets = '', shade = null} = {}) {
  prepareMap();
  if (tip) tip.hidden = true;
  // Keep neighbouring countries selectable while overlay counts reflect the active country.
  const countries = tally(records, layer);
  const inLayer = records.filter(r => (!layer || r.layer === layer) && (!country || r.countries.includes(country)));
  const t = country ? tally(inLayer) : countries;
  const named = new Set(inLayer.flatMap(r => r.rivers || []));
  const steps = layer === RESEARCH ? LEVELS.research : LEVELS.all;
  const level = n => n ? steps.filter(s => n >= s).length : 0;
  const pins = basins.filter(b => b.pin && t.basin.get(b.id)).sort((a, b) => Number(Boolean(b.layer)) - Number(Boolean(a.layer)));
  const shown = r => r.layer === RESEARCH ? placeLayers.studies : placeLayers.press;
  const sites = places || country ? sitesOf(places ? inLayer.filter(shown) : inLayer) : [];
  const visibleSites = places ? sites : [];
  const onRiver = places && country ? riversOf(inLayer) : new Map();
  const region = VIEWS[view] || VIEWS.world;
  const opening = Boolean(country && (countryShapes[country] || sites.length) || view !== 'world');
  // Phones held upright: the whole world would be a thin strip, so the world view opens taller and zoomed in a little,
  // on 105° W to 150° E (central North America to Japan), and pans sideways. Zooming out past it shows the whole world.
  const upright = onFrame && !opening && innerWidth <= 650 && innerHeight > innerWidth;
  const detail = box ? box[2] < WORLD.width : opening || upright;
  host.dataset.detail = String(detail);
  host.dataset.upright = String(Boolean(upright));
  const width = host.clientWidth || WORLD.width;
  const ratio = width / (host.clientHeight || WORLD.height);
  const fitFrame = ([x, y, w, h]) => fit(x, y, x + w, y + h, 0, ratio);
  const tall = () => {
    const [x0] = project(-108, 38), [x1] = project(148, 38), cx = (x0 + x1) / 2;
    let w = x1 - x0, h = w / ratio;
    if (h > WORLD.height) { h = WORLD.height; w = h * ratio; }
    const cy = (project(0, 75)[1] + project(0, -48)[1]) / 2, y = Math.min(Math.max(cy - h / 2, 0), WORLD.height - h);
    return [cx - w / 2, y, w, h];
  };
  const home = upright ? tall() : !opening ? VIEWS.world : (country && countryBox(country, sites, ratio)) || fitFrame(region);
  const vb = !detail ? VIEWS.world : box ? fitFrame(box) : home;
  const zoom = vb[2] / width;
  const zoomed = detail;
  const tab = keys ? ' tabindex="0"' : '';
  const D = (width < 600 ? 5.5 : 4.5) * zoom;   // half the width of a basin diamond
  const groups = showBasins ? cluster(pins, b => t.basin.get(b.id) || 0, D * 2.25, selected?.kind === 'basin' ? selected.id : '') : [];
  const diamond = r => `M0,${(-r).toFixed(2)}L${r.toFixed(2)},0L0,${r.toFixed(2)}L${(-r).toFixed(2)},0Z`;
  // Rings: the largest counts first; one that would touch a ring already drawn is tried at the smallest size, then left out.
  const rings = [];
  if (showNoPlace) for (const [name, n] of [...t.noPlace.entries()].sort((a, b) => b[1] - a[1])) {
    const a = anchor(name, countryShapes[name] || '');
    if (country && country !== name) continue;
    const chosen = selected?.kind === 'noplace' && selected.id === name;
    // Research view: every country ring shows, so papers naming only a country are on the world map too.
    if (!a || (!zoomed && n < 10 && !chosen && layer !== RESEARCH)) continue;
    const want = RING_STEPS.find(([min]) => n >= min)[1] * zoom, small = RING_STEPS[2][1] * zoom;
    const free = (r, x = a.x, y = a.y) => !rings.some(o => Math.hypot(o.x - x, o.y - y) < o.r + r + .6 * zoom);
    const r = free(want) || chosen ? want : free(small) ? small : 0;
    if (!r) continue;
    // Step off a basin diamond the ring would sit on, staying inside the country and clear of other rings.
    const clear = (x, y) => !groups.some(g => Math.hypot(g.x - x, g.y - y) < r + D * 1.3), step = r + D * 1.6;
    const spot = clear(a.x, a.y) ? [a.x, a.y] : [[step, 0], [-step, 0], [0, step], [0, -step], [step * .7, step * .7], [-step * .7, step * .7], [step * .7, -step * .7], [-step * .7, -step * .7]]
      .map(([dx, dy]) => [a.x + dx, a.y + dy]).find(([x, y]) => clear(x, y) && free(r, x, y) && inside(a.pts, x, y)) || [a.x, a.y];
    rings.push({name, n, rn: t.rNoPlace.get(name) || 0, x: spot[0], y: spot[1], r});
  }
  const pixel = Math.max(zoom, vb[3] / (host.clientHeight || WORLD.height));
  const dots = placeDots(visibleSites, vb, pixel, selected);
  const focusDot = dots.find(d => d.picked && d.visible) || dots.find(d => d.visible);
  const base = BASEMAPS[streets === true ? 'street' : streets];
  const street = base && detail ? streetTiles(vb, pixel, country ? STREET_COUNTRY_ZOOM : STREET_MIN_ZOOM, base) : {tiles: []};
  const tiled = street.tiles.length > 0;
  host.dataset.streets = String(tiled);
  const marks = [...dots.filter(d => d.visible).map(d => [d.x, d.y, d.radius]), ...groups.map(g => [g.x, g.y, D * 1.5]), ...rings.map(o => [o.x, o.y, o.r])];
  host.innerHTML = `<svg class="cmap${shade ? ' demand' : ''}${country ? ' local-map' : ''}${tiled ? ` tiled base-${streets}` : ''}" data-view="${detail ? 'box' : 'world'}" viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="Archive records by country. Select a shaded country to explore its records.">
    <path class="graticule" aria-hidden="true" d="${graticule}"/>
    ${tiled ? `<g class="streets" aria-hidden="true">${street.tiles.map(t => `<image href="${t.url}" width="1.004" height="1.004" preserveAspectRatio="none" transform="matrix(${t.m.join(' ')})"/>`).join('')}<rect class="dim" x="${-WORLD.width}" y="${-WORLD.height}" width="${3 * WORLD.width}" height="${3 * WORLD.height}"/></g>` : ''}
    <g class="lands">${Object.entries(countryShapes).map(([name, p]) => {
      const n = countries.country.get(name) || 0;
      // Optional shading by an outside measure (shade.value), in its own classes and colours; records stay selectable.
      const dv = shade ? shade.value(name) : null, dl = dv == null ? 0 : shade.steps.filter(m => dv >= m).length;
      const cls = shade ? `d${dl}` : `l${level(n)}`, fill = shade ? `--dshade:${shade.colors[dl - 1] || 'var(--land)'}` : `--shade:${SHADES[level(n) - 1] || 'var(--land)'}`;
      return `<path d="${p}" class="${cls}${n ? ' has' : ''}" style="${fill}" data-kind="country" data-id="${esc(name)}" data-n="${n}" data-r="${countries.rCountry.get(name) || 0}" data-u="${countries.noPlace.get(name) || 0}" ${country === name ? 'data-focus="true"' : ''}${n ? `${tab} role="button" aria-label="${esc(name)}: ${fmt(n)} records"` : ''}/>`;
    }).join('')}</g>
    <g class="rivers" aria-hidden="true">${rivers.filter(([rank, name]) => rank <= (zoomed ? 5 : 1) || (zoomed && named.has(name))).map(([rank, , d]) => `<path d="${d}" class="r${Math.min(rank, 4)}"/>`).join('')}</g>
    <g class="river-recs">${rivers.filter(([, name]) => onRiver.has(name)).map(([, name, d]) => `<path d="${d}" class="rrec" data-kind="river" data-id="${esc(name)}" data-name="${esc(name)}" data-n="${onRiver.get(name)}" data-r="0"${tab} role="button" aria-label="${esc(name)}: ${fmt(onRiver.get(name))} records name the river but no place"/>`).join('')}</g>
    <g class="labels" aria-hidden="true">${labels(vb, marks, countries, level)}</g>
    <g class="sites">${dots.map(dot => {
      const {site, x, y, radius, visible} = dot;
      const name = [...site.names].join(' / '), level = [...site.levels].join(' / ');
      const nav = !visible ? ' aria-hidden="true"' : keys ? ` tabindex="${dot === focusDot ? 0 : -1}"` : '';
      const kind = site.studies === site.n ? ' study' : site.studies ? ' mixed' : '';   // research study sites read apart from press places
      return `<circle class="site${kind}" cx="${x}" cy="${y}" r="${radius}" data-kind="site" data-id="${site.k}" data-name="${esc(name)}" data-level="${esc(level)}" data-n="${site.n}" data-r="${site.studies}"${nav} role="button" aria-label="${esc(name)}, ${esc(level)}, ${fmt(site.n)} ${site.n === 1 ? 'record' : 'records'}"/>`;
    }).join('')}</g>
    <g class="rings">${rings.map(o => `<g class="noplace${o.rn === o.n ? ' study' : ''}" data-kind="noplace" data-id="${esc(o.name)}" data-name="${esc(o.name)}" data-n="${o.n}" data-r="${o.rn}" transform="translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})"${tab} role="button" aria-label="${esc(o.name)}: ${fmt(o.n)} records without a mapped place"><circle class="hit" r="${o.r.toFixed(2)}"/><circle class="ring" r="${o.r.toFixed(2)}"/>${zoomed ? `<text font-size="${(o.r * (o.n > 999 ? .58 : o.n > 99 ? .72 : o.n > 9 ? .9 : 1.05)).toFixed(2)}">${o.n}</text>` : ''}</g>`).join('')}</g>
    <g class="pins">${groups.map(g => {
      const b = g.items[0], many = g.items.length > 1, n = g.items.reduce((sum, x) => sum + (t.basin.get(x.id) || 0), 0), lit = g.items.every(x => x.layer);
      const names = g.items.slice(0, 3).map(x => x.short || x.name).join(', ') + (g.items.length > 3 ? ` and ${g.items.length - 3} more` : '');
      const xs = g.items.map(x => project(...x.pin)[0]), ys = g.items.map(x => project(...x.pin)[1]), pad = D * 5;
      const zoomTo = many ? fit(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad, Math.max(.2, Math.min(vb[2] * .45, 60)), ratio).map(v => v.toFixed(4)).join(' ') : '';
      return many
        ? `<g class="pin stack${lit ? ' lit' : ''}" data-kind="stack" data-id="${esc(g.items.map(x => x.id).join(' '))}" data-name="${g.items.length} basins and regions" data-names="${esc(names)}" data-box="${zoomTo}" data-n="${n}" data-r="0" transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})"${tab} role="button" aria-label="${g.items.length} basins or regions close together (${esc(names)}): select to zoom in"><path class="under" d="${diamond(D * 1.25)}" transform="translate(${(D * .55).toFixed(2)} ${(-D * .55).toFixed(2)})"/><path class="core" d="${diamond(D * 1.25)}"/></g>`
        : `<g class="pin${b.layer ? ' lit' : ''}" data-kind="basin" data-id="${esc(b.id)}" data-name="${esc(b.name)}" data-n="${n}" data-r="${t.rBasin.get(b.id) || 0}" transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)})"${tab} role="button" aria-label="${esc(b.name)}: ${fmt(n)} records"><path class="core" d="${diamond(D)}"/></g>`;
    }).join('')}</g>
  </svg>${tiled ? `<p class="street-credit">${base.credit}</p>` : ''}`;
  const svg = host.querySelector('svg');
  const target = el => el?.closest?.('.pin, .noplace, .site, .rrec, path.has');
  const label = el => el.dataset.kind === 'country' ? el.dataset.id : el.dataset.name;
  const pick = el => {
    svg.querySelectorAll('.sel').forEach(x => x.classList.remove('sel'));
    if (el?.dataset.kind === 'stack') { const box = el.dataset.box.split(' ').map(Number); glide(fit(box[0], box[1], box[0] + box[2], box[1] + box[3], 0, ratio), () => onPick?.({kind: 'stack', box})); return; }
    if (el) { el.classList.add('sel'); el.parentNode.append(el); }   // drawn last, so its outline shows
    onPick?.(el ? {kind: el.dataset.kind, id: el.dataset.id, name: label(el)} : null);
  };
  if (tip) {
    const show = (el, x, y) => {
      const n = +el.dataset.n, r = +el.dataset.r, u = +el.dataset.u, kind = el.dataset.kind, recs = n === 1 ? 'record' : 'records';
      const what = kind === 'noplace' ? (layer === RESEARCH || r === n ? `${fmt(n)} ${n === 1 ? 'study names' : 'studies name'} the country but no site in it` : `${fmt(n)} ${recs} without a mapped place${r ? ` · ${fmt(r)} research` : ''}`) :
        kind === 'stack' ? `${esc(el.dataset.names)} · select to zoom in` :
        kind === 'country' && layer !== RESEARCH ? `${fmt(n)} ${recs}${!layer && r ? ` · ${fmt(r)} research` : ''}<br>${fmt(n - u)} with a mapped place · ${fmt(u)} without` :
        kind === 'basin' && n ? `Basin or region · ${fmt(n)} ${layer === RESEARCH ? (n === 1 ? 'study' : 'studies') : recs}${!layer && r ? ` · ${fmt(r)} research` : ''}` :
        el.dataset.kind === 'site' ? (r === n ? `${fmt(n)} ${n === 1 ? 'study' : 'studies'} · ${esc(el.dataset.level)}<br>Approximate study site` :
          `${fmt(n)} ${recs}${r ? ` · ${fmt(r)} research` : ''} · ${esc(el.dataset.level)}<br>Approximate location`) :
        el.dataset.kind === 'river' ? `${fmt(n)} ${n === 1 ? 'record names' : 'records name'} the river without a place. Select to see all records for this river.` : layer ? `${fmt(n)} ${layer === RESEARCH ? (n === 1 ? 'study' : 'studies') : 'records'}` : `${fmt(n)} records${r ? ` · ${fmt(r)} research` : ''}`;
      const extra = shade && kind === 'country' ? `<br>${shade.tip(el.dataset.id)}` : '';
      tip.innerHTML = `<strong>${esc(label(el))}</strong>${what}${extra}`;
      const frame = tip.parentElement.getBoundingClientRect();
      tip.hidden = false;
      const half = tip.offsetWidth / 2 + 8;
      tip.style.left = Math.max(half, Math.min(x - frame.left, frame.width - half)) + 'px';
      const above = y - frame.top - tip.offsetHeight - 14;
      tip.style.top = (above < 4 ? y - frame.top + 14 : above) + 'px';
    };
    svg.addEventListener('pointermove', e => { const el = target(e.target); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.addEventListener('focusin', e => { const el = target(e.target); if (!el) return; const b = el.getBoundingClientRect(); show(el, b.left + b.width / 2, b.top); });
    svg.addEventListener('focusout', () => { tip.hidden = true; });
  }
  const choose = el => { if (el) pick(el.classList.contains('sel') ? null : el); };
  // Free zoom: the frame moves on the drawn map straight away, eased towards its goal, and is handed to onFrame once it
  // settles; onFrame redraws the markers for the new scale (null: back to the whole world). Buttons, the scroll wheel,
  // a trackpad or two-finger pinch, a double click, and dragging to pan. While the frame moves, dots, diamonds, rings
  // and labels keep their size on screen, so nothing jumps when the redraw arrives.
  let cur = [...vb], dragged = false, timer, goal = null, raf = 0, last = 0, after = null;
  const MIN_W = 0.2;
  const worldFrame = fit(0, 0, WORLD.width, WORLD.height, 0, ratio);
  const clamp = ([x, y, w, h]) => [Math.min(Math.max(x, -w * .35), WORLD.width - w * .65), Math.min(Math.max(y, -h * .35), WORLD.height - h * .65), w, h];   // some of the map stays in the frame
  const sized = [...svg.querySelectorAll('.site')].map(el => [el, +el.getAttribute('r')]);
  const moved = [...svg.querySelectorAll('.pins > g, .rings > g')].map(el => [el, el.getAttribute('transform')]);
  const texts = [...svg.querySelectorAll('.labels text')].map(el => [el, +el.getAttribute('font-size')]);
  let shownK = 1;
  const keepSize = () => {
    const k = cur[2] / vb[2];
    if (Math.abs(k - shownK) < 1e-4) return;
    shownK = k;
    for (const [el, r] of sized) el.setAttribute('r', (r * k).toFixed(4));
    for (const [el, t] of moved) el.setAttribute('transform', `${t} scale(${k.toFixed(4)})`);
    for (const [el, s] of texts) el.setAttribute('font-size', (s * k).toFixed(3));
  };
  const show = frame => { cur = frame; svg.setAttribute('viewBox', cur.join(' ')); keepSize(); if (tip) tip.hidden = true; repaint(); };
  const setFrame = frame => show(clamp(frame));
  const rect = () => svg.getBoundingClientRect();
  // Screen point to map point; the frame is centred in the element ("meet").
  const mapAt = (b, frame, cx, cy) => { const s = Math.max(frame[2] / b.width, frame[3] / b.height);
    return [frame[0] + frame[2] / 2 + (cx - b.left - b.width / 2) * s, frame[1] + frame[3] / 2 + (cy - b.top - b.height / 2) * s, s]; };
  const toMap = (cx, cy) => mapAt(rect(), cur, cx, cy);
  const send = () => {
    if (!svg.isConnected || !onFrame) return;
    if (cur[2] >= WORLD.width - .5) { onFrame(upright ? [...VIEWS.world] : null); return; }
    let frame = cur;
    if (!detail) {   // the world map sits inside a margin; keep the scale and place when the zoomed map takes the whole frame
      const before = rect();
      host.dataset.detail = 'true';
      const b = rect();
      if (b.width && b.height) {
        const [x0, y0] = mapAt(before, cur, b.left, b.top), [x1, y1] = mapAt(before, cur, b.right, b.bottom);
        frame = [x0, y0, x1 - x0, y1 - y0];
      }
    }
    onFrame(frame.map(v => +v.toFixed(2)));
  };
  const commit = (wait = 0) => { clearTimeout(timer); timer = setTimeout(send, wait); };
  // Ease towards the goal, most of the way in a quarter second whatever the frame rate.
  const step = now => {
    raf = 0;
    if (!goal || !svg.isConnected) return;
    const t = last ? 1 - Math.exp(-(now - last) / 90) : .18;
    last = now;
    const next = cur.map((v, i) => v + (goal[i] - v) * t);
    const near = next.every((v, i) => Math.abs(v - goal[i]) < goal[2] * .003);
    show(near ? goal : next);
    if (near) { goal = null; const done = after; after = null; if (done) done(); else commit(160); }
    else raf = requestAnimationFrame(step);
  };
  const glide = (frame, done = null) => {
    clearTimeout(timer);
    goal = frame; after = done;
    if (!raf) { last = 0; raf = requestAnimationFrame(step); }
  };
  const stop = () => { goal = null; after = null; if (raf) cancelAnimationFrame(raf); raf = 0; };
  // The frame scaled by factor about a map point (the centre by default), starting from where the frame is heading.
  const scaled = (factor, mx, my) => {
    const from = goal || cur;
    if (mx === undefined) [mx, my] = [from[0] + from[2] / 2, from[1] + from[3] / 2];
    if (factor > 1 && (from[2] * factor >= WORLD.width || from[3] * factor >= WORLD.height * 1.1)) return worldFrame;
    const w = Math.max(from[2] * factor, MIN_W), k = w / from[2];
    return clamp([mx - (mx - from[0]) * k, my - (my - from[1]) * k, w, from[3] * k]);
  };
  const zoomAt = (factor, mx, my) => glide(scaled(factor, mx, my));
  if (onFrame) {
    svg.addEventListener('wheel', e => {
      const pinch = e.ctrlKey || e.metaKey;
      if (!pinch && !wheelZooms(e, (goal || cur)[2] < (upright ? home[2] : WORLD.width) - .5)) return;
      e.preventDefault();
      const [mx, my] = toMap(e.clientX, e.clientY);
      const dy = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      zoomAt(Math.exp(Math.max(-120, Math.min(120, dy)) * (pinch ? .0045 : .003)), mx, my);
    }, {passive: false});
    svg.addEventListener('dblclick', e => { if (target(e.target)?.matches('.pin, .noplace, .site, .rrec')) return; const [mx, my] = toMap(e.clientX, e.clientY); zoomAt(e.shiftKey ? 2 : .5, mx, my); });
    const touches = new Map(); let prev = null, gap = 0;
    const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    svg.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stop(); clearTimeout(timer);
      touches.set(e.pointerId, {x: e.clientX, y: e.clientY}); prev = {x: e.clientX, y: e.clientY}; dragged = false;
      if (touches.size === 2) gap = spread();
    });
    svg.addEventListener('pointermove', e => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, {x: e.clientX, y: e.clientY});
      if (touches.size === 2) {   // pinch: follow the fingers directly
        const now = spread(), [a, b] = [...touches.values()], [mx, my] = toMap((a.x + b.x) / 2, (a.y + b.y) / 2);
        if (gap && Math.abs(now - gap) > 2) { setFrame(scaled(gap / now, mx, my)); gap = now; dragged = true; }
        return;
      }
      if (e.pointerType !== 'mouse' && !detail) return;
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      if (!dragged && Math.hypot(dx, dy) < 5) return;
      if (!dragged) { dragged = true; svg.setPointerCapture?.(e.pointerId); svg.classList.add('dragging'); }
      const s = toMap(0, 0)[2];
      setFrame([cur[0] - dx * s, cur[1] - dy * s, cur[2], cur[3]]); prev = {x: e.clientX, y: e.clientY};
    });
    const lift = e => {
      if (!touches.delete(e.pointerId)) return;
      svg.classList.remove('dragging');
      if (dragged && !touches.size && cur.some((v, i) => Math.abs(v - vb[i]) > .01)) commit(60);
    };
    svg.addEventListener('pointerup', lift); svg.addEventListener('pointercancel', lift);
    svg.addEventListener('click', e => { if (dragged) { e.stopImmediatePropagation(); dragged = false; } }, true);
  }
  svg.addEventListener('click', e => {
    let el = target(e.target);
    // Small touch targets are easier to reach without moving or enlarging the dots.
    if (e.pointerType === 'touch' && dots.length && (!el || el.matches('.lands path, .site'))) {
      const [x, y, scale] = toMap(e.clientX, e.clientY);
      let closest = 9 * scale;
      for (const dot of dots) {
        if (!dot.visible) continue;
        const distance = Math.hypot(dot.x - x, dot.y - y);
        if (distance < closest) {
          closest = distance;
          el = svg.querySelector(`.site[data-id="${CSS.escape(dot.site.k)}"]`);
        }
      }
    }
    choose(el);
  });
  // One Tab stop for the layer. Arrow keys move between individual visible places.
  svg.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(target(e.target)); return; }
    if (!e.target.matches('.site') || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    const items = [...svg.querySelectorAll('.site[tabindex]')];
    const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
    const next = items[(items.indexOf(e.target) + step + items.length) % items.length];
    e.target.setAttribute('tabindex', '-1');
    next.setAttribute('tabindex', '0');
    next.focus({preventScroll: true});
  });
  if (selected) {
    const el = svg.querySelector(`[data-kind="${selected.kind}"][data-id="${CSS.escape(selected.id)}"]`);
    if (el) {
      el.classList.add('sel');
      if (selected.kind === 'site') svg.append(el.parentNode);
      el.parentNode.append(el);
    }
  }
  // Time layer: the drawn map is restated in place for the records dated up to a year, so playing through the years
  // costs no redraw. Countries take the shade of their count so far; a dot shows from the first year a record names its
  // place and grows with its count; rings, diamonds and river lines
  // follow their counts. The first step also holds every earlier year. Leaving the layer is a redraw by the caller.
  // Played (owner, 22 December 2026): a place pops in at its record's date within the year, spread over `span`
  // milliseconds, and a place named again grows with one beat; `intro` pops every place of the year, for the first
  // step. Nothing fades or blurs, and no colour marks the year: the motion is size only.
  // The dots of the layer are painted on a canvas over the map, since thousands of SVG circles changing every frame
  // are too slow; the circles stay in the SVG, unpainted, for the pointer, the keyboard and screen readers.
  const dotEls = new Map(sized.map(entry => [entry[0].dataset.id, entry]));
  const within = r => { const d = r.date || ''; return Math.min(.999, Math.max(0, ((+d.slice(5, 7) || 1) - 1) / 12 + ((+d.slice(8, 10) || 1) - 1) / 372)); };
  const POP = 440, BEAT = 380, PEAK = .38;
  // In the layer a dot's size carries the count more plainly than on the usual map, so a place can be seen to grow.
  const timeSize = (n, width) => Math.min(3.8, 1.3 + .32 * Math.log2(WORLD.width / width)) * Math.min(3.2, 1 + .36 * Math.log2(n));
  const states = new Map(dots.map(d => [d.site.k, {x: d.x, y: d.y, r: 0, r0: 0, kind: 0, shown: false, now: false, pop: 0, start: 0, sel: false}]));
  const order = [...states.values()];
  const lands = [...svg.querySelectorAll('.lands path')].map(el => ({el, name: el.dataset.id, n: +el.dataset.n, lv: level(+el.dataset.n)}));
  const ease = t => 1 - (1 - t) ** 3;
  let canvas = null, ctx = null, ink = null, hot = '', frameId = 0;
  const paint = t => {
    const W = canvas.clientWidth, H = canvas.clientHeight, ratio = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) { canvas.width = Math.round(W * ratio); canvas.height = Math.round(H * ratio); }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const s = Math.max(cur[2] / W, cur[3] / H), ox = W / 2 - (cur[0] + cur[2] / 2) / s, oy = H / 2 - (cur[1] + cur[3] / 2) / s;
    const thin = Math.min(1, Math.max(.62, W / 760));   // smaller dots on a phone's narrow map
    let busy = false, top = null;
    const disc = (x, y, r, fill, line, width) => { ctx.beginPath(); ctx.arc(x, y, r * thin, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = width; ctx.strokeStyle = line; ctx.stroke(); };
    // Two colours only (owner, 22 December 2026): press and official places, and research study sites; a place named by
    // both keeps the press colour with a research ring. Time shows as motion and size: a place pops in when first named
    // and grows, with one beat, when named again.
    for (const late of [false, true]) for (const d of order) {
      if (!d.shown || d.now !== late) continue;
      const x = d.x / s + ox, y = d.y / s + oy;
      if (x < -16 || y < -16 || x > W + 16 || y > H + 16) continue;
      if (d.sel || d.id === hot) { top = [d, x, y]; if (!d.sel) continue; }
      let r = d.r;
      if (d.pop) {
        const u = (t - d.start) / (d.pop === 1 ? POP : BEAT);
        if (u < 1) busy = true; else d.pop = 0;
        if (u < 0) { if (d.pop === 1) continue; r = d.r0; }
        else if (u < 1) {
          const peak = d.pop === 1 ? 2.4 : 1.7, from = d.pop === 1 ? 0 : 1;
          const k = u < PEAK ? from + (peak - from) * ease(u / PEAK) : peak + (1 - peak) * ease((u - PEAK) / (1 - PEAK));
          r = (d.pop === 1 ? d.r : d.r0 + (d.r - d.r0) * Math.min(1, u / PEAK)) * k;
        }
      }
      disc(x, y, r, ink.fill[d.kind === 1 ? 1 : 0], d.kind === 2 ? ink.fill[1] : ink.sea, d.kind === 2 ? 1.4 : .6);
    }
    if (top) disc(top[1], top[2], top[0].r * (top[0].sel ? 1 : 1.3) + 1, '#fff', '#000', 1.8);   // the place under the pointer, or the selected one
    return busy;
  };
  const frame = t => { frameId = 0; if (canvas?.isConnected && paint(t)) frameId = requestAnimationFrame(frame); };
  const repaint = () => { if (canvas && !frameId) frameId = requestAnimationFrame(frame); };
  svg.addEventListener('pointerover', e => { const id = e.target.closest?.('.site')?.dataset.id || ''; if (id !== hot) { hot = id; repaint(); } });
  svg.addEventListener('pointerleave', () => { if (hot) { hot = ''; repaint(); } });
  svg.addEventListener('focusin', e => { hot = e.target.closest?.('.site')?.dataset.id || ''; repaint(); });
  // The layer's counts are indexed once, by year: the country and basin tallies summed up to each year, and for each
  // place the years that name it, so a step reads its year instead of counting every record again. Years before
  // `first` are held in the first step.
  let index = null;
  const indexTime = first => {
    const byYear = new Map(), sites = new Map();
    let last = first;
    const bucket = y => { if (!byYear.has(y)) byYear.set(y, {all: [], sub: []}); return byYear.get(y); };
    for (const r of records) { const y = yearOf(r); if (y) { bucket(Math.max(first, y)).all.push(r); last = Math.max(last, y); } }
    for (const r of inLayer) {
      const y = yearOf(r);
      if (!y) continue;
      const year = Math.max(first, y);
      bucket(year).sub.push(r);
      if (!r.place || (places && !shown(r))) continue;
      const date = within(r), research = r.layer === RESEARCH ? 1 : 0;
      for (const p of r.sites || [r.place]) {
        const k = `${p[0]},${p[1]}`, years = sites.get(k) || new Map(), e = years.get(year) || [year, 0, 0, date];
        e[1]++; e[2] += research; e[3] = Math.min(e[3], date);
        years.set(year, e); sites.set(k, years);
      }
    }
    for (const [k, years] of sites) sites.set(k, [...years.values()].sort((a, b) => a[0] - b[0]));
    const sums = which => {
      const out = new Map();
      let run = tally([]);
      for (let y = first; y <= last; y++) {
        const add = tally(byYear.get(y)?.[which] || [], which === 'all' ? layer : '');
        run = Object.fromEntries(Object.entries(run).map(([key, m]) => { const next = new Map(m); for (const [k, n] of add[key]) next.set(k, (next.get(k) || 0) + n); return [key, next]; }));
        out.set(y, run);
      }
      return out;
    };
    return {first, last, sites, all: sums('all'), sub: country ? sums('sub') : null};
  };
  const time = (year, first = year, {animate = true, span = 0, intro = false} = {}) => {
    const entering = !svg.classList.contains('timed');
    svg.classList.add('timed');
    if (!canvas) {
      canvas = Object.assign(document.createElement('canvas'), {className: 'time-dots'});
      canvas.setAttribute('aria-hidden', 'true');
      svg.after(canvas);
      ctx = canvas.getContext('2d');
    }
    // Colours come from the stylesheet (time-layer.css), so the Illegal and Deaths switches recolour the dots there.
    const style = getComputedStyle(svg), read = name => style.getPropertyValue(name).trim() || '#888888';
    ink = {fill: [read('--t-press'), read('--t-study')], sea: read('--t-sea')};
    if (index?.first !== first) index = indexTime(first);
    const at = Math.min(year, index.last), all = index.all.get(at) || tally([]), tt = country ? index.sub.get(at) || tally([]) : all;
    // Only what changed is written back: a step that touched every element would make the browser restyle them all.
    for (const land of lands) {
      const {el, name} = land, n = all.country.get(name) || 0, lv = level(n);
      if (n === land.n) continue;
      if (!shade && lv !== land.lv) {
        el.classList.remove('l' + land.lv); el.classList.add('l' + lv);
        el.style.setProperty('--shade', SHADES[lv - 1] || 'var(--land)');
      }
      land.n = n; land.lv = lv;
      el.dataset.n = n; el.dataset.r = all.rCountry.get(name) || 0; el.dataset.u = all.noPlace.get(name) || 0;
    }
    for (const el of svg.querySelectorAll('.labels text')) { const n = all.country.get(el.dataset.c) || 0, cls = !n ? 'none' : level(n) >= 4 ? 'dark' : ''; if (el.getAttribute('class') !== cls) el.setAttribute('class', cls); }
    const t = performance.now();
    let shownPlaces = 0, named = 0;
    for (const [id, entry] of dotEls) {
      const el = entry[0], d = states.get(id), hidden = !d.shown || entering, before = d.r;
      let n = 0, studies = 0, on = false, when = 0;
      for (const [y, count, research, date] of index.sites.get(id) || []) {
        if (y > year) break;
        n += count; studies += research;
        if (y === year) { on = true; when = date; }
      }
      if (entering) { d.id = id; d.sel = el.classList.contains('sel'); d.n = -1; }
      if (entering || d.shown !== n > 0) el.classList.toggle('later', !n);
      d.shown = n > 0;
      if (!n) { d.now = false; d.pop = 0; continue; }
      shownPlaces++; if (on) named++;
      d.pop = !animate || !on ? 0 : hidden || intro ? 1 : 2;
      d.start = d.pop ? t + when * span : 0;
      d.now = on; d.r0 = hidden ? 0 : before;
      if (n === d.n && studies === d.studies) continue;
      d.n = n; d.studies = studies;
      d.kind = studies === n ? 1 : studies ? 2 : 0;
      el.classList.toggle('study', d.kind === 1); el.classList.toggle('mixed', d.kind === 2);
      el.dataset.n = n; el.dataset.r = studies;
      d.r = d.sel ? 5 : timeSize(n, vb[2]);
      if (!d.sel) { entry[1] = pixel * d.r; el.setAttribute('r', (entry[1] * shownK).toFixed(4)); }
    }
    repaint();
    for (const el of svg.querySelectorAll('.rings > g')) {
      const n = tt.noPlace.get(el.dataset.id) || 0, text = el.querySelector('text');
      el.classList.toggle('later', !n); el.dataset.n = n; el.dataset.r = tt.rNoPlace.get(el.dataset.id) || 0;
      if (text) text.textContent = n;
    }
    for (const el of svg.querySelectorAll('.pins > g')) {
      const n = el.dataset.id.split(' ').reduce((sum, id) => sum + (tt.basin.get(id) || 0), 0);
      el.classList.toggle('later', !n); el.dataset.n = n;
      if (el.dataset.kind === 'basin') el.dataset.r = tt.rBasin.get(el.dataset.id) || 0;
    }
    const lines = onRiver.size ? riversOf(inLayer.filter(r => { const y = yearOf(r); return y && y <= year; })) : null;
    for (const el of svg.querySelectorAll('.rrec')) { const n = lines.get(el.dataset.id) || 0; el.classList.toggle('later', !n); el.dataset.n = n; }
    return {places: shownPlaces, named};
  };
  // home: glide back to the frame the map opens on (the region, the country or the world), then call done.
  return {steps, time, zoom: factor => {
    if (factor < 1 && focusDot?.picked) {
      const from = goal || cur, w = Math.max(MIN_W, from[2] * factor), h = w * from[3] / from[2];
      glide(clamp([focusDot.x - w / 2, focusDot.y - h / 2, w, h]));
    } else zoomAt(factor);
  }, home: done => glide(home, done), stats: {
    places: sites.length, studySites: sites.filter(s => s.studies && s.studies === s.n).length,
    pressSites: sites.filter(s => !s.studies).length, mixedSites: sites.filter(s => s.studies && s.studies < s.n).length,
    noPlace: inLayer.filter(r => !r.place).length, basins: pins.length, streets: tiled, streetZoom: street.z || 0
  }};
}
