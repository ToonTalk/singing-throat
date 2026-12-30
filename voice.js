// voice.js - a physical model of a singing voice.
//
// The same file is loaded three ways: as a page script (window.VoiceModel), as an
// AudioWorklet module, and from Node with require(). Units are cm, g, s (dyn/cm^2).
//
//   lungs -> two-mass vocal folds -> waveguide throat and mouth -> lips
//                                      \-> waveguide nose -> nostrils
//
// Folds:  Steinecke & Herzel's (1995) simplification of the Ishizaka-Flanagan two-mass
//         model. They self-oscillate: nothing in here is an oscillator or a sample.
// Tract:  Kelly-Lochbaum scattering between short cylindrical sections, run at twice the
//         audio rate so a section is about 4 mm long.
// Lips:   Flanagan's resistance + inertance radiation load.
(function (root) {
'use strict';

const RHO = 0.00114, C = 35000, VISC = 1.86e-4, CMH2O = 980.665;
const LOSS = 0.0026;          // wall loss per section = LOSS / sqrt(area)
const M = 44;                 // points in a stored tract shape
const BLOCK = 32;             // internal samples between articulation updates
const VELUM_AT = 0.41;        // where the nose joins, as a fraction of tract length
const AMIN = 1e-4;

// Areas in cm^2 from glottis to lips, written by design.js.
const SHAPES = /*SHAPES*/{
  'i': [0.319,0.291,0.341,0.328,0.587,0.511,2.006,2.44,2.547,2.465,2.695,3.074,3.318,3.522,3.747,3.872,3.945,4.004,3.926,3.771,3.586,3.244,2.716,2.131,1.705,1.433,1.138,0.797,0.525,0.385,0.311,0.268,0.265,0.286,0.316,0.362,0.391,0.409,0.573,1.049,1.697,2.088,2.027,1.78],
  'I': [0.414,0.389,0.423,0.407,0.569,0.518,2.347,2.605,2.622,2.502,2.552,2.668,2.717,2.778,2.901,3.036,3.196,3.376,3.478,3.494,3.427,3.205,2.825,2.377,2.024,1.78,1.523,1.217,0.943,0.786,0.704,0.665,0.695,0.778,0.886,1.026,1.118,1.15,1.344,1.767,2.095,2.094,1.856,1.619],
  'e': [0.328,0.309,0.33,0.314,0.417,0.371,1.664,1.795,1.806,1.778,1.912,2.149,2.38,2.632,2.911,3.139,3.305,3.406,3.38,3.262,3.093,2.834,2.485,2.109,1.821,1.633,1.438,1.201,0.986,0.873,0.829,0.822,0.885,0.996,1.122,1.271,1.362,1.406,1.672,2.272,2.863,3.104,2.973,2.728],
  'E': [0.387,0.37,0.382,0.364,0.428,0.389,1.866,1.905,1.854,1.775,1.799,1.882,1.967,2.079,2.231,2.393,2.561,2.728,2.842,2.899,2.9,2.807,2.612,2.356,2.134,1.973,1.802,1.596,1.405,1.307,1.282,1.305,1.411,1.579,1.769,1.982,2.122,2.186,2.422,2.877,3.223,3.271,3.087,2.872],
  'A': [0.379,0.33,0.333,0.316,0.351,0.323,1.166,1.305,1.31,1.218,1.164,1.159,1.201,1.301,1.433,1.564,1.686,1.801,1.939,2.163,2.307,2.306,2.278,2.202,2.086,1.968,1.829,1.695,1.617,1.624,1.701,1.843,2.07,2.347,2.644,2.941,3.111,3.154,3.365,3.852,4.259,4.379,4.297,4.153],
  'a': [0.655,0.425,0.405,0.383,0.388,0.396,0.638,1.006,1.126,0.909,0.643,0.457,0.367,0.34,0.334,0.343,0.366,0.417,0.555,0.932,1.381,1.687,2.112,2.545,2.707,2.621,2.455,2.489,2.879,3.498,4.307,5.426,6.564,7.388,7.942,7.969,7.274,6.077,4.928,4.26,3.779,3.385,3.233,3.219],
  'V': [0.723,0.553,0.53,0.506,0.505,0.51,1.368,1.79,1.883,1.598,1.231,0.939,0.77,0.696,0.667,0.676,0.722,0.816,1.019,1.453,1.89,2.143,2.422,2.644,2.674,2.571,2.448,2.473,2.728,3.118,3.605,4.234,4.858,5.335,5.681,5.752,5.413,4.722,3.944,3.345,2.841,2.429,2.197,2.104],
  '@': [0.652,0.593,0.582,0.573,0.579,0.594,2.732,3.064,3.149,2.945,2.603,2.252,1.987,1.829,1.76,1.776,1.876,2.052,2.322,2.708,2.99,3.069,3.079,3.017,2.877,2.716,2.583,2.53,2.572,2.66,2.777,2.934,3.106,3.27,3.42,3.495,3.412,3.139,2.73,2.296,1.884,1.549,1.333,1.231],
  'O': [0.564,0.405,0.378,0.389,0.467,0.65,1.045,1.435,1.496,1.27,0.961,0.654,0.444,0.325,0.258,0.224,0.217,0.238,0.315,0.518,0.78,0.988,1.27,1.587,1.701,1.571,1.399,1.436,1.749,2.332,3.303,4.768,6.755,9,9,9,9,9,8.367,5.228,2.985,1.735,1.198,1.051],
  'o': [0.555,0.437,0.4,0.437,0.583,0.993,1.507,1.791,1.821,1.818,1.796,1.57,1.272,1.031,0.852,0.72,0.622,0.566,0.581,0.696,0.776,0.759,0.778,0.818,0.748,0.581,0.443,0.421,0.504,0.707,1.132,1.898,3.252,5.698,9,9,9,9,9,4.996,2.208,0.996,0.572,0.474],
  'U': [0.579,0.502,0.472,0.524,0.688,1.12,2.353,2.543,2.511,2.572,2.683,2.535,2.23,1.955,1.761,1.633,1.546,1.521,1.618,1.879,2.046,1.992,1.97,1.96,1.717,1.292,0.949,0.83,0.87,1.036,1.385,1.926,2.764,4.146,5.809,7.256,8.417,8.375,6.45,3.89,2.005,1.048,0.667,0.577],
  'u': [0.496,0.464,0.419,0.526,0.882,2.242,3.12,2.787,2.485,2.86,3.733,4.099,3.759,3.26,2.931,2.75,2.636,2.629,2.812,3.152,3.255,2.903,2.58,2.308,1.667,0.911,0.474,0.33,0.303,0.343,0.477,0.695,1.089,1.946,3.215,4.663,6.716,8.31,6.981,3.799,1.554,0.641,0.352,0.308],
  'H': [0.214,0.146,0.151,0.157,0.173,0.186,0.311,0.508,0.604,0.544,0.454,0.398,0.399,0.447,0.492,0.511,0.496,0.471,0.499,0.672,0.842,0.942,1.184,1.549,1.886,2.13,2.297,2.582,3.139,3.779,4.348,4.865,5.041,4.789,4.406,5.756,5.637,5.786,6.29,7.218,8.579,9,9,9],
  'r': [0.496,0.487,0.474,0.519,0.625,0.862,2.958,2.713,2.416,2.284,2.202,1.97,1.656,1.394,1.237,1.181,1.216,1.359,1.652,2.123,2.685,3.173,3.59,3.83,3.54,2.783,2.046,1.62,0.493,0.469,0.495,0.553,0.659,2.417,3.076,3.758,4.554,5.164,5.03,4.144,3.051,1.118,0.903,0.859]
}/*END*/;

// Nose: 11 cm, from the velar port to the nostrils (both sides added together).
const NOSE = [1.0, 1.4, 2.0, 2.9, 3.8, 4.3, 4.4, 4.2, 3.8, 3.4, 3.0, 2.6, 2.1, 1.6, 1.3, 1.4, 1.3];

// size: fold dimensions divided by this (dynamic similarity, so threshold pressure is kept).
const VOICES = {
  bass:    { label: 'Bass',    length: 18.4, size: 0.85, low: 40, high: 64, home: 48 },
  tenor:   { label: 'Tenor',   length: 17.0, size: 1.15, low: 48, high: 72, home: 57 },
  alto:    { label: 'Alto',    length: 15.0, size: 1.70, low: 55, high: 79, home: 64 },
  soprano: { label: 'Soprano', length: 14.1, size: 2.10, low: 60, high: 84, home: 69 },
};
const FOLD_HZ = 118;          // what the folds do at size 1, tension 1; the ear loop trims the rest

// Consonants are gestures laid over the vowel. lip/tip/back = [target area, place 0..1, width].
// open = glottis pulled apart; hiss = how well turbulence couples to the air (teeth help).
const CONS = {
  m: { lip: [0, 0.985, 0.03], velum: 0.9, dur: 0.14 },
  n: { tip: [0, 0.89, 0.045], velum: 0.9, dur: 0.13, body: ['E', 0.7] },
  b: { lip: [0, 0.985, 0.03], dur: 0.065, hiss: 0.15, tone: 1200, q: 0.5 },
  d: { tip: [0, 0.89, 0.045], dur: 0.06, hiss: 0.4, tone: 4500, q: 0.7, body: ['I', 0.9] },
  g: { back: [0, 0.68, 0.07], dur: 0.065, hiss: 1.0, tone: 2000, q: 1, body: ['u', 0.5], follow: 0.06 },
  p: { lip: [0, 0.985, 0.03], open: 1, dur: 0.08, puff: 0.04, hiss: 0.3, tone: 1200, q: 0.5 },
  t: { tip: [0, 0.89, 0.045], open: 1, dur: 0.075, puff: 0.045, hiss: 0.8, tone: 4500, q: 0.7, body: ['E', 0.7] },
  k: { back: [0, 0.68, 0.07], open: 1, dur: 0.08, puff: 0.05, hiss: 1.2, tone: 2000, q: 1, body: ['u', 0.4], follow: 0.06 },
  l: { tip: [0.3, 0.88, 0.04], dur: 0.09, body: ['E', 0.7] },
  r: { shape: 'r', dur: 0.12 },
  j: { shape: 'i', dur: 0.075 },
  w: { shape: 'u', lip: [0.3, 0.985, 0.04], dur: 0.1 },
  v: { lip: [0.10, 0.97, 0.03], hiss: 0.25, dur: 0.075, tone: 6000, q: 0.4 },
  f: { lip: [0.10, 0.97, 0.03], hiss: 0.35, open: 0.8, dur: 0.11, tone: 6000, q: 0.4 },
  D: { tip: [0.12, 0.94, 0.03], hiss: 0.2, dur: 0.055, tone: 6500, q: 0.4, body: ['E', 0.4] },          // "th" in "the"
  z: { tip: [0.09, 0.91, 0.035], hiss: 1.0, open: 0.12, dur: 0.10, tone: 6500, q: 1.2, body: ['E', 0.7] },
  s: { tip: [0.09, 0.91, 0.035], hiss: 1.3, open: 0.8, dur: 0.12, tone: 6500, q: 1.2, body: ['E', 0.7] },
  S: { tip: [0.13, 0.84, 0.05], hiss: 1.2, open: 0.8, dur: 0.12, tone: 3000, q: 1.2 },  // "sh"
  h: { open: 0.4, dur: 0.1, slow: 0.03 },
  N: { back: [0, 0.64, 0.07], velum: 0.9, dur: 0.09, follow: 0.05 },               // "ng"
  T: { tip: [0.12, 0.94, 0.03], hiss: 0.35, open: 0.8, dur: 0.11, tone: 6500, q: 0.4, body: ['E', 0.4] },  // "th" in "thin"
  Z: { tip: [0.13, 0.84, 0.05], hiss: 0.8, open: 0.12, dur: 0.09, tone: 3000, q: 1.2 },  // "s" in "measure"
};

const STOPS = 'ptkbdg';
for (const c of STOPS) CONS[c].is = c;
for (const c of 'ptk') CONS[c + '*'] = { open: .75, hiss: CONS[c].hiss };

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);

// Read a stored shape at n evenly spaced section centres.
function resample(shape, n, out) {
  for (let i = 0; i < n; i++) {
    const x = clamp((i + 0.5) / n * M - 0.5, 0, M - 1), k = Math.min(M - 2, x | 0), u = x - k;
    out[i] = shape[k] * (1 - u) + shape[k + 1] * u;
  }
  return out;
}

// First-order lip reflection filter for an opening of area A at rate fs:
// y = b0 x + b1 x1 - a1 y1
function lipFilter(A, fs) {
  const R = 128 / (9 * Math.PI * Math.PI);
  const L = 8 * Math.sqrt(A / Math.PI) / (3 * Math.PI * C) * 2 * fs;
  const d = L * (R + 1) + R;
  return { b0: (L * (R - 1) - R) / d, b1: (-L * (R - 1) - R) / d, a1: (-L * (R + 1) + R) / d };
}

const lossOf = A => 1 - Math.min(0.2, LOSS / Math.sqrt(A));

// Exact frequency response of the discrete tube: |flow out of lips and nostrils / flow in at
// the glottis|. Used for tuning shapes, for the tests, and for the curve on the page.
function response(areas, nose, velum, fs, freqs) {
  const n = areas.length, j = Math.round(VELUM_AT * n), out = new Float64Array(freqs.length);
  const tube = (A, from, w, end) => {           // reflection at the left of A[from], and gain
    const F = lipFilter(Math.max(A[A.length - 1], AMIN), fs), c = Math.cos(w), s = -Math.sin(w);
    let nr = F.b0 + F.b1 * c, ni = F.b1 * s, dr = 1 + F.a1 * c, di = F.a1 * s, q = dr * dr + di * di;
    let Rr = (nr * dr + ni * di) / q, Ri = (ni * dr - nr * di) / q;
    let Gr = 1 - Rr, Gi = -Ri;                                       // (1-R) at the opening
    const last = Math.max(A[A.length - 1], AMIN); Gr *= last; Gi *= last;
    const c2 = Math.cos(2 * w), s2 = -Math.sin(2 * w);
    for (let i = A.length - 1; ; i--) {
      const mu = lossOf(Math.max(A[i], AMIN)) ** (end ? 3 : 1);
      let t = Gr; Gr = mu * (Gr * c - Gi * s); Gi = mu * (t * s + Gi * c);
      t = Rr; Rr = mu * mu * (Rr * c2 - Ri * s2); Ri = mu * mu * (t * s2 + Ri * c2);
      if (i === from) return [Rr, Ri, Gr, Gi];
      const Y = admit(Math.max(A[i], AMIN), Rr, Ri), Ap = Math.max(A[i - 1], AMIN);
      const S = scatter(Ap, Y[0], Y[1]);
      [Gr, Gi] = pass(Gr, Gi, S[0], S[1], Rr, Ri);
      Rr = S[0]; Ri = S[1];
    }
  };
  const admit = (A, r, i) => { const q = (1 + r) ** 2 + i * i; return [A * (1 - r * r - i * i) / q, A * -2 * i / q]; };
  const scatter = (A, yr, yi) => { const q = (A + yr) ** 2 + yi * yi; return [((A - yr) * (A + yr) - yi * yi) / q, (-2 * A * yi) / q]; };
  const pass = (gr, gi, ar, ai, br, bi) => {     // g * (1+a)/(1+b)
    const q = (1 + br) ** 2 + bi * bi, tr = ((1 + ar) * (1 + br) + ai * bi) / q, ti = (ai * (1 + br) - (1 + ar) * bi) / q;
    return [gr * tr - gi * ti, gr * ti + gi * tr];
  };
  for (let k = 0; k < freqs.length; k++) {
    const w = 2 * Math.PI * freqs[k] / fs;
    let [Rr, Ri, Gr, Gi] = tube(areas, j, w, false);
    let Y = admit(Math.max(areas[j], AMIN), Rr, Ri), S;
    const Ap = Math.max(areas[j - 1], AMIN);
    if (velum > 0.001) {
      const N = nose.slice(); N[0] = velum; N[1] = Math.min(N[1], (velum + N[1]) / 2);
      const [nr, ni, hr, hi] = tube(N, 0, w, true), Yn = admit(velum, nr, ni);
      S = scatter(Ap, Y[0] + Yn[0], Y[1] + Yn[1]);
      const a = pass(Gr, Gi, S[0], S[1], Rr, Ri), b = pass(hr, hi, S[0], S[1], nr, ni);
      Gr = a[0] + b[0]; Gi = a[1] + b[1];
    } else {
      S = scatter(Ap, Y[0], Y[1]);
      [Gr, Gi] = pass(Gr, Gi, S[0], S[1], Rr, Ri);
    }
    Rr = S[0]; Ri = S[1];
    const c = Math.cos(w), s = -Math.sin(w), c2 = Math.cos(2 * w), s2 = -Math.sin(2 * w);
    for (let i = j - 1; ; i--) {
      const A = Math.max(areas[i], AMIN), mu = lossOf(A);
      let t = Gr; Gr = mu * (Gr * c - Gi * s); Gi = mu * (t * s + Gi * c);
      t = Rr; Rr = mu * mu * (Rr * c2 - Ri * s2); Ri = mu * mu * (t * s2 + Ri * c2);
      if (i === 0) { out[k] = Math.hypot(Gr, Gi) / (A * Math.hypot(1 - Rr, Ri)); break; }
      const y = admit(A, Rr, Ri), P = scatter(Math.max(areas[i - 1], AMIN), y[0], y[1]);
      [Gr, Gi] = pass(Gr, Gi, P[0], P[1], Rr, Ri);
      Rr = P[0]; Ri = P[1];
    }
  }
  return out;
}

// Resonances: peaks of the response, refined by a parabola through the log values.
function formants(areas, fs, count = 5, nose = NOSE, velum = 0) {
  const step = 10, f = []; for (let x = 100; x < 6000; x += step) f.push(x);
  const H = response(areas, nose, velum, fs, f), out = [];
  for (let i = 1; i < f.length - 1 && out.length < count; i++) if (H[i] > H[i - 1] && H[i] >= H[i + 1]) {
    const a = Math.log(H[i - 1]), b = Math.log(H[i]), c = Math.log(H[i + 1]);
    out.push(f[i] + step * 0.5 * (a - c) / (a - 2 * b + c));
  }
  return out;
}

const MELLOW = 4500;      // Hz, see render()
class Voice {
  constructor(sampleRate, type = 'tenor') {
    this.fs = sampleRate; this.fsi = sampleRate * 2; this.dt = 1 / this.fsi;
    this.seed = 0x2F6E2B1;
    // What the performer controls.
    this.effort = 0.5; this.breath = 0.12; this.ring = 0.4; this.vibrato = 0.5; this.vibratoHz = 5.5;
    this.nasal = 0; this.lengthScale = 1; this.zip = .2; this.slug = 1; this.ear = .2; this.gain = 1; this.pan = 0;
    this.gate = false; this.front = 0; this.hz = 220; this.cons = null; this.sing = 1;
    this.vowel = Float64Array.from(SHAPES.a || new Array(M).fill(3));
    this.score = null; this.clock = 0; this.next = 0;
    this.setType(type);
  }
  setType(type) {
    this.type = type; this.spec = VOICES[type];
    // Folds at size s. Dynamic similarity: m/s^3, k/s, r/s^2, lengths/s.
    const s = this.spec.size;
    this.f = { m1: .125 / s ** 3, m2: .025 / s ** 3, k1: 80000 / s, k2: 8000 / s, kc: 25000 / s, r: 20 / s ** 2,
      len: 1.4 / s, d1: .25 / s, d2: .05 / s, a0: .05 / s ** 2, hz: FOLD_HZ * s };
    this.build();
  }
  build() {
    const n = Math.max(20, Math.round(this.spec.length * this.lengthScale * this.fsi / C));
    const nn = Math.round(11 * Math.sqrt(this.spec.length / 17) * this.fsi / C);
    this.n = n; this.nn = nn; this.j = Math.round(VELUM_AT * n);
    const z = k => new Float64Array(k);
    this.A = z(n).fill(1); this.Anext = z(n); this.dA = z(n); this.moving = false; this.dcon = 0; this.mu = z(n).fill(.99); this.fw = z(n); this.bw = z(n);
    this.nA = z(nn); this.nmu = z(nn); this.nf = z(nn); this.nb = z(nn);
    for (let i = 0; i < nn; i++) {
      const x = i / (nn - 1) * (NOSE.length - 1), k = Math.min(NOSE.length - 2, x | 0);
      this.nA[i] = NOSE[k] + (NOSE[k + 1] - NOSE[k]) * (x - k);
      this.nmu[i] = lossOf(this.nA[i]) ** 3;                       // mucosa folds: about 3x the wall area
    }
    this.noseRest = Float64Array.from(this.nA);
    this.d = z(M); this.dd = z(M); for (let i = 0; i < M; i++) this.d[i] = this.dd[i] = Math.sqrt(this.vowel[i]);
    this.shape = z(M); this.wave = z(48); this.power = z(n);
    this.lip = { c: 0, a: 0, p: .985, w: .03 }; this.tip = { c: 0, a: 0, p: .89, w: .045 }; this.back = { c: 0, a: 0, p: .68, w: .07 };
    this.x1 = this.x2 = 0; this.v1 = this.v2 = 0; this.mean = 0; this.above = false; this.since = 0; this.rise = 0;
    this.trim = 0; this.pitch = this.pitch2 = Math.log2(this.hz); this.measured = 0; this.vibPhase = 0; this.held = 0; this.wander = 0;
    this.ps = 0; this.open = 0; this.velum = 0; this.hiss = 0; this.con = { at: n - 2, area: 9 };
    this.lx = this.ly = this.nx = this.ny = 0; this.uOld = 0; this.unOld = 0; this.nzA = this.nzG = this.nzG0 = 0;
    this.lowIn = this.lowOut = 0; this.give = 0; this.jet = 0; this.puffing = 0; this.sharp = 0; this.u1 = this.u2 = this.u3 = 0; this.setMellow(MELLOW); this.b1 = this.b2 = this.y1 = this.y2 = 0; this.tone = 0; this.wall = 0; this.setBand(4000, 1); this.k = 0; this.area = 0; this.flow = 0; this.flowOld = 0; this.Q = 1; this.dc = 0;
    this.lf = lipFilter(1, this.fsi); this.nfil = lipFilter(this.nA[nn - 1], this.fsi);
    this.articulate(1);
  }
  // Band-pass (constant peak gain) that gives the hiss its pitch.
  setBand(hz, q) { const w = 2 * Math.PI * hz / this.fsi, a = Math.sin(w) / (2 * q), d = 1 + a; this.band = [a / d * 2.2, -2 * Math.cos(w) / d, (1 - a) / d]; }
  setMellow(hz) { this.mellow = hz ? 1 - Math.exp(-2 * Math.PI * hz / this.fsi) : 1; }
  rand() { let x = this.seed; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x; return x * 4.656612873e-10; }

  setVowel(v) { this.vowel.set(typeof v === 'string' ? SHAPES[v] : v); this.front = 'iIeE'.includes(v) ? 1 : 'uUoO'.includes(v) ? -1 : 0; this.jawTable = typeof v === 'string' ? (JAW[v] = JAW[v] || jawTable(SHAPES[v])) : jawTable(v); }
  noteOn(hz) { if (!this.gate) { this.held = 0; if (this.ps < 500) { this.pitch = this.pitch2 = Math.log2(hz); this.x1 = this.x2 = -this.f.a0 / this.f.len; } } this.hz = hz; this.gate = true; }
  noteOff() { this.gate = false; }
  // score: [{t, hz?, vowel?, cons?, on?, effort?}], each entry a change of target at time t.
  play(score) { this.score = score; this.clock = 0; this.next = 0; }
  stop() { this.score = null; this.gate = false; this.cons = null; }

  // Move the articulators toward their targets. dt is the time since the last call.
  articulate(dt) {
    const ease = tau => 1 - Math.exp(-dt / tau);
    const c = this.cons, target = c && c.shape ? SHAPES[c.shape] : this.vowel;
    const body = c && c.body, lean = body ? SHAPES[body[0]] : target, much = body ? body[1] : 0;
    // High notes: open toward "a" so the first resonance stays at or above the sung pitch.
    const f0 = Math.pow(2, this.pitch2) * 1.08 * this.spec.length * this.lengthScale / 17.46, T = this.jawTable, a = SHAPES.H || target;
    let jaw = 0; if (T && T[0] < f0) { let i = 1; while (i < T.length - 1 && T[i] < f0) i++; jaw = (i - 1 + clamp((f0 - T[i - 1]) / Math.max(1, T[i] - T[i - 1]), 0, 1)) / (T.length - 1); }
    this.jaw = jaw;
    const e = ease(c && c.shape ? .016 : .024), shape = this.shape;
    for (let i = 0; i < M; i++) {
      const goal = Math.sqrt((target[i] * (1 - much) + lean[i] * much) * (1 - jaw) + a[i] * jaw);
      this.dd[i] += (goal - this.dd[i]) * e; this.d[i] += (this.dd[i] - this.d[i]) * e;
      let A = this.d[i] * this.d[i];
      if (i < 6) A *= 1 - .5 * this.ring; else if (i < 13) A *= 1 + .5 * this.ring;   // narrowed larynx tube
      shape[i] = A;
    }
    // Consonant closures cut into that shape.
    const g = ease(.011); let least = 9, at = 0;
    for (const name of ['lip', 'tip', 'back']) {
      const art = this[name], t = c && c[name];
      if (t) { art.a = t[0]; art.p = t[1] + (c.follow || 0) * this.front; art.w = t[2]; }
      art.c += ((t ? 1 : 0) - art.c) * g;
      if (art.c < .004) continue;
      const mid = clamp(art.p * M - .5, 0, M - 1), d0 = Math.sqrt(shape[Math.round(mid)]);
      const d1 = d0 + (Math.sqrt(art.a) * .98 - .02 - d0) * Math.min(1, art.c * 1.06);
      for (let i = 0; i < M; i++) {
        const u = Math.abs(i - mid) / (art.w * M); if (u >= 2) continue;
        const cap = Math.max(0, d1) + (u <= .5 ? 0 : (u - .5) * (u - .5) * 1.4);
        if (cap * cap < shape[i]) shape[i] = cap * cap;
      }
      const now = Math.max(0, d1) ** 2; if (now < least) { least = now; at = art.p; }
    }
    this.dcon = dt > .01 ? 0 : (least - this.con.area) / BLOCK; if (dt > .01 || Math.abs(this.dcon) > .2) { this.con.area = least; this.dcon = 0; } this.con.at = clamp(Math.round(at * this.n), 2, this.n - 2);
    // A stop makes no hiss on the way in, only when it is let go.
    const stop = c && STOPS.includes(c.is), louder = c && (!stop || least < .01) ? c.hiss || 0 : 0;
    this.hiss += (louder - this.hiss) * ease(.008);
    this.sharp += ((c && c.hiss && c.tone > 2500 ? 1 : 0) - this.sharp) * ease(.008);
    if (c && c.tone && c.tone !== this.tone) { this.tone = c.tone; this.setBand(c.tone, c.q || .8); }
    // Cheeks and throat walls give a little, so voicing survives a short closure.
    this.give += ((least < .05 && !(c && c.open) && this.velum < .2 ? 1.2 : 0) - this.give) * ease(.008);
    // Glide to the new areas over the coming block; jumping there would buzz at the block rate.
    const T1 = this.Anext, dA = this.dA, n = this.n; resample(shape, n, T1); let move = 0;
    for (let i = 0; i < n; i++) { if (T1[i] < AMIN) T1[i] = AMIN; if (dt > .01) this.A[i] = T1[i]; dA[i] = (T1[i] - this.A[i]) / BLOCK; move = Math.max(move, Math.abs(dA[i]) / this.A[i]); this.mu[i] = lossOf(T1[i]); }
    this.moving = move > 1e-7;
    this.velum += (Math.max(this.nasal, c && c.velum || 0) - this.velum) * ease(.014);
    const v = Math.max(this.velum, AMIN);
    this.nA[0] = v; for (let i = 1; i < 4; i++) this.nA[i] = Math.min(this.noseRest[i], v + (this.noseRest[i] - v) * i / 4);
    for (let i = 0; i < 4; i++) this.nmu[i] = lossOf(this.nA[i]) ** 3;
    const lf = lipFilter(T1[n - 1], this.fsi), was = this.lf; this.lf = was; this.dlf = dt > .01 ? (this.lf = lf, { b0: 0, b1: 0, a1: 0 }) : { b0: (lf.b0 - was.b0) / BLOCK, b1: (lf.b1 - was.b1) / BLOCK, a1: (lf.a1 - was.a1) / BLOCK };

    // Glottis, lungs, pitch.
    this.open += ((c && c.open || 0) - this.open) * ease(c && c.open ? c.slow || .012 : .016);
    const glide = ease(.022);
    this.pitch += (Math.log2(this.hz) - this.pitch) * glide; this.pitch2 += (this.pitch - this.pitch2) * glide;
    this.held = this.gate ? this.held + dt : 0;
    this.vibPhase = (this.vibPhase + dt * this.vibratoHz * (1 + .15 * this.wander)) % 1;
    this.wander += -this.wander * dt / .12 + this.rand() * Math.sqrt(dt) * 1.6;
    const swell = clamp((this.held - .25) / .5, 0, 1);
    const cents = this.vibrato * 100 * swell * Math.sin(2 * Math.PI * this.vibPhase) + 5 * this.wander;
    this.want = Math.pow(2, this.pitch2 + cents / 1200);
    this.Q = this.want / this.f.hz * Math.pow(2, this.trim);
    // Tighter folds need more air: threshold pressure rises with tension.
    const cm = (3.2 + 12 * this.effort * this.sing) * (.45 + .55 * Math.max(.7, this.Q));
    this.psWant = this.gate ? cm * CMH2O : 0;
    this.ps += (this.psWant - this.ps) * ease(this.gate ? .03 : .045);
  }

  // Render n audio samples into out (added, not replaced).
  render(out, n, offset = 0) {
    const { dt, n: N, nn, j, A, mu, fw, bw, nA, nmu, nf, nb, f } = this;
    for (let s = 0; s < n; s++) {
      let y = 0;
      for (let over = 0; over < 2; over++) {
        if (this.k++ % BLOCK === 0) {
          const step = BLOCK * dt;
          if (this.score) {
            while (this.next < this.score.length && this.score[this.next].t <= this.clock) this.apply(this.score[this.next++]);
            this.clock += step;
            if (this.next >= this.score.length && this.clock > this.score[this.score.length - 1].t + .6) this.score = null;
          }
          this.articulate(step);
        }
        if (this.moving) { const dA = this.dA, lf = this.lf, d = this.dlf; for (let i = 0; i < N; i++) A[i] += dA[i]; this.con.area += this.dcon; lf.b0 += d.b0; lf.b1 += d.b1; lf.a1 += d.a1; }
        // --- vocal folds ---
        const Q = this.Q, rest = f.a0 * (.55 + 2.2 * this.breath + 9 * this.open), l2 = 2 * f.len;
        const a1 = rest + l2 * this.x1, a2 = rest + l2 * this.x2, eps = this.zip * f.a0;
        const raw = a1 < a2 ? a1 : a2, chink = f.a0 * (.02 + .5 * this.breath * this.breath + 1.2 * this.open);
        const gap = .5 * (raw + Math.sqrt(raw * raw + eps * eps)) + chink;
        // --- flow through glottis and any constriction: quadratic for U ---
        const Z0 = RHO * C / A[0], slug = this.slug * RHO * (f.d1 + f.d2) / gap / dt;   // inertia of the air in the glottis
        const Z = Z0 + slug, drop = this.ps - 2 * bw[0] + slug * this.flowOld;
        const K = 1.1 * RHO / 2 / (gap * gap), mag = Math.abs(drop);
        let U = 2 * drop / (Z + Math.sqrt(Z * Z + 4 * K * mag)); this.flowOld = U;
        const pe = 2 * bw[0] + Z0 * U;    // pressure above the folds
        let p1 = 0; if (a1 > 0) { const q = raw > 0 ? raw / a1 : 0; p1 = this.ps - (this.ps - pe) * q * q; }
        const p2 = a2 > 0 ? pe : 0, kc = f.kc * (this.x1 - this.x2);
        const F1 = f.len * f.d1 * p1 - Q * (f.k1 * this.x1 + kc + (a1 < 0 ? 3 * f.k1 * a1 / l2 : 0)) - f.r * this.v1;
        const F2 = f.len * f.d2 * p2 - Q * (f.k2 * this.x2 - kc + (a2 < 0 ? 3 * f.k2 * a2 / l2 : 0)) - f.r * this.v2;
        this.v1 += dt * F1 * Q / f.m1; this.v2 += dt * F2 * Q / f.m2;
        this.x1 += dt * this.v1; this.x2 += dt * this.v2;
        // --- the singer's ear: time each cycle and trim the tension ---
        this.mean += (this.x1 - this.mean) * dt * 60; this.since += dt;
        const rise = this.x1 - this.mean, up = rise > 0;
        if (up && !this.above && this.since > .45 / this.want) {
          const late = dt * rise / (rise - this.rise + 1e-30), hz = 1 / (this.since - late);
          if (hz > this.want * .55 && this.v1 * f.len > .5 / f.hz) {
            this.measured = hz;
            if (this.open < .1 && (this.con.area > .15 || this.velum > .3)) this.trim = clamp(this.trim + this.ear * Math.log2(this.want / hz), -1, 1);
          }
          this.since = late;
        }
        this.above = up; this.rise = rise;
        // --- turbulence at the glottis ---
        const w = this.rand(); this.nzG0 += .16 * (w - this.nzG0); this.nzG += .16 * (this.nzG0 - this.nzG);   // falls off above ~2.5 kHz
        const re = 2 * RHO * Math.abs(U) / (VISC * f.len), over2 = re * re - 1.2e6;
        if (over2 > 0) U += Math.min(over2 * 4.5e-7 * (1 + 14 * this.breath + 5 * this.open), 60) * this.nzG;
        this.area = gap; this.flow = U;
        const ph = this.since * this.want * 48 | 0; if (ph < 48) this.wave[ph] = gap;      // one cycle, for the slow-motion view
        if ((this.k & 7) === 0) for (let i = 0; i < N; i++) { const p = fw[i] + bw[i]; this.power[i] += (p * p - this.power[i]) * .004; }

        // --- throat and mouth ---
        let hold = fw[0]; fw[0] = mu[0] * (bw[0] + Z0 * U);
        let pv = 0; const jc = this.con.area < 1 ? this.con.at : -1;
        for (let i = 0; i < N - 1; i++) {
          const Ai = A[i], An = A[i + 1]; let p;
          if (i === jc) {
            // Air jetting through a narrowing loses rho U^2 / 2 A^2 of pressure: this limits the
            // flow of an "s", builds pressure behind a "p", and softens the pop when it opens.
            const Z1 = RHO * C / Ai, Z2 = RHO * C / An, D = 2 * (hold - bw[i + 1]), ac = Math.max(this.con.area, .0005), Zs = Z1 + Z2;
            const Uc = 2 * D / (Zs + Math.sqrt(Zs * Zs + 2.4 * RHO / (ac * ac) * Math.abs(D))), t = fw[i + 1]; this.jet = Uc;
            fw[i + 1] = mu[i + 1] * (bw[i + 1] + Z2 * Uc); bw[i] = mu[i] * (hold - Z1 * Uc); hold = t; continue;
          }
          if (i === j - 1) { p = 2 * (Ai * hold + An * bw[i + 1] + nA[0] * nb[0]) / (Ai + An + nA[0] + this.give); pv = p; }
          else p = 2 * (Ai * hold + An * bw[i + 1]) / (Ai + An);
          const t = fw[i + 1];
          fw[i + 1] = mu[i + 1] * (p - bw[i + 1]); bw[i] = mu[i] * (p - hold); hold = t;
        }
        const lf = this.lf, back = lf.b0 * hold + lf.b1 * this.lx - lf.a1 * this.ly;
        this.lx = hold; this.ly = back; bw[N - 1] = mu[N - 1] * back;
        const uLip = A[N - 1] / (RHO * C) * (hold - back);
        // --- turbulence just past a constriction, driven by the jet and coloured by the teeth and lips ---
        if (this.hiss > .01 && jc >= 0) {
          const rc = 1.13 * RHO * Math.abs(this.jet) / (VISC * Math.sqrt(Math.max(this.con.area, .01))), o = rc * rc - 3.2e6, q = this.band;
          const y0 = q[0] * (w - this.b2) - q[1] * this.y1 - q[2] * this.y2; this.b2 = this.b1; this.b1 = w; this.y2 = this.y1; this.y1 = y0;
          this.puffing += .02 * ((o > 0 ? Math.min(o * 6e-5, 2500) : 0) - this.puffing);
          const g = this.puffing * this.hiss * y0; fw[jc + 1] += g; bw[jc] -= g;
        }
        // --- nose ---
        let nh = nf[0]; nf[0] = nmu[0] * (pv - nb[0]);
        for (let i = 0; i < nn - 1; i++) {
          const p = 2 * (nA[i] * nh + nA[i + 1] * nb[i + 1]) / (nA[i] + nA[i + 1]), t = nf[i + 1];
          nf[i + 1] = nmu[i + 1] * (p - nb[i + 1]); nb[i] = nmu[i] * (p - nh); nh = t;
        }
        const nl = this.nfil, nk = nl.b0 * nh + nl.b1 * this.nx - nl.a1 * this.ny;
        this.nx = nh; this.ny = nk; nb[nn - 1] = nmu[nn - 1] * nk;
        const uNose = nA[nn - 1] / (RHO * C) * (nh - nk);
        // Sound pressure 30 cm away from a small source is rho/(4 pi r) * dU/dt.
        this.wall += .03 * (pv * this.give / (RHO * C) - this.wall);       // sound through the cheeks
        const u = uLip + uNose + .5 * this.wall, press = RHO / (4 * Math.PI * 30) * (u - this.uOld) * this.fsi; this.uOld = u;
        // Above 4 or 5 kHz sound also travels across the throat, which a one-dimensional tube cannot
        // show, and real voices lose most of it. Hiss made at the teeth escapes that loss.
        const m = this.mellow + (.75 - this.mellow) * this.sharp;
        this.lowOut += .5 * (press - this.lowOut); this.u1 += m * (this.lowOut - this.u1); this.u2 += m * (this.u1 - this.u2); this.u3 += m * (this.u2 - this.u3); y += this.u3 * .5;
      }
      this.dc += .002 * (y - this.dc);
      out[offset + s] += (y - this.dc) * this.gain;      // dyn/cm^2, times gain
    }
  }
  apply(e) {
    if (e.vowel) { this.setVowel(e.vowel); }
    if (e.hz && e.hz !== this.hz) { this.hz = e.hz; this.held = Math.min(this.held, .1); }   // vibrato grows afresh on each note
    if ('cons' in e) this.cons = e.cons ? CONS[e.cons] : null;
    if ('syl' in e) this.syl = e.syl;
    if ('on' in e) { if (e.on) this.noteOn(this.hz); else this.noteOff(); }
    if (e.effort != null) this.sing = e.effort;
    this.label = e.label || '';
  }
}

// First resonance (at 17.46 cm) as a shape opens toward the wide high-note shape H.
const JAW = {}, LOWF = Array.from({ length: 90 }, (_, k) => 120 + 15 * k);
function jawTable(shape) {
  const H = SHAPES.H; if (!H) return null; const t = [];
  for (let k = 0; k <= 5; k++) {
    const g = response(shape.map((v, i) => (Math.sqrt(v * (1 - k / 5) + H[i] * k / 5)) ** 2), NOSE, 0, 88200, LOWF);
    let i = 1; while (i < g.length - 1 && !(g[i] > g[i - 1] && g[i] >= g[i + 1])) i++;
    t.push(Math.max(LOWF[i], t[k - 1] || 0));
  }
  return t;
}

// Turn notes into a timeline of target changes. A note is either [midi, beats, 'd e>i', loudness?]
// or { midi, beats, lead, vowel, tail, hold?, breath?, syl? } from words.js; midi 0 is a rest.
// The vowel, not the consonant, lands on the beat, as singers do it.
const GLIDE = { W: 'a>U', Y: 'a>I', X: 'O>I', e: 'e>i', o: 'o>U', R: 'r' };      // vowel letters from words.js
const PAIR = { C: [['t', .05], ['S', .085]], J: [['d', .045], ['Z', .07]] };        // "ch" and "j"
function gestures(list, tail) {                // consonants -> [name, seconds, label]
  const out = [], tight = list.length > 1 ? .82 : 1;
  list.forEach((c, i) => {
    if (PAIR[c]) { for (const [n, d] of PAIR[c]) out.push([n, d * tight, c]); return; }
    const g = CONS[c]; out.push([c, g.dur * tight, c]);
    if (g.puff && list[i - 1] !== 's' && !(tail && list[i + 1])) out.push([c + '*', g.puff * tight, c]);
    else if (STOPS.includes(c) && tail && !list[i + 1]) out.push(['', .025, c]);
  });
  return out;
}
const span = g => g.reduce((s, x) => s + x[1], 0);
function readNote(n) {
  if (!Array.isArray(n)) { const [v1, v2] = (GLIDE[n.vowel] || n.vowel || '').split('>'); return { lead: [], tail: [], loud: 1, ...n, v1, v2 }; }
  const [midi, beats, text, loud] = n; if (!midi) return { midi, beats };
  const p = text.split(' '), v = p.findIndex(q => q.length > 1 || 'aeiouAEIOUV@'.includes(q)), [v1, v2] = p[v].split('>');
  return { midi, beats, lead: p.slice(0, v), v1, v2, tail: p.slice(v + 1), loud: loud ?? 1 };
}
function compile(notes, bpm, transpose = 0, start = .45) {
  const beat = 60 / bpm, ev = [], groups = []; let t = start, sounding = false;
  for (const n of notes.map(readNote)) {
    const last = groups[groups.length - 1];
    if (n.hold && last && last.midi) { last.more.push({ at: last.end, midi: n.midi }); last.end += n.beats * beat; last.breath = n.breath; }
    else groups.push({ ...n, at: t, end: t + n.beats * beat, more: [] });
    t = groups[groups.length - 1].end;
  }
  // Consonants may take at most half of the note they borrow time from.
  const lastNote = g => g.end - (g.more.length ? g.more[g.more.length - 1].at : g.at);
  groups.forEach((g, i) => {
    if (!g.midi) return; const prev = groups[i - 1];
    g.on = gestures(g.lead, false); g.off = gestures(g.tail, true);
    if (prev && prev.midi) {
      const room = .5 * lastNote(prev), need = span(prev.off) + span(g.on), k = Math.min(1, room / need);
      for (const x of [...prev.off, ...g.on]) x[1] *= k;
    }
  });
  // Where the voice stops for a breath: early enough for the next words' first consonants.
  groups.forEach((g, i) => {
    const next = groups[i + 1]; if (!g.midi || !(g.breath || !next || !next.midi)) return;
    const len = lastNote(g); g.stop = g.end; if (next && next.midi) g.stop -= Math.max(Math.min(.16, len * .25), span(next.on) + Math.min(.06, len * .1));
    const k = Math.min(1, .5 * (g.stop - g.end + len) / span(g.off)); for (const x of g.off) x[1] *= k;
  });
  groups.forEach((g, i) => {
    if (!g.midi) { ev.push({ t: g.at, on: false, cons: null }); sounding = false; return; }
    const hz = midiHz(g.midi + transpose), next = groups[i + 1]; let at = g.at - span(g.on);
    const mark = g.syl == null ? {} : { syl: g.syl };
    if (!sounding) {                                     // take up the first posture silently, then start the breath
      const first = { cons: g.on.length ? g.on[0][0] : null, label: g.on.length ? g.on[0][2] : g.v1 }, prev = groups[i - 1];
      const free = prev && prev.stop ? prev.stop + .01 : 0;
      ev.push({ t: Math.max(free, at - .14), hz, vowel: g.v1, ...first, ...mark }, { t: Math.max(free, at - .02), effort: g.loud, on: true, label: first.label });
    }
    g.on.forEach(([c, d, label], k) => { ev.push({ t: at, cons: c, vowel: g.v1, label, ...mark, ...(k === g.on.length - 1 ? { hz } : {}) }); at += d; });
    ev.push({ t: g.at, cons: null, vowel: g.v1, hz, effort: g.loud, label: g.v1, ...mark });
    for (const m of g.more) ev.push({ t: m.at, hz: midiHz(m.midi + transpose) });
    let ta = (g.stop ?? g.end - span(next.on)) - span(g.off);
    const from = g.more.length ? g.more[g.more.length - 1].at : g.at, len = ta - from;
    if (g.v2) ev.push({ t: Math.max(from + .05, ta - clamp(len * .55, .06, .25)), vowel: g.v2, label: g.v2 });
    g.off.forEach(([c, d, label]) => { ev.push({ t: ta, cons: c, label, ...(g.stop != null && STOPS.includes(c) && c ? { effort: g.loud * .15 } : {}) }); ta += d; });
    if (g.stop != null) { ev.push({ t: g.stop, on: false, cons: null, label: '' }); sounding = false; } else sounding = true;
  });
  ev.push({ t, on: false, cons: null, label: '', syl: -1 });
  ev.sort((a, b) => a.t - b.t);
  return ev;
}

// Songs. Parts are [voice, notes, options].
const D = [[74,3,'d e>i'],[71,3,'z i'],[67,3,'d e>i'],[62,3,'z i'],[64,1,'g I v'],[66,1,'m i'],[67,1,'j O'],[64,2,'a n'],[67,1,'s @'],[62,5,'d u'],[0,1],
  [69,3,'a>I m'],[74,3,'h a f'],[71,3,'k r e>i'],[67,3,'z i'],[64,1,'O l'],[66,1,'f O'],[67,1,'D @'],[69,2,'l V v'],[71,1,'O v'],[69,5,'j u']];
const W = r => [[r,1,'m i'],[r+2,1,'m e'],[r+4,1,'m a'],[r+5,1,'m o'],[r+7,2.5,'m u'],[r+5,1,'m o'],[r+4,1,'m a'],[r+2,1,'m e'],[r,3,'m i'],[0,1]];
const SONGS = {
  daisy: { title: 'Daisy Bell', note: 'Opening of the 1892 tune, solo', bpm: 152, parts: [['tenor', D, { transpose: -12 }]] },
  warm: { title: 'Warm-up', note: 'mi me ma mo mu, up a step each time', bpm: 132, parts: [['alto', [...W(57), ...W(59), ...W(61)], {}]] },
  choir: { title: 'Four-part choir', note: 'Bass, tenor, alto and soprano', bpm: 66, parts: [
    ['soprano', [[67,2,'a'],[69,2,'a'],[71,2,'o'],[72,3,'u'],[0,.5],[72,2,'m a'],[74,2,'a'],[71,2,'e'],[72,4,'a']], { pan: .35 }],
    ['alto',    [[64,2,'a'],[65,2,'a'],[67,2,'o'],[67,3,'u'],[0,.5],[69,2,'m a'],[69,2,'a'],[67,2,'e'],[67,4,'a']], { pan: -.25 }],
    ['tenor',   [[60,2,'a'],[60,2,'a'],[62,2,'o'],[64,3,'u'],[0,.5],[64,2,'m a'],[65,2,'a'],[62,2,'e'],[64,4,'a']], { pan: .15 }],
    ['bass',    [[48,2,'a'],[53,2,'a'],[55,2,'o'],[48,3,'u'],[0,.5],[45,2,'m a'],[50,2,'a'],[43,2,'e'],[48,4,'a']], { pan: -.4 }]] },
};
const PA = .1;                 // dyn/cm^2 to pascals
const FULL = .22;              // 1 Pa at 30 cm (94 dB) maps to this much of full scale

const api = { Voice, SHAPES, NOSE, VOICES, CONS, SONGS, jawTable, M, C, RHO, VELUM_AT, PA, FULL, resample, response, formants, compile, GLIDE, midiHz, lipFilter };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else if (typeof registerProcessor === 'undefined') root.VoiceModel = api;

// Singing words asks for clearer diction: firmer folds, less breath, a narrower larynx.
const DICTION = { effort: v => Math.min(1, v + .4), breath: v => v / 3, ring: v => Math.min(1, v + .3) };
const setDial = (v, k, x) => { v[k] = v.words && DICTION[k] ? DICTION[k](x) : x; };

// The player: one live voice plus the parts of whatever song is on.
class Player {
  constructor(fs, post) { this.fs = fs; this.post = post; this.live = new Voice(fs, 'tenor'); this.live.setVowel('a'); this.parts = []; this.tick = 0; this.buf = new Float32Array(4096); this.folds = []; this.peak = 0; }
  message(m) {
    const v = this.live;
    if (m.type === 'on') { this.parts = []; v.noteOn(m.hz); }
    else if (m.type === 'off') v.noteOff();
    else if (m.type === 'cons') v.cons = m.cons ? CONS[m.cons] : null;
    else if (m.type === 'vowel') { v.setVowel(m.areas); }
    else if (m.type === 'voice') { if (m.voice !== v.type) { v.gate = false; v.setType(m.voice); } }
    else if (m.type === 'length') { v.lengthScale = m.value; v.gate = false; v.build(); }
    else if (m.type === 'set') { v[m.key] = m.value; for (const p of this.parts) setDial(p, m.key, m.value); }
    else if (m.type === 'stop') { for (const p of this.parts) p.stop(); v.stop(); }
    else if (m.type === 'sing') {            // notes made from typed words
      v.stop(); const p = new Voice(this.fs, m.voice); p.words = true; p.zip = .03; p.gain = .8;
      for (const k of ['effort', 'breath', 'ring', 'vibrato', 'nasal']) setDial(p, k, v[k]);
      if (v.lengthScale !== 1) { p.lengthScale = v.lengthScale; p.build(); }
      p.play(compile(m.notes, m.bpm)); this.parts = [p];
    }
    else if (m.type === 'song') {
      const s = SONGS[m.song]; v.stop();
      this.parts = s.parts.map(([type, notes, o], i) => {
        const p = new Voice(this.fs, m.voice && s.parts.length === 1 ? m.voice : type); p.seed += i * 7919;
        for (const k of ['effort', 'breath', 'ring', 'vibrato', 'nasal']) p[k] = v[k];
        p.vibratoHz = 5.5 + (i % 3 - 1) * .3; p.pan = o.pan || 0; p.gain = s.parts.length > 1 ? .5 : 1;
        const shift = p.type === type ? 0 : 12 * Math.round((VOICES[p.type].home - VOICES[type].home) / 12);
        p.play(compile(notes, s.bpm, (o.transpose || 0) + shift, .35 + i * .012)); return p;
      });
    }
  }
  process(L, R, n) {
    const all = this.parts.length ? this.parts : [this.live], b = this.buf;
    L.fill(0); if (R !== L) R.fill(0);
    for (const v of all) {
      b.fill(0, 0, n); v.render(b, n);
      const g = PA * FULL, gl = g * Math.sqrt(1 - v.pan), gr = g * Math.sqrt(1 + v.pan);
      for (let i = 0; i < n; i++) { L[i] += b[i] * gl; if (R !== L) R[i] += b[i] * gr; }
    }
    for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]); if (R !== L) R[i] = Math.tanh(R[i]); }
    const v = all[0]; if (!isFinite(L[n - 1])) { this.parts = []; this.live.build(); L.fill(0); R.fill(0); }
    this.tick += n;
    if (this.tick >= this.fs / 40) {
      this.tick = 0; const press = Float32Array.from(v.power, Math.sqrt);
      const singing = this.parts.length > 0 && this.parts.some(p => p.score);
      if (this.parts.length && !singing && all.every(p => p.ps < 30)) this.parts = [];
      this.post({ shape: Float32Array.from(v.shape), press, velum: v.velum, wave: Float32Array.from(v.wave), rest: v.f.a0, hz: v.measured, want: v.want, aim: Math.pow(2, v.pitch2),   // aim leaves out the vibrato
        ps: v.ps / CMH2O, flow: v.flow, voiced: v.ps > 1500, type: v.type, length: v.spec.length * v.lengthScale, label: v.label || '', singing, song: this.parts.length > 0, syl: v.syl ?? -1 });
    }
  }
}
api.Player = Player;

if (typeof registerProcessor !== 'undefined') registerProcessor('voice', class extends AudioWorkletProcessor {
  constructor() { super(); this.p = new Player(sampleRate, m => this.port.postMessage(m)); this.port.onmessage = e => this.p.message(e.data); }
  process(_, [out]) { this.p.process(out[0], out[1] || out[0], out[0].length); return true; }
});
})(typeof globalThis !== 'undefined' ? globalThis : this);
