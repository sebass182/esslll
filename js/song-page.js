// The excerpt and share buttons of a song page.
const play = document.querySelector('[data-play]');
if (play) {
  const { src, start, len } = play.dataset, a = new Audio(), from = +start, to = +start + +len;
  a.preload = 'none'; a.src = `${src}#t=${from},${to}`;
  const label = (on) => (play.textContent = on ? 'Stop' : 'Play excerpt');
  a.onplay = () => label(true); a.onpause = () => label(false);
  a.ontimeupdate = () => { if (a.currentTime >= to) a.pause(); };
  play.onclick = () => {
    if (!a.paused) return a.pause();
    if (a.currentTime >= to - .2 || a.currentTime < from - .2) a.currentTime = from;
    a.play().catch(() => label(false));
  };
}

const share = document.querySelector('[data-share]');
if (share) {
  const url = document.querySelector('link[rel=canonical]').href, touch = navigator.share && matchMedia('(pointer:coarse)').matches;
  if (touch) share.textContent = 'Share';
  share.onclick = async () => {
    if (touch) return navigator.share({ title: share.dataset.title, url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); share.textContent = 'Link copied'; } catch { share.textContent = url; }
    setTimeout(() => (share.textContent = 'Copy link'), 2500);
  };
}
