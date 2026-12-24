// Song card, list of songs, list of videos.
import { SONGS, ALBUMS } from './songs.js';
import { LINKS, pickSingle } from './data.js';
import { slugs } from './slug.js';

export const $ = (s) => document.querySelector(s);
export const date = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '');
export const album = (k) => ALBUMS.find((a) => a.key === k) || { title: '' };
export const links = (s) => ({
  sp: s.sp ? 'https://open.spotify.com/track/' + s.sp : 'https://open.spotify.com/search/' + encodeURIComponent('ESSLLL ' + s.t),
  ap: s.ap || LINKS.apple,
  yt: s.yt ? 'https://www.youtube.com/watch?v=' + s.yt : LINKS.youtube + '/search?query=' + encodeURIComponent(s.t),
});

export function createUI({ audio, onSong, lock }) {
  const single = pickSingle(SONGS);
  const card = $('#song'), dlg = $('#index'), body = $('#ix-body'); let cur = -1, back = null;
  const SLUG = slugs(SONGS), touch = !!navigator.share && matchMedia('(pointer:coarse)').matches, share = $('#so-share');
  const shareLabel = () => (share.textContent = touch ? 'Share' : 'Copy link');
  const playLabel = () => { $('#so-p').textContent = cur >= 0 && audio.playing === SONGS[cur].id ? 'Stop' : 'Play excerpt'; };

  const btn = $('#sound'), sound = async (v) => {
    await audio.toggle(v); const w = audio.on ? 'Sound on' : 'Sound off';
    btn.setAttribute('aria-pressed', audio.on); btn.querySelector('span').textContent = w; btn.setAttribute('aria-label', w);
    document.querySelectorAll('[data-sound]').forEach((b) => (b.textContent = audio.on ? 'Turn the sound off' : 'Turn the sound on'));
  };
  btn.setAttribute('aria-label', 'Sound off'); btn.onclick = () => sound(!audio.on);
  document.querySelectorAll('[data-sound]').forEach((b) => (b.onclick = () => sound(!audio.on)));

  const play = async () => { const id = SONGS[cur].id; if (!audio.on) await sound(true); await audio.hook(id); playLabel(); };
  const open = (i) => {
    cur = i; const s = SONGS[i], l = links(s);
    $('#so-i').src = `assets/covers/${s.id}.webp`; $('#so-i').alt = `Cover of ${s.t}`; $('#so-t').textContent = s.t; $('#so-a').textContent = `${album(s.al).title}, ${date(s.d)}`;
    $('#so-sp').href = l.sp; $('#so-ap').href = l.ap; $('#so-yt').href = l.yt; $('#so-yt').hidden = !s.yt; // no video: no link to an empty search
    $('#so-prev').disabled = i === 0; $('#so-next').disabled = i === SONGS.length - 1;
    card.hidden = false; onSong(i); if (audio.on) play(); playLabel(); shareLabel();
  };
  const close = () => { if (card.hidden) return; card.hidden = true; cur = -1; audio.stopHook(); onSong(-1); if (back && back.focus) back.focus({ preventScroll: true }); back = null; };
  card.querySelector('.x').onclick = close; audio.onEnd = playLabel;
  $('#so-p').onclick = () => { if (audio.playing === SONGS[cur].id) { audio.stopHook(); playLabel(); } else play(); };
  share.onclick = async () => { // the link of this song's own page
    const s = SONGS[cur], url = new URL('song/' + SLUG.get(s.id) + '/', document.baseURI).href;
    if (touch) return navigator.share({ title: s.t + ' by ESSLLL', url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; setTimeout(shareLabel, 2500); } catch { location.href = url; }
  };
  $('#so-prev').onclick = () => cur > 0 && open(cur - 1); $('#so-next').onclick = () => cur < SONGS.length - 1 && open(cur + 1);

  // ---- lists
  const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstChild; };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inOrder = (key) => (key === 'a17' || key === 'fr' ? (x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : y.n - x.n) : (x, y) => x.n - y.n);
  const list = (q = '') => {
    body.textContent = ''; q = q.trim().toLowerCase(); let n = 0;
    for (const a of ALBUMS.slice().sort((x, y) => (x.d < y.d ? 1 : -1))) {
      const all = SONGS.map((s, i) => [s, i]).filter(([s]) => s.al === a.key), by = inOrder(a.key), so = all.filter(([s]) => !q || (s.t + ' ' + a.title).toLowerCase().includes(q)).sort((x, y) => by(x[0], y[0]));
      if (!so.length) continue; n += so.length;
      const b = el(`<article class="ab"><header><img loading="lazy" width="300" height="300" alt="" src="assets/covers/album-${a.cover || a.key}.webp"><h3>${esc(a.title)}</h3><p>${all.length} songs, ${(a.d || all[0][0].d).slice(0, 4)}</p></header><ul></ul></article>`), ul = b.querySelector('ul');
      for (const [s, i] of so) {
        const li = el(`<li><button type="button" class="row"><img loading="lazy" width="40" height="40" alt="" src="assets/covers/${s.id}.webp">${esc(s.t)}<span>${Math.floor(s.s / 60)}:${String(s.s % 60).padStart(2, '0')}</span></button></li>`);
        li.firstChild.onclick = () => { hide(); open(i); card.querySelector('.x').focus({ preventScroll: true }); }; ul.append(li);
      }
      body.append(b);
    }
    if (!n) body.append(el('<p class="none">No song with that name.</p>'));
  };
  const vids = (q = '') => {
    body.textContent = ''; q = q.trim().toLowerCase(); let n = 0;
    for (const a of ALBUMS.slice().sort((x, y) => (x.d < y.d ? 1 : -1))) {
      const so = SONGS.filter((s) => s.al === a.key && (s.yt || s === single) && (!q || (s.t + ' ' + a.title).toLowerCase().includes(q))).sort(inOrder(a.key));
      if (!so.length) continue; n += so.length;
      const nv = so.filter((s) => s.yt).length;
      const b = el(`<article class="vb"><header><img width="64" height="64" alt="" src="assets/covers/album-${a.cover || a.key}.webp"><h3>${esc(a.title)}</h3><p>${nv} video${nv === 1 ? '' : 's'}, ${(a.d || so[0].d).slice(0, 4)}</p></header><ul></ul></article>`), ul = b.querySelector('ul');
      for (const s of so) { // no video yet: the tile opens the song instead of an empty search on YouTube
        const pic = `<span><img loading="lazy" width="320" height="180" alt="" src="${s.yt ? 'https://i.ytimg.com/vi/' + s.yt + '/mqdefault.jpg' : 'assets/covers/' + s.id + '.webp'}"><i>${s.yt ? Math.floor(s.s / 60) + ':' + String(s.s % 60).padStart(2, '0') : 'No video yet. Listen'}</i></span>${esc(s.t)}`;
        const li = el(s.yt ? `<li><a href="https://www.youtube.com/watch?v=${s.yt}" target="_blank" rel="noopener">${pic}</a></li>` : `<li><button type="button">${pic}</button></li>`);
        if (!s.yt) li.firstChild.onclick = () => { hide(); open(SONGS.indexOf(s)); card.querySelector('.x').focus({ preventScroll: true }); };
        ul.append(li);
      }
      body.append(b);
    }
    if (q && !n) body.append(el('<p class="none">No video with that name.</p>'));
    body.append(el(`<p class="more"><a class="btn" href="${LINKS.youtube}/videos" target="_blank" rel="noopener">Open the YouTube channel</a></p>`));
  };
  const tab = (t) => { dlg.classList.toggle('videos', t === 'videos'); $('#ix-h').textContent = t === 'videos' ? 'Videos' : 'Songs'; dlg.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t)); t === 'videos' ? vids($('#q').value) : list($('#q').value); body.scrollTop = 0; };
  const hide = () => dlg.open && dlg.close();
  const show = (t, from) => { close(); back = from; tab(t || 'songs'); dlg.showModal(); lock(true); };
  dlg.addEventListener('close', () => lock(false)); dlg.querySelector('.x').onclick = hide;
  dlg.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => tab(b.dataset.tab))); $('#q').oninput = (e) => (dlg.classList.contains('videos') ? vids : list)(e.target.value);
  document.querySelectorAll('[data-index]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); show(b.dataset.index, b); }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !dlg.open) close(); });
  const find = (name) => SONGS.findIndex((s) => SLUG.get(s.id) === name);
  return { open, close, show, sound, playLabel, find, get cur() { return cur; }, get busy() { return dlg.open; } };
}
