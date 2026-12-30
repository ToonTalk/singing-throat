// design.js - works out the tract shapes and writes them into voice.js.
//
// Each vowel starts from a rough throat-and-tongue outline and is then reshaped until the
// tube's own first three resonances land on the average male values that Peterson & Barney
// measured in 1952. The changes allowed are smooth (cosines along the tube), and are kept
// small, so the result stays an anatomically plausible shape.
const fs = require('fs'), path = require('path');
const V = require('./voice.js'), FS = 88200, M = V.M;

const i_ = [.33,.30,.36,.34,.68,.50,2.43,3.15,2.66,2.49,3.39,3.80,3.78,4.35,4.50,4.43,4.68,4.52,4.15,4.09,3.51,2.95,2.03,1.66,1.38,1.05,.60,.35,.32,.22,.20,.22,.25,.24,.38,.28,.36,.65,1.58,2.05,2.01,1.58];
const a_ = [.45,.30,.30,.30,.32,.34,.40,1.05,1.12,.85,.63,.45,.40,.40,.40,.40,.40,.40,.45,.66,1.20,1.05,1.62,2.09,2.56,2.78,2.86,3.02,3.75,4.60,5.09,6.02,6.55,6.29,6.27,5.94,5.28,4.70,3.87,4.13,4.25,4.27,4.69,5.03];
const u_ = [.40,.38,.34,.43,.55,1.72,2.91,2.88,2.37,2.10,3.63,5.86,5.63,5.43,4.80,4.56,4.29,3.63,3.37,3.16,3.31,3.22,2.33,2.07,2.07,1.52,.74,.40,.30,.30,.30,.37,.60,.76,.86,1.82,2.35,2.55,3.73,5.47,4.46,2.39,1.10,.77,.41,.60];
const fit = s => Array.from({ length: M }, (_, k) => { const x = k / (M - 1) * (s.length - 1), j = Math.min(s.length - 2, x | 0); return s[j] + (s[j + 1] - s[j]) * (x - j); });
const smooth = s => s.map((v, k) => k < 6 ? v : (s[Math.max(6, k - 1)] + 2 * v + s[Math.min(M - 1, k + 1)]) / 4);
const I = smooth(fit(i_)), Aa = smooth(fit(a_)), U = smooth(fit(u_));
const flat = Array.from({ length: M }, (_, k) => k < 6 ? .45 : 2.6);
const mix = (...p) => Array.from({ length: M }, (_, k) => Math.exp(p.reduce((s, [w, x]) => s + w * Math.log(x[k]), 0)));

const GOALS = {
  i: [[270, 2290, 3010], I],                 I: [[390, 1990, 2550], mix([.6, I], [.4, flat])],
  e: [[450, 2060, 2600], mix([.55, I], [.45, flat])], E: [[530, 1840, 2480], mix([.35, I], [.65, flat])],
  A: [[660, 1720, 2410], mix([.25, I], [.25, Aa], [.5, flat])], a: [[730, 1090, 2440], Aa],
  V: [[640, 1190, 2390], mix([.6, Aa], [.4, flat])], '@': [[500, 1400, 2420], mix([.2, Aa], [.8, flat])],
  O: [[570, 840, 2410], mix([.7, Aa], [.3, U])], o: [[450, 800, 2350], mix([.45, Aa], [.55, U])],
  U: [[440, 1020, 2240], mix([.5, U], [.25, Aa], [.25, flat])], u: [[300, 870, 2240], U],
  // Not a vowel: jaw dropped and lips spread, the shape high notes open toward.
  H: [[960, 1450, 2700], Aa.map((v, k) => k > 34 ? 8.5 : v)],
  r: [[420, 1250, 1700], mix([.35, U], [.65, flat]).map((v, k) => k > 27 && k < 33 ? v * .35 : k > 40 ? v * .5 : v)],
};
const K = 10, weight = [1, 1, .5];
const bend = (s, c) => s.map((v, k) => { let e = 0; for (let q = 0; q < K; q++) e += c[q] * Math.cos(q * Math.PI * (k + .5) / M); return Math.min(9, Math.max(.12, v * Math.exp(e))); });
const miss = (s, g) => { const f = V.formants(s, FS, 3); return g.map((x, k) => weight[k] * Math.log((f[k] || 9000) / x)); };

function solve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) { const m = A[r][c] / A[c][c]; for (let k = c; k < n; k++) A[r][k] -= m * A[c][k]; b[r] -= m * b[c]; }
  }
  for (let c = n - 1; c >= 0; c--) { for (let k = c + 1; k < n; k++) b[c] -= A[c][k] * b[k]; b[c] /= A[c][c]; }
  return b;
}

const out = {};
for (const [name, [goal, start]] of Object.entries(GOALS)) {
  let c = new Array(K).fill(0), best = Infinity, keep = c;
  for (let it = 0; it < 80; it++) {
    const s = bend(start, c), e = miss(s, goal), cost = e.reduce((t, x) => t + x * x, 0);
    if (cost < best) { best = cost; keep = c.slice(); }
    if (cost < 1e-7) break;
    const J = e.map(() => new Array(K));
    for (let q = 0; q < K; q++) { const d = c.slice(); d[q] += .02; miss(bend(start, d), goal).forEach((x, k) => J[k][q] = (x - e[k]) / .02); }
    // Damped least squares, stiffer for the faster wiggles.
    const N = Array.from({ length: K }, (_, p) => Array.from({ length: K }, (_, q) => J.reduce((t, r) => t + r[p] * r[q], 0) + (p === q ? .004 * (1 + p * .3) : 0)));
    const g = Array.from({ length: K }, (_, p) => -J.reduce((t, r, k) => t + r[p] * e[k], 0));
    solve(N, g).forEach((x, q) => c[q] += Math.max(-.25, Math.min(.25, x)));
  }
  const s = bend(start, keep).map(v => +v.toFixed(3)), f = V.formants(s, FS, 5);
  out[name] = s;
  console.log(name.padEnd(2), 'goal', goal.join(' ').padEnd(16), 'got', f.map(x => x.toFixed(0)).join(' ').padEnd(28), 'area', Math.min(...s).toFixed(2), '-', Math.max(...s).toFixed(2));
}
const file = path.join(__dirname, 'voice.js'), src = fs.readFileSync(file, 'utf8');
fs.writeFileSync(file, src.replace(/\/\*SHAPES\*\/[\s\S]*?\/\*END\*\//, '/*SHAPES*/{\n' + Object.entries(out).map(([k, s]) => `  '${k}': [${s.join(',')}]`).join(',\n') + '\n}/*END*/'));
