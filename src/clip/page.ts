/** A clip as one page that plays it: every frame is in it, so it shows exactly what the program gave. */
import type { Clip } from './program.js'

/** A frame that is the same as the one before is written once. */
function unique(frames: readonly string[]): { texts: string[]; which: number[] } {
  const texts: string[] = []
  const which = frames.map((frame) => {
    if (texts.at(-1) !== frame) texts.push(frame)
    return texts.length - 1
  })
  return { texts, which }
}

const inScript = (value: unknown) => JSON.stringify(value).replaceAll('<', '\\u003c')
const inAttribute = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const PLAYER = `
const { clip, texts, which } = JSON.parse(document.getElementById('clip-data').textContent)
const stage = document.getElementById('stage')
let shown = -1
globalThis.__draw = (t) => {
  if (!which.length) return
  const last = which.length - 1
  // the last frame is the end, however little of a whole frame a short clip has
  const frame = which[t >= clip.seconds ? last : Math.min(last, Math.max(0, Math.round(t * clip.fps)))]
  if (frame !== shown) { stage.innerHTML = texts[frame]; shown = frame }
}
let start = performance.now()
const tick = () => { __draw((performance.now() - start) / 1000); requestAnimationFrame(tick) }
stage.onclick = () => { start = performance.now() }
if (location.hash.includes('manual')) __draw(0); else tick()
`
/** SHA-256 of `PLAYER`: only this fixed player script runs, nothing a frame brings along, and nothing from elsewhere. */
const PLAYER_HASH = 'sha256-mrZpz0qF7/bQYLBtqdUi2pTZ7iEMysLmJ9HKvDxwbeU='
const POLICY = `default-src 'none'; script-src '${PLAYER_HASH}'; style-src 'unsafe-inline'; img-src data:; font-src data:; frame-src 'none'; object-src 'none'`

/**
 * The page plays once and stays at the end; a click plays it again. With `#manual` at the end of its address it stands
 * still and `__draw(seconds)` shows a moment: that is how a renderer takes its pictures.
 */
export function pageOf(clip: Clip, frames: readonly string[], title = 'clip'): string {
  const { texts, which } = unique(frames)
  const [width, height] = clip.size
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${inAttribute(title)}</title>
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="formmotion-clip" content="${inAttribute(JSON.stringify({ ...clip, frames: frames.length }))}">
<style>html,body{margin:0;overflow:hidden;background:#000}svg{display:block}</style></head>
<body><div id="stage" style="width:${width}px;height:${height}px"></div><script id="clip-data" type="application/json">${inScript({ clip, texts, which })}</script><script>${PLAYER}</script></body></html>
`
}
