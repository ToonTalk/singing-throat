// Small driver for a headless Chrome of our own, over its debugging port.
const { spawn } = require('child_process'), path = require('path'), http = require('http'), fs = require('fs');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', txt: 'text/plain; charset=utf-8', jpg: 'image/jpeg', json: 'application/json' };
exports.serve = (roots, port, post) => new Promise(ok => { const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST') { const b = []; q.on('data', x => b.push(x)); q.on('end', () => { post(u, Buffer.concat(b)); r.end('ok'); }); return; }
  for (const [pre, dir] of roots) if (u.startsWith(pre)) { const f = path.join(dir, u.slice(pre.length) || 'index.html'); if (f.startsWith(path.normalize(dir)) && fs.existsSync(f) && fs.statSync(f).isFile()) { r.setHeader('content-type', TYPES[f.split('.').pop()] || 'application/octet-stream'); r.setHeader('cache-control', 'no-store'); return r.end(fs.readFileSync(f)); } }
  r.statusCode = 404; r.end(); }).listen(port, '127.0.0.1', () => ok(s)); });
exports.launch = async (port, name, w = 1920, h = 1080, extra = []) => {
  const proc = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(__dirname, 'out', 'chrome-' + name), '--no-first-run', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--mute-audio', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${w},${h}`, ...extra, 'about:blank'], { stdio: 'ignore' });
  let t; for (let i = 0; i < 80 && !t; i++) { await new Promise(r => setTimeout(r, 200)); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch (e) {} }
  if (!t) throw Error('Chrome did not start');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(), on = {}; const errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const [r, j] = wait.get(m.id); wait.delete(m.id); m.error ? j(Error(m.error.message)) : r(m.result); } else { if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); (on[m.method] || []).splice(0).forEach(f => f(m.params)); } };
  const send = (method, params = {}) => new Promise((r, j) => { wait.set(++id, [r, j]); ws.send(JSON.stringify({ id, method, params })); });
  const once = m => new Promise(r => (on[m] = on[m] || []).push(r));
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  const js = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  const go = async url => { const l = once('Page.loadEventFired'); await send('Page.navigate', { url }); await l; };
  const close = async () => { try { await send('Browser.close'); } catch (e) {} ws.close(); await new Promise(r => { if (proc.exitCode !== null) return r(); proc.on('exit', r); setTimeout(() => { proc.kill(); r(); }, 3000); }); };
  return { send, once, js, go, close, errors, proc };
};
