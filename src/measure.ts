/**
 * How wide a text will be, without a page to ask: an estimate from the widths of letters in the system fonts the
 * drawings use. Rather too wide than too narrow, so that a label fits its box on every machine.
 */

export interface TextOptions {
  bold?: boolean
  /** `mono`: every letter as wide as the next. */
  font?: 'sans' | 'mono'
}

const MONO = 0.61
const NARROW = "iljI.,:;'|!"
const SLIM = ' ftr()[]{}-/\\"`*'
const WIDE = 'mwMW@%'

/** In parts of the font size. */
function letter(char: string): number {
  const code = char.codePointAt(0)!
  if (code >= 0x1f000) return 1.35
  if (code >= 0x2e80) return 1
  if (NARROW.includes(char)) return 0.27
  if (SLIM.includes(char)) return 0.36
  if (WIDE.includes(char)) return 0.88
  if (char >= 'A' && char <= 'Z') return 0.66
  return 0.565
}

/** The width of one line of text in px at this font size. */
export function measure(text: string, size: number, { bold = false, font = 'sans' }: TextOptions = {}): number {
  if (font === 'mono') return [...text].length * MONO * size
  let em = 0
  for (const char of text) em += letter(char)
  return em * size * (bold ? 1.07 : 1.02)
}

/** The words of a text in lines of at most `max` px, as evenly filled as that number of lines allows. */
export function wrap(text: string, max: number, size: number, options: TextOptions = {}): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const widths = words.map((word) => measure(word, size, options))
  const space = measure(' ', size, options)
  const fill = (limit: number) => {
    const lines: string[] = []
    let current = 0
    for (let i = 0; i < words.length; i++) {
      const word = words[i]!
      const width = widths[i]!
      if (lines.length && current + space + width <= limit) {
        lines[lines.length - 1] += ` ${word}`
        current += space + width
      } else {
        lines.push(word)
        current = width
      }
    }
    return lines
  }
  let best = fill(max)
  if (best.length < 2) return best
  let lo = Math.max(40, Math.max(...widths))
  let hi = Math.min(max, widths.reduce((a, b) => a + b, 0) + space * (words.length - 1))
  if (hi <= lo) return best
  // binary search in at most 20 steps: bounded even for huge widths where a fixed step would loop forever
  for (let i = 0; i < 20 && hi - lo > 4; i++) {
    const mid = (lo + hi) / 2
    const lines = fill(mid)
    if (lines.length <= best.length) {
      best = lines
      hi = mid
    } else lo = mid
  }
  return best
}
