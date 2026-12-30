// rough.js voice [key=value] - energy halfway between harmonics (period doubling), in dB below the harmonics
const V = require('./voice.js'), T = require('./test.js'), SR = 44100; const [, , type, ...kv] = process.argv;
const set = Object.fromEntries(kv.map(s => { const [k, v] = s.split('='); return [k, +v]; })), s = V.VOICES[type], rows = [];
const amp = (x, f) => { let a = 0, b = 0; const n = x.length; for (let i = 0; i < n; i++) { const h = .5 - .5 * Math.cos(2 * Math.PI * i / n), w = 2 * Math.PI * f * i / SR; a += x[i] * h * Math.cos(w); b += x[i] * h * Math.sin(w); } return a * a + b * b; };
for (const vowel of ['a', 'i', 'u']) for (const effort of [.5, .9]) { const line = []; let worst = -99;
  for (let m = s.low; m <= s.high; m += 3) { const { x } = T.sing(type, m, vowel, 1.3, { effort, ...set }), y = x.subarray(35000, 35000 + 16384), f = V.midiHz(m); let H = 0, S = 0; for (let k = 1; k <= 6; k++) { H += amp(y, k * f); S += amp(y, (k - .5) * f); } const d = 10 * Math.log10(S / H); worst = Math.max(worst, d); if (d > -30) line.push(`${m}:${d.toFixed(0)}`); }
  rows.push(`${type} ${kv.join(' ')} ${vowel} effort ${effort}: worst ${worst.toFixed(0)} dB  ${line.join(' ')}`); }
console.log(rows.join('\n'));
