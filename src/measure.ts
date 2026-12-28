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
  const fill = (limit: number) => {
    const lines: string[] = []
    for (const word of words) {
      const last = lines.at(-1)
      const longer = last === undefined ? word : `${last} ${word}`
      if (last !== undefined && measure(longer, size, options) <= limit) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    return lines
  }
  let best = fill(max)
  // One line cannot be filled more evenly, and without this a very large `max` would be walked down in steps of 8.
  if (best.length < 2) return best
  for (let limit = max - 8; limit > 40; limit -= 8) {
    const lines = fill(limit)
    if (lines.length > best.length) break
    best = lines
  }
  return best
}
