// A worker that turns a filmed picture into the ordinary video colours players expect (BT.709, limited range).
let cv, g;
onmessage = async e => {
  const { id, url } = e.data, bmp = await createImageBitmap(await (await fetch(url)).blob()), w = bmp.width, h = bmp.height;
  if (!cv) { cv = new OffscreenCanvas(w, h); g = cv.getContext('2d', { willReadFrequently: true }); } g.drawImage(bmp, 0, 0); bmp.close();
  const p = g.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 3 / 2), cb = w * h, cr = cb + cb / 4, W4 = w * 4;
  for (let i = 0, q = 0; i < cb; i++, q += 4) out[i] = (11966 * p[q] + 40254 * p[q + 1] + 4064 * p[q + 2] + 1081344) >> 16;
  for (let y = 0, k = 0; y < h; y += 2) for (let x = 0, q = y * W4; x < w; x += 2, q += 8, k++) {
    const r = p[q] + p[q + 4] + p[q + W4] + p[q + W4 + 4], G = p[q + 1] + p[q + 5] + p[q + W4 + 1] + p[q + W4 + 5], b = p[q + 2] + p[q + 6] + p[q + W4 + 2] + p[q + W4 + 6];
    out[cb + k] = (-6596 * r - 22189 * G + 28784 * b + 33685504) >> 18; out[cr + k] = (28784 * r - 26145 * G - 2639 * b + 33685504) >> 18;
  }
  postMessage({ id, w, h, data: out.buffer }, [out.buffer]);
};
