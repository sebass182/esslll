// "Play the film": the page scrolls by itself, slowly where there is something to read.
// Any wheel, click, touch or key gives the page back to the visitor.
import { damp } from './gl/util.js';

// [seconds, screens scrolled]
const PATH = [[0, 0], [2, .4], [4.2, 1.25], [6.4, 1.5], [8.6, 2.05], [11.2, 2.65], [14, 3.35], [16.8, 3.8], [19.4, 4.5], [22.4, 5.15], [25.6, 5.5],
  [29, 6.9], [33.2, 7.5], [36, 8.1], [39, 9.2], [42.4, 9.75], [52, 12.9], [54.8, 14], [57, 14.55], [60, 15.45], [63, 16], [72.5, 19.1], [75.5, 20.5], [78.5, 21.4], [83, 23]];
const LAST = PATH[PATH.length - 1];
const lerpPath = (x, from, to) => { // read the path at x, from one column to the other
  let i = 1; while (i < PATH.length - 1 && PATH[i][from] < x) i++;
  const a = PATH[i - 1], b = PATH[i], k = Math.min(1, Math.max(0, (x - a[from]) / (b[from] - a[from])));
  return a[to] + (b[to] - a[to]) * k;
};

export function createReel({ get, set, ready }) {
  const root = document.documentElement, btn = document.querySelector('#reel-stop'), KEYS = ['Escape', ' ', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Tab'];
  let t = 0, s = 0, lock = null;
  const onKey = (e) => KEYS.includes(e.key) && reel.stop();
  const listen = (on) => { const f = on ? addEventListener : removeEventListener; f('wheel', reel.stop, { passive: true }); f('pointerdown', reel.stop); f('keydown', onKey); };
  const reel = {
    on: false,
    start() {
      reel.on = true; s = get(); t = lerpPath(s, 1, 0); btn.hidden = false; root.classList.add('reel'); listen(true);
      navigator.wakeLock?.request('screen').then((l) => (reel.on ? (lock = l) : l.release())).catch(() => {}); // the screen stays on
    },
    stop() {
      if (!reel.on) return;
      reel.on = false; btn.hidden = true; root.classList.remove('reel'); listen(false); lock?.release().catch(() => {}); lock = null;
    },
    step(dt) {
      if (!reel.on) return;
      if (lerpPath(t + dt, 0, 1) < 13.8 || ready()) t += dt; // wait if the sea and the cliff are not loaded yet
      s = damp(s, lerpPath(t, 0, 1), 4, dt); set(s);
      if (t >= LAST[0] && LAST[1] - s < .02) reel.stop();
    },
  };
  return reel;
}
