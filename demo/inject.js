// Runs first inside the app's frame: swaps the clock and the sound card for ones the film steps by
// hand, so a frame can take as long as it likes to draw and picture and sound still agree.
if (window !== top && /^app/.test(name)) {
  const RATE = 48000, film = window.film = { t: 0, raf: [], timers: [], slides: [], sound: [], player: null }; let id = 1;
  performance.now = () => film.t * 1000;
  window.requestAnimationFrame = f => (film.raf.push(f), id++);
  window.setTimeout = (f, ms = 0) => (film.timers.push({ id, f, at: film.t + ms / 1000 }), id++);
  window.clearTimeout = i => { film.timers = film.timers.filter(x => x.id !== i); };
  Object.defineProperty(window, 'devicePixelRatio', { get: () => 2 });
  Element.prototype.scrollIntoView = () => {};
  const jump = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (o) { film.slides = film.slides.filter(s => s.el !== this); if (o.behavior === 'smooth') film.slides.push({ el: this, from: this.scrollLeft, to: o.left, at: film.t }); else jump.call(this, o); };
  const node = () => ({ gain: { value: 1 }, threshold: {}, ratio: {}, connect() {} });
  // The analyser, for the live spectrum: a 4096-point transform of the latest sound.
  const N = 4096, last = new Float32Array(N), old = new Float32Array(N / 2);
  const spectrum = out => {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0, j = 0; i < N; i++) { const w = i / N * 2 * Math.PI; re[j] = last[i] * (.42 - .5 * Math.cos(w) + .08 * Math.cos(2 * w)); let b = N >> 1; while (j & b) { j ^= b; b >>= 1; } j |= b; }
    for (let s = 2; s <= N; s <<= 1) for (let k = 0; k < s / 2; k++) { const c = Math.cos(2 * Math.PI * k / s), d = -Math.sin(2 * Math.PI * k / s); for (let i = k; i < N; i += s) { const j = i + s / 2, x = re[j] * c - im[j] * d, y = re[j] * d + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y; } }
    for (let i = 0; i < N / 2; i++) { old[i] = .6 * old[i] + .4 * Math.hypot(re[i], im[i]) / N; out[i] = 20 * Math.log10(old[i] + 1e-12); }
  };
  window.AudioContext = class { constructor() { this.sampleRate = RATE; this.state = 'running'; this.audioWorklet = { addModule: async () => {} }; } resume() {} createGain() { return node(); } createDynamicsCompressor() { return node(); } createConvolver() { return node(); } createAnalyser() { return { ...node(), getFloatFrequencyData: spectrum }; } createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } };
  window.AudioWorkletNode = class { constructor() { this.port = { onmessage: null, postMessage: m => film.player.message(structuredClone(m)) }; film.player = new VoiceModel.Player(RATE, m => this.port.onmessage?.({ data: m })); } connect() {} };
  film.step = fps => {
    const n = RATE / fps, L = new Float32Array(n), R = new Float32Array(n);
    if (film.player) for (let i = 0; i < n; i += 128) { const e = Math.min(n, i + 128); film.player.process(L.subarray(i, e), R.subarray(i, e), e - i); }
    film.sound.push(L); last.copyWithin(0, n); last.set(L, N - n); film.t += 1 / fps;
    for (const x of film.timers.filter(x => x.at <= film.t)) { film.timers = film.timers.filter(y => y !== x); x.f(); }
    for (const s of film.slides) { const u = Math.min(1, (film.t - s.at) / .45), e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2; s.el.scrollLeft = s.from + (s.to - s.from) * e; s.done = u === 1; } film.slides = film.slides.filter(s => !s.done);
    for (const f of film.raf.splice(0)) f(film.t * 1000);
  };
}
