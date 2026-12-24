// ESSLLL: one long scroll film. This file decides what is on screen at each moment.
import { SONGS, ATLAS } from './songs.js';
import { LOGO } from './logo-data.js';
import { T, PARTS, pickSingle } from './data.js';
import { $, createUI, album, date, links } from './ui.js';
import { createAudio } from './audio.js';

const html = document.documentElement, q = new URLSearchParams(location.search);
['#veil-path', '#bar-path', '#end-path'].forEach((s) => $(s).setAttribute('d', LOGO.d)); $('#veil-path').setAttribute('pathLength', 1);
const days = (new Date(SONGS[SONGS.length - 1].d) - new Date('2024-01-22')) / 864e5;
document.querySelectorAll('[data-n=songs]').forEach((e) => (e.textContent = SONGS.length));
document.querySelectorAll('[data-n=pace]').forEach((e) => (e.textContent = (days / SONGS.length).toFixed(1)));
const single = pickSingle(SONGS);
{ const l = links(single); $('#sg-sp').href = l.sp; $('#sg-ap').href = l.ap; $('#sg-d').textContent = date(single.d); $('#quiet h2').textContent = PARTS[PARTS.length - 1][0] = single.t; }

const local = (p) => 'assets/video/' + p.split('/').pop();
const videos = [], videosReady = fetch('assets/video/videos.json').then((r) => r.json()).then((l) => videos.push(...l.map((v) => ({ ...v, src: local(v.src), srcSmall: local(v.srcSmall), poster: local(v.poster) })))).catch(() => {});
const audio = createAudio(); let lenis = null, glass = null, sea = null, cliff = null;
const ui = createUI({ audio, lock: (v) => lenis && (v ? lenis.stop() : lenis.start()), onSong: (i) => { if (glass) { glass.pinned = i; glass.playing = i; } } });

const gl2 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
if (!gl2 || q.has('still') || matchMedia('(prefers-reduced-motion: reduce)').matches) stills();
else film().catch((e) => { console.error(e); html.classList.remove('film'); stills(); });

function stills() {
  document.querySelectorAll('[data-img]').forEach((s) => s.style.setProperty('--img', `url("${new URL('assets/img/' + s.dataset.img, document.baseURI)}")`));
  if (q.has('song') && ui.find(q.get('song')) >= 0) ui.open(ui.find(q.get('song'))); // a link to one song
  videosReady.then(() => { if (videos[0]) { $('#wt-t').textContent = videos[0].title; $('#wt-a').href = 'https://www.youtube.com/watch?v=' + videos[0].yt; } });
  html.classList.add('ready', 'past');
}

async function film() {
  html.classList.add('film'); if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const [{ createStage }, { createGlass }, { progress, smooth, clamp, damp, tex }, { createReel }] = await Promise.all([import('./gl/stage.js'), import('./gl/glass.js'), import('./gl/util.js'), import('./reel.js')]);
  progress.on = (p) => $('#veil').style.setProperty('--p', p);
  const stage = createStage($('#gl')), test = q.has('test'); let vh = 1, W = 0;
  const measure = () => { if (glass) glass.textTop = $('.cue.hero').getBoundingClientRect().top / stage.h; }; // where the words of the first screen start
  const size = () => { if (innerWidth !== W || !stage.coarse) { W = innerWidth; vh = innerHeight; html.style.setProperty('--vh', vh / 100 + 'px'); } stage.resize(); measure(); };
  size(); addEventListener('resize', size);

  // words: the big lines arrive one word at a time
  document.querySelectorAll('.say').forEach((p) => { const t = p.textContent; p.innerHTML = `<span class="sr">${t}</span>` + t.split(' ').map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' '); });
  const cues = [...document.querySelectorAll('.cue')].map((e) => ({ e, a: +e.dataset.a, b: +e.dataset.b, w: [...e.querySelectorAll('.w')], on: null }));
  const ticks = PARTS.map(([name, at]) => { const a = document.createElement('a'); a.href = '#'; a.innerHTML = `<span>${name}</span>`; a.onclick = (e) => { e.preventDefault(); go(at); }; $('#ticks').append(a); return a; });

  [glass] = await Promise.all([createGlass(stage, SONGS, ATLAS), document.fonts.load('80px "Pirata One"')]);
  glass.pinned = -1; glass.intro = .35; // the loading picture shows the face at this light
  measure(); document.fonts.ready.then(measure);
  lenis = new Lenis({ lerp: stage.coarse ? .12 : .075, wheelMultiplier: .9, smoothWheel: true });
  const go = (at) => { const y = at * vh, d = Math.abs(y - scrollY) / vh; lenis.scrollTo(y, { duration: clamp(.9 + d * .16, 1, 3.6), easing: (t) => 1 - Math.pow(1 - t, 3) }); };
  document.querySelectorAll('a[href="#top"]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); go(0); }));
  document.querySelectorAll('a[href="#quiet"]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); go(T.END); }));

  // "Play the film": sound on, and the page scrolls by itself
  const reel = createReel({ get: () => scrollY / vh, set: (s) => lenis.scrollTo(s * vh, { immediate: true, force: true }), ready: () => !!(sea && cliff) });
  document.querySelectorAll('[data-film]').forEach((b) => (b.onclick = () => { if (!audio.on) ui.sound(true); reel.start(); }));

  // everything else loads behind the first screen
  const rest = (async () => {
    const [{ createSea }, { createCliff }] = await Promise.all([import('./gl/sea.js'), import('./gl/cliff.js')]), hi = glass.loadHi();
    await glass.loadNave(); const bg = await tex(`assets/img/cliff-bg${stage.coarse ? '-m' : ''}.webp`, { renderer: stage.renderer }); await videosReady;
    [sea, cliff] = await Promise.all([createSea(stage, SONGS, videos, bg), createCliff(stage, bg, single.t)]); await hi;
  })();
  rest.catch(console.error);

  // ---- pointer
  const ptr = { x: 0, y: 0, active: 0, last: -9, sx: -1, sy: -1, mouse: true }; let down = null, tnow = 0, S = 0;
  const blocked = (n) => n && n.closest && n.closest('a,button,dialog,#song,input');
  const at = (e) => [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1];
  addEventListener('pointermove', (e) => { [ptr.x, ptr.y] = at(e); ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.last = tnow; ptr.moved = true; ptr.mouse = e.pointerType === 'mouse'; if (!ptr.mouse) ptr.tilt = false; }, { passive: true });
  // phone tilt moves the pictures like the mouse does on a computer
  let tilt0 = null;
  const onTilt = (e) => {
    if (e.beta == null || ptr.mouse && matchMedia('(pointer:fine)').matches) return;
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    let gx = e.gamma, gy = e.beta - 40; if (ang === 90) [gx, gy] = [e.beta, -e.gamma - 40]; else if (ang === -90 || ang === 270) [gx, gy] = [-e.beta, e.gamma - 40];
    if (!tilt0) tilt0 = [gx, gy]; tilt0[0] += (gx - tilt0[0]) * .004; tilt0[1] += (gy - tilt0[1]) * .004; // drifts back to how you hold it
    ptr.x = clamp((gx - tilt0[0]) / 28, -.75, .75); ptr.y = clamp((gy - tilt0[1]) / 28, -.75, .75); ptr.last = tnow; ptr.tilt = true;
  };
  addEventListener('deviceorientation', onTilt, { passive: true });
  // iPhone only: Apple wants a yes before a page may read the tilt, so it is asked from a button, never on its own
  const DO = window.DeviceOrientationEvent, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && DO && typeof DO.requestPermission === 'function') {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'tilt'; b.textContent = 'Tilt to move';
    b.onclick = () => DO.requestPermission().catch(() => {}).then(() => b.remove());
    $('#bar').after(b);
  }
  addEventListener('pointerdown', (e) => { down = blocked(e.target) || reel.on ? null : [e.clientX, e.clientY]; }); // a tap that stops the film opens nothing
  addEventListener('click', (e) => {
    if (!down || blocked(e.target) || ui.busy || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const [x, y] = at(e);
    if (S > 8.9 && S < 13.6 && glass.ready) { const i = glass.pick(x, y); if (i >= 0) { wait = null; over = i; glass.hover = i; ui.open(i); } else ui.close(); }
    else if (S > 15.2 && S < 19.2 && sea) { const s = sea.pick(x, y), i = s ? SONGS.findIndex((k) => k.t.toLowerCase() === s.v.title.toLowerCase()) : -1; if (i >= 0) ui.open(i); }
  });

  // ---- one frame
  let vel = 0, wait = null, over = -1, slow = 0, frames = 0, lastT = 0, lastAlbum = '', lastR = -1, lastV = null, tick = -1, fixed = null;
  const tip = $('#tip'), bars = [...document.querySelectorAll('#sound b')], root = html.classList;
  const frame = (t, dt) => {
    tnow = t; const raw = fixed ?? scrollY / vh; vel = damp(vel, Math.abs(raw - S) / Math.max(dt, .001), 4, dt); S = raw;
    ptr.active = damp(ptr.active, t - ptr.last < 3.5 ? 1 : 0, 2.5, dt);
    audio.update(dt, reel.on || S > T.END - 1.2 ? 1 : vel); const level = audio.on ? audio.level : 0; if (!test) glass.intro = damp(glass.intro, 1, 1.1, dt);
    audio.bed(S < 4.13 ? 'fracture' : S < 6.7 ? 'shatter' : S < 14.1 ? 'memory' : S < 20.2 ? 'signal' : S < 24 ? 'quiet' : 'ash', S > 9 && S < 14.1 ? .5 : 1);
    const k = ptr.mouse || ptr.tilt ? 1 : .35, arg = { S, t, dt, pointer: { x: ptr.x * k, y: ptr.y * k }, active: ptr.active, level, T, live: !test };
    const u = stage.u; u.uTime.value = t % 600; let A, B = null, mix = 0;
    const inSea = S > T.S0 && sea, cm = cliff ? smooth(T.S1 - .35, T.S1 + .55, S) : 0;
    if (!inSea) {
      glass.update(arg); A = glass; u.uHor.value = .56;
      if (glass.ready) u.uRayPos.value.set(...glass.sun());
      u.uRays.value = glass.ready ? smooth(5.2, 6.6, S) * .9 * (1 - smooth(7.8, 8.7, S)) + smooth(T.W1 - 1.6, T.W1, S) * .8 : 0; u.uBloom.value = .5;
    } else {
      if (cliff && S > T.S1 - .4) cliff.update(arg);
      if (cm < 1) sea.update({ ...arg, horEnd: cliff ? cliff.hor : .5 });
      if (cm >= 1) A = cliff; else { A = sea; if (cm > 0) { B = cliff; mix = cm; } }
      u.uHor.value = cm >= 1 ? cliff.hor : sea.hor; u.uRays.value = 0; u.uBloom.value = cm >= 1 ? .22 : .6;
    }
    if (sea && (S > T.S1 + .6 || S < T.S0)) sea.pause();
    u.uWhite.value = smooth(T.W1 - .45, T.W1 - .02, S) * (1 - smooth(14.9, 15.3, S)); u.uLine.value = 1 - smooth(14.42, 14.95, S);
    u.uFlash.value = S > 4.1 && S < 4.5 ? Math.exp(-Math.abs(S - 4.2) * 22) * .55 : 0;
    stage.render(A, B, mix);

    // words
    for (const c of cues) {
      const on = S > c.a && S < c.b; if (on !== c.on) { c.on = on; c.e.classList.toggle('in', on); } if (!on) continue;
      const len = c.b - c.a, e = Math.min(.16, len * .28), i = c.a < 0 ? smooth(.2, .9, glass.intro) : smooth(c.a, c.a + e, S), o = 1 - smooth(c.b - e, c.b, S);
      c.e.style.setProperty('--o', c.w.length ? o : Math.min(i, o)); c.e.style.setProperty('--q', (S - c.a) / len);
      c.w.forEach((w, n) => w.style.setProperty('--wo', smooth(c.a + e * n * .45, c.a + e * (n * .45 + 1), S)));
    }
    root.toggle('past', S > .75); root.toggle('onwhite', S > T.W1 - .18 && S < 14.75);
    let ti = 0; PARTS.forEach((p, i) => { if (S >= p[1] - .9) ti = i; });
    if (ti !== tick) { ticks.forEach((a, i) => { a.classList.toggle('on', i === ti); i === ti ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); }); tick = ti; }

    // what is under the pointer, on the glass
    let h = over; if (ptr.moved || vel > .02 || !(S > 8.9 && S < 13.6) || ui.busy) { h = -1; ptr.moved = false; if (S > 8.9 && S < 13.6 && glass.ready && !ui.busy && ptr.mouse && ptr.sx >= 0 && !blocked(document.elementFromPoint(ptr.sx, ptr.sy))) h = glass.pick(ptr.x, ptr.y); }
    if (h !== over) {
      over = h; glass.hover = h; tip.classList.toggle('on', h >= 0); document.body.style.cursor = h >= 0 ? 'pointer' : '';
      if (h >= 0) { const s = SONGS[h]; tip.firstChild.textContent = s.t; tip.lastChild.textContent = `${album(s.al).title}, ${s.d.slice(0, 4)}`; wait = { h, at: tnow + .5 }; } else if (ui.cur < 0 || audio.playing !== SONGS[ui.cur].id) { audio.stopHook(); glass.playing = ui.cur; ui.playLabel(); }
    }
    if (wait && (wait.h !== over || over < 0)) wait = null;
    if (wait && tnow >= wait.at) { audio.hook(SONGS[wait.h].id).then(ui.playLabel); glass.playing = wait.h; wait = null; }
    if (h >= 0) tip.style.transform = `translate(${Math.min(ptr.sx + 18, innerWidth - 310)}px,${Math.min(ptr.sy + 20, innerHeight - 80)}px)`;
    if (S > 9.4 && S < 13.6 && glass.ready) { const s = SONGS[glass.songAt()]; if (s.al !== lastAlbum) { lastAlbum = s.al; const a = album(s.al); $('#al-t').textContent = a.title; $('#al-d').textContent = date(a.d || s.d); $('#al-img').src = `assets/covers/album-${a.cover || a.key}.webp`; } }
    if (inSea && sea.cur !== lastR) { lastR = sea.cur; const s = SONGS[lastR]; $('#rd-n').textContent = `${lastR + 1} of ${SONGS.length}, ${date(s.d)}`; $('#rd-t').textContent = s.t; }
    if (sea && sea.active !== lastV) { lastV = sea.active; $('.watch').classList.toggle('has', !!lastV); if (lastV) { $('#wt-t').textContent = lastV.v.title; $('#wt-a').href = 'https://www.youtube.com/watch?v=' + lastV.v.yt; } }
    if (audio.on) bars.forEach((b, i) => (b.style.height = 4 + 14 * clamp(level * (1 - i * .14) + .12 * Math.sin(t * (7 + i * 2) + i)) + 'px')); else if (bars[0].style.height) bars.forEach((b) => (b.style.height = ''));

    // keep it fluid on slower machines
    if (!test && !document.hidden && t - t0 > 3) { frames++; if (dt > .028) slow++; if (frames > 90) { if (slow > 45 && stage.quality > .5) { stage.quality *= .82; stage.resize(); } frames = 0; slow = 0; } }
  };
  let t0 = performance.now() / 1000;
  window.__esslll = { stage, glass, ui, audio, rest, get sea() { return sea; }, get cliff() { return cliff; },
    seek: (s, t = 5, n = 2, intro = 1) => { fixed = s; glass.intro = intro; for (let i = 0; i < n; i++) frame(t + i * .25, .25); },
    point: (x, y, on = 1) => { ptr.x = x; ptr.y = y; ptr.active = on; ptr.last = on ? 1e9 : -9; ptr.sx = (x + 1) / 2 * innerWidth; ptr.sy = (y + 1) / 2 * innerHeight; } };
  const want = !test && q.has('song') ? ui.find(q.get('song')) : -1; // a link to one song
  if (want >= 0) { ui.open(want); await rest; } // the loading picture stays until its pane can be shown
  html.classList.add('ready');
  if (test) { await rest; window.__ready = true; return; }
  const loop = (ms) => { const t = ms / 1000, dt = Math.min(.05, Math.max(.001, t - lastT)); lastT = t; reel.step(dt); lenis.raf(ms); frame(t, dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  if (want >= 0) requestAnimationFrame(() => requestAnimationFrame(() => { if (scrollY < 10) lenis.scrollTo(glass.focusOn(want) * vh, { immediate: true, force: true }); }));
}
