// The sediment journey: one schematic river, from uplands to sea, drawn as a terrain block.
// It follows the driver-to-management pathway of Park et al. (2026, Reviews of Geophysics): demand in one
// place, extraction at several sites along the river, impacts that travel upstream and downstream, and
// management that ties extraction to what the river replenishes. Illustrative, not to scale.
const X = 0.86, Z = 1.7, BASE = -0.2;
const COLS = 150, ROWS = 260;
const T1 = 0.275, T2 = 0.515;            // the two extraction reaches, in river distance (0 source, 1 sea)
const TD = 0.74;                         // where the delta begins
export const STEPS = ['journey', 'drivers', 'extent', 'impacts', 'management'];
// What each step sets: demand in the city, extraction, impacts, management.
const STATE = [[0, 0, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 1, 0], [1, .3, .32, 1]];

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bell = x => Math.exp(-x * x);
const frac = n => n - Math.floor(n);
const hash = (i, j) => frac(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
const fbm = (x, y) => .5 * noise(x, y) + .27 * noise(x * 2.1 + 5, y * 2.1 + 3) + .15 * noise(x * 4.3 + 1, y * 4.3 + 7) + .08 * noise(x * 8.7, y * 8.7);

// ---- the river ----
const tOf = z => (z + Z) / (2 * Z), zOf = t => t * 2 * Z - Z;
const swing = t => smooth(.2, .38, t) * (1 - smooth(.66, .8, t));           // 0 in the gorge and the delta, 1 on the plain
const phase = t => 2 * Math.PI * 4.3 * t + .7;
const centre = t => -.1 + (.035 + .25 * swing(t)) * Math.sin(phase(t)) + .07 * Math.sin(2 * Math.PI * .9 * t + 2.2);
const halfWidth = t => .04 + .1 * bell((t - T1) / .065) + .07 * smooth(.33, .45, t);
const deepest = t => .012 + .03 * smooth(.32, .5, t) - .006 * bell((t - T1) / .06);
const waterLevel = t => .36 * Math.pow(Math.max(0, .8 - t) / .8, 2.3);         // a graded profile: steep at the source, flat at the sea
const spread = t => t < TD ? 0 : .5 * Math.pow((t - TD) / (1 - TD), 1.15);
const branch = (t, k) => centre(t) + k * spread(t) * (k < 0 ? 1.08 : .92);
const shore = x => .875 + .07 * bell((x - centre(.9)) / .42) + .008 * Math.sin(x * 9 + 1);
const PIT = [.36, zOf(.43)], OXBOW = [-.62, zOf(.49)];

function sample(x, z) {
  const t = clamp(tOf(z), 0, 1), water = waterLevel(t);
  // nearest channel: the main stem, or one of three distributaries in the delta
  let off = 0, dist = Infinity, w = halfWidth(t);
  for (const k of t > TD ? [-1, 0, 1] : [0]) {
    const c = branch(t, k), slope = (branch(t + .002, k) - branch(t - .002, k)) / (.004 * 2 * Z);
    const d = (x - c) / Math.hypot(1, slope);
    const wk = t > TD ? mix(halfWidth(t), k ? .058 : .072, smooth(TD, TD + .05, t)) : halfWidth(t);
    if (Math.abs(d) / wk < dist) { dist = Math.abs(d) / wk; off = d / wk; w = wk; }
  }
  const lat = off, a = Math.abs(lat);
  // channel bed, relative to the water surface: deeper on the outside of a bend, a bar on the inside
  const o = Math.sin(phase(t)) * swing(t), depthMax = deepest(t) * (t > TD ? .8 : 1);
  const shape = Math.max(0, 1 - lat * lat);
  const bar = 1.25 * depthMax * bell((lat + .6 * Math.sign(o)) / .36) * Math.pow(Math.abs(o), 1.4);
  const braid = bell((t - T1) / .06) * .02 * Math.max(0, Math.sin(lat * 5.2 + t * 95) * Math.sin(t * 150 + lat * 2.4));
  const channel = Math.min(-depthMax * shape * (1 + .75 * o * lat) + bar + braid, .007);
  // land, relative to the water surface: a low levee, valley sides in the uplands, a bluff on the far bank
  const upland = smooth(.52, .1, t);
  const valley = .1 + 1.3 * smooth(.15, .43, t);
  const out = Math.max(0, Math.abs(x - centre(t)) - valley) * (x < centre(t) ? .42 : 1);
  const rough = fbm(x * 2.6 + 3, z * 2.6);
  let land = .017 + .005 * fbm(x * 9, z * 9)
    + upland * (.4 * Math.pow(out, 1.1) + (.03 + .3 * Math.min(out, .45)) * rough)
    + .16 * smooth(.14, 0, t) * (.35 + rough) * smooth(.03, .2, Math.abs(x - centre(t)))
    + .06 * smooth(.7, .98, -x) * smooth(.3, .42, t) * (1 - smooth(.66, .78, t)) * (.6 + rough);
  if (t > TD) land *= 1 - .45 * smooth(TD, .88, t);
  const ts = shore(x);
  land *= smooth(0, .05, ts - t);
  // an oxbow lake left behind on the floodplain
  const ring = Math.hypot(x - OXBOW[0], (z - OXBOW[1]) * .8), arc = Math.atan2(z - OXBOW[1], x - OXBOW[0]);
  if (Math.abs(ring - .1) < .021 && arc > -2.6 && arc < 1.2) land = Math.min(land, -.006 * (1 - Math.abs(ring - .1) / .021));
  const edge = smooth(.88, 1.12, a);
  let bed = water + mix(channel, land, edge);
  const sea = smooth(-.004, .012, t - ts);
  if (t > ts) {                                                                // the sea floor falls away from the waterline
    const floor = -.5 * (t - ts) - .012 * smooth(0, .015, t - ts) - .008 * rough * smooth(0, .03, t - ts);
    bed = Math.min(floor, bed);
  }
  const reach = Math.min(Math.abs(t - T1), Math.abs(t - T2));
  const inChannel = (1 - smooth(1.04, 1.3, a)) * (1 - smooth(.8, .86, t));
  const coast = bell((ts - t) / .035) * smooth(.74, .82, t);
  const pit = 1 - smooth(.5, 1, Math.hypot(x - PIT[0], (z - PIT[1]) * .8) / (.1 + .02 * Math.sin(Math.atan2(z - PIT[1], x - PIT[0]) * 3)));
  return {bed, water, t, lat, inChannel, coast, pit, reach, sea, height: Math.max(bed, water)};
}

// ---- geometry: 12 numbers per vertex ----
// position (3) | water level or base, material, river distance or route, offset or group (4) | weights (4) | spare (1)
const TOP = 0, SIDE = 1, FLOOR = 2, ROAD = 20, ZONE = 21;
const COLOR = {wall: 10, wall2: 11, roof: 12, hull: 13, sand: 14, crane: 15, digger: 16, concrete: 17, boat: 18, glass: 19};
const G = {fixed: 0, town: 1, growth: 2, mining: 3, manage: 4};

function build() {
  const v = [], tri = [];
  const terrain = (x, z, material) => {
    const s = sample(x, z);
    v.push(x, s.bed, z, s.water, material, s.t, s.lat, s.inChannel, s.coast, s.pit, s.reach, s.sea);
  };
  for (let row = 0; row <= ROWS; row++) for (let col = 0; col <= COLS; col++) {
    terrain(X * (2 * col / COLS - 1), Z * (2 * row / ROWS - 1), TOP);
    if (!row || !col) continue;
    const n = row * (COLS + 1) + col, p = n - COLS - 1;
    tri.push(p - 1, n - 1, p, p, n - 1, n);
  }
  // the cut sides of the block
  const sides = [[ROWS, n => [-X, Z * (1 - 2 * n)]], [ROWS, n => [X, Z * (2 * n - 1)]], [COLS, n => [X * (2 * n - 1), -Z]], [COLS, n => [X * (1 - 2 * n), Z]]];
  for (const [count, at] of sides) for (let i = 0; i <= count; i++) {
    const [x, z] = at(i / count), s = sample(x, z), top = v.length / 12;
    terrain(x, z, SIDE);
    v.push(x, BASE, z, s.water, FLOOR, s.t, s.bed, 0, 0, 0, 9, s.sea);
    if (i) tri.push(top - 2, top - 1, top, top, top - 1, top + 1);
  }
  const ground = (x, z) => sample(x, z).height;
  function box([x, y, z], [w, h, l], color, group, angle = 0, base = y) {
    const start = v.length / 12;
    for (const dy of [0, 1]) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const a = dx * w / 2, b = dz * l / 2;
      v.push(x + a * Math.cos(angle) + b * Math.sin(angle), y + dy * h, z + b * Math.cos(angle) - a * Math.sin(angle), base, color, 0, group, 0, 0, 0, 0, 0);
    }
    for (const [a, b, c, d] of [[4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) tri.push(start + a, start + b, start + c, start + a, start + c, start + d);
  }
  function ribbon(points, width, material, group, lift = .004) {
    const start = v.length / 12;
    let run = 0;
    points.forEach(([x, z], i) => {
      const [px, pz] = points[Math.max(i - 1, 0)], [nx, nz] = points[Math.min(i + 1, points.length - 1)];
      if (i) run += Math.hypot(x - px, z - pz);
      const len = Math.hypot(nx - px, nz - pz) || 1, ox = -(nz - pz) / len * width / 2, oz = (nx - px) / len * width / 2;
      for (const side of [-1, 1]) {
        const qx = x + side * ox, qz = z + side * oz, y = ground(qx, qz) + lift;
        v.push(qx, y, qz, y, material, run, group, 0, 0, 0, 0, 0);
      }
      if (i) tri.push(start + 2 * i - 2, start + 2 * i - 1, start + 2 * i, start + 2 * i, start + 2 * i - 1, start + 2 * i + 1);
    });
  }
  const path = (from, to, bend, steps = 26) => Array.from({length: steps + 1}, (_, i) => {
    const t = i / steps;
    return [mix(from[0], to[0], t) + bend * Math.sin(Math.PI * t), mix(from[1], to[1], t) + bend * .4 * Math.sin(Math.PI * t)];
  });

  // the city: the older core stands from the start, the rest rises with demand
  const cityT = .62, city = [branch(cityT, 0) + .5, zOf(cityT)];
  let seed = 3;
  const rnd = () => frac(Math.sin(seed++ * 91.7) * 9973.1);
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
    const x = city[0] + i * .07 + (rnd() - .5) * .014, z = city[1] + j * .076 + (rnd() - .5) * .014, r = Math.hypot(i, j);
    const s = sample(x, z);
    if (r > 4.2 || Math.abs(s.lat) < 1.9 || x > X - .04 || rnd() < .12) continue;
    const core = r < 1.9, h = core ? .08 + rnd() * .17 : .03 + rnd() * .07;
    box([x, s.height, z], [.04 + rnd() * .016, h, .042 + rnd() * .018], rnd() < .5 ? COLOR.wall : COLOR.wall2, r < 1.5 && rnd() < .75 ? G.town : G.growth, .12);
    if (core && h > .13) box([x, s.height + h, z], [.02, .016, .02], COLOR.roof, G.growth, .12, s.height);
  }
  for (const [dx, dz, a] of [[-.14, .1, .4], [.1, -.16, 2.1], [.17, .12, 3.6]]) {      // tower cranes: the city is building
    const x = city[0] + dx, z = city[1] + dz, y = ground(x, z);
    if (Math.abs(sample(x, z).lat) < 1.9) continue;
    box([x, y, z], [.008, .24, .008], COLOR.crane, G.growth);
    box([x + .035 * Math.sin(a), y + .24, z + .035 * Math.cos(a)], [.006, .006, .13], COLOR.crane, G.growth, a, y);
  }
  // a bridge below the lower mining reach, on the way into the city
  const bridgeT = .625, bc = branch(bridgeT, 0), bz = zOf(bridgeT);
  const lean = (branch(bridgeT + .002, 0) - branch(bridgeT - .002, 0)) / (.004 * 2 * Z), turn = Math.atan(lean);
  const span = halfWidth(bridgeT) * 2.9, across = [Math.cos(turn), -Math.sin(turn)];
  const deck = waterLevel(bridgeT) + .028;
  box([bc, deck, bz], [span, .007, .022], COLOR.concrete, G.fixed, turn);
  for (const k of [-.3, 0, .3]) box([bc + k * span * across[0], waterLevel(bridgeT) - .04, bz + k * span * across[1]], [.012, .068, .014], COLOR.concrete, G.fixed, turn);
  const bridgeEnd = side => [bc + side * span / 2 * across[0], bz + side * span / 2 * across[1]];
  // upper reach: diggers and trucks on the gravel bars (drawn larger than life, so they read at this size)
  const z1 = zOf(T1), c1 = branch(T1, 0), w1 = halfWidth(T1), K = 1.8;
  for (const [dx, dz, a] of [[-.25, -.03, .5], [.3, .045, -.7]]) {
    const x = c1 + dx * w1, z = z1 + dz, y = Math.max(ground(x, z), waterLevel(T1) + .004);
    box([x, y, z], [.022 * K, .014 * K, .03 * K], COLOR.digger, G.mining, a);
    box([x + .012 * K * Math.sin(a), y + .012 * K, z + .012 * K * Math.cos(a)], [.007 * K, .007 * K, .036 * K], COLOR.crane, G.mining, a + .5, y);
    const tx = x + .05 * K, tz = z + .02 * K;
    box([tx, y, tz], [.016 * K, .013 * K, .034 * K], COLOR.wall, G.mining, a + 1, y);
    box([tx, y + .013 * K, tz], [.014 * K, .008 * K, .02 * K], COLOR.sand, G.mining, a + 1, y);
  }
  // lower reach: dredging barges in the channel, each with a load of sand and a crane
  const z2 = zOf(T2), c2 = branch(T2, 0), w2 = halfWidth(T2), wl2 = waterLevel(T2), D = 1.5;
  for (const [dx, dz, a] of [[-.25, -.06, .9], [.32, .06, 1.2], [0, .16, 1.0]]) {
    const x = c2 + dx * w2, z = z2 + dz;
    box([x, wl2 - .004, z], [.032 * D, .014 * D, .075 * D], COLOR.hull, G.mining, a);
    box([x, wl2 + .01 * D, z + .008 * D], [.022 * D, .013 * D, .04 * D], COLOR.sand, G.mining, a, wl2);
    box([x - .02 * D * Math.sin(a), wl2 + .01 * D, z - .02 * D * Math.cos(a)], [.008 * D, .034 * D, .008 * D], COLOR.crane, G.mining, a, wl2);
    box([x - .02 * D * Math.sin(a), wl2 + .042 * D, z - .02 * D * Math.cos(a)], [.006 * D, .006 * D, .05 * D], COLOR.crane, G.mining, a + .6, wl2);
  }
  // stockpiles at the landing, and the haul roads into the city
  const landing = [c2 + w2 * 2.6, z2 + .05];
  for (const [dx, dz, s] of [[0, 0, 1], [.04, .03, .7], [-.01, .05, .8]]) {
    const y = ground(landing[0] + dx, landing[1] + dz);
    box([landing[0] + dx, y, landing[1] + dz], [.04 * s, .012 * s, .04 * s], COLOR.sand, G.mining, .4);
    box([landing[0] + dx, y + .012 * s, landing[1] + dz], [.022 * s, .01 * s, .022 * s], COLOR.sand, G.mining, .4, y);
  }
  const upper = [c1 + w1 * 1.7, z1 + .06];
  ribbon(path(upper, [city[0] - .06, city[1] - .2], .16, 40), .013, ROAD, G.fixed);
  ribbon(path(landing, [city[0] - .14, city[1] - .08], .03, 18), .013, ROAD, G.fixed);
  ribbon(path(bridgeEnd(1), [city[0] - .1, city[1] + .05], .02, 10), .013, ROAD, G.fixed);
  ribbon(path(bridgeEnd(-1), [bridgeEnd(-1)[0] - .3, bridgeEnd(-1)[1] + .12], .03, 10), .013, ROAD, G.fixed);
  // management: a survey boat, a gauge on the bank, and a marked zone on the bars
  const sz = zOf(T2 + .045), sc = branch(T2 + .045, 0), swl = waterLevel(T2 + .045);
  box([sc, swl - .002, sz], [.034, .016, .08], COLOR.boat, G.manage, 1.3);
  box([sc, swl + .014, sz], [.022, .018, .032], COLOR.glass, G.manage, 1.3, swl);
  const gx = c1 - w1 * 1.6, gy = ground(gx, z1 - .08);
  box([gx, gy, z1 - .08], [.012, .1, .012], COLOR.boat, G.manage);
  box([gx, gy + .1, z1 - .08], [.034, .02, .034], COLOR.glass, G.manage, 0, gy);
  const zone = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([a, b]) => [c1 + a * w1 * .62, z1 + b * .075]);
  const edgePoints = zone.flatMap((p, i) => i ? Array.from({length: 8}, (_, k) => [mix(zone[i - 1][0], p[0], (k + 1) / 8), mix(zone[i - 1][1], p[1], (k + 1) / 8)]) : [p]);
  ribbon(edgePoints, .009, ZONE, G.manage, .006);

  const at = (t, k = 0, lift = .03, dx = 0) => { const x = branch(t, k) + dx, z = zOf(t); return [x, ground(x, z) + lift, z]; };
  const anchors = {
    source: [centre(.07) + .3, ground(centre(.07) + .3, zOf(.07)) + .02, zOf(.07)],
    store: at(.4, 0, .02), delta: at(.86, 1, .02), coast: [branch(.93, -1) - .1, .02, zOf(.955)],
    city: [city[0], ground(...city) + .17, city[1]],
    extent1: at(T1, 0, .05), extent2: at(T2, 0, .07), pit: [PIT[0], ground(...PIT) + .1, PIT[1]],
    impact1: at(.16, 0, .04), impact2: at(.91, 1, .03), impact3: [bc, deck + .03, bz],
    monitor: [sc, swl + .05, sz], limit: [c1 - w1 * .62, ground(c1, z1) + .05, z1 - .075], recover: at(.36, 0, .03)
  };
  // arrows drawn over the block: the river's flow, sand hauled to the city, and impacts spreading from the mined reach
  const along = (from, to, k = 0, lift = .014) => {
    const n = Math.round(Math.abs(to - from) / .008);
    return Array.from({length: n + 1}, (_, i) => at(mix(from, to, i / n), k, lift));
  };
  const flows = {
    river: along(.04, .9),
    supply: [[c1, z1], [c2 + w2 * .3, z2 + .06], PIT].map(([x, z]) => {             // arcs from each mined site to the city
      const from = [x, ground(x, z) + .03, z], to = [city[0] - .02, ground(...city) + .1, city[1]];
      const lift = .1 + .25 * Math.hypot(to[0] - x, to[2] - z);
      return Array.from({length: 33}, (_, i) => { const u = i / 32; return [mix(from[0], to[0], u), mix(from[1], to[1], u) + lift * Math.sin(Math.PI * u), mix(from[2], to[2], u)]; });
    }),
    impact: [along(T2 - .02, .14, 0, .03), along(T2 + .06, .92, 1, .03)]
  };
  return {vertices: new Float32Array(v), triangles: new Uint32Array(tri), anchors, flows};
}

const LIFT = -.13;
const vertexShader = `#version 300 es
in vec3 position;
in vec4 a;
in vec4 b;
in float c;
out vec3 point;
out vec4 info;
out vec4 weight;
out float bed;
out float sea;
uniform float yaw, pitch;
uniform vec2 scale;
uniform vec4 state;   // demand, extraction, impact, management

void main() {
  vec3 p = position;
  float material = a.y;
  info = a; weight = b; sea = c; bed = p.y;
  if (material < 1.5) {                       // terrain stays still: water fills what is below the surface
    p.y = max(p.y, a.x);
  } else if (material < 2.5) {
    bed = a.w;
  } else {                                    // buildings and equipment rise from their base
    float group = a.w;
    float grow = group < 0.5 ? 1.0 : group < 1.5 ? 0.55 + 0.45 * state.x : group < 2.5 ? state.x : group < 3.5 ? smoothstep(0.0, 0.5, state.y) : state.w;
    p.y = a.x + (p.y - a.x) * grow;
    if (grow < 0.02) p.y = -9.0;
  }
  point = p;
  float x = cos(yaw) * p.x - sin(yaw) * p.z;
  float z = sin(yaw) * p.x + cos(yaw) * p.z;
  float y = cos(pitch) * p.y - sin(pitch) * z;
  float depth = sin(pitch) * p.y + cos(pitch) * z;
  gl_Position = p.y < -5.0 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(x * scale.x, y * scale.y + (${LIFT}), -depth * 0.3, 1.0 - depth * 0.1);
}`;

const fragmentShader = `#version 300 es
precision highp float;
in vec3 point;
in vec4 info;
in vec4 weight;
in float bed;
in float sea;
out vec4 pixel;
uniform float time;
uniform vec4 state;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float contour(float h) {
  float v = h * 30.0, line = abs(fract(v + 0.5) - 0.5);
  return 1.0 - smoothstep(0.03, max(0.08, fwidth(v) * 0.9), line);
}

void main() {
  float material = info.y, t = info.z, lat = info.w;
  vec3 normal = normalize(cross(dFdx(point), dFdy(point)));
  if (normal.y < 0.0) normal = -normal;
  float light = max(0.0, dot(normal, normalize(vec3(-0.5, 0.85, 0.35))));
  float grit = hash(floor(point.xz * 420.0));
  vec3 color;

  if (material > 9.5) {                       // buildings, boats, roads
    if (material > 20.5) {                    // the marked extraction zone
      if (fract(info.z * 38.0) > 0.6) discard;
      color = vec3(0.57, 0.24, 0.15);
    } else if (material > 19.5) {             // haul roads: loads move toward the city while extraction runs
      float load = step(fract(info.z * 22.0 - time * 0.9), 0.36) * smoothstep(0.05, 0.4, state.y);
      color = mix(vec3(0.90, 0.85, 0.74), vec3(0.67, 0.36, 0.16), load);
    } else {
      float id = floor(material + 0.5);
      color = id == 10.0 ? vec3(0.90, 0.86, 0.78) : id == 11.0 ? vec3(0.78, 0.72, 0.64) : id == 12.0 ? vec3(0.55, 0.30, 0.20)
        : id == 13.0 ? vec3(0.21, 0.20, 0.21) : id == 14.0 ? vec3(0.87, 0.74, 0.50) : id == 15.0 ? vec3(0.90, 0.50, 0.14)
        : id == 16.0 ? vec3(0.93, 0.68, 0.16) : id == 17.0 ? vec3(0.80, 0.78, 0.73) : id == 18.0 ? vec3(0.96, 0.95, 0.90) : vec3(0.16, 0.42, 0.47);
      color *= 0.62 + 0.5 * light + 0.12 * normal.y;
    }
    pixel = vec4(color, 1.0);
    return;
  }

  float depth = info.x - bed;                 // water above the bed
  bool wet = depth > 0.0008 && point.y <= info.x + 0.0005;
  if (material > 0.5) {                       // the cut sides: water over layered sediment
    if (point.y > bed && depth > 0.0) {
      color = mix(vec3(0.33, 0.60, 0.60), vec3(0.10, 0.36, 0.43), smoothstep(0.0, 0.09, info.x - point.y));
    } else {
      float below = bed - point.y;
      float beds = sin((point.y + 0.012 * sin(point.x * 7.0 + point.z * 5.0)) * 150.0) * 0.5 + 0.5;
      float broad = smoothstep(0.03, 0.035, below) * 0.5 + smoothstep(0.1, 0.105, below) * 0.5;
      color = mix(vec3(0.74, 0.60, 0.40), vec3(0.45, 0.31, 0.19), broad);
      color += (beds - 0.5) * 0.09 + (grit - 0.5) * 0.08;
      color *= 0.72 + 0.4 * light;
    }
    pixel = vec4(color, 1.0);
    return;
  }

  // ---- land ----
  float rise = point.y - info.x;              // height above the river
  float upper = 1.0 - smoothstep(0.30, 0.40, t);
  vec2 cell = floor(vec2(point.x * 15.0 + sin(point.z * 3.2) * 0.5, point.z * 12.0 + sin(point.x * 2.6) * 0.4));
  float tone = hash(cell);
  vec2 inCell = fract(vec2(point.x * 15.0 + sin(point.z * 3.2) * 0.5, point.z * 12.0 + sin(point.x * 2.6) * 0.4));
  float hedge = smoothstep(0.06, 0.0, min(min(inCell.x, 1.0 - inCell.x), min(inCell.y, 1.0 - inCell.y)));
  vec3 fields = mix(vec3(0.68, 0.70, 0.50), vec3(0.78, 0.74, 0.56), smoothstep(0.35, 0.8, tone));
  fields = mix(fields, vec3(0.62, 0.67, 0.48), step(tone, 0.22));
  fields = mix(fields, fields * 0.93, hedge * 0.5);
  vec3 forest = mix(vec3(0.17, 0.33, 0.24), vec3(0.34, 0.47, 0.29), noise(point.xz * 9.0));
  vec3 rock = mix(vec3(0.60, 0.53, 0.44), vec3(0.74, 0.69, 0.61), noise(point.xz * 14.0));
  vec3 marsh = mix(vec3(0.38, 0.53, 0.38), vec3(0.55, 0.62, 0.42), noise(point.xz * 11.0));
  float hill = smoothstep(0.03, 0.11, rise);
  color = mix(fields, marsh, smoothstep(0.73, 0.80, t));
  color = mix(color, forest, hill);
  color = mix(color, rock, smoothstep(0.50, 0.78, point.y) * hill);
  color += contour(point.y) * hill * vec3(0.16, 0.15, 0.09);
  // sand and gravel beside the channel, mangrove and beach at the coast
  vec3 sand = mix(vec3(0.90, 0.80, 0.58), vec3(0.74, 0.71, 0.64), upper * 0.8);
  sand += (grit - 0.5) * mix(0.06, 0.16, upper);
  float bar = (1.0 - smoothstep(0.005, 0.014, rise)) * (1.0 - smoothstep(1.15, 1.9, abs(lat))) * (1.0 - smoothstep(0.84, 0.88, t));
  color = mix(color, sand, bar);
  float fringe = weight.y * (1.0 - sea);
  color = mix(color, vec3(0.17, 0.34, 0.27), smoothstep(0.25, 0.7, fringe) * smoothstep(0.004, 0.009, rise));
  color = mix(color, vec3(0.91, 0.83, 0.63), smoothstep(0.5, 1.0, fringe) * (1.0 - smoothstep(0.003, 0.008, rise)));
  color = mix(color, vec3(0.62, 0.48, 0.30), weight.z * smoothstep(0.0, 0.5, state.y) * 0.9);     // the dug floodplain
  color *= 0.70 + 0.46 * light;

  // ---- water, and the sand it carries ----
  if (wet) {
    float salt = max(sea, smoothstep(0.90 - 0.17 * state.z, 0.95 - 0.13 * state.z, t));
    vec3 river = mix(vec3(0.50, 0.76, 0.68), vec3(0.06, 0.34, 0.36), smoothstep(0.003, 0.05, depth));
    vec3 ocean = mix(vec3(0.36, 0.67, 0.70), vec3(0.05, 0.29, 0.42), smoothstep(0.004, 0.12, depth));
    vec3 water = mix(river, ocean, salt);
    // supply falls below each extraction reach
    float supply = 1.0 - state.y * (0.44 * smoothstep(${(T1 - .01).toFixed(3)}, ${(T1 + .03).toFixed(3)}, t) + 0.44 * smoothstep(${(T2 - .01).toFixed(3)}, ${(T2 + .03).toFixed(3)}, t));
    float drift = noise(vec2(t * 64.0 - time * 0.75, lat * 2.1 + t * 7.0));
    float streak = smoothstep(0.50, 0.74, drift);
    float carried = sea > 0.5 ? exp(-max(0.0, t - 0.9) * 26.0) * (0.55 + 0.45 * noise(point.xz * 9.0 - time * 0.08)) : 1.0;
    water = mix(water, vec3(0.86, 0.71, 0.42), (0.05 + 0.5 * streak) * supply * carried * (1.0 - 0.5 * sea));
    // stirred-up water below the dredgers
    float plume = state.y * (exp(-max(0.0, t - ${T2.toFixed(3)}) * 30.0) * step(${T2.toFixed(3)}, t) + 0.6 * exp(-max(0.0, t - ${T1.toFixed(3)}) * 40.0) * step(${T1.toFixed(3)}, t)) * (1.0 - sea);
    water = mix(water, vec3(0.60, 0.50, 0.36), plume * 0.45 * noise(vec2(t * 90.0 - time, lat * 3.0)));
    float glint = pow(noise(point.xz * 70.0 + vec2(time * 0.6, -time * 0.4)), 7.0);
    water += glint * 0.16;
    color = mix(color, water, smoothstep(0.0008, 0.006, depth));
  }
  color += (grit - 0.5) * 0.035;
  pixel = vec4(color, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function renderer(gl) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertexShader));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragmentShader));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const {vertices, triangles, anchors, flows} = build();
  const vertexBuffer = gl.createBuffer(), indexBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [['position', 3, 0], ['a', 4, 12], ['b', 4, 28], ['c', 1, 44]]) {
    const index = gl.getAttribLocation(program, name);
    if (index < 0) continue;
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 48, offset);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  const u = Object.fromEntries(['scale', 'yaw', 'pitch', 'time', 'state'].map(n => [n, gl.getUniformLocation(program, n)]));
  return {
    anchors, flows,
    draw(width, height, yaw, pitch, seconds, state) {
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const size = Math.min(.48, .62 * height / width);
      gl.uniform2f(u.scale, size, size * width / height);
      gl.uniform1f(u.yaw, yaw);
      gl.uniform1f(u.pitch, pitch);
      gl.uniform1f(u.time, seconds);
      gl.uniform4f(u.state, ...state);
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_INT, 0);
      return ([x, y, z]) => {
        const across = Math.cos(yaw) * x - Math.sin(yaw) * z, forward = Math.sin(yaw) * x + Math.cos(yaw) * z;
        const up = Math.cos(pitch) * y - Math.sin(pitch) * forward, depth = Math.sin(pitch) * y + Math.cos(pitch) * forward;
        const w = 1 - depth * .1;
        return [.5 + across * size / w / 2, .5 - (up * size * width / height + LIFT) / w / 2];
      };
    },
    destroy() { gl.deleteBuffer(vertexBuffer); gl.deleteBuffer(indexBuffer); gl.deleteProgram(program); }
  };
}

// Mounts the model in a figure. Returns a function that removes it.
// The landscape holds still: one fixed view, no turning. Only what is inside it moves (the water, the loads on
// the roads, the arrows), and the Pause button or a reduced-motion setting stops that too.
const YAW = -1.15, PITCH = .85;
const ARROWS = [['river', 'journey drivers extent management'], ['supply', 'drivers extent'], ['impact', 'impacts']];
export function mountSedimentJourney(figure) {
  const canvas = figure.querySelector('canvas');
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: true, powerPreference: 'low-power'});
  if (!gl) return;
  let graphics;
  try { graphics = renderer(gl); } catch (error) { console.warn('Sediment journey could not be drawn', error); return; }
  const pins = [...figure.querySelectorAll('.sj-pin')];
  const tabs = [...figure.querySelectorAll('.sj-steps button')];
  const panels = [...figure.querySelectorAll('.sj-panel')];
  const flowLayer = figure.querySelector('.sj-flows');
  const controls = figure.querySelector('.river-controls');
  const motion = controls.querySelector('[data-motion]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const events = new AbortController(), {signal} = events;
  let running = !calm.matches, inView = true, frame = 0, previous = 0, time = 0, step = 0, placed = '';
  const state = [...STATE[0]];

  const requestFrame = () => { if (!frame && inView && !document.hidden && !gl.isContextLost()) frame = requestAnimationFrame(draw); };
  function setStep(next) {
    step = (next + STEPS.length) % STEPS.length;
    figure.dataset.step = STEPS[step];
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === step)));
    panels.forEach((panel, i) => { panel.hidden = i !== step; });
    requestFrame();
  }
  // Pins and arrows are placed once per canvas size, since the view never changes.
  function place(project) {
    const key = `${canvas.width}x${canvas.height}`;
    if (key === placed) return;
    placed = key;
    for (const pin of pins) {
      const [x, y] = project(graphics.anchors[pin.dataset.at]);
      pin.style.setProperty('--x', `${(x * 100).toFixed(2)}%`);
      pin.style.setProperty('--y', `${(y * 100).toFixed(2)}%`);
    }
    if (!flowLayer) return;
    const {width, height} = flowLayer.getBoundingClientRect();
    const line = points => points.map((p, i) => { const [x, y] = project(p); return `${i ? 'L' : 'M'}${(x * width).toFixed(1)} ${(y * height).toFixed(1)}`; }).join('');
    flowLayer.setAttribute('viewBox', `0 0 ${width.toFixed(1)} ${height.toFixed(1)}`);
    flowLayer.querySelector('g.flow-lines').innerHTML = ARROWS.map(([name, on]) => {
      const sets = name === 'river' ? [graphics.flows.river] : graphics.flows[name];
      return sets.map(points => `<path class="flow flow-${name}" data-on="${on}" d="${line(points)}" marker-end="url(#sj-head-${name})"/>`).join('');
    }).join('');
  }
  function draw(now) {
    frame = 0;
    const delta = previous ? Math.min((now - previous) / 1000, .05) : 0;
    previous = now;
    if (running) time += delta;
    let moving = false;
    STATE[step].forEach((goal, i) => {
      const rate = calm.matches ? 1 : Math.min(1, delta * 2);
      if (Math.abs(goal - state[i]) > .002) { state[i] += (goal - state[i]) * rate; moving = true; } else state[i] = goal;
    });
    place(graphics.draw(canvas.width, canvas.height, YAW, PITCH, time, state));
    if (running || moving) requestFrame();
  }
  function setRunning(value) {
    running = value;
    figure.classList.toggle('is-paused', !running);
    motion.textContent = running ? 'Pause' : 'Play';
    motion.setAttribute('aria-label', running ? 'Pause the moving water and arrows' : 'Play the moving water and arrows');
    previous = 0;
    requestFrame();
  }
  const size = new ResizeObserver(([entry]) => {
    const {width, height} = entry.contentRect;
    if (!width || !height) return;
    const density = Math.min(devicePixelRatio, 1.75, 1500 / width);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    placed = '';
    requestFrame();
  });
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    previous = 0;
    if (!inView) { cancelAnimationFrame(frame); frame = 0; }
    requestFrame();
  });
  function stop() {
    events.abort();
    size.disconnect();
    visibility.disconnect();
    cancelAnimationFrame(frame);
    graphics.destroy();
    controls.hidden = true;
    figure.classList.remove('is-rendered');
  }
  motion.addEventListener('click', () => setRunning(!running), {signal});
  tabs.forEach((tab, i) => tab.addEventListener('click', () => setStep(i), {signal}));
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); stop(); }, {signal});
  document.addEventListener('visibilitychange', () => { previous = 0; requestFrame(); }, {signal});
  calm.addEventListener('change', () => setRunning(!calm.matches), {signal});

  size.observe(canvas.parentElement);
  visibility.observe(figure);
  controls.hidden = false;
  figure.classList.add('is-rendered');
  setStep(0);
  setRunning(running);
  return stop;
}
