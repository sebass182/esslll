// Sound is off until the visitor asks for it. Each part of the page has its own excerpt; a pane plays its song.
import { clamp, lerp } from './gl/util.js';
import { SONGS } from './songs.js';
import { pickSingle } from './data.js';

export function createAudio() {
  let ctx, master, lp, bus, hookBus, an, buf, beds = {}, cur = null, curName = null, curVol = 1, hook = null, hookId = null, muffle = 1;
  let packs = null; // where each excerpt sits in its album file
  // [file, start]: in the album file, or else Apple's preview (songs added by the release check)
  const where = (id) => (packs ||= fetch('assets/hooks/pack/index.json').then((r) => r.json()).catch(() => ({}))).then((j) => {
    if (j[id]) return ['assets/hooks/pack/' + j[id][0], j[id][1]];
    const s = SONGS.find((x) => x.id === id); return s && s.pv ? [s.pv, 0] : null;
  });
  const cache = new Map(), api = { on: false, level: 0, playing: null, onEnd: null };

  const info = fetch('assets/audio/beds.json').then((r) => r.json()).then((j) => {
    const list = Array.isArray(j) ? j : Object.entries(j.beds || j).map(([k, v]) => ({ name: k, ...v }));
    for (const b of list) { const f = (b.file || b.name + '.mp3').split('/').pop(); beds[f.replace('.mp3', '')] = { ...b, file: f, url: 'assets/audio/' + f }; }
    const one = pickSingle(SONGS); // the cliff plays the newest single, even one the loops were not cut from
    if (one.pv && beds.quiet && beds.quiet.song !== one.id) beds.quiet = { url: one.pv, gain: .9 };
  }).catch(() => {});
  const load = (url) => {
    if (!cache.has(url)) cache.set(url, fetch(url).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then((b) => ctx.decodeAudioData(b)).catch(() => { cache.delete(url); return null; }));
    return cache.get(url);
  };
  const boot = () => {
    if (ctx) return;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    an = ctx.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.frequencyBinCount);
    lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000;
    bus = ctx.createGain(); hookBus = ctx.createGain();
    bus.connect(lp); lp.connect(master); hookBus.connect(master); master.connect(an); an.connect(ctx.destination);
  };
  const ramp = (p, v, s) => { const n = ctx.currentTime; p.cancelScheduledValues(n); p.setValueAtTime(p.value, n); p.linearRampToValueAtTime(v, n + s); };

  api.toggle = async (v = !api.on) => {
    boot(); api.on = v;
    if (v) await ctx.resume();
    ramp(master.gain, v ? .85 : 0, v ? .6 : .25);
    if (v && curName) { const n = curName; curName = null; api.bed(n, curVol); }
    if (!v) api.stopHook();
  };

  api.bed = async (name, vol = 1) => { // crossfade to the excerpt of this part
    curVol = vol;
    if (name === curName) { if (cur && cur.name === name && cur.vol !== vol) { cur.vol = vol; ramp(cur.g.gain, vol * cur.k, .8); } return; }
    curName = name; if (!api.on) return;
    await info; const b = beds[name], a = b && await load(b.url);
    if (!a || curName !== name || !api.on || (cur && cur.name === name)) return;
    if (name === 'fracture' && beds.shatter) load(beds.shatter.url); // ready for the hit
    const hard = name === 'shatter', s = ctx.createBufferSource(), g = ctx.createGain(), now = ctx.currentTime;
    s.buffer = a; s.loop = true; s.loopStart = b.loopStart || 0; s.loopEnd = b.loopEnd || a.duration; g.gain.value = 0; s.connect(g); g.connect(bus); s.start(0, b.loopStart || 0);
    const old = cur, k = b.gain > 0 && b.gain < 3 ? b.gain : 1; cur = { s, g, name, k, vol: curVol };
    if (hard) g.gain.setValueAtTime(curVol * k, now); else ramp(g.gain, curVol * k, 1.4);
    if (old) {
      if (hard) { old.s.playbackRate.setValueAtTime(1, now); old.s.playbackRate.linearRampToValueAtTime(.2, now + .3); ramp(old.g.gain, 0, .3); old.s.stop(now + .35); }
      else { ramp(old.g.gain, 0, 1.4); old.s.stop(now + 1.5); }
    }
  };

  api.hook = async (id) => { // excerpt of one song
    if (!api.on || id === hookId) return;
    hookId = id; const at = await where(id), a = at && await load(at[0]);
    if (!a || hookId !== id || !api.on) return;
    const old = hook, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = a; g.gain.value = 0; s.connect(g); g.connect(hookBus); s.start(0, at[1], 12); ramp(g.gain, 1, .03);
    hook = { s, g, id }; api.playing = id;
    s.onended = () => { if (hook && hook.s === s) { hook = null; hookId = null; api.playing = null; ramp(bus.gain, 1, 1); api.onEnd && api.onEnd(id); } };
    if (old) { old.s.onended = null; ramp(old.g.gain, 0, .12); old.s.stop(ctx.currentTime + .15); }
    ramp(bus.gain, 0, .25);
  };
  api.stopHook = () => {
    hookId = null; api.playing = null; if (!hook) return;
    const h = hook; hook = null; h.s.onended = null; ramp(h.g.gain, 0, .35); h.s.stop(ctx.currentTime + .4); ramp(bus.gain, 1, .9);
  };

  api.update = (dt, speed) => {
    if (!ctx || !api.on) { api.level *= Math.exp(-dt * 3); return; }
    muffle = lerp(muffle, clamp(.35 + speed * 2.2), 1 - Math.exp(-dt * 1.2)); // the music opens up while you move
    lp.frequency.setTargetAtTime(700 * Math.pow(26, muffle), ctx.currentTime, .12);
    an.getByteFrequencyData(buf); let s = 0; for (let i = 1; i < 9; i++) s += buf[i];
    const v = clamp((s / 8 / 255 - .45) * 2); api.level = v > api.level ? v : lerp(api.level, v, 1 - Math.exp(-dt * 7));
  };
  document.addEventListener('visibilitychange', () => { if (ctx && api.on) document.hidden ? ctx.suspend() : ctx.resume(); });
  return api;
}
