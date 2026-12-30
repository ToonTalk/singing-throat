// Films one shot at a time from the real app: node film.js <shot> [every nth frame]. Frames and sound land in out/.
const { launch, serve } = require('./chrome.js'), fs = require('fs'), path = require('path'), { ORDER } = require('./shots.js');
const key = process.argv[2], nth = +process.argv[3] || 1, k = ORDER.indexOf(key), out = path.join(__dirname, 'out'), dir = path.join(out, key); if (k < 0) throw Error('shots: ' + ORDER.join(' '));
(async () => {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const began = Date.now(), port = 8160 + k;
  const s = await serve([['/film/', __dirname], ['/', path.join(__dirname, '..')]], port, (u, b) => fs.writeFileSync(path.join(out, path.basename(u)), b)), c = await launch(9360 + k, key, 1920, 1080, ['--disable-gpu']);
  try {
    await c.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await c.send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'inject.js'), 'utf8') });
    await c.go(`http://127.0.0.1:${port}/film/stage.html`); await c.js(`prepare('${key}')`);
    for (let n = 0; n < 40 * 30; n++) {
      const r = await c.js('step()');
      for (const [type, x, y, down] of r.send) await c.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !down ? 'none' : 'left', buttons: down ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
      for (const t of r.keys) await c.send('Input.insertText', { text: t });
      if (n % nth === 0) fs.writeFileSync(path.join(dir, String(n).padStart(5, '0') + '.jpg'), Buffer.from((await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, optimizeForSpeed: true })).data, 'base64'));
      if (r.done) break;
    }
    const n = await c.js(`saveSound('${key}')`); fs.writeFileSync(path.join(out, key + '.json'), JSON.stringify({ frames: n }));
    console.log(`${key}: ${n} frames, ${(n / 30).toFixed(1)} s, filmed in ${((Date.now() - began) / 1000).toFixed(0)} s` + (c.errors.length ? '\nERRORS ' + c.errors.join('\n') : ''));
  } finally { await c.close(); s.close(); }
})().catch(e => { console.log(key + ' FAILED: ' + e.message); process.exitCode = 1; });
