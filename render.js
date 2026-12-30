// render.js [song] - sings a song to out/<song>.wav, checks each note, and draws a spectrogram.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), V = require('./voice.js'), T = require('./test.js');
const SR = 44100, dir = path.join(__dirname, 'out'), song = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
if (!song) { const { execFile } = require('child_process'); for (const s in V.SONGS) execFile(process.execPath, [__filename, s], (e, out, err) => { console.log(out + err); if (e) process.exitCode = 1; }); return; }

const S = V.SONGS[song], P = new V.Player(SR, () => {}); P.message({ type: 'song', song });
const beats = Math.max(...S.parts.map(p => p[1].reduce((s, n) => s + n[1], 0))), n = Math.round(SR * (beats * 60 / S.bpm + 1.2));
const L = new Float32Array(n), R = new Float32Array(n), t0 = Date.now();
for (let i = 0; i + 512 <= n; i += 512) P.process(L.subarray(i, i + 512), R.subarray(i, i + 512), 512);
const took = (Date.now() - t0) / 1000; let peak = 0, sum = 0; for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] ** 2; }

const w = Buffer.alloc(44 + n * 4); w.write('RIFF', 0); w.writeUInt32LE(36 + n * 4, 4); w.write('WAVEfmt ', 8); w.writeUInt32LE(16, 16); w.writeUInt16LE(1, 20); w.writeUInt16LE(2, 22);
w.writeUInt32LE(SR, 24); w.writeUInt32LE(SR * 4, 28); w.writeUInt16LE(4, 32); w.writeUInt16LE(16, 34); w.write('data', 36); w.writeUInt32LE(n * 4, 40);
const g = .89 / peak; for (let i = 0; i < n; i++) { w.writeInt16LE(Math.round(L[i] * g * 32767), 44 + i * 4); w.writeInt16LE(Math.round(R[i] * g * 32767), 46 + i * 4); }
fs.writeFileSync(path.join(dir, song + '.wav'), w);
console.log(`${S.title}: ${(n / SR).toFixed(1)} s, rendered in ${took.toFixed(1)} s, peak ${peak.toFixed(2)}, rms ${Math.sqrt(sum / n).toFixed(3)}`);

// Each part on its own, so notes can be measured: median pitch over the steady vowel with vibrato off.
for (const [type, notes, o] of S.parts) {
  const v = new V.Voice(SR, type); v.vibrato = 0; v.play(V.compile(notes, S.bpm, o.transpose || 0)); const x = new Float32Array(n); v.render(x, n);
  let t = .45, worst = 0, where = '', all = []; const off = [];
  for (const [m, b, text] of notes) {
    const d = b * 60 / S.bpm; if (m) {
      const hz = V.midiHz(m + (o.transpose || 0)), c = [];
      for (let q = t + d * .3; q < t + d * .68; q += .011) { const p = T.pitch(x.subarray(q * SR | 0, (q * SR | 0) + 2600), SR, hz * .55, hz * 1.9); if (p.clear > .6) c.push(T.cents(p.hz, hz)); }
      c.sort((a, b) => a - b); const mid = c.length ? c[c.length >> 1] : 9999; all.push(Math.abs(mid)); if (Math.abs(mid) > Math.abs(worst)) { worst = mid; where = text; } if (Math.abs(mid) > 25) off.push(`"${text}" ${mid.toFixed(0)}`);
    } t += d;
  }
  all.sort((a, b) => a - b); console.log(`  ${type}: ${all.length} notes, median error ${all[all.length >> 1].toFixed(1)} cents, worst ${worst.toFixed(1)} on "${where}" ${off.length ? 'OFF: ' + off.join(', ') : ''}`);
  if (off.length) process.exitCode = 1;
}

// Spectrogram: 0-6 kHz, 60 dB, first 10 s.
const NF = 1024, H = 280, secs = Math.min(10, n / SR), W = 1500, px = Buffer.alloc((W + 1) * H), cols = [];
const hann = Float64Array.from({ length: NF }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / NF));
for (let c = 0; c < W; c++) {
  const s = Math.floor(c / W * secs * SR), re = new Float64Array(NF), im = new Float64Array(NF);
  for (let i = 0, j = 0; i < NF; i++) { re[j] = ((L[s + i] || 0) - .9 * (L[s + i - 1] || 0)) * hann[i]; let b = NF >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; }
  for (let len = 2; len <= NF; len <<= 1) for (let k = 0; k < len / 2; k++) { const a = -2 * Math.PI * k / len, cr = Math.cos(a), ci = Math.sin(a); for (let i = k; i < NF; i += len) { const j = i + len / 2, xr = re[j] * cr - im[j] * ci, xi = re[j] * ci + im[j] * cr; re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi; } }
  cols.push(Array.from({ length: H }, (_, y) => { const b = (H - 1 - y) / H * 6000 / SR * NF, k = b | 0, u = b - k; return 20 * Math.log10(1e-9 + Math.hypot(re[k], im[k]) * (1 - u) + Math.hypot(re[k + 1], im[k + 1]) * u); }));
}
const top = Math.max(...cols.map(c => Math.max(...c)));
for (let y = 0; y < H; y++) for (let c = 0; c < W; c++) px[y * (W + 1) + 1 + c] = 255 - Math.max(0, Math.min(255, (cols[c][y] - top + 60) / 60 * 255));
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
const chunk = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length, 0); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(H, 4); ih[8] = 8;
fs.writeFileSync(path.join(dir, song + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(px)), chunk('IEND', Buffer.alloc(0))]));
