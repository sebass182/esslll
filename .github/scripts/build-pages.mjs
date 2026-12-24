// Makes one page per song (/song/<name>/), the list of songs (/songs/) and sitemap.xml, from js/songs.js.
// The release checker runs it; by hand: node .github/scripts/build-pages.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (f) => import(pathToFileURL(path.join(ROOT, f)).href + '?t=' + fs.statSync(path.join(ROOT, f)).mtimeMs);
const read = (f, d = '') => (fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : d);

export async function buildPages() {
  const [{ SONGS, ALBUMS }, { LINKS }, { slugs }] = await Promise.all([load('js/songs.js'), load('js/data.js'), load('js/slug.js')]);
  const SITE = 'https://esslll.com/';
  const V = read('index.html').match(/css\/style\.css\?v=(\d+)/)?.[1] || '1';
  const logo = read('assets/brand/logo.svg').replace('role="img" aria-label="ESSLLL"', 'aria-hidden="true"').replace(/<\?xml[^>]*>\s*/, '');
  const hooks = JSON.parse(read('assets/hooks/pack/index.json', '{}'));
  const SLUG = slugs(SONGS);
  const album = (k) => ALBUMS.find((a) => a.key === k) || { key: k, title: 'New singles' };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
  const date = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const lang = (s) => (s.al === 'fr' ? ' lang="fr"' : '');
  const url = (s) => `${SITE}song/${SLUG.get(s.id)}/`;
  const spotify = (s) => (s.sp ? 'https://open.spotify.com/track/' + s.sp : 'https://open.spotify.com/search/' + encodeURIComponent('ESSLLL ' + s.t));
  const inOrder = (k) => (k === 'a17' || k === 'fr' ? (x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : y.n - x.n) : (x, y) => x.n - y.n);
  const albums = ALBUMS.slice().sort((a, b) => (a.d < b.d ? 1 : -1)).map((a) => ({ ...a, songs: SONGS.filter((s) => s.al === a.key).sort(inOrder(a.key)) })).filter((a) => a.songs.length);
  const band = { '@type': 'MusicGroup', '@id': SITE + '#band', name: 'ESSLLL', url: SITE };

  const page = ({ title, desc, canonical, image, type, ld, body, color }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#08090a">
${canonical ? '<link rel="canonical" href="' + canonical + '">' : '<meta name="robots" content="noindex">'}
<meta property="og:title" content="${esc(title)}">
<meta property="og:type" content="${type}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical || SITE}">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="${type === 'music.song' ? 'summary' : 'summary_large_image'}">
<script type="application/ld+json">${json(ld)}</script>
<link rel="icon" href="/assets/brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/brand/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/brand/apple-touch-icon.png">
<link rel="stylesheet" href="/css/song.css?v=${V}">
</head>
<body${color ? ` style="--c:${color}"` : ''}>
<header><a class="brand" href="/" aria-label="ESSLLL, the website">${logo}</a><nav><a href="/songs/">All songs</a><a href="/">The website</a></nav></header>
${body}
<footer><a href="${LINKS.spotify}">Spotify</a><a href="${LINKS.apple}">Apple Music</a><a href="${LINKS.youtube}">YouTube</a><a href="${LINKS.patreon}">Patreon</a></footer>
<script type="module" src="/js/song-page.js?v=${V}"></script>
</body>
</html>
`;

  const out = new Map();
  for (const s of SONGS) {
    const a = album(s.al), k = SLUG.get(s.id), at = hooks[s.id], others = SONGS.filter((o) => o.al === s.al && o !== s).sort(inOrder(s.al));
    const sound = at ? ` data-src="/assets/hooks/pack/${at[0]}" data-start="${at[1]}" data-len="12"` : s.pv ? ` data-src="${esc(s.pv)}" data-start="0" data-len="30"` : '';
    const ld = { '@context': 'https://schema.org', '@type': 'MusicRecording', name: s.t, url: url(s), image: `${SITE}assets/covers/${s.id}.webp`,
      datePublished: s.d, duration: `PT${Math.floor(s.s / 60)}M${s.s % 60}S`, byArtist: band, inAlbum: { '@type': 'MusicAlbum', name: a.title },
      sameAs: [s.sp && spotify(s), s.ap, s.yt && 'https://www.youtube.com/watch?v=' + s.yt].filter(Boolean) };
    out.set(`song/${k}/index.html`, page({
      title: `${s.t} by ESSLLL`, canonical: url(s), image: `${SITE}assets/covers/${s.id}.webp`, type: 'music.song', ld, color: s.c,
      desc: `${s.t}, a song by ESSLLL from ${a.title}, released ${date(s.d)}. Listen on Spotify, Apple Music or YouTube.`,
      body: `<main class="song">
  <img src="/assets/covers/${s.id}.webp" alt="Cover of ${esc(s.t)}" width="720" height="720">
  <div>
    <p class="from">${esc(a.title)}, ${date(s.d)}, ${time(s.s)}</p>
    <h1${lang(s)}>${esc(s.t)}</h1>
    <p class="acts">${sound ? `<button type="button" class="btn" data-play${sound}>Play excerpt</button>` : ''}<button type="button" class="txt" data-share data-title="${esc(s.t)} by ESSLLL">Copy link</button></p>
    <ul class="listen"><li><a href="${spotify(s)}">Spotify</a></li><li><a href="${s.ap || LINKS.apple}">Apple Music</a></li>${s.yt ? `<li><a href="https://www.youtube.com/watch?v=${s.yt}">YouTube</a></li>` : ''}</ul>
    <p><a class="film" href="/?song=${k}">Find it on the ESSLLL website</a></p>
  </div>
</main>
${others.length ? `<section class="more"><h2>More from ${esc(a.title)}</h2><ul>${others.map((o) => `<li><a href="/song/${SLUG.get(o.id)}/"${lang(o)}>${esc(o.t)}</a></li>`).join('')}</ul></section>` : ''}`,
    }));
  }

  const newest = SONGS.reduce((p, s) => (!p || s.d >= p.d ? s : p), null);
  out.set('songs/index.html', page({
    title: `All ${SONGS.length} songs by ESSLLL`, canonical: SITE + 'songs/', image: SITE + 'assets/img/og.jpg', type: 'website',
    desc: `Every song by ESSLLL, the metalcore project: ${SONGS.length} songs on ${albums.length} releases, with links to Spotify, Apple Music and YouTube.`,
    ld: { '@context': 'https://schema.org', ...band, genre: 'Metalcore', album: albums.map((a) => ({ '@type': 'MusicAlbum', name: a.title, datePublished: a.d, numTracks: a.songs.length })) },
    body: `<main class="all"><h1>All ${SONGS.length} songs</h1>
${albums.map((a) => `<section id="${esc(a.key)}"><header><img src="/assets/covers/album-${a.cover || a.key}.webp" alt="" width="160" height="160" loading="lazy"><div><h2>${esc(a.title)}</h2><p>${a.songs.length} songs, ${(a.d || a.songs[0].d).slice(0, 4)}</p></div></header>
<ul>${a.songs.map((s) => `<li><a href="/song/${SLUG.get(s.id)}/"${lang(s)}>${esc(s.t)}</a><span>${time(s.s)}</span></li>`).join('')}</ul></section>`).join('\n')}
</main>`,
  }));

  out.set('404.html', page({
    title: 'Page not found | ESSLLL', canonical: '', image: SITE + 'assets/img/og.jpg', type: 'website', desc: 'This page does not exist on the ESSLLL website.', ld: { '@context': 'https://schema.org', ...band },
    body: '<main class="gone"><h1>This page disappeared quietly.</h1><p class="acts"><a class="btn" href="/">Go to the website</a><a class="txt" href="/songs/">All songs</a></p></main>',
  }));

  out.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>${SITE}</loc><lastmod>${newest.d}</lastmod></url>
<url><loc>${SITE}songs/</loc><lastmod>${newest.d}</lastmod></url>
${SONGS.map((s) => `<url><loc>${url(s)}</loc><lastmod>${s.d}</lastmod></url>`).join('\n')}
</urlset>
`);

  let written = 0, removed = 0;
  for (const [f, text] of out) {
    if (read(f) === text) continue;
    fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), text); written++;
  }
  const keep = new Set([...SLUG.values()]), dir = path.join(ROOT, 'song');
  for (const d of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (!keep.has(d)) { fs.rmSync(path.join(dir, d), { recursive: true }); removed++; }
  console.log(`pages: ${SONGS.length} songs, ${written} written, ${removed} old removed`);
  return { written, removed };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await buildPages();
