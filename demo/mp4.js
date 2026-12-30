// Puts encoded H.264 and AAC into an MP4 file, index first so it starts playing at once.
const u8 = (...a) => Buffer.from(a), u16 = (...a) => Buffer.concat(a.map(x => { const b = Buffer.alloc(2); b.writeUInt16BE(x); return b; })), u32 = (...a) => Buffer.concat(a.map(x => { const b = Buffer.alloc(4); b.writeUInt32BE(x >>> 0); return b; }));
const box = (t, ...p) => { const d = Buffer.concat(p); return Buffer.concat([u32(d.length + 8), Buffer.from(t), d]); }, full = (t, v, f, ...p) => box(t, u32(v << 24 | f), ...p);
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
// video: { w, h, fps, avcC, colr, samples: [{ data, key }] }, audio: { rate, asc, prime, samples: [data] }
module.exports = (video, audio) => {
  const vn = video.samples.length, seconds = vn / video.fps, an = audio.samples.length, per = Math.round(video.fps / 2), order = [];
  for (let v = 0, a = 0; v < vn || a < an;) { const vs = video.samples.slice(v, v + per); if (vs.length) order.push(['v', vs.map(x => x.data)]); v += per; const until = v >= vn ? an : Math.min(an, Math.ceil(v / video.fps * audio.rate / 1024)); if (until > a) order.push(['a', audio.samples.slice(a, until)]); a = Math.max(a, until); }
  const stbl = (kind, stsd, stts, sizes, base, extra = []) => {
    const chunks = [], runs = []; let at = base; for (const [k, list] of order) { const n = list.reduce((s, x) => s + x.length, 0); if (k === kind) { chunks.push(at); const c = list.length; if (!runs.length || runs[runs.length - 1][1] !== c) runs.push([chunks.length, c]); } at += n; }
    return box('stbl', stsd, stts, ...extra, full('stsc', 0, 0, u32(runs.length), ...runs.map(r => u32(r[0], r[1], 1))), full('stsz', 0, 0, u32(0, sizes.length), u32(...sizes)), full('stco', 0, 0, u32(chunks.length), u32(...chunks)));
  };
  const trak = (id, sound, scale, length, mediaStart, stblBox) => box('trak',
    full('tkhd', 0, 3, u32(0, 0, id, 0, Math.round(seconds * 1000), 0, 0), u16(0, 0, sound ? 0x100 : 0, 0), MATRIX, u32(sound ? 0 : video.w * 65536, sound ? 0 : video.h * 65536)),
    box('edts', full('elst', 0, 0, u32(1, Math.round(seconds * 1000), mediaStart), u16(1, 0))),
    box('mdia', full('mdhd', 0, 0, u32(0, 0, scale, length), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), Buffer.from(sound ? 'soun' : 'vide'), u32(0, 0, 0), Buffer.from(sound ? 'Sound\0' : 'Video\0')),
      box('minf', sound ? full('smhd', 0, 0, u16(0, 0)) : full('vmhd', 0, 1, u16(0, 0, 0, 0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), stblBox)));
  const c = video.colr, vsd = full('stsd', 0, 0, u32(1), box('avc1', Buffer.alloc(6), u16(1), Buffer.alloc(16), u16(video.w, video.h), u32(0x480000, 0x480000, 0), u16(1), Buffer.alloc(32), u16(24, 0xffff), box('avcC', video.avcC), box('colr', Buffer.from('nclx'), u16(c.primaries, c.transfer, c.matrix), u8(c.full ? 128 : 0))));
  const tag = (t, d) => Buffer.concat([u8(t, 0x80, 0x80, 0x80, d.length), d]), esds = full('esds', 0, 0, tag(3, Buffer.concat([u16(2), u8(0), tag(4, Buffer.concat([u8(0x40, 0x15, 0, 0, 0), u32(192000, 192000), tag(5, audio.asc)])), tag(6, u8(2))])));
  const asd = full('stsd', 0, 0, u32(1), box('mp4a', Buffer.alloc(6), u16(1), Buffer.alloc(8), u16(2, 16, 0, 0), u32(audio.rate * 65536), esds));
  const keys = video.samples.flatMap((s, i) => s.key ? [i + 1] : []), step = 1000;
  const moov = base => box('moov', full('mvhd', 0, 0, u32(0, 0, 1000, Math.round(seconds * 1000), 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, Buffer.alloc(24), u32(3)),
    trak(1, false, video.fps * step, vn * step, 0, stbl('v', vsd, full('stts', 0, 0, u32(1, vn, step)), video.samples.map(s => s.data.length), base, [full('stss', 0, 0, u32(keys.length), u32(...keys))])),
    trak(2, true, audio.rate, an * 1024, audio.prime, stbl('a', asd, full('stts', 0, 0, u32(1, an, 1024)), audio.samples.map(s => s.length), base)));
  const ftyp = box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41')), base = ftyp.length + moov(0).length + 8, data = Buffer.concat(order.flatMap(o => o[1]));
  return Buffer.concat([ftyp, moov(base), u32(data.length + 8), Buffer.from('mdat'), data]);
};
