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

/** The letters of a text added to `before`, in parts of the font size; of `mono` they are only counted. */
function added(before: number, text: string, { font }: TextOptions): number {
  if (font === 'mono') return before + [...text].length
  let em = before
  for (const char of text) em += letter(char)
  return em
}

const inPx = (em: number, size: number, { bold = false, font }: TextOptions) =>
  font === 'mono' ? em * MONO * size : em * size * (bold ? 1.07 : 1.02)

/** The width of one line of text in px at this font size. */
export const measure = (text: string, size: number, options: TextOptions = {}): number =>
  inPx(added(0, text, options), size, options)

/** How much narrower each try of `wrap` is, and the width it does not go below. */
const STEP = 8
const NARROWEST = 40

/** The words of a text in lines of at most `max` px, as evenly filled as that number of lines allows. */
export function wrap(text: string, max: number, size: number, options: TextOptions = {}): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const fill = (limit: number) => {
    const lines: string[] = []
    // added up letter by letter as `measure` does: a text as wide as `max` says `measure` fits one line
    let em = 0
    for (const word of words) {
      const longer = added(em, ` ${word}`, options)
      if (lines.length && inPx(longer, size, options) <= limit) {
        lines[lines.length - 1] += ` ${word}`
        em = longer
      } else {
        lines.push(word)
        em = added(0, word, options)
      }
    }
    return lines
  }
  let best = fill(max)
  if (best.length < 2) return best
  // the last step at which there are no more lines: halved each time, or a huge `max` would be walked down for ever
  let [fits, over] = [0, Math.max(1, Math.ceil((max - NARROWEST) / STEP))]
  for (;;) {
    const middle = Math.floor((fits + over) / 2)
    if (middle <= fits || middle >= over) return best
    const lines = fill(max - middle * STEP)
    if (lines.length > best.length) over = middle
    else [best, fits] = [lines, middle]
  }
}
