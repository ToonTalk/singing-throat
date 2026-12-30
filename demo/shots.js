// The film: what is sung, to what tune, and what happens on screen meanwhile.
// Tunes are written as steps above the key note with a length in beats, a waltz with a pickup.
const G = 55, BPM = 180, HOME = { bass: 45, tenor: 54, alto: 61, soprano: 66 };   // HOME: where each voice's step 0 lies
const song = (voice, key, lines, o = {}) => { const n = lines.flatMap(l => l[1].split(' ').map(q => { const [d, b] = q.split(':'); return { d: +d + key - HOME[voice], beats: +(b || 1) }; })); return { tune: 'air', text: lines.map(l => l[0]).join('\n'), bpm: BPM, edits: { ...n }, kept: {}, count: n.length, ...o }; };
const TOP = { h: 860 };                                  // the part of the picture above the captions
const quad = [['soprano', 'Soprano'], ['alto', 'Alto'], ['tenor', 'Tenor'], ['bass', 'Bass']];
const PLAY = '1 2 1 2 1 2 1 2'.split(' '), CLOSE = '1 2 1 2 1 2 1 4'.split(' '), beat = (notes, b) => notes.split(' ').map((n, i) => n + ':' + b[i]).join(' ');
const ROOM = ['.stage + #keys', { ...TOP, pad: 26 }];

// Hide what is outside the picture. The buttons that come and go would only distract.
const CLEAN = 'header,#line,#which,#reset{visibility:hidden}', ALONE = CLEAN + '.words,.side,#keys{visibility:hidden}';

const SHOTS = {
  hello: {
    css: ALONE,
    words: [song('tenor', G, [
      ['Hello! I am a singing throat.', '-5:1 0:2 2:1 4:2 5:1 7:2 5:1 4:2'],
      ['There\u2019s no recording, not one note.', '2:1 5:2 4:1 2:2 0:1 4:2 2:1 0:3']])],
    *run(s, a) {
      a.look('#head', { x: 640, w: 1280, h: 880, pad: 10 }); a.look('#head', { x: 640, w: 1280, h: 880, pad: 10, zoom: 1.1, over: 11, e: u => u });
      yield* s.all(s.fade('title', 1, .5), s.sing(.2));
    },
  },
  folds: {
    css: ALONE + '.pair{visibility:visible;position:absolute;left:40px;top:1500px;width:1180px;grid-template-columns:560px 1fr;gap:60px;background:var(--bg)}#folds{width:560px;height:560px}.read{font-size:34px}.read b{font-size:76px}.deep,.end,#spec,.dials{visibility:hidden}',
    words: [song('tenor', G, [
      ['My folds will shake when air goes through,', '4:1 7:2 7:1 4:2 5:1 9:2 7:1 5:2'],
      ['my tongue will turn an ah to ooh.', '5:1 7:2 5:1 4:2 4:1 2:2 4:1 0:3']])],
    *run(s, a) {
      a.look('.pair', { ...TOP, pad: 60 });
      const note = document.createElement('div'); note.className = 'who'; note.style.cssText = 'left:1001px;top:560px;width:840px;text-align:left;font-size:44px'; note.textContent = 'Vocal folds from above, in slow motion'; $('over').prepend(note);
      const cut = (function* () { while (!(+a.$('#roll .now')?.dataset.i >= 8)) yield; note.remove(); a.look('#head', { ...TOP, pad: 0 }); a.look('#head', { ...TOP, y: 60, pad: 0, zoom: 1.3, over: 4 }); })();
      yield* s.all(cut, s.sing(.2));
    },
  },
  tongue: {
    css: CLEAN,
    words: [song('tenor', G, [['So hold a key and drag my tongue,', '0:1 4:2 2:1 0:2 2:1 5:2 4:1 2:2']], {
      kept: { joy: song('tenor', G, [['and that is how a vowel\u2019s sung.', '7:1 9:2 7:1 5:2 4:1 2:2 2:1 0:3']], { tune: 'joy' }) } })],
    *run(s, a) {
      a.look(...ROOM); const key = '#keys [data-m="62"]';
      yield* s.all(s.sing(0), (function* () { yield* s.wait(2.2); yield* s.move(() => a.at(key, .5, .8), 1.4); })());
      yield* s.click(); yield* s.wait(.35);
      const V = a.w.VoiceModel, head = (x, y) => () => { const c = a.$('#head'), w = c.clientWidth, h = c.clientHeight, k = Math.min(w / 122, h / 108), r = c.getBoundingClientRect(); return a.at({ x: r.left + (w - 116 * k) / 2 + 4 * k + x * k, y: r.top + h - 110 * k + y * k, w: 0, h: 0 }); };
      s.tip('Drag the tongue'); yield* s.move(head(66, 46), .7); yield* s.down();                       // the tongue itself
      yield* s.move(head(66, 38), .7); yield* s.move(head(62, 37.5), .3); yield* s.move(head(62, 50), .6); yield* s.up(); yield* s.wait(.1);
      s.tip('Or slide between vowels'); yield* s.move(() => a.at('#pad [data-v=a]'), .6); yield* s.down();       // then the vowels, by name
      for (const v of ['i', 'u', 'a']) { yield* s.move(() => a.at(`#pad [data-v=${v}]`), .75); yield* s.wait(.15); }
      yield* s.up(); s.tip(''); a.$('#tune').value = 'joy'; a.$('#tune').dispatchEvent(new a.w.Event('change'));
      yield* s.all(s.sing(.2), s.move([1240, 1150], 1.2));
    },
  },
  voices: {
    css: CLEAN,
    words: [song('bass', 43, [['I\u2019m singing low, down near the floor,', '7:1 7:2 4:1 0:2 4:1 2:2 2:1 0:2']], { kept: {
      joy: song('tenor', G, [['a little higher than before,', '0:1 4:2 4:1 7:2 5:1 4:2 2:1 2:2']], { tune: 'joy' }),
      twinkle: song('alto', 67, [['then higher still, up on the stair,', '-5:1 0:2 -1:1 2:2 2:1 5:2 4:1 4:2']], { tune: 'twinkle' }),
      daisy: song('soprano', 67, [['and now I\u2019m floating in the air!', '7:1 9:2 7:1 12:2 11:1 9:2 7:1 12:4']], { tune: 'daisy' }) } })],
    *run(s, a) {
      a.look(...ROOM); s.cur.x = 1240; s.cur.y = 1150; const say = k => { a.$('#tune').value = k; a.$('#tune').dispatchEvent(new a.w.Event('change')); };
      const on = v => () => a.at(`#voices [data-k=${v}]`);
      yield* s.move(on('bass'), .7); yield* s.click(); yield* s.all(s.sing(0), (function* () { yield* s.wait(2.8); yield* s.move(on('tenor'), .9); })());
      say('joy'); yield* s.click(); yield* s.all(s.sing(0), (function* () { yield* s.wait(2.8); yield* s.move(on('alto'), .9); })());
      say('twinkle'); yield* s.click(); yield* s.all(s.sing(0), (function* () { yield* s.wait(2.8); yield* s.move(on('soprano'), .9); })());
      say('daisy'); yield* s.click(); a.look('.stage', { ...TOP, pad: 26, over: 4 }); yield* s.all(s.sing(.35), (function* () { yield* s.wait(.3); yield* s.move([1240, 1150], 1.1); })());
    },
  },
  words: {
    css: 'header,#line{visibility:hidden}',
    words: [song('tenor', G, [
      ['Now pick a tune and type a line,', '0:1 4:2 5:1 7:2 7:1 9:2 7:1 5:2'],
      ['and I will sing your words, not mine.', '5:1 7:2 5:1 4:2 2:1 4:2 2:1 0:3']], { kept: { joy: { tune: 'joy', text: 'Sing a song with no one in it,\nonly air and pipes and springs.\nStart it up and in a minute\nhear how well the model sings.', bpm: 138, edits: {} } } })],
    *run(s, a) {
      a.look('.words', { ...TOP, pad: 40 }); s.cur.x = 1500; s.cur.y = 1150;
      yield* s.all(s.sing(0), (function* () { yield* s.wait(6.2); yield* s.move(() => a.at('#tune', .4), 1); })());
      s.ring = 0; yield* s.wait(.15); a.$('#tune').value = 'joy'; a.$('#tune').dispatchEvent(new a.w.Event('change')); yield* s.wait(.35);
      yield* s.move(() => a.at('#text', .55, .62), .6); yield* s.click(); a.$('#text').select(); yield* s.wait(.2);
      s.keys = []; for (const c of 'Mister Cat is on the table,\neating all my birthday cake.') { s.keys.push(c); yield; }
      yield* s.wait(.3); s.tip('Drag a note to change the tune');
      const cat = () => a.at('#roll [data-i="2"]', .4); yield* s.move(cat, .7); const [x, y] = cat(); yield* s.down(); yield* s.move([x, y - 150], 1.5); yield* s.wait(.25); yield* s.up();
      yield* s.wait(.15); s.tip(''); yield* s.move(() => a.at('#sing'), .6); s.ring = 0; yield* s.wait(.1);
      yield* s.all(s.sing(.3), (function* () { yield* s.wait(.4); yield* s.move([1560, 1150], .9); })());
    },
  },
  all: {
    boxes: quad.map((_, i) => ({ x: i * 480, y: 150, w: 480, h: 560 })), css: ALONE, voices: quad.map(q => q[0]), pans: [.35, -.2, .15, -.4],
    words: [
      ['soprano', '71 74 74 76 76 78 78 79', '79 76 76 74 74 72 69 71'], ['alto', '67 67 67 67 67 69 69 71', '71 72 72 71 71 69 66 67'],
      ['tenor', '62 59 59 60 60 60 60 62', '62 67 67 67 67 66 60 62'], ['bass', '55 55 55 48 48 50 50 43', '43 48 48 43 55 50 50 43'],
    ].map(([v, x, y]) => song(v, 0, [['So come and play, the page is free,', beat(x, PLAY)], ['and all of us are really me.', beat(y, CLOSE)]], { bpm: 160 })),
    *run(s) {
      for (const [i, a] of s.apps.entries()) { a.look('#head', { pad: 0, zoom: 1.04 }); const w = document.createElement('div'); w.className = 'who'; w.textContent = quad[i][1]; Object.assign(w.style, { left: i * 480 + 'px', top: '720px', width: '480px' }); $('views').append(w); }
      yield* s.sing(.5); yield* s.fade('end', 1, .6); yield* s.wait(3.4);
    },
  },
};
const ORDER = ['hello', 'folds', 'tongue', 'voices', 'words', 'all'];
if (typeof module !== 'undefined') module.exports = { SHOTS, ORDER };
