// tone.js - level of frequency bands relative to 0-1 kHz, breathiness, and how loud "m" is against "a".
const V = require('./voice.js'), T = require('./test.js'), SR = 44100, N = 8192;
const spec = x => { const o = new Float64Array(N / 2); for (let k = 1; k < N / 2; k += 1) { const w = 2 * Math.PI * k / N, c = 2 * Math.cos(w); let a = 0, b = 0; for (let i = 0; i < N; i++) { const h = .5 - .5 * Math.cos(2 * Math.PI * i / N), t = x[i] * h + c * a - b; b = a; a = t; } o[k] = a * a + b * b - c * a * b; } return o; };
const band = (s, lo, hi) => { let e = 0; for (let k = Math.round(lo * N / SR); k < hi * N / SR; k++) e += s[k]; return e; };
const [type, midi, ...kv] = process.argv.slice(2), set = Object.fromEntries(kv.map(s => { const [k, v] = s.split('='); return [k, +v]; })); console.log(kv.join(' '));
for (const vowel of ['a', 'i', 'u']) for (const effort of set.quick ? [.5] : [.2, .5, .9]) {
  const { x } = T.sing(type, +midi, vowel, 1.2, { effort, ...set }), y = x.subarray(36000, 36000 + N), s = spec(y), lo = band(s, 50, 1000), hz = V.midiHz(+midi), p = T.pitch(y.subarray(0, 6000), SR, hz * .6, hz * 1.8);
  console.log(type, vowel, 'effort', effort, 'dB re 0-1k:', [[1000, 2200], [2200, 3600], [3600, 5000], [5000, 8000], [8000, 14000]].map(b => `${b.join('-')}: ${(10 * Math.log10(band(s, ...b) / lo)).toFixed(0)}`).join('  '), ' harmonics/noise', (10 * Math.log10(p.clear / (1 - p.clear))).toFixed(0), 'dB');
}
const v = new V.Voice(SR, type), x = new Float32Array(SR * 1.6 | 0), h = V.midiHz(+midi); v.play([{ t: 0, hz: h, vowel: 'a', on: true }, { t: .7, cons: 'm' }, { t: 1.2, cons: null }]); v.render(x, x.length);
const rms = (a, b) => 10 * Math.log10(x.subarray(a * SR | 0, b * SR | 0).reduce((q, y) => q + y * y, 0) / ((b - a) * SR)); console.log(type, `held m is ${(rms(.9, 1.15) - rms(.4, .65)).toFixed(1)} dB against a`);
