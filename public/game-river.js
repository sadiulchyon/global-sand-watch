// The river model behind the Sand Budget game: a long profile of one river reach whose bed moves by diffusion
// (a simple Exner balance). Sand enters in a supply zone at the top of the reach, mostly during floods, and leaves
// at the mouth. Pits in the supply zone draw in more of the incoming sand. A pit elsewhere spreads
// out as the slope around it relaxes, lowering the bed upstream (a headcut) and downstream (hungry water).
// Heights are in feet; distance along the reach runs from 0 (upstream) to 1 (the mouth).

export const N = 200;
export const DX = 1 / N;
export const CFG = {
  dFlood: 0.004,       // diffusivity during a flood
  dDry: 0.00003,       // and in the dry season
  drop: 24,            // fall of the bed over the reach, in feet
  srcCells: 40,        // the supply zone: first fifth of the reach
  trap: 3,              // how strongly pits draw in the incoming sand
  tonsPerUnit: 2400,   // tons of sand in one unit of profile area (foot x reach)
  maxCut: 22,          // deepest a dredge can cut below the first-year bed, in feet
  zEnd: 0              // bed height at the mouth
};

export class River {
  constructor() {
    const {srcCells, drop, zEnd} = CFG;
    // Flux through each cell face in the undisturbed river, per unit of slope.
    this.share = Float64Array.from({length: N}, (_, i) => Math.min(1, (i + 1) / srcCells));
    let sum = DX / 2;
    for (let i = 0; i < N - 1; i++) sum += this.share[i] * DX;
    this.slope = drop / sum;  // inflow per unit diffusivity that keeps the bed as it is
    const z = new Float64Array(N);
    z[N - 1] = zEnd + this.slope * DX / 2;
    for (let i = N - 2; i >= 0; i--) z[i] = z[i + 1] + this.share[i] * this.slope * DX;
    this.z0 = Float64Array.from(z);
    this.z = z;
    this.supply = 1;      // 1 = full supply; 0.5 once a dam traps half of it
    this.inflow = 0;      // cumulative sand in, profile units
    this.outflow = 0;     // cumulative sand out to the delta
    this.w = new Float64Array(CFG.srcCells);
    this.dz = new Float64Array(N);
  }

  step(dt, flooding) {
    const D = flooding ? CFG.dFlood : CFG.dDry;
    const Q = D * this.slope * this.supply;
    const n = Math.max(1, Math.ceil(dt * D / (0.4 * DX * DX)));
    const h = dt / n, {z, z0, w, dz} = this, S = CFG.srcCells;
    for (let s = 0; s < n; s++) {
      let wsum = 0;
      for (let i = 0; i < S; i++) { w[i] = 1 + CFG.trap * Math.max(0, z0[i] - z[i]); wsum += w[i]; }
      dz.fill(0);
      for (let i = 0; i < N - 1; i++) {
        const f = D * (z[i] - z[i + 1]) / DX;
        dz[i] -= f; dz[i + 1] += f;
      }
      const out = D * (z[N - 1] - CFG.zEnd) / (DX / 2);
      dz[N - 1] -= out;
      for (let i = 0; i < S; i++) dz[i] += Q * w[i] / wsum;
      for (let i = 0; i < N; i++) z[i] += dz[i] * h / DX;
      this.inflow += Q * h;
      this.outflow += out * h;
    }
  }

  // Take up to `tons` of sand around x; returns the tons actually taken.
  dredge(x, tons) {
    const c = x * N, sigma = 3, cells = [];
    let gsum = 0;
    for (let i = Math.max(0, Math.floor(c - 3 * sigma)); i <= Math.min(N - 1, Math.ceil(c + 3 * sigma)); i++) {
      const g = Math.exp(-((i + 0.5 - c) ** 2) / (2 * sigma * sigma));
      cells.push([i, g]); gsum += g;
    }
    const vol = tons / CFG.tonsPerUnit;
    let taken = 0;
    for (const [i, g] of cells) {
      const want = vol * (g / gsum) / DX;
      const room = Math.max(0, this.z[i] - (this.z0[i] - CFG.maxCut));
      const cut = Math.min(want, room);
      this.z[i] -= cut;
      taken += cut * DX;
    }
    return taken * CFG.tonsPerUnit;
  }

  // Bed lowering below the first-year bed at x, averaged over a few cells.
  incision(x, half = 3) {
    const c = Math.min(N - 1, Math.max(0, Math.floor(x * N)));
    let s = 0, k = 0;
    for (let i = Math.max(0, c - half); i <= Math.min(N - 1, c + half); i++) { s += this.z0[i] - this.z[i]; k++; }
    return s / k;
  }

  // Bed smoothed over a wide window: the river's water level follows it.
  smooth(half = 12) {
    const out = new Float64Array(N);
    for (let c = 0; c < N; c++) {
      let s = 0, k = 0;
      for (let i = Math.max(0, c - half); i <= Math.min(N - 1, c + half); i++) { s += this.z[i] - this.z0[i]; k++; }
      out[c] = this.z0[c] + s / k;
    }
    return out;
  }
}

export const tons = units => units * CFG.tonsPerUnit;
