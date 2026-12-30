// clarity.js <folder> - sings 60 everyday words in three voices to WAV files, for listen.ps1 to score.
// None of these words were used while tuning the consonants. They split into two lists of 30; the
// recogniser picks from the list a word belongs to, so guessing would score about 3%.
const fs = require('fs'), path = require('path'), V = require('./voice.js'), W = require('./words.js');
const LISTS = {
  one: 'bread cloud drum island candle whisper feather village engine circle pocket ribbon thunder market silent button shadow welcome travel cousin farmer number yellow purple orange kitten rabbit monkey spider dragon',
  two: 'school teacher paper pencil butter coffee sugar honey apple cherry jump climb swim laugh cry sleep wake build break mend soft loud quick slow warm cold early later under over',
};
const VOICES = [['tenor', 50, 120], ['bass', 45, 140], ['alto', 57, 130]];     // voice, note, beats a minute
const dir = process.argv[2]; if (!dir) { console.log('usage: node clarity.js <folder>'); process.exit(1); }
W.load(fs.readFileSync(path.join(__dirname, 'words.txt'), 'utf8')); fs.mkdirSync(dir, { recursive: true });
const FIR = Float64Array.from({ length: 63 }, (_, i) => { const x = i - 31; return (x ? Math.sin(Math.PI * x / 3.1) / (Math.PI * x) : 1 / 3.1) * (.54 + .46 * Math.cos(Math.PI * x / 32)); });
const list = [];
for (const [g, words] of Object.entries(LISTS)) for (const word of words.split(' ')) for (const [type, midi, bpm] of VOICES) {
  const syl = W.parse(word).syllables, last = syl.length - 1, v = new V.Voice(48000, type); Object.assign(v, { vibrato: .15, effort: .9, breath: .04, zip: .03, ring: .7 });
  v.play(V.compile(syl.map((s, i) => ({ ...s, midi: midi - (i && i === last ? 2 : 0), beats: i === last ? 1 : .7 })), bpm));
  const n = Math.round(48000 * (.75 + .45 * syl.length)), x = new Float32Array(n), y = []; v.render(x, n);
  for (let i = 0; i < n; i += 3) { let q = 0; for (let k = 0; k < 63; k++) q += (x[i + k - 31] || 0) * FIR[k]; y.push(q); }
  let hiss = 0, seed = 1; const pk = y.reduce((m, q) => Math.max(m, Math.abs(q)), 0), b = Buffer.alloc(44 + y.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + y.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(y.length * 2, 40);
  // A trace of room noise: the recogniser copes badly with perfect silence.
  y.forEach((q, i) => { seed = seed * 48271 % 2147483647; hiss += .3 * (seed / 1073741823.5 - 1 - hiss); b.writeInt16LE(Math.round(q / pk * 16000 + hiss * 60), 44 + i * 2); });
  const f = `${word}_${type}.wav`; fs.writeFileSync(path.join(dir, f), b); list.push(`${g}|${word}|${f}`);
}
fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
