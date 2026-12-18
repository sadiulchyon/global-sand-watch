// Natural Earth paths are stored as plate carrée coordinates. Transform boundaries,
// rivers and points with the same Equal Earth projection (Šavrič, Patterson & Jenny).
import {WORLD as source, countryShapes as outlines} from './world-shapes.js';
import {rivers as channels} from './world-rivers.js';

const radians = Math.PI / 180;
const k = Math.sqrt(3) / 2;
const coefficients = [1.340264, -0.081106, 0.000893, 0.003796];
const scale = source.width * k * coefficients[0] / (2 * Math.PI);

function coordinates(lon, lat) {
  const theta = Math.asin(k * Math.sin(lat * radians));
  const [a, b, c, d] = coefficients;
  const slope = a + 3 * b * theta ** 2 + 7 * c * theta ** 6 + 9 * d * theta ** 8;
  const east = lon * radians * Math.cos(theta) / (k * slope);
  const north = theta * (a + b * theta ** 2 + c * theta ** 6 + d * theta ** 8);
  return [source.width / 2 + east * scale, -north * scale];
}

const top = coordinates(0, source.lat0)[1];
export const WORLD = {width: source.width, height: coordinates(0, -58)[1] - top};
export function project(lon, lat) {
  const [x, y] = coordinates(lon, lat);
  return [x, y - top];
}

const pair = ([x, y]) => x.toFixed(2) + ',' + y.toFixed(2);
function reproject(path) {
  return path.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) =>
    pair(project(x / source.k - 180, source.lat0 - y / source.k)));
}

// Build once, when the archive first opens.
export const countryShapes = {};
export const rivers = [];
export function prepareMap() {
  if (rivers.length) return;
  for (const [name, path] of Object.entries(outlines)) countryShapes[name] = reproject(path);
  for (const [rank, name, path] of channels) rivers.push([rank, name, reproject(path)]);
}

function meridian(lon) {
  const points = [];
  for (let lat = -58; lat <= 84; lat += 2) points.push(pair(project(lon, lat)));
  return 'M' + points.join('L');
}
function grid() {
  let lines = '';
  for (let lon = -180; lon <= 180; lon += 30) lines += meridian(lon);
  for (let lat = -30; lat <= 60; lat += 30) {
    lines += 'M' + pair(project(-180, lat)) + 'L' + pair(project(180, lat));
  }
  return lines;
}
export const graticule = grid();

export function extent(west, north, east, south) {
  const points = [];
  for (const lat of [south, north, Math.min(north, Math.max(0, south))]) {
    points.push(project(west, lat), project(east, lat));
  }
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
}

// Inverse of project(): map coordinates back to longitude and latitude. Equal Earth y depends on latitude alone,
// so latitude is found by bisection and longitude follows from x.
export function unproject(x, y) {
  let lo = -89.9, hi = 89.9;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (project(0, mid)[1] > y) lo = mid; else hi = mid; }
  const lat = (lo + hi) / 2, theta = Math.asin(k * Math.sin(lat * radians));
  const [a, b, c, d] = coefficients;
  const slope = a + 3 * b * theta ** 2 + 7 * c * theta ** 6 + 9 * d * theta ** 8;
  return [(x - source.width / 2) / scale * k * slope / Math.cos(theta) / radians, lat];
}
