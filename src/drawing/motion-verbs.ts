/** One function per verb of `motion` that is about single things; `flow` runs along edges and is in `motion.ts`. */
import type { Obj } from './input.js'
import { haloBehind, movable, type Stage } from './sheet.js'
import type { Target } from './targets.js'
import { BAD_CSS, short } from './text.js'
import { isMove } from './timeline.js'

/** One entry of `motion`, for one of the things it names. */
export interface Turn {
  /** The entry as it is written. */
  m: Obj
  where: string
  /** Seconds per round. */
  dur: number
  /** How far this one is behind the first. */
  offset: number
  /** The delay that makes its rounds be under way at the start: never above 0. */
  delay: string
}
type Verb = (x: Target, turn: Turn, stage: Stage) => void

const CSS_PROP = /^[a-zA-Z-][a-zA-Z0-9-]*$/

function readEase(m: Obj, fallback: string, where: string, err: (text: string) => void): string {
  if (m.ease === undefined) return fallback
  const value = String(m.ease)
  if (BAD_CSS.test(value)) {
    err(`${where}.ease: "${value}" is no CSS easing; write e.g. linear, ease-in-out or cubic-bezier(...)`)
    return fallback
  }
  return value
}

const glow: Verb = (x, { m, where, dur }, stage) => {
  if (!x.box) return stage.err(`${where}: glow needs a node or a rect, circle or ellipse`)
  const id = haloBehind(x.box, m.color, stage)
  stage.sheet.play(id, '0%,100%{opacity:.35}50%{opacity:1}', `${short(dur)}s ease-in-out infinite`)
}

const pulse: Verb = (x, { m, where, dur, delay }, { err, num, sheet }) =>
  sheet.play(
    movable(x),
    `0%,100%{scale:1}50%{scale:${num(m.scale, 1.06, where)}}`,
    `${short(dur)}s ${readEase(m, 'ease-in-out', where, err)} ${delay} infinite`,
  )

/**
 * A part of the thing's own opacity, as CSS. A rule that is there already (a step's) keeps the thing as pale as it is,
 * and this one goes around it: then it is a part of 1.
 */
function partOf(part: number, x: Target, { sheet, opacityOf }: Stage): string | number {
  const own = sheet.faded.has(x.el) ? 1 : Number(opacityOf(x.el)) || 1
  return own === 1 ? part : short(part * own)
}

const blink: Verb = (x, { m, where, dur, delay }, stage) =>
  stage.sheet.fade(
    x.el,
    `0%,100%{opacity:${partOf(1, x, stage)}}50%{opacity:${partOf(stage.num(m.to, 0.3, where), x, stage)}}`,
    `${short(dur)}s ${readEase(m, 'ease-in-out', where, stage.err)} ${delay} infinite`,
  )

const flash: Verb = (x, { m, where, dur, delay }, stage) => {
  const { num, sheet } = stage
  const [full, low] = [partOf(1, x, stage), partOf(num(m.low, 0.25, where), x, stage)]
  const decay = Math.min(95, Math.max(5, (num(m.decay, dur / 2, where) / dur) * 100))
  sheet.fade(
    x.el,
    `0%{opacity:${full}}${short(decay)}%,100%{opacity:${low}}`,
    `${short(dur)}s ease-out ${delay} infinite`,
  )
}

const spin: Verb = (x, { m, dur, delay }, { sheet }) =>
  sheet.play(movable(x), `to{rotate:${m.reverse ? -360 : 360}deg}`, `${short(dur)}s linear ${delay} infinite`)

const move: Verb = (x, { m, where, dur, delay }, { err, nums, sheet }) => {
  const by = nums(m.by, 2, where, 'move: id, by: [dx, dy]')
  if (!by) return
  const there = `{translate:${short(by[0]!)}px ${short(by[1]!)}px}`
  const [keyframes, ease] = m.yoyo
    ? [`0%,100%{translate:0 0}50%${there}`, readEase(m, 'ease-in-out', where, err)]
    : [`from{translate:0 0}to${there}`, readEase(m, 'linear', where, err)]
  sheet.play(movable(x), keyframes, `${short(dur)}s ${ease} ${delay} infinite`)
}

const dash: Verb = (x, { m, where, dur }, { err, sheet }) => {
  if (!x.pathEl) return err(`${where}: dash runs along edges or along a path or line with an id`)
  // dashes of its own keep their pattern and move on by one round of it: anything else would hop
  const period = x.period ?? 11
  sheet.play(
    x.pathEl,
    `to{stroke-dashoffset:${short(m.reverse ? period : -period)}}`,
    `${short(dur)}s linear infinite`,
    x.period === undefined ? 'stroke-dasharray:5 6' : undefined,
  )
}

/** Numbers get the unit their property needs: degrees for `rotate`, pixels for `translate`. */
function withUnit(prop: string, v: unknown): unknown {
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'number' && prop === 'translate' ? `${x}px` : x)).join(' ')
  return typeof v === 'number' && prop === 'rotate' ? `${v}deg` : v
}

const anim: Verb = (x, { m, where, dur, offset, delay }, { err, num, sheet }) => {
  const { prop } = m
  const values: unknown[] = Array.isArray(m.values) ? [...m.values] : []
  if (typeof prop !== 'string' || values.length < 2)
    return err(`${where}: write it as {anim: id, prop: opacity, values: [0, 1, 0], dur: 2}`)
  if (!CSS_PROP.test(prop))
    return err(`${where}.prop: "${prop}" is no CSS property name; write e.g. opacity, rotate, translate or scale`)
  let times: number[] = Array.isArray(m.times) ? m.times.map(Number) : values.map((_, k) => k / (values.length - 1))
  if (m.at !== undefined) {
    if (m.times !== undefined)
      return err(`${where}: write the moments as at (seconds) or as times (parts of a round), not both`)
    const at: number[] = Array.isArray(m.at) ? m.at.map(Number) : []
    if (
      at.length !== values.length ||
      at.some((time, k) => !(time >= 0 && time <= dur + 1e-9) || time < (at[k - 1] ?? 0))
    )
      return err(
        `${where}: at needs a moment in seconds for each of the ${values.length} values, rising, none after the round is over (dur: ${short(dur)}), like at: [1, 1.6, 4]`,
      )
    // the first value is there from the start of a round, the last one to its end
    const [early, late] = [at[0]! > 0, at.at(-1)! < dur]
    times = [...(early ? [0] : []), ...at.map((time) => Math.min(1, time / dur)), ...(late ? [1] : [])]
    if (early) values.unshift(values[0])
    if (late) values.push(values.at(-1))
  }
  if (times.length !== values.length)
    return err(`${where}: times needs as many entries as values (${values.length}), from 0 to 1`)
  if (times.some((time, k) => !(time >= 0 && time <= 1) || time < (times[k - 1] ?? 0)))
    return err(`${where}: times are parts of a round, rising from 0 to 1, like times: [0, 0.2, 1]`)
  const formatted = values.map((v) => String(withUnit(prop, v)))
  const bad = formatted.find((text) => BAD_CSS.test(text))
  if (bad !== undefined)
    return err(`${where}.values: "${bad}" cannot contain <, >, {, } or ; — write a CSS value for ${prop}`)
  const start = m.once ? `${short(num(m.delay, 0, where) + offset)}s` : delay
  // two values at one moment are a jump: the second comes a hair later, or the first would not count
  let before = -1
  const keyframes = formatted
    .map((v, k) => {
      const percent = Math.min(100, Math.max(times[k]! * 100, before + 0.01))
      before = percent
      return `${short(percent)}%{${prop}:${v}}`
    })
    .join('')
  const ease = readEase(m, 'linear', where, err)
  const timing = `${short(dur)}s ${ease} ${start} ${m.once ? '1 both' : 'infinite'}${m.alternate ? ' alternate' : ''}`
  if (prop === 'opacity') sheet.fade(x.el, keyframes, timing)
  else sheet.play(isMove(prop) ? movable(x) : x.el, keyframes, timing)
}

export const VERBS = new Map<string, Verb>(Object.entries({ glow, pulse, blink, flash, spin, move, dash, anim }))
