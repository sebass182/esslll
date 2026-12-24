// Looks for new ESSLLL releases and adds them to the site: song list, cover, stained-glass sheet, wave, song pages.
// Also fills in missing Spotify and YouTube links. GitHub runs it every few hours (.github/workflows/releases.yml).
// By hand: npm install --prefix .github/scripts, then node .github/scripts/releases.mjs (ffmpeg needed).
// Free public sources only, no key: Apple's catalogue, the Spotify artist embed, the YouTube channel page.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { colours, sheets } from './covers.mjs';
import { buildPages } from './build-pages.mjs';

const ARTIST = 1726983059, SPOTIFY = '0sEzTA4c680qMAoAYkpGP1', CHANNEL = 'UCkPL5POoC1Hy9Re0O2b8Omw';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const at = (...p) => path.join(ROOT, ...p);
const load = (f) => import(pathToFileURL(at(f)).href);
const { SONGS, ALBUMS, ATLAS } = await load('js/songs.js');
const { pickSingle } = await load('js/data.js');
const { slugify } = await load('js/slug.js');

const HEAD = { 'User-Agent': 'Mozilla/5.0 (compatible; release-check)', 'Accept-Language': 'en-US,en', Cookie: 'SOCS=CAI' };
async function get(url, as = 'text') {
  for (let tries = 1; ; tries++) {
    try {
      const r = await fetch(url, { headers: HEAD, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error(`${r.status} for ${url}`);
      return as === 'json' ? await r.json() : as === 'bytes' ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) { // the line drops now and then
      if (tries >= 4) throw e;
      await new Promise((done) => setTimeout(done, tries * 3000));
    }
  }
}
const key = (t) => slugify(String(t).replace(/[([](?:ft|feat)\.?[^)\]]*[)\]]/gi, '')); // the same song, however it is written
const trackId = (url) => String(url || '').match(/[?&]i=(\d+)/)?.[1];
const clean = (url) => String(url || '').replace(/([?&])uo=\d+&?/, '$1').replace(/[?&]$/, '');
const day = (d, plus = 0) => new Date(Date.parse(d) + plus * 864e5).toISOString().slice(0, 10);

// ---------------------------------------------------------------- the two link sources (both optional)
async function spotifyTop() {
  const page = await get('https://open.spotify.com/embed/artist/' + SPOTIFY);
  const data = JSON.parse(page.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]);
  return data.props.pageProps.state.data.entity.trackList.map((t) => ({ title: t.title, id: t.uri.split(':')[2] })).filter((t) => /^[A-Za-z0-9]{22}$/.test(t.id));
}
async function youtubeVideos() {
  const page = await get(`https://www.youtube.com/channel/${CHANNEL}/videos`);
  const data = JSON.parse(page.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/)[1]);
  const out = [], walk = (o) => {
    if (!o || typeof o !== 'object') return;
    const id = o.contentId || o.videoId, title = o.metadata?.lockupMetadataViewModel?.title?.content || o.title?.runs?.[0]?.text || o.title?.simpleText;
    if (typeof id === 'string' && /^[\w-]{11}$/.test(id) && title) out.push({ id, title });
    Object.values(o).forEach(walk);
  };
  walk(data);
  return out;
}
const videoSong = (title) => { const m = title.match(/^\s*ESSLLL\s*[-–—:|]\s*(.+)$/i); return m && key(m[1].replace(/[([](?:official|lyric|music|visuali[sz]er|audio|video|4k|hd)[^)\]]*[)\]]/gi, '')); };

// ---------------------------------------------------------------- a new song
async function wave(preview, level) { // 256 loudness values, from Apple's 30 s preview, as high on average as the others
  const tmp = path.join(os.tmpdir(), 'preview.m4a');
  fs.writeFileSync(tmp, await get(preview, 'bytes'));
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', tmp, '-ac', '1', '-ar', '22050', '-f', 'f32le', '-'], { maxBuffer: 1 << 27 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength >> 2), n = 256, v = [];
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0, k = 0;
    for (let j = Math.floor(i * x.length / n) + 1; j < Math.floor((i + 1) * x.length / n); j++, k++) { a += x[j] * x[j]; const h = x[j] - .95 * x[j - 1]; b += h * h; }
    v.push((10 * Math.log10(a / k + 1e-12) + 10 * Math.log10(b / k + 1e-12)) / 2);
  }
  const top = Math.max(...v), lo = Math.max(Math.min(...v), top - 22), y = v.map((d) => Math.min(1, Math.max(0, (d - lo) / Math.max(6, top - lo))) ** 3);
  const s = y.map((_, i) => (y[Math.max(0, i - 1)] + 3 * y[i] + y[Math.min(n - 1, i + 1)]) / 5), mn = Math.min(...s), mx = Math.max(...s);
  const u = s.map((q) => (q - mn) / (mx - mn || 1));
  let lo2 = .5, hi = 12; // the preview is the loud part of the song: bend the curve down to the usual height
  for (let i = 0; i < 30; i++) { const g = (lo2 + hi) / 2; u.reduce((a, q) => a + q ** g, 0) / n * 255 > level ? (lo2 = g) : (hi = g); }
  return Uint8Array.from(u, (q) => Math.round(255 * q ** lo2));
}
const cover = async (art, name) => sharp(art).resize(720, 720, { fit: 'cover' }).flatten({ background: '#000' }).toColourspace('srgb').webp({ quality: 76, effort: 5 }).toFile(at('assets/covers', name + '.webp'));

async function findNew() {
  const res = await get(`https://itunes.apple.com/lookup?id=${ARTIST}&entity=song&limit=200&sort=recent`, 'json');
  const tracks = res.results.filter((x) => x.wrapperType === 'track' && x.artistId === ARTIST);
  if (tracks.length < 50) throw new Error(`Apple returned only ${tracks.length} songs: not trusted`);
  const ids = new Set(SONGS.map((s) => trackId(s.ap)).filter(Boolean)), names = new Set(SONGS.map((s) => key(s.t)));
  const from = day(SONGS.reduce((m, s) => (s.d > m ? s.d : m), '2024-01-01'), -14), today = day(new Date().toISOString());
  const fresh = tracks.filter((x) => { const d = x.releaseDate.slice(0, 10); return d >= from && d <= today && !ids.has(String(x.trackId)) && !names.has(key(x.trackName)); })
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.trackNumber - b.trackNumber);
  const one = [...new Map(fresh.map((x) => [key(x.trackName), x])).values()];
  if (one.length > 40) throw new Error(`${one.length} new songs at once: not trusted`);
  return one;
}

// ---------------------------------------------------------------- run
const added = [];
for (const x of await findNew()) {
  const id = 'new-' + x.trackId, d = x.releaseDate.slice(0, 10), single = x.trackCount <= 3, al = single ? 'a17' : 'al-' + x.collectionId;
  const art = await get(x.artworkUrl100.replace('100x100bb', '1200x1200bb'), 'bytes');
  await cover(art, id);
  if (single || !ALBUMS.some((a) => a.key === al)) await cover(art, 'album-' + al); // "New singles" shows its newest cover
  if (!ALBUMS.some((a) => a.key === al)) ALBUMS.push({ key: al, title: x.collectionName.replace(/ - (Single|EP)$/i, ''), d, n: 0, ap: clean(x.collectionViewUrl), cover: al });
  const n = single ? Math.max(0, ...SONGS.filter((s) => s.al === al).map((s) => s.n)) + 1 : x.trackNumber;
  const [c, c2] = await colours(at('assets/covers', id + '.webp'), id);
  SONGS.push({ id, t: x.trackName, al, n, d, s: Math.round(x.trackTimeMillis / 1000), c, c2, ap: clean(x.trackViewUrl), pv: x.previewUrl });
  added.push(SONGS.at(-1));
}
for (const a of ALBUMS) a.n = SONGS.filter((s) => s.al === a.key).length;

let linked = 0;
const [sp, yt] = await Promise.all([spotifyTop, youtubeVideos].map((f) => f().catch((e) => (console.log('links skipped:', e.message), []))));
for (const s of SONGS) {
  const a = !s.sp && sp.find((t) => key(t.title) === key(s.t)), v = !s.yt && yt.find((t) => videoSong(t.title) === key(s.t));
  if (a) { s.sp = a.id; linked++; console.log('Spotify link:', s.t); }
  if (v) { s.yt = v.id; linked++; console.log('YouTube video:', s.t); }
}
console.log(`${SONGS.length} songs, ${added.length} new, ${linked} new links (Spotify list ${sp.length}, channel videos ${yt.length})`);
if (!added.length && !linked) process.exit(0);

// waves: one row of 256 per song, in the order of SONGS
if (added.length) {
  const env = at('assets/data/env.png'), { data, info } = await sharp(env).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const rows = [data], level = data.reduce((a, q) => a + q, 0) / data.length;
  fs.mkdirSync(at('assets/data/waves'), { recursive: true });
  for (const s of added) {
    const row = await wave(s.pv, level).catch((e) => (console.log('no wave for', s.t, e.message), new Uint8Array(256)));
    fs.writeFileSync(at('assets/data/waves', s.id + '.bin'), row); rows.push(row); // kept for tools/build-audio.mjs
  }
  await sharp(Buffer.concat(rows), { raw: { width: 256, height: info.height + added.length, channels: 1 } }).toColourspace('b-w').png({ compressionLevel: 9 }).toFile(env);
}
const atlas = added.length ? await sheets(SONGS.map((s) => ({ id: s.id, file: at('assets/covers', s.id + '.webp') })), at('assets/covers/atlas.webp'), at('assets/covers/atlas-sm.webp')) : ATLAS;

// js/songs.js
const order = ['id', 't', 'al', 'n', 'd', 's', 'c', 'c2', 'ap', 'sp', 'yt', 'pv'];
const line = (o) => '  ' + JSON.stringify(Object.fromEntries(Object.entries(o).filter(([, v]) => v)));
fs.writeFileSync(at('js/songs.js'), `// Made by tools/build-songs.mjs and .github/scripts/releases.mjs. Do not edit by hand.
// SONGS: oldest first. Cover = assets/covers/<id>.webp, album = assets/covers/album-<cover>.webp
// ATLAS: song number i is at column i % cols, line floor(i / cols) (from the top), each tile "tile" px.
export const ALBUMS = [
${ALBUMS.map(line).join(',\n')}
];

export const SONGS = [
${SONGS.map((s) => line(Object.fromEntries(order.map((k) => [k, s[k]])))).join(',\n')}
];

export const ATLAS = { cols: ${atlas.cols}, rows: ${atlas.rows}, tile: ${atlas.tile}, size: ${atlas.size} };
`);

// index.html: the words about the newest single, the song count, and a new version so nobody keeps the old files
const s = pickSingle(SONGS), esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const date = new Date(s.d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
let html = fs.readFileSync(at('index.html'), 'utf8');
const V = Number(html.match(/css\/style\.css\?v=(\d+)/)?.[1] || 1) + 1;
html = html.replace(/(stream the new single, ).*?(\.">)/, (_, a, b) => a + esc(s.t) + b)
  .replace(/(New single: ).*?(\.">)/g, (_, a, b) => a + esc(s.t) + b)
  .replace(/(<section id="quiet"[\s\S]*?<h2 class="sr">)[^<]*/, (_, a) => a + esc(s.t))
  .replace(/(<span id="sg-d">)[^<]*/, (_, a) => a + date)
  .replace(/(id="sg-sp" href=")[^"]*/, (_, a) => a + (s.sp ? 'https://open.spotify.com/track/' + s.sp : 'https://open.spotify.com/search/' + encodeURIComponent('ESSLLL ' + s.t)))
  .replace(/(id="sg-ap" href=")[^"]*/, (_, a) => a + esc(s.ap || ''))
  .replace(/(data-n="songs">)\d+/g, (_, a) => a + SONGS.length)
  .replace(/(\.(?:js|css))\?v=\d+/g, (_, a) => a + '?v=' + V);
fs.writeFileSync(at('index.html'), html);

await buildPages();
const what = added.length ? 'New release: ' + added.map((x) => x.t).join(', ') : 'New song links';
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'message=' + what.replace(/[\r\n]+/g, ' ').slice(0, 200) + '\n');
console.log(what);
