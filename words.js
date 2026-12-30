// words.js - turns typed words into syllables the voice can sing.
//
// Loaded as a page script (window.Words) and from Node with require(). Each sound is one
// letter: vowels a A V @ O W Y E R e I i o X U u, consonants b C d D f g h J k l m n N p r
// s S t T v w j z Z. words.txt holds 125,000 words in that spelling, made by dictionary.js.
(function (root) {
'use strict';

const VOWELS = 'aAV@OWYEReIioXUu';
const ONSETS = new Set(('pl pr bl br tr tw dr dw kl kr kw gl gr gw fl fr Tr Tw Sr sp st sk sm sn sw sf sl spr spl str skr skw ' +
  'mj bj fj hj kj pj vj spj skj').split(' '));
const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
let dict = new Map();

function load(text) { dict = new Map(); for (const line of text.split('\n')) { const k = line.indexOf(' '); if (k > 0) dict.set(line.slice(0, k), line.slice(k + 1).trim()); } return dict.size; }

// Letter-to-sound rules for words the dictionary lacks: [before, letters, after, sounds].
// The first rule that fits at each position wins. V. = vowel letter, C. = consonant letter.
const RULES = [
  ['^', 'kn', '', 'n'], ['^', 'wr', '', 'r'], ['^', 'ps', '', 's'], ['^', 'gn', '', 'n'], ['^', 'x', '', 'z'], ['', 'gh', '$', ''], ['', 'igh', '', 'Y'], ['', 'eigh', '', 'e'], ['', 'augh', '', 'O'], ['', 'ough', '', 'O'],
  ['', 'tion', '', 'S@n'], ['', 'sion', '', 'Z@n'], ['', 'cious', '', 'S@s'], ['', 'tious', '', 'S@s'], ['', 'cian', '', 'S@n'], ['', 'ture', '$', 'CR'], ['', 'tch', '', 'C'], ['', 'sch', '', 'sk'], ['', 'ch', '', 'C'], ['', 'sh', '', 'S'],
  ['^', 'th', '(e|is|at|ere|ey|ou|us)', 'D'], ['', 'th', 'er', 'D'], ['', 'th', '', 'T'], ['', 'ph', '', 'f'], ['', 'wh', 'o', 'h'], ['', 'wh', '', 'w'], ['', 'ck', '', 'k'], ['', 'ng', '$', 'N'], ['', 'ng', 's$', 'N'], ['', 'nk', '', 'Nk'], ['', 'ng', '', 'Ng'], ['', 'qu', '', 'kw'], ['', 'dge', '', 'J'], ['', 'mb', '$', 'm'],
  ['', 'gh', '', 'g'], ['', 'ing', '$', 'IN'], ['V.C+', 'es', '$', 'z'], ['[td]', 'ed', '$', '@d'], ['[pkfsxh]', 'ed', '$', 't'], ['C.', 'ed', '$', 'd'], ['C.', 'le', '$', '@l'], ['C.', 'les', '$', '@lz'], ['V.C*', 'e', '$', ''], ['V.C*', 'e', 'ly$', ''], ['V.C*', 'e', 'ful', ''], ['V.C*', 'e', 'less', ''], ['V.C*', 'ey', '$', 'i'], ['V.C*', 'y', '$', 'i'], ['V.C*', 'ies', '$', 'iz'], ['V.C*', 'ie', '$', 'i'],
  ['', 'air', '', 'Er'], ['', 'are', '$', 'Er'], ['', 'ear', '', 'Ir'], ['', 'eer', '', 'Ir'], ['', 'ere', '$', 'Ir'], ['', 'ire', '$', 'YR'], ['', 'ore', '', 'Or'], ['', 'oar', '', 'Or'], ['', 'oor', '', 'Or'], ['', 'our', '', 'Or'], ['', 'ure', '$', 'jUr'], ['V.C+', 'ar', '$', 'R'], ['w', 'ar', '', 'Or'], ['w', 'or', '', 'R'], ['V.C+', 'or', '$', 'R'], ['', 'ar', '', 'ar'], ['', 'or', '', 'Or'], ['', '(er|ir|ur)', '', 'R'],
  ['', 'ai', '', 'e'], ['', 'ay', '', 'e'], ['', 'au', '', 'O'], ['', 'aw', '', 'O'], ['', 'ea', 'd$', 'E'], ['', 'ea', '', 'i'], ['', 'ee', '', 'i'], ['', 'ei', '', 'i'], ['', 'eu', '', 'ju'], ['', 'ew', '', 'u'], ['', 'ey', '', 'e'], ['', 'ie', '', 'i'], ['', 'oa', '', 'o'], ['', 'oi', '', 'X'], ['', 'oy', '', 'X'], ['', 'oo', '[kd]', 'U'], ['', 'oo', '', 'u'], ['', 'ous', '$', '@s'], ['', 'ou', '', 'W'], ['', 'ow', '$', 'o'], ['', 'ow', '', 'W'], ['', 'ue', '$', 'u'], ['', 'ui', '', 'u'],
  ['', 'al', '[kl]', 'O'], ['', 'al', '$', '@l'], ['', 'o', 'l[dtk]', 'o'], ['', 'i', '(nd|ld)$', 'Y'],
  ['', 'a', 'C.e', 'e'], ['', 'a', 'C.i', 'e'], ['', 'i', 'C.e', 'Y'], ['', 'o', 'C.e', 'o'], ['', 'u', 'C.e', 'u'], ['', 'e', 'C.e', 'i'], ['', 'y', 'C.e', 'Y'],
  ['', 'a', '$', '@'], ['', 'o', '$', 'o'], ['', 'i', '$', 'i'], ['', 'u', '$', 'u'], ['^C*', 'e', '$', 'i'], ['^C*', 'y', '$', 'Y'], ['^', 'a', 'C.V.', '@'],
  ['', 'a', '', 'A'], ['', 'e', '', 'E'], ['', 'i', '', 'I'], ['', 'o', '', 'a'], ['', 'u', '', 'V'], ['^', 'y', '', 'j'], ['', 'y', 'V.', 'j'], ['', 'y', '', 'I'],
  ['', '(bb|b)', '', 'b'], ['', '(cc|c)', '[eiy]', 's'], ['', '(cc|c)', '', 'k'], ['', '(dd|d)', '', 'd'], ['', '(ff|f)', '', 'f'], ['', 'g', '[eiy]', 'J'], ['', '(gg|g)', '', 'g'], ['', 'h', 'V.', 'h'], ['', 'h', '', ''], ['', 'j', '', 'J'], ['', '(kk|k)', '', 'k'], ['', '(ll|l)', '', 'l'], ['', '(mm|m)', '', 'm'], ['', '(nn|n)', '', 'n'], ['', '(pp|p)', '', 'p'], ['', '(rr|r)', '', 'r'], ['V.', 's', 'V.', 'z'], ['[bdglmnrvw]', 's', '$', 'z'], ['', '(ss|s)', '', 's'], ['', '(tt|t)', '', 't'], ['', 'v', '', 'v'], ['', 'w', '', 'w'], ['', 'x', '', 'ks'], ['', '(zz|z)', '', 'z'],
].map(([b, m, a, out]) => { const f = s => s.replace(/V\./g, '[aeiouy]').replace(/C\./g, '[^aeiouy]').replace(/C([*+])/g, '[^aeiouy]$1'); return { re: new RegExp(`^(?:${m})(?=${f(a) || ''})`.replace('(?=)', '')), before: b && new RegExp(`${f(b)}$`), out, at0: b.startsWith('^') }; });

function guess(word) {
  let out = '', i = 0; const w = word.replace(/[^a-z]/g, '');
  outer: while (i < w.length) {
    const rest = w.slice(i), done = w.slice(0, i);
    for (const r of RULES) { const m = r.re.exec(rest); if (m && (!r.before || r.before.test(done))) { out += r.out; i += m[0].length; continue outer; } }
    i++;
  }
  return [...out].some(c => VOWELS.includes(c)) ? out : out + '@';
}

// Look a word up. known is false when the sounds are a guess from the spelling.
function sounds(word) {
  let w = word.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/^'+|'+$/g, '');
  if (/^\d$/.test(w)) w = DIGITS[w];
  const hit = dict.get(w) || dict.get(w.replace(/'/g, ''));
  if (hit) return { code: hit, known: true };
  const m = /^(.+)'s$/.exec(w); if (m) { const b = sounds(m[1]), c = b.code.slice(-1); return { code: b.code + ('sSzZCJ'.includes(c) ? '@z' : 'ptkfT'.includes(c) ? 's' : 'z'), known: b.known }; }
  if (/in'?$/.test(word) && dict.has(w.replace(/'$/, '') + 'g')) return { code: dict.get(w.replace(/'$/, '') + 'g').slice(0, -1) + 'n', known: true };   // singin'
  return { code: guess(w), known: false };
}

// Split sounds into syllables, giving each vowel as many of the consonants before it as English allows.
function syllables(code) {
  const v = [...code].flatMap((c, i) => VOWELS.includes(c) ? [i] : []), out = []; let from = 0;
  v.forEach((at, k) => {
    const next = v[k + 1]; let cut = code.length;
    if (next !== undefined) { cut = next; while (cut > at + 1 && (cut === next ? code[cut - 1] !== 'N' : ONSETS.has(code.slice(cut - 1, next)))) cut--; }
    out.push({ lead: [...code.slice(from, at)], vowel: code[at], tail: [...code.slice(at + 1, cut)] }); from = cut;
  });
  return out;
}

// Cut the spelling to match, for display only.
function hyphenate(word, n) {
  if (n < 2) return [word];
  const s = word.toLowerCase(), g = []; const re = /[aeiouy]+/g; let m;
  while ((m = re.exec(s))) { if (m.index === 0 && s[0] === 'y' && m[0].length > 1) g.push([1, m[0].length]); else g.push([m.index, m.index + m[0].length]); }
  if (g.length > n && /[^l]e'?s?$/.test(s)) g.pop();
  if (g.length > n && /[^td]ed$/.test(s)) g.pop();
  while (g.length > n) { const k = g.findIndex(([a, b], i) => i && b - a === 1 && s[a] === 'e'); if (k < 0) break; g.splice(k, 1); }
  while (g.length < n) { const k = g.findIndex(([a, b]) => b - a > 1); if (k < 0) break; const [a, b] = g[k]; g.splice(k, 1, [a, a + 1], [a + 1, b]); }
  if (g.length !== n) return [word, ...new Array(n - 1).fill('·')];
  const out = []; let from = 0;
  for (let k = 0; k < n - 1; k++) { const a = g[k][1], b = g[k + 1][0]; let cut = b - a <= 1 ? a : a + 1; if (b - a >= 2 && /^(th|sh|ch|ph|wh|ck|qu)/.test(s.slice(a))) cut = b - a === 2 && !s.startsWith('ck', a) ? a : a + 2; out.push(word.slice(from, cut)); from = cut; }
  out.push(word.slice(from)); return out;
}

// Whole lyrics. "~" on its own holds the syllable before it over one more note.
function parse(text) {
  const out = [], unknown = []; let word = 0;
  text.split(/\n/).forEach((line, row) => {
    for (const tok of line.match(/~|[A-Za-z0-9\u2018\u2019'-]+|[,.;:!?\u2014]/g) || []) {
      if (tok === '~') { const p = out[out.length - 1]; if (p) out.push({ hold: true, show: '~', word: p.word, row }); continue; }
      if (/^[,.;:!?\u2014]$/.test(tok)) { if (out.length) { out[out.length - 1].breath = true; out[out.length - 1].mark = tok; } continue; }
      const letters = tok.replace(/-/g, ''); if (!/[A-Za-z0-9]/.test(letters)) continue;
      const parts = tok.includes('-') && !sounds(letters).known ? tok.split('-').filter(Boolean) : [letters];   // Glo-ri-a, or well-worn
      for (const w of parts) {
        const { code, known } = sounds(w), syl = syllables(code), names = hyphenate(w, syl.length); if (!known) unknown.push(w);
        syl.forEach((s, k) => out.push({ ...s, show: names[k] + (k === syl.length - 1 && w !== parts[parts.length - 1] ? '-' : ''), word, row, starts: k === 0 && w === parts[0] }));
      }
      word++;
    }
    if (out.length) out[out.length - 1].breath = true;
  });
  return { syllables: out, unknown: [...new Set(unknown)] };
}

// Tunes, a phrase per line of words: [semitones above the key note, beats]. All but the first,
// written for this page, are old enough to be in the public domain. The words were all written for
// this page, a syllable to a note.
const T = s => s.split('/').map(p => p.trim().split(/\s+/).map(q => { const [d, b] = q.split(':'); return [+d, +(b || 1)]; }));
const TUNES = {
  air: { title: 'Air, written for this page', bpm: 138, notes: T('0 4:2 5 7:2 4 5:2 2 4:2 / 4 5:2 7 9:2 7 5:2 4 2:2 / 4 7:2 9 12:2 11 9:2 7 9:2 / 7 9:2 5 7:2 4 2:2 -1 0:3'),
    words: 'I have no heart, I have no home,\nI am a draft of moving air.\nOpen my throat and I will sing,\nClose it again and nothing\u2019s there.' },
  twinkle: { title: 'Twinkle, Twinkle, Little Star', bpm: 104, notes: T('0 0 7 7 9 9 7:2 / 5 5 4 4 2 2 0:2 / 7 7 5 5 4 4 2:2 / 7 7 5 5 4 4 2:2 / 0 0 7 7 9 9 7:2 / 5 5 4 4 2 2 0:2'),
    words: 'Little folds that open wide,\nlet the moving air inside.\nLow notes slow and high notes fast,\nall the little puffs go past.\nLittle folds that open wide,\nsing the song you keep inside.' },
  joy: { title: 'Ode to Joy', bpm: 116, notes: T('4 4 5 7 7 5 4 2 / 0 0 2 4 4:1.5 2:.5 2:2 / 4 4 5 7 7 5 4 2 / 0 0 2 4 2:1.5 0:.5 0:2'),
    words: 'Sing a song with no one in it,\nonly air and pipes and springs.\nStart it up and in a minute\nhear how well the model sings.' },
  jacques: { title: 'Frère Jacques', bpm: 112, notes: T('0 2 4 0 0 2 4 0 / 4 5 7:2 4 5 7:2 / 7:.5 9:.5 7:.5 5:.5 4 0 7:.5 9:.5 7:.5 5:.5 4 0 / 0 -5 0:2 0 -5 0:2'),
    words: 'Open wider, open wider,\ntongue down low, tongue down low.\nNow a little louder, now a little louder,\nhear it go, hear it go.' },
  daisy: { title: 'Daisy Bell', bpm: 152, notes: T('7:3 4:3 0:3 -5:3 / -3 -1 0 -3:2 0 -5:5 / 2:3 7:3 4:3 0:3 / -3 -1 0 2:2 4 2:5'),
    words: 'Silent, silent,\ntill the air starts blowing.\nLouder, louder,\nnow you\u2019ve got me going.' },
  scale: { title: 'Up and down a scale', bpm: 108, notes: T('0 2 4 5 7 9 11 12:2 / 12 11 9 7 5 4 2 0:2'),
    words: 'One step up and then another,\ndown we come to meet each other.' },
  chant: { title: 'One note', bpm: 120, notes: T('0 0 0 0 0 0 0 0:2'),
    words: 'I will stay on one note only,\nthough it makes me sound quite lonely.' },
};
// Give each syllable a note. A line with extra syllables splits the longest notes in two; a short
// line joins neighbouring notes. Either way the line keeps its phrase's length, though no note lasts
// more than four beats.
function setToTune(syls, tune) {
  const P = TUNES[tune].notes, out = []; let at = 0, i = 0;
  while (i < syls.length) {
    let j = i; while (j < syls.length && syls[j].row === syls[i].row) j++;
    const need = j - i, notes = []; do notes.push(...P[at++ % P.length].map(n => n.slice())); while (need > notes.length * 1.6);
    while (notes.length < need) { let k = 0; notes.forEach((n, q) => { if (n[1] > notes[k][1]) k = q; }); const [d, b] = notes[k], h = b > 1 ? Math.ceil(b) / 2 : b / 2; notes.splice(k, 1, [d, b - Math.min(h, b / 2)], [d, Math.min(h, b / 2)]); }
    while (notes.length > need) { let k = 0, best = 1e9; for (let q = 0; q < notes.length - 1; q++) { const c = notes[q][1] + notes[q + 1][1] + (notes[q][0] === notes[q + 1][0] ? 0 : 1.5); if (c < best) { best = c; k = q; } } notes.splice(k, 2, [notes[k + (k === notes.length - 2 ? 1 : 0)][0], notes[k][1] + notes[k + 1][1]]); }
    out.push(...notes); i = j;
  }
  return out.map(([d, beats]) => ({ d, beats: Math.min(beats, 4) }));
}

const api = { TUNES, setToTune, VOWELS, load, guess, sounds, syllables, hyphenate, parse, size: () => dict.size };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Words = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
