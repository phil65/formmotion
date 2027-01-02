/** Every frame of a clip, looked at before anybody renders it. */
import { type ClipProgram, FrameError } from './program.js'

/** A number that is none, in an attribute; in a text only NaN, since a label may well say "undefined". */
const BROKEN = /=\s*["'][^"']*?\b(NaN|undefined|Infinity)\b|>[^<]*\b(NaN)\b/
/** A frame stands still: what moves by itself never gets the time to, and a picture has no business running code. */
const MOVING =
  /<animate|<set[\s>/]|<style(?:(?!<\/style)[^])*?@keyframes|<script|<foreignObject|<iframe|<object|<embed/i
const TAG = /<[a-z][^\s/>]*/gi
/** One attribute as the page that plays the clip reads it, which is as HTML: a value needs no quotes. */
const ATTRIBUTE = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y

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

/** What would run code: an attribute, never a text, as a label may well say "JavaScript: 40%" or "case one = 3". */
function codeIn(frame: string): string | undefined {
  for (const tag of frame.matchAll(TAG)) {
    ATTRIBUTE.lastIndex = tag.index + tag[0].length
    for (let found = ATTRIBUTE.exec(frame); found; found = ATTRIBUTE.exec(frame)) {
      const name = found[1]!.toLowerCase()
      if (/^on[a-z]/.test(name) || name === 'srcdoc') return `${name}=`
      if (!/^(xlink:)?href$|^(src|action|formaction)$/.test(name)) continue
      const value = decodeEntities(found[2] ?? found[3] ?? found[4] ?? '')
      const url = [...value].filter((ch) => ch.codePointAt(0)! > 32).join('')
      if (/^javascript:/i.test(url)) return 'javascript:'
    }
  }
  return undefined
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
  const moving = MOVING.exec(frame)?.[0] ?? codeIn(frame)
  if (moving)
    return `${at(t)} contains "${moving.startsWith('<style') ? '@keyframes' : moving.trim()}": a frame is a still picture, so compute everything from t and leave animations, scripts and event handlers out`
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
