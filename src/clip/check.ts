/** Every frame of a clip, looked at before anybody renders it. */
import { type ClipProgram, FrameError } from './program.js'

/** A number that is none, in an attribute; in a text only NaN, since a label may well say "undefined". */
const BROKEN = /=\s*["'][^"']*?\b(NaN|undefined|Infinity)\b|>[^<]*\b(NaN)\b/
/** A frame stands still: what moves by itself never gets the time to, and a picture has no business running code. */
const MOVING =
  /<animate|<set[\s>/]|@keyframes|<script|<foreignObject|<iframe|<object|<embed|[\s/]srcdoc\s*=|[\s/]on[a-z]+\s*=|javascript\s*:/i
/** Also without quotes: the page that plays the clip reads its frames as HTML. */
const ATTR_VALUE = /=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g

/** Decodes numeric and common named HTML entities so obfuscated `javascript:` URLs are caught. */
function decodeEntities(text: string): string {
  const fromCode = (n: number) => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')
  return text
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => fromCode(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => fromCode(parseInt(dec, 10)))
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
}

function hasJavascriptUrl(frame: string): boolean {
  for (const match of frame.matchAll(ATTR_VALUE)) {
    const raw = match[1] ?? match[2] ?? match[3] ?? ''
    if (!raw.includes('&')) continue
    const decoded = [...decodeEntities(raw)].filter((ch) => ch.codePointAt(0)! > 32).join('')
    if (/javascript:/i.test(decoded)) return true
  }
  return false
}

const at = (t: number) => `frame(${Math.round(t * 1000) / 1000})`

function wrongWith(frame: unknown, t: number): string | undefined {
  if (typeof frame !== 'string' || !frame.trimStart().startsWith('<svg')) {
    const got = typeof frame === 'string' ? JSON.stringify(frame.slice(0, 40)) : typeof frame
    return `${at(t)} gives ${got}: it must give text that starts with <svg`
  }
  const broken = BROKEN.exec(frame)
  if (broken) {
    const around = frame.slice(Math.max(0, broken.index + broken[0].length - 60), broken.index + broken[0].length + 20)
    return `${at(t)} contains "${broken[1] ?? broken[2]}": …${around}… A number was missing where it was computed`
  }
  const moving = MOVING.exec(frame)
  if (moving)
    return `${at(t)} contains "${moving[0].trim()}": a frame is a still picture, so compute everything from t and leave animations, scripts and event handlers out`
  if (hasJavascriptUrl(frame))
    return `${at(t)} contains "javascript:": a frame is a still picture, so compute everything from t and leave animations, scripts and event handlers out`
  return undefined
}

/** All frames of a clip, as texts; throws a `FrameError` for the first that is none. */
export async function framesOf(program: ClipProgram): Promise<string[]> {
  const frames = await program.frames(program.times)
  frames.forEach((frame, i) => {
    const wrong = wrongWith(frame, program.times[i]!)
    if (wrong) throw new FrameError(wrong, undefined, program.times[i])
  })
  return frames as string[]
}
