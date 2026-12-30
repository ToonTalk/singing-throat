// test.js - checks the model against things that are known independently.
const V = require('./voice.js'), SR = 44100, FSI = 88200;
let bad = 0; const ok = (c, s) => { console.log((c ? 'pass  ' : 'FAIL  ') + s); if (!c) bad++; };

// Pitch by normalised autocorrelation, independent of the model's own cycle timer.
function pitch(x, sr, lo, hi) {
  const n = x.length, a = Math.floor(sr / hi), b = Math.ceil(sr / lo), r = [];
  for (let L = a - 1; L <= b + 1; L++) { let s = 0, p = 0, q = 0; for (let i = 0; i < n - b - 2; i++) { s += x[i] * x[i + L]; p += x[i] ** 2; q += x[i + L] ** 2; } r.push(s / Math.sqrt(p * q + 1e-30)); }
  let best = Math.max(...r), k = 1; while (k < r.length - 1 && !(r[k] > r[k - 1] && r[k] >= r[k + 1] && r[k] > best * .93)) k++;
  if (k >= r.length - 1) return { hz: 0, clear: 0 };
  const d = .5 * (r[k - 1] - r[k + 1]) / (r[k - 1] - 2 * r[k] + r[k + 1]);
  return { hz: sr / (a - 1 + k + d), clear: r[k] };
}
const cents = (a, b) => 1200 * Math.log2(a / b);
function sing(type, midi, vowel, secs = 1.2, set = {}) {
  const v = new V.Voice(SR, type); v.vibrato = 0; Object.assign(v, set); v.apply({ vowel, hz: V.midiHz(midi), on: true });
  const x = new Float32Array(Math.round(SR * secs)); v.render(x, x.length); return { x, v };
}
module.exports = { pitch, cents, sing };
if (require.main !== module) return;

// With no argument, run every part at once in its own process. "node test.js bass" runs one part.
const PARTS = ['tube', ...Object.keys(V.VOICES), 'cost'], part = process.argv[2];
if (!part) {
  const { execFile } = require('child_process'); let left = PARTS.length, failed = 0; const said = {};
  for (const p of PARTS) execFile(process.execPath, [__filename, p], (e, out) => {
    said[p] = out; if (e) failed++;
    if (!--left) { console.log(PARTS.map(q => said[q]).join('')); console.log(failed ? `${failed} parts FAILED` : 'every part passed'); process.exitCode = failed ? 1 : 0; }
  });
  return;
}

if (part === 'tube') {
console.log('\n1. A plain pipe, closed at one end, against the quarter-wave formula');
{
  const A = 3, n = 44, L = n * V.C / FSI, end = 8 / (3 * Math.PI) * Math.sqrt(A / Math.PI);
  const f = V.formants(new Array(n).fill(A), FSI, 3);
  f.forEach((x, k) => { const t = (2 * k + 1) * V.C / (4 * (L + end)); ok(Math.abs(x / t - 1) < .02, `resonance ${k + 1}: ${x.toFixed(0)} Hz, theory ${t.toFixed(0)} Hz`); });
}
console.log('\n2. The running tube against its own exact response (vowel and nasal)');
for (const [vowel, velum] of [['a', 0], ['i', 0], ['a', .6]]) {
  const v = new V.Voice(SR, 'tenor'); v.ring = 0; v.nasal = velum; v.apply({ vowel }); v.pitch = v.pitch2 = 6; v.hz = 64;
  v.articulate(9); v.articulate(9); v.articulate(9);
  const N = v.n, y = []; // drive the same difference equations with an impulse of flow
  let lx = 0, ly = 0, nx = 0, ny = 0;
  for (let t = 0; t < 16384; t++) {
    const U = t === 0 ? 1 : 0, Z = V.RHO * V.C / v.A[0]; let h = v.fw[0]; v.fw[0] = v.mu[0] * (v.bw[0] + Z * U); let pv = 0;
    for (let i = 0; i < N - 1; i++) { let num = v.A[i] * h + v.A[i + 1] * v.bw[i + 1], den = v.A[i] + v.A[i + 1]; if (i === v.j - 1) { num += v.nA[0] * v.nb[0]; den += v.nA[0]; }
      const p = 2 * num / den; if (i === v.j - 1) pv = p; const q = v.fw[i + 1]; v.fw[i + 1] = v.mu[i + 1] * (p - v.bw[i + 1]); v.bw[i] = v.mu[i] * (p - h); h = q; }
    const b = v.lf.b0 * h + v.lf.b1 * lx - v.lf.a1 * ly; lx = h; ly = b; v.bw[N - 1] = v.mu[N - 1] * b; let u = v.A[N - 1] / (V.RHO * V.C) * (h - b);
    let g = v.nf[0]; v.nf[0] = v.nmu[0] * (pv - v.nb[0]);
    for (let i = 0; i < v.nn - 1; i++) { const p = 2 * (v.nA[i] * g + v.nA[i + 1] * v.nb[i + 1]) / (v.nA[i] + v.nA[i + 1]), q = v.nf[i + 1]; v.nf[i + 1] = v.nmu[i + 1] * (p - v.nb[i + 1]); v.nb[i] = v.nmu[i] * (p - g); g = q; }
    const c = v.nfil.b0 * g + v.nfil.b1 * nx - v.nfil.a1 * ny; nx = g; ny = c; v.nb[v.nn - 1] = v.nmu[v.nn - 1] * c; u += v.nA[v.nn - 1] / (V.RHO * V.C) * (g - c);
    y.push(u);
  }
  const fr = []; for (let f = 150; f < 5000; f += 50) fr.push(f);
  const mag = fr.map(f => { let a = 0, b = 0; for (let t = 0; t < y.length; t++) { a += y[t] * Math.cos(2 * Math.PI * f * t / FSI); b += y[t] * Math.sin(2 * Math.PI * f * t / FSI); } return Math.hypot(a, b); });
  const H = V.response(v.A, v.nA, velum ? v.velum : 0, FSI, fr);
  const err = Math.max(...fr.map((_, k) => Math.abs(20 * Math.log10(mag[k] / H[k]))));
  ok(err < (velum ? 3 : .5), `${vowel}${velum ? ' with open nose' : ''}: worst difference ${err.toFixed(2)} dB from 150 to 5000 Hz`);
}
}
if (V.VOICES[part]) {
  const type = part;
  console.log(`\n3. ${type} folds: pitch and level over the range`);
  const s = V.VOICES[type];
  for (const vowel of ['a', 'i', 'u']) {
    let worst = 0, at = 0, lo = 999, hi = 0, clear = 1, line = [];
    for (let m = s.low; m <= s.high; m += 2) {
      const { x } = sing(type, m, vowel), t = V.midiHz(m), seg = x.subarray(Math.round(.75 * SR), Math.round(.75 * SR) + 6000), p = pitch(seg, SR, t * .4, t * 2.6);
      const db = 20 * Math.log10(Math.sqrt(seg.reduce((q, y) => q + y * y, 0) / seg.length) * .1 / 2e-5), c = p.hz ? cents(p.hz, t) : 9999;
      if (Math.abs(c) > Math.abs(worst)) { worst = c; at = m; } lo = Math.min(lo, db); hi = Math.max(hi, db); clear = Math.min(clear, p.clear);
      if (Math.abs(c) > 15) line.push(`${m}:${c.toFixed(0)}`);
    }
    ok(Math.abs(worst) < 15, `${type} ${vowel}: worst ${worst.toFixed(1)} cents at midi ${at}, ${lo.toFixed(0)}-${hi.toFixed(0)} dB, regularity ${clear.toFixed(3)} ${line.join(' ')}`);
  }
}
if (part === 'cost') { console.log('\n4. Cost'); const t = process.hrtime.bigint(); sing('tenor', 57, 'a', 5); const s = Number(process.hrtime.bigint() - t) / 1e9; ok(s < 1.2, `5 s of one voice took ${s.toFixed(2)} s`); }
process.exitCode = bad ? 1 : 0;
