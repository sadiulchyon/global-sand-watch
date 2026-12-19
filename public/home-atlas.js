// Home and Archive share the same geographic renderer, data and map container.
import {extent} from './projection.js';
import {countryMap, SHADES, LEVELS} from './map.js';
import {esc, fmt, clip, href} from './util.js';
import {filterRecords, dateLabel} from './core.js';

const view = document.getElementById('view');
const $ = (selector, root = view) => root.querySelector(selector);
let sharedHost, flight;

export function attachMap() {
  const slot = $('.the-map');
  if (sharedHost) slot.replaceWith(sharedHost);
  else sharedHost = slot;
  return sharedHost;
}

export function opening(records, form, chart, tally) {
  const mapped = records.filter(r => r.place).length;
  const count = new Set(records.flatMap(r => r.countries)).size;
  const key = LEVELS.all.map((min, i, steps) => {
    const end = steps[i + 1];
    return `<span><i class="s${i + 1}" style="background:${SHADES[i]}"></i>${fmt(min)}${end ? '–' + fmt(end - 1) : '+'}</span>`;
  }).join('');
  return `<section class="opening wrap" aria-labelledby="home-title">
    <div class="home-intro">
      <div><h1 id="home-title">Follow the sand. <i>Find the evidence.</i></h1>
        <p>Explore ${fmt(records.length)} records of river and coastal sand and gravel extraction across ${count} countries.</p></div>
      ${form}
    </div>
    <div class="sheet">
      <div class="map-frame">
        <div class="the-map"></div><div class="tip" hidden></div>
        <div class="zoom-set" role="group" aria-label="Zoom the map">
          <button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button><button aria-label="Reset map">↺</button>
        </div>
      </div>
      <div class="dot-key"><span>Press &amp; official</span><span>Research</span></div>
      <div class="legend"><b>Records per country</b><span><i class="zero-fill"></i>0</span>${key}</div>
    </div>
    <div class="guide"><span><strong>${fmt(mapped)} records</strong> have mapped locations. Larger dots group records at the same place. Select a dot or country to explore.</span>
      <a href="#/archive">Explore archive →</a></div>
  </section>
  <section class="comparison wrap">
    <div><h2>Where has mining been studied?</h2>
      <p>Compare the countries most often studied in the research review with the places covered by the archive. The archive also includes press reports and official records.</p>
      ${tally}</div>
    ${chart}
  </section>`;
}

export function mountHome({records, registry}) {
  const host = attachMap();
  const form = $('.opening form');
  if (matchMedia('(max-width:650px), (max-height:520px)').matches) form.elements.q.placeholder = 'River, place or topic';
  // On upright phones the map opens zoomed in (map.js), so say how to see the rest.
  if (innerWidth <= 650 && innerHeight > innerWidth) $('.opening .guide span').insertAdjacentText('beforeend', ' Swipe sideways or pinch to see more.');
  let map, box, active = true;
  function draw() {
    if (!active) return;
    map = countryMap(host, {records, basins: registry.basins}, {
      places: true, showBasins: false, box, tip: $('.opening .tip'),
      onFrame(frame) { box = frame; draw(); },
      onPick(item) {
        if (item?.kind === 'country') location.hash = href('/archive', {country: item.id});
        if (item?.kind === 'site') {
          const rows = filterRecords(records, {site: item.id});
          const countries = new Set(rows.flatMap(r => r.countries));
          location.hash = href('/archive', {site: item.id, country: countries.size === 1 ? [...countries][0] : ''});
        }
      }
    });
  }
  draw();
  const [plus, minus, reset] = view.querySelectorAll('.zoom-set button');
  plus.onclick = () => map.zoom(.5);
  minus.onclick = () => map.zoom(2);
  reset.onclick = () => { box = null; draw(); };
  form.addEventListener('submit', e => {
    e.preventDefault();
    const q = form.elements.q.value.trim(), term = q.toLowerCase();
    const country = term && records.flatMap(r => r.countries).find(c => c.toLowerCase() === term);
    location.hash = href('/archive', country ? {country} : {q});
  });
  let width = host.clientWidth;
  const resize = new ResizeObserver(() => {
    if (width !== host.clientWidth) { width = host.clientWidth; draw(); }
  });
  resize.observe(host);
  return () => { active = false; resize.disconnect(); };
}

// Use the locations that name this river to frame the map. Leave the complete
// text search intact, including reports outside the frame and unmapped records.
export function riverFrame(records, query) {
  const name = query.trim().toLowerCase();
  const points = records.filter(r => r.place && r.rivers.some(v => v.toLowerCase() === name))
    .flatMap(r => r.sites || [r.place]);
  if (!points.length) return null;
  const lat = points.map(p => p[0]), lon = points.map(p => p[1]);
  const pad = Math.max(.45, (Math.max(...lat) - Math.min(...lat)) * .15, (Math.max(...lon) - Math.min(...lon)) * .15);
  return extent(Math.max(-180, Math.min(...lon) - pad), Math.min(85, Math.max(...lat) + pad),
    Math.min(180, Math.max(...lon) + pad), Math.max(-58, Math.min(...lat) - pad));
}

// Retain the original comparisons and full results list. Use the archive's existing
// record dialog and "see results" handler for the short list beside the map.
export function matchingRecords(rows, comparison) {
  if (!rows.length) return '';
  return `<div class="rail">
    <div class="rail-head">Records <button type="button" class="show-breakdown">${comparison} ↓</button><button type="button" class="see-results">All results ↓</button></div>
    ${rows.slice(0, 15).map(r => `<button type="button" class="story" data-gid="${esc(r.gid)}">
      <small>${esc(dateLabel(r))} · ${esc(clip(r.publisher || r.category || r.layer, 32))}</small>
      ${esc(clip(r.titleEn || r.title, 112))}</button>`).join('')}
  </div>`;
}

export function captureMap(page) {
  flight?.();
  const home = !!$('.opening');
  if (!sharedHost?.isConnected) return;
  if (page && page !== 'archive') { sharedHost = null; return; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || home === !page) return;
  const svg = $('svg.cmap', sharedHost);
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  if (rect.bottom < 60 || rect.top > innerHeight) return;
  const intro = $('.home-intro');
  const title = intro && {node: intro, rect: intro.getBoundingClientRect()};
  return {svg, rect, title, home};
}

export function transition(old) {
  if (!old) return;
  const target = $('svg.cmap', sharedHost);
  if (!target) return;
  const end = target.getBoundingClientRect();
  // Fly the world layer between projected view boxes. The actual archive map
  // renders underneath with its own filters, street tiles and attribution.
  const frame = svg => svg.getAttribute('viewBox').split(/[, ]+/).map(Number);
  const from = frame(old.svg), to = frame(target);
  const carrier = document.createElement('div');
  carrier.className = 'flight the-map';
  carrier.inert = true;
  document.body.append(carrier);
  const globe = (old.home ? old.svg : target).cloneNode(true);
  const labels = $('.labels', globe);
  carrier.append(globe);
  const intro = old.title?.node;
  if (intro) {
    const {left, top, width} = old.title.rect;
    const wrap = document.createElement('div');
    wrap.className = 'home--palette opening leaving';
    wrap.inert = true;
    Object.assign(wrap.style, {left: left+'px', top: top+'px', width: width+'px'});
    wrap.append(intro);
    document.body.append(wrap);
  }
  view.classList.remove('enter');
  const panels = [...view.querySelectorAll('.coverage,.atlas-tools,.timeline,.page-head,.home-intro,.guide,.dot-key,.zoom-set,.map-region,.zoomer,.legend')];
  const start = performance.now();
  let raf;
  const events = ['resize', 'wheel', 'pointerdown', 'keydown'];
  const stop = () => {
    cancelAnimationFrame(raf);
    events.forEach(type => window.removeEventListener(type, stop, true));
    carrier.remove();
    intro?.parentElement?.remove();
    panels.forEach(el => { el.style.opacity = ''; el.style.transform = ''; });
    target.style.opacity = '';
    flight = null;
  };
  flight = stop;
  events.forEach(type => window.addEventListener(type, stop, {capture: true, passive: true}));
  const clamp = n => Math.min(1, Math.max(0, n));
  function paint(time) {
    if (!target.isConnected) return stop();
    const t = clamp((time - start) / 1050);
    const p = t*t*(3 - 2*t), mix = (a, b) => a + (b - a)*p;
    for (const k of ['left', 'top', 'width', 'height']) carrier.style[k] = mix(old.rect[k], end[k]) + 'px';
    const w = from[2] * Math.pow(to[2] / from[2], p);
    const h = w * mix(from[3] / from[2], to[3] / to[2]);
    // Move the centre in proportion to the changing width to keep the destination visible.
    const travel = Math.abs(from[2] - to[2]) < .001 ? p : (w - from[2]) / (to[2] - from[2]);
    const center = i => (1 - travel)*(from[i] + from[i+2]/2) + travel*(to[i] + to[i+2]/2);
    const ratio = w / (old.home ? from[2] : to[2]);
    carrier.style.setProperty('--pin-scale', (innerWidth > 699 ? 1.46 : 1) * Math.pow(ratio, .79));
    labels.style.opacity = clamp((ratio - .55)*2.25);
    globe.setAttribute('viewBox', [center(0)-w/2, center(1)-h/2, w, h].join(' '));
    const blend = clamp((t - .70) / .30);
    carrier.style.opacity = 1 - blend;
    target.style.opacity = blend;
    if (intro) {
      intro.style.opacity = clamp(1 - 3*t);
      intro.style.transform = 'translateY(' + (-50*p) + 'px)';
    }
    const x = clamp((t - .32) / .64);
    for (const el of panels) {
      el.style.opacity = x;
      el.style.transform = el.matches('.coverage') ? 'translateX(' + ((1-x)*50) + 'px)' : 'translateY(' + ((1-x)*10) + 'px)';
    }
    if (t < 1) raf = requestAnimationFrame(paint);
    else stop();
  }
  paint(start);
}
