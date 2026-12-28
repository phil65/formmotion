/** `steps`: one after another. Reads them into a timeline. */
import { isObj, type Obj } from './input.js'
import { append, movable, type Stage } from './sheet.js'
import { parseSpec } from './specs.js'
import type { Target } from './targets.js'
import { short } from './text.js'
import { appear, isMove, newTimeline, settingKey, vanish, type Timeline } from './timeline.js'

const KEYS = [
  'at',
  'ease',
  'show',
  'hide',
  'draw',
  'grow',
  'wipe',
  'mark',
  'done',
  'flow',
  'move',
  'set',
  'say',
  'hold',
  'stagger',
  'from',
  'dur',
]
/** What `set` can change besides `fill` and `stroke`, and its value at the start. */
const SETTABLE: Record<string, string> = { opacity: '1', translate: '0px 0px', scale: '1', rotate: '0deg' }
const SIDES = ['left', 'right', 'top', 'bottom', 'center']
/** Seconds that a `draw` takes, and a `grow`, `move` or `set`. */
const DRAW = 0.5
const TWEEN = 0.6

/** One step with its times. */
interface Step {
  step: Obj
  where: string
  start: number
  /** When all but `draw` begins: after what this step draws. */
  main: number
  end: number
  stagger: number
  ease?: string
}

function readGrow({ step, where, main, stagger, ease }: Step, grown: Target[], timeline: Timeline, stage: Stage): void {
  const from = step.from ?? 'left'
  if (!SIDES.includes(from)) stage.err(`${where}.from: "${from}" is none of left, right, top, bottom, center`)
  grown.forEach((x, j) =>
    timeline.grows.push({
      el: movable(x),
      fader: x.el,
      from,
      at: main + j * stagger,
      dur: stage.num(step.dur, TWEEN, where),
      ease,
    }),
  )
}

/** The same for what is uncovered: it keeps its size, and more of it is seen. */
function readWipe({ step, where, main, stagger, ease }: Step, wiped: Target[], timeline: Timeline, stage: Stage): void {
  // `readGrow` has said so when `from` is no side
  const from = step.from ?? 'left'
  wiped.forEach((x, j) =>
    timeline.wipes.push({
      el: x.el,
      fader: x.el,
      from,
      at: main + j * stagger,
      dur: stage.num(step.dur, TWEEN, where),
      ease,
    }),
  )
}

function readBorders({ step, where, start, main, end }: Step, timeline: Timeline, { err, find }: Stage): void {
  const { marks, done, borders } = timeline
  for (const { strokeEl, base } of find.pick(step.mark, `${where}.mark`)) {
    if (!strokeEl) err(`${where}.mark: only nodes can be marked`)
    else {
      append(marks, strokeEl, [main, end])
      if (base) borders.set(strokeEl, base.stroke)
    }
  }
  for (const { strokeEl, base } of find.pick(step.done, `${where}.done`)) {
    if (!strokeEl) err(`${where}.done: only nodes can be done`)
    else if (!done.has(strokeEl)) {
      done.set(strokeEl, start)
      if (base) borders.set(strokeEl, base.stroke)
    }
  }
}

/** One dot runs over the links of the chain, one after the other. */
function readFlow({ step, where, main, end }: Step, { flows }: Timeline, stage: Stage): void {
  if (step.flow === undefined) return
  const chain = parseSpec(String(step.flow), `${where}.flow`, stage)
  const [a, b] = [main + 0.05, end - 0.1]
  const at = (part: number) => a + ((b - a) * part) / chain.length
  chain.forEach((hops, h) => flows.push({ hops, from: at(h), until: at(h + 1), where: `${where}.flow` }))
}

/** What somebody wrote for a property, as CSS. */
function settingValue(prop: string, value: unknown, where: string, { err, num, paint }: Stage): string {
  if (prop === 'fill' || prop === 'stroke') return paint(value)
  if (prop === 'translate') {
    if (Array.isArray(value) && value.length === 2) return `${short(Number(value[0]))}px ${short(Number(value[1]))}px`
    err(`${where}: translate is [dx, dy], counted from where the shape is drawn`)
    return '0px 0px'
  }
  if (prop === 'rotate') return `${num(value, 0, where)}deg`
  return Array.isArray(value) ? value.join(' ') : String(value)
}

type Setter = (x: Target, prop: string, value: unknown, where: string) => void

const changer =
  (at: number, ramp: number, ease: string | undefined, { settings, moved }: Timeline, stage: Stage): Setter =>
  (x, prop, value, where) => {
    const isPaint = prop === 'fill' || prop === 'stroke'
    const settable = Object.hasOwn(SETTABLE, prop) ? SETTABLE[prop] : undefined
    const initial = isPaint ? x.base?.[prop] : prop === 'opacity' ? stage.opacityOf(x.el) : settable
    if (initial === undefined)
      return stage.err(
        `${where}: "${prop}" can't be set here; it can be one of ${Object.keys(SETTABLE).join(', ')}, fill, stroke (the last two on nodes and shapes)`,
      )
    const el = isPaint && x.strokeEl ? x.strokeEl : isMove(prop) ? movable(x) : x.el
    const key = settingKey(el, prop)
    const setting = settings.get(key) ?? { el, of: x.el, prop, initial, changes: [] }
    setting.changes.push({ at, value: settingValue(prop, value, where, stage), ramp, ease })
    if (isMove(prop)) moved.add(x.el)
    settings.set(key, setting)
  }

/** The map in `move` or `set`; anything else is an error. */
function mapOf(v: unknown, message: string, { err }: Stage): Obj {
  if (isObj(v)) return v
  if (v !== undefined) err(message)
  return {}
}

function readChanges({ step, where, main, ease }: Step, timeline: Timeline, stage: Stage): void {
  const { err, find } = stage
  const change = changer(main, stage.num(step.dur, TWEEN, where), ease, timeline, stage)
  const inMove = `${where}.move`
  const moves = mapOf(
    step.move,
    `${inMove}: write it as move: {id: [dx, dy]}, counted from where the shape is drawn`,
    stage,
  )
  for (const [id, by] of Object.entries(moves))
    for (const x of find.pick(id, inMove)) change(x, 'translate', by, inMove)
  const inSet = `${where}.set`
  const sets = mapOf(step.set, `${inSet}: write it as set: {id: {fill: green, opacity: 0.4}}`, stage)
  for (const [id, props] of Object.entries(sets)) {
    if (!isObj(props)) err(`${inSet}.${id}: write it as {fill: green, opacity: 0.4}`)
    else
      for (const x of find.pick(id, inSet))
        for (const [prop, value] of Object.entries(props)) change(x, prop, value, `${inSet}.${id}`)
  }
}

function drawable(step: Obj, where: string, { err, find }: Stage): Target[] {
  if (step.draw === undefined) return []
  return find.pick(step.draw, `${where}.draw`).filter((x) => {
    if (x.pathEl) return true
    err(`${where}.draw: only edges, paths and lines can be drawn; use show`)
    return false
  })
}

/** Reads one step that begins at `then` unless it says `at`; gives the time when it is over. */
function readStep(step: Obj, where: string, then: number, timeline: Timeline, stage: Stage): number {
  const { num, find } = stage
  const start = step.at === undefined ? then : Math.max(0, num(step.at, then, where))
  stage.checkKeys(step, KEYS, where)
  const stagger = num(step.stagger, 0, where)
  const drawn = drawable(step, where, stage)
  const ease = step.ease === undefined ? undefined : String(step.ease)
  const drawDur = num(step.dur, DRAW, where)
  const wait = drawn.length ? drawDur : 0
  const shown = find.pick(step.show, `${where}.show`)
  const hidden = find.pick(step.hide, `${where}.hide`)
  const grown = find.pick(step.grow, `${where}.grow`)
  const wiped = find.pick(step.wipe, `${where}.wipe`)
  const most = Math.max(drawn.length, shown.length, hidden.length, grown.length, wiped.length)
  const span = stagger * Math.max(0, most - 1)
  const end = start + num(step.hold, Math.max(1, wait + span + 0.7), where)
  const main = start + wait
  const timed: Step = { step, where, start, main, end, stagger, ease }

  drawn.forEach((target, j) =>
    append(timeline.draws, target.el, { target, at: start + j * stagger, dur: drawDur, ease }),
  )
  shown.forEach((x, j) => appear(timeline, x.el, main + j * stagger))
  hidden.forEach((x, j) => vanish(timeline, x.el, main + j * stagger))
  readGrow(timed, grown, timeline, stage)
  readWipe(timed, wiped, timeline, stage)
  readBorders(timed, timeline, stage)
  readFlow(timed, timeline, stage)
  readChanges(timed, timeline, stage)
  if (step.say !== undefined) timeline.says.push({ text: String(step.say), from: start, until: 0 })
  return end
}

/** The timeline of all steps; nothing when there are none. */
export function readSteps(d: Obj, stage: Stage): Timeline | undefined {
  const steps: Obj[] = Array.isArray(d.steps) ? d.steps.filter(isObj) : []
  if (d.steps !== undefined && (!Array.isArray(d.steps) || steps.length !== d.steps.length))
    stage.err('steps: write a list; each step is a map like {show: a, mark: a}')
  if (!steps.length) return undefined
  const timeline = newTimeline()
  let time = 0
  let had = new Map<string, number>()
  steps.forEach((step, i) => {
    if (i === steps.length - 1) had = new Map([...timeline.marks].map(([el, spans]) => [el, spans.length]))
    time = readStep(step, `steps[${i}]`, time, timeline, stage)
    timeline.last = Math.max(timeline.last, time)
  })
  // what the last step marks stays marked while the end is held: the picture that is held is the one the steps left
  for (const [el, spans] of timeline.marks)
    for (const span of spans.slice(had.get(el) ?? 0)) if (span[1] >= timeline.last - 1e-6) span[1] = Infinity
  return timeline
}
