# Clips as programs

A clip is a function of time: for every moment it gives the whole picture as one SVG, as text. A tool calls it once for
every frame, checks each one and writes a page that plays the clip; a second step makes a video of that page.

```bash
formmotion name.clip.js            # name.html beside it; --check writes nothing; --frames folder: every frame as SVG
```

`name.clip.js` (or `.clip.ts`) is plain JavaScript without packages:

```js
export const clip = { size: [1280, 720], seconds: 8, fps: 30 }

export function frame(t) {
  const x = 100 + 200 * t
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
<rect width="1280" height="720" fill="#101418"/><circle cx="${x}" cy="360" r="40" fill="#ff6b35"/></svg>`
}
```

- `t` runs from 0 to `clip.seconds`; there is a frame every 1/fps and one at the end. `fps` is 30 when left out.
- Every frame is a still picture: no `<animate>`, no `@keyframes`, no `<script>`. Whatever moves is computed from `t`.
  Loops, helpers and maths are welcome wherever they save writing.
- The file runs in a sandbox: no imports, no clock, no `Math.random`. The same file always gives the same frames.
- `frame(t)` depends on `t` alone. It is called for many moments in one run and in no promised order, and what the
  file remembers between calls is lost between runs: keep no state, compute it from `t`.
- `measure(text, size, {bold, font: 'mono'})` gives the width of a text in px (an estimate, rather too wide) and
  `wrap(text, max, size)` its lines: use them instead of guessing where a word ends.
- Escape `<` and `&` in texts that come from data (`&lt;`, `&amp;`).

It prints `ok …` with the size, length and number of frames, or one error that names the line and the moment, such as
`error: name.clip.js:12: x is not defined (at 3.2 s)`, or `frame(3.2) contains "NaN"`.

Then look at it and make the video (both lines are printed after `ok`):

```bash
uvx framesheet inspect name.html --duration 8 --size 1280x720 --out fs   # twelve moments as one picture, and checks
uv run <the package's scripts/clip.py> name.html -o name.mp4             # needs ffmpeg
```
