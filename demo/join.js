// Joins the filmed shots into singing-throat-demo.mp4: node join.js [sound]. With "sound" it only mixes the sound.
const { launch, serve } = require('./chrome.js'), fs = require('fs'), path = require('path'), { ORDER } = require('./shots.js'), mp4 = require('./mp4.js'), out = path.join(__dirname, 'out');
(async () => {
  const s = await serve([['/film/', __dirname]], 8170, (u, b) => fs.writeFileSync(path.join(out, path.basename(u)), b)), c = await launch(9370, 'join');
  try {
    const counts = Object.fromEntries(ORDER.map(k => [k, JSON.parse(fs.readFileSync(path.join(out, k + '.json'))).frames])), files = ORDER.flatMap(k => fs.readdirSync(path.join(out, k)).sort().map(f => `out/${k}/${f}`)), want = Object.values(counts).reduce((a, b) => a + b, 0);
    await c.go('http://127.0.0.1:8170/film/join.html'); let t = Date.now(); const a = await c.js(`sound(${JSON.stringify(counts)})`); console.log(`sound ${a.total.toFixed(1)} s, peak before levelling ${a.peak.toFixed(2)}, ${a.chunks} pieces, ${((Date.now() - t) / 1000).toFixed(0)} s to make`); fs.writeFileSync(path.join(out, 'sound.json'), JSON.stringify(a));
    if (process.argv[2] === 'sound') return; if (files.length !== want) throw Error(`${files.length} pictures for ${want} frames: film every frame first`);
    t = Date.now(); const v = await c.js(`picture(${JSON.stringify(files)})`); console.log(`picture ${v.frames} frames, in order ${v.ordered}, colour ${JSON.stringify(v.info.color)}, ${((Date.now() - t) / 1000).toFixed(0)} s to make`);
    const cut = n => { const b = fs.readFileSync(path.join(out, n + '.bin')); let at = 0; return JSON.parse(fs.readFileSync(path.join(out, n + '.list.json'))).map(x => ({ key: x.key, data: b.subarray(at, at += x.n) })); };
    const NUM = { bt709: 1, smpte170m: 6, bt470bg: 5, 'iec61966-2-1': 13, rgb: 0 }, q = v.info.color || {}, colr = { primaries: NUM[q.primaries] ?? 1, transfer: NUM[q.transfer] ?? 1, matrix: NUM[q.matrix] ?? 1, full: q.fullRange };
    const file = path.join(__dirname, 'singing-throat-demo.mp4'), data = mp4({ w: 1920, h: 1080, fps: 30, avcC: Buffer.from(v.info.description), colr, samples: cut('video') }, { rate: 48000, asc: Buffer.from(a.info.description), prime: +process.env.PRIME || 0, samples: cut('audio').map(x => x.data) });
    fs.writeFileSync(file, data); console.log(`${path.basename(file)}: ${(data.length / 1e6).toFixed(1)} MB` + (c.errors.length ? '\nERRORS ' + c.errors.join('\n') : ''));
  } finally { await c.close(); s.close(); }
})().catch(e => { console.log('FAILED: ' + e.stack); process.exitCode = 1; });
