/** The colours: a palette per theme, and names like `green/20` made into CSS. */
import type { Obj } from './input.js'
import type { Messages } from './messages.js'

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
}

function withAccent(palette: Palette, accent: unknown): Palette {
  if (!accent) return { ...palette }
  const given = String(accent)
  return { ...palette, accent: Object.hasOwn(palette, given) ? palette[given]! : given }
}

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color)
const withAlpha = (hex: string, percent: number) =>
  hex +
  Math.round((percent / 100) * 255)
    .toString(16)
    .padStart(2, '0')

const painter =
  (palette: Palette, auto: boolean): Paint =>
  (c) => {
    if (c === undefined || c === null || c === 'none') return 'none'
    const [name, alpha] = String(c).split('/') as [string, string | undefined]
    const percent = alpha === undefined ? undefined : Number(alpha)
    if (!Object.hasOwn(palette, name))
      return percent !== undefined && isHex(name) ? withAlpha(name, percent) : String(c)
    if (auto)
      return percent === undefined ? `var(--${name})` : `color-mix(in srgb,var(--${name}) ${percent}%,transparent)`
    const color = palette[name]!
    return percent === undefined || !isHex(color) ? color : withAlpha(color, percent)
  }

export function readTheme(d: Obj, { err }: Messages): Theme {
  const name = d.theme ?? 'dark'
  if (!['dark', 'light', 'auto'].includes(name)) err(`theme: "${name}" is none of dark, light, auto`)
  const auto = name === 'auto'
  const palette = withAccent(name === 'light' || auto ? LIGHT : DARK, d.accent)
  return { auto, palette, dark: withAccent(DARK, d.accent), paint: painter(palette, auto) }
}
