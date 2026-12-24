// Covers: the two colours of a song and the sheets of all covers that the stained glass reads.
// Same settings as tools/build-songs.mjs (kept on the computer): change both together.
import sharp from 'sharp';

const SHEET = 4096, SMALL = 2048, QUALITY = 82, GUTTER = 2, CROP = 0.88;
const ZOOMS = { // album 1 has one cover for all its songs: each gets another part of the picture
  'a01-01': [0.10, 0.17, 0.80], 'a01-02': [0.16, 0.19, 0.42], 'a01-03': [0.34, 0.36, 0.32], 'a01-04': [0.45, 0.46, 0.42],
  'a01-05': [0.30, 0.63, 0.36], 'a01-06': [0.44, 0.19, 0.42], 'a01-07': [0.14, 0.44, 0.42],
};

async function part(file, id, px) { // the part of a cover that goes in the sheet
  const { width: w, height: h } = await sharp(file).metadata();
  const side = Math.min(w, h), [x, y, z] = ZOOMS[id] ?? [(1 - CROP) / 2, (1 - CROP) / 2, CROP];
  return sharp(file).extract({ left: Math.floor((w - side) / 2 + x * side), top: Math.floor((h - side) / 2 + y * side), width: Math.floor(z * side), height: Math.floor(z * side) })
    .resize(px, px).flatten({ background: '#000' }).toColourspace('srgb');
}

// Two strong colours. Pixels are grouped by hue; vivid and bright ones count more.
export async function colours(file, id) {
  const px = await (await part(file, id, 72)).raw().toBuffer();
  const bins = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  for (let i = 0; i < px.length; i += 3) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]], max = Math.max(r, g, b), c = max - Math.min(r, g, b);
    if (!c) continue;
    const hue = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
    const w = (c / 255) ** 2 * (max / 255), bin = bins[Math.floor(hue * 4) % 24];
    bin.w += w; bin.r += r * w; bin.g += g * w; bin.b += b * w;
  }
  const near = (i, j) => Math.min((i - j + 24) % 24, (j - i + 24) % 24);
  const score = (i) => bins[i].w + 0.5 * (bins[(i + 1) % 24].w + bins[(i + 23) % 24].w);
  const order = bins.map((_, i) => i).sort((a, b) => score(b) - score(a));
  const hex = (i) => { const b = bins[i]; return '#' + [b.r, b.g, b.b].map((v) => Math.round(v / b.w).toString(16).padStart(2, '0')).join(''); };
  const first = order.find((i) => bins[i].w > 0);
  if (first === undefined) return ['#b9b4aa', '#4a4a4a']; // black and white cover
  const second = order.find((i) => near(i, first) >= 3 && score(i) > score(first) * 0.02);
  if (second !== undefined) return [hex(first), hex(second)];
  const c = hex(first);
  return [c, '#' + [1, 3, 5].map((k) => Math.round(parseInt(c.slice(k, k + 2), 16) * 0.4).toString(16).padStart(2, '0')).join('')];
}

// songs: [{ id, file }] in the order of SONGS. Returns the ATLAS numbers for js/songs.js.
export async function sheets(songs, outFile, outSmall) {
  const cols = Math.max(16, Math.ceil(Math.sqrt(songs.length))), tile = Math.floor(SHEET / cols / 2) * 2;
  for (const [file, size, t] of [[outFile, SHEET, tile], [outSmall, SMALL, tile / (SHEET / SMALL)]]) {
    const inner = t - 2 * GUTTER, parts = [];
    for (const [i, s] of songs.entries()) parts.push({
      input: await (await part(s.file, s.id, inner)).extend({ top: GUTTER, bottom: GUTTER, left: GUTTER, right: GUTTER, extendWith: 'copy' }).png({ compressionLevel: 1 }).toBuffer(),
      left: (i % cols) * t, top: Math.floor(i / cols) * t,
    });
    await sharp({ create: { width: size, height: size, channels: 3, background: '#000' } }).composite(parts).removeAlpha().webp({ quality: QUALITY, effort: 5 }).toFile(file);
  }
  return { cols, rows: cols, tile, size: SHEET };
}
