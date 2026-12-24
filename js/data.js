// Everything you may want to change by hand. Songs live in js/songs.js (made by tools/build-songs.mjs).
export const LINKS = {
  spotify: 'https://open.spotify.com/artist/0sEzTA4c680qMAoAYkpGP1',
  apple: 'https://music.apple.com/us/artist/esslll/1726983059',
  youtube: 'https://www.youtube.com/@ESSLL_MUSIC',
  patreon: 'https://www.patreon.com/cw/ESSLLL_MUSIC',
};
// The single shown on the cliff. Empty = always the newest one. To force another song, type its title (as in js/songs.js).
export const SINGLE = '';
export const pickSingle = (songs) => (SINGLE && songs.find((s) => s.t === SINGLE))
  || songs.filter((s) => s.al === 'a17' || s.al === 'fr').reduce((a, b) => (!a || b.d >= a.d ? b : a), null) || songs[songs.length - 1];
// Where each part begins, in screens scrolled. Keep in step with --len in index.html.
export const T = { W1: 14, S0: 14.2, S1: 20, Q1: 99, END: 23 }; // the page stops at END (the cape in the wind); Q1 would start the ash
export const PARTS = [['Fracture', 0], ['Memory', 5.9], ['The window', 9.3], ['Signal noise', 15.6], ['Disappear Quietly', 21.4]];
