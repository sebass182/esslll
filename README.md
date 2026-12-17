# ESSLLL website

One long scroll film in plain HTML, CSS and JavaScript (three.js and Lenis in `vendor/`, no build step).

## See it on your computer

```
node serve.js
```
Then open http://localhost:5280. Add `?still` to the address to see the version without animation (shown automatically to people who turn animations off, or whose device has no WebGL 2).

## Add a new song (3 steps)

1. Put the song's cover in the catalogue and run `node tools/build-songs.mjs`. It adds the song to `js/songs.js`, makes `assets/covers/<id>.webp` and rebuilds the cover atlas, so the song gets its own pane in the window and its own wave in the sea.
2. Run `node tools/build-audio.mjs <id>` to make its 12-second excerpt in `assets/hooks/<id>.mp3` and its wave in `assets/data/env.png`, then `node tools/pack-hooks.mjs`: the site plays the excerpts from one file per album in `assets/hooks/pack/` (the host allows at most 512 files).
3. If it is the new single, change `SINGLE` in `js/data.js` to its exact title. The cliff and its Spotify / Apple Music buttons follow.

The number of songs, the pace ("a new one every 4.6 days") and the lists update by themselves.

## Where to change things

| What | File |
|---|---|
| Links (Spotify, Apple Music, YouTube, Patreon) | `js/data.js`, and the footer in `index.html` |
| Words on screen | `index.html` (`data-a` / `data-b` = when each line comes and goes, in screens scrolled) |
| Colours and type | top of `css/style.css` |
| Music videos in the sea | `assets/video/videos.json` (+ `<slug>.mp4`, `<slug>-m.mp4`, `<slug>.webp`) |
| Background music per part | `assets/audio/*.mp3` and `beds.json` (loop points, volume) |
| The scenes | `js/gl/glass.js` (face, shards, cathedral, window), `sea.js`, `cliff.js` |

## Test hooks

Open `/?test`, then in the console: `__esslll.seek(11)` jumps to 11 screens; `__esslll.point(x, y)` places the pointer (-1..1).

The scripts in `tools/` and the `_wip/` folder stay on your computer: they are not in the GitHub repo.

## Put a change online

```
git add -A
git commit -m "What changed"
git push
```
GitHub Pages updates esslll.com about a minute later.

`_wip/` holds the concept, research and image backups; it is not part of the site.
