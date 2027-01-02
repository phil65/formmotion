/** The colours: a palette per theme, and names like `green/20` made into CSS. */
import { isObj, type Obj } from './input.js'
import type { Messages } from './messages.js'
import { isCssValue } from './text.js'

type Palette = Record<string, string>

const DARK: Palette = {
  bg: '#0d1117',
  border: '#30363d',
  panel: '#161b22',
  line: '#4b5563',
  text: '#e6edf3',
  muted: '#8b949e',
  accent: '#58a6ff',
  blue: '#58a6ff',
  green: '#3fb950',
  red: '#f85149',
  yellow: '#d29922',
  purple: '#bc8cff',
  orange: '#f0883e',
  pink: '#f778ba',
  teal: '#39c5cf',
}
const LIGHT: Palette = {
  bg: '#ffffff',
  border: '#d0d7de',
  panel: '#f6f8fa',
  line: '#8c959f',
  text: '#1f2328',
  muted: '#59636e',
  accent: '#0969da',
  blue: '#0969da',
  green: '#1a7f37',
  red: '#cf222e',
  yellow: '#9a6700',
  purple: '#8250df',
  orange: '#bc4c00',
  pink: '#bf3989',
  teal: '#1b7c83',
}

/** A colour as CSS: a name of the palette or any CSS colour, `/20` behind it for 20 % opaque. */
export type Paint = (color: unknown) => string

export interface Theme {
  /** `theme: auto`: no card of its own, the colours are CSS variables that follow the page. */
  auto: boolean
  palette: Palette
  /** What `auto` turns to on a dark page. */
  dark: Palette
  paint: Paint
  /** The fill of the card where it is more than `bg`: colours that run into each other. */
  card?: unknown
}

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color)

/** A colour that lets through what is behind it. */
const faded = (color: string, percent: number) =>
  isHex(color)
    ? color +
      Math.round((percent / 100) * 255)
        .toString(16)
        .padStart(2, '0')
    : `color-mix(in srgb,${color} ${percent}%,transparent)`

/** The colour half way between two. */
const mixed = (a: string, b: string) => {
  if (a === b) return a
  if (!isHex(a) || !isHex(b)) return `color-mix(in srgb,${a},${b})`
  const part = (i: number) =>
    Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2)
      .toString(16)
      .padStart(2, '0')
  return `#${part(1)}${part(3)}${part(5)}`
}

/** `green/20`: the colour, and what stands behind the last slash that is not inside brackets. */
const OPACITY = /^(.*)\/([^/)]*)$/

/** The colour for an area that has this one as its border: 14 % of it, unless it says itself how opaque it is. */
export const tinted = (color: unknown) => (OPACITY.test(String(color)) ? color : `${color}/14`)

/** In a colour a string stands only inside a function, as in `url("#id")`. */
const isCssColour = (text: string) => isCssValue(text) && !/^[^(]*["']/.test(text)

/** `err` hears of a colour that cannot be used as CSS, or an opacity that is none. */
const painter =
  (palette: Palette, auto: boolean, wrongOpacity: (color: string) => void, wrongCss: (color: string) => void): Paint =>
  (c) => {
    if (c === undefined || c === null) return 'none'
    const text = String(c)
    if (!isCssColour(text)) {
      wrongCss(text)
      return 'none'
    }
    const [, name, alpha] = OPACITY.exec(text) ?? [undefined, text, undefined]
    if (name === 'none') return 'none'
    const percent = alpha === undefined ? 100 : alpha.trim() === '' ? NaN : Number(alpha)
    if (!(percent >= 0 && percent <= 100)) wrongOpacity(text)
    const color = !Object.hasOwn(palette, name!) ? name! : auto ? `var(--${name})` : palette[name!]!
    return alpha === undefined ? color : faded(color, percent)
  }

export function readTheme(d: Obj, { err }: Messages): Theme {
  const name = d.theme ?? 'dark'
  if (!['dark', 'light', 'auto'].includes(name)) err(`theme: "${name}" is none of dark, light, auto`)
  const auto = name === 'auto'
  const told = new Set<string>()
  const wrongOpacity = (color: string) => {
    if (!told.has(color))
      err(`color "${color}": behind the "/" stands how opaque it is in percent, from 0 to 100, like "red/20"`)
    told.add(color)
  }
  const wrongCss = (color: string) => {
    if (!told.has(color))
      err(
        `color "${color}": a CSS colour cannot contain <, >, {, }, ; or a quote outside of url(…) — write a name or colour like "#58a6ff"`,
      )
    told.add(color)
  }
  const withAccent = (palette: Palette): Palette =>
    d.accent ? { ...palette, accent: painter(palette, false, wrongOpacity, wrongCss)(d.accent) } : palette
  const own = withAccent(name === 'light' || auto ? LIGHT : DARK)
  if (d.background !== undefined && auto)
    err(
      'background: with theme: auto the page is the background; write theme: dark or light to give the drawing its own',
    )
  const badBackground =
    !auto &&
    d.background !== undefined &&
    d.background !== null &&
    typeof d.background !== 'string' &&
    !isObj(d.background) &&
    !Array.isArray(d.background)
  if (badBackground) err('background: write a colour like "#dcf0fb" or a gradient like {down: [blue, "#05070d"]}')
  // the background is what `bg` names from then on: of colours that run into each other, the one in the middle
  const paintOwn = painter(own, false, wrongOpacity, wrongCss)
  const stops = isObj(d.background) ? Object.values(d.background).flat() : badBackground ? [] : [d.background]
  const colours = stops.every((stop) => typeof stop === 'string') ? stops.map(paintOwn) : []
  const [a, b] = [colours[Math.floor((colours.length - 1) / 2)], colours[Math.ceil((colours.length - 1) / 2)]]
  const middle = a === undefined || b === undefined || d.background === undefined || auto ? undefined : mixed(a, b)
  const palette = middle ? { ...own, bg: middle } : own
  // the card itself has the colours as they were: `bg` among them is the theme's
  const way = isObj(d.background) ? Object.keys(d.background) : []
  const card = badBackground
    ? undefined
    : !isObj(d.background) || !middle || way.length !== 1
      ? d.background
      : { [way[0]!]: colours }
  return { auto, palette, dark: withAccent(DARK), paint: painter(palette, auto, wrongOpacity, wrongCss), card }
}
