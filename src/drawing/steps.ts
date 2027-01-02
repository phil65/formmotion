/** `steps`: one after another. Reads them into a timeline. */
import { centreOf, type Point } from './box.js'
import { isObj, type Obj } from './input.js'
import { toNumber } from './messages.js'
import { pointsAlong } from './path.js'
import { append, movable, type Stage } from './sheet.js'
import { isSpec, parseSpec } from './specs.js'
import { wireEl, type Target } from './targets.js'
import { isCssValue, NO_CSS, short } from './text.js'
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
  'along',
  'reverse',
  'set',
  'glow',
  'color',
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

/** Seconds on one link in which a dot can still be seen. */
const SEEN = 0.05

/** One dot runs over the links of the chain, one after the other, all in the time of the step. */
function readFlow({ step, where, start, main, end }: Step, { flows }: Timeline, stage: Stage): void {
  if (step.flow === undefined) return
  const chain = parseSpec(String(step.flow), `${where}.flow`, stage)
  if (!chain.length) return
  const over = Math.max(main, end)
  // a short step has less to spare before and after
  const spare = Math.min(1, (over - main) / 0.3)
  const [a, b] = [main + 0.05 * spare, over - 0.1 * spare]
  if (b - a < SEEN * chain.length - 1e-9)
    stage.warn(
      `${where}.flow: the step leaves the dot ${short(b - a)} s, too little to be seen on its way; write hold: ${short(main - start + Math.max(1, chain.length / 2))}`,
    )
  const at = (part: number) => a + ((b - a) * part) / chain.length
  chain.forEach((hops, h) => flows.push({ hops, from: at(h), until: at(h + 1), where: `${where}.flow` }))
}

/** What somebody wrote for a property, as CSS. */
function settingValue(prop: string, value: unknown, where: string, turn: number | undefined, stage: Stage): string {
  const { err, num, nums, paint } = stage
  if (prop === 'fill' || prop === 'stroke') return paint(value)
  if (prop === 'translate') {
    const pair = nums(value, 2, where, 'translate: [dx, dy], counted from where the shape is drawn')
    if (!pair) return '0px 0px'
    const [dx, dy] = inFrame([pair[0]!, pair[1]!], turn)
    return `${short(dx)}px ${short(dy)}px`
  }
  if (prop === 'rotate') return `${num(value, 0, where)}deg`
  if (prop === 'opacity') {
    const op = toNumber(value)
    if (!Number.isFinite(op) || op < 0 || op > 1) {
      err(`${where}: opacity is a number from 0 to 1, like opacity: 0.5`)
      return '1'
    }
    return String(op)
  }
  const text = Array.isArray(value) ? value.join(' ') : String(value)
  if (!isCssValue(text)) {
    err(`${where}: "${text}" cannot contain ${NO_CSS} — write a CSS value for ${prop}`)
    return SETTABLE[prop] ?? '1'
  }
  return text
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
    setting.changes.push({ at, value: settingValue(prop, value, where, x.turn, stage), ramp, ease })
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

/** The points of the lines a shape goes along, close together: edges one after the other, or lines and paths. */
function wayOf(way: unknown, where: string, stage: Stage): Point[] {
  const { err, find, lineOf } = stage
  const along = (pathEl: string | undefined, reverse = false): Point[] => {
    const d = pathEl && lineOf(pathEl)?.d
    if (!d) err(`${where}: a shape goes along edges ("a > b") or along a path or line with an id`)
    const points = d ? pointsAlong(d, 4) : []
    return reverse ? points.reverse() : points
  }
  const told = stage.errors.length
  const names = Array.isArray(way) ? way.map(String) : [String(way ?? '')]
  const points = names.flatMap((name) =>
    isSpec(name)
      ? parseSpec(name, where, stage).flatMap((hops) => {
          // one edge per link of the chain: a shape can't go two ways at once
          const found = hops[0] && find.edge(hops[0], where)
          return found ? along(wireEl(found.edge), found.reverse) : []
        })
      : find.pick(name, where).flatMap((x) => along(x.pathEl)),
  )
  if (points.length < 2 && stage.errors.length === told)
    err(`${where}: there is no way to go along; write the id of a line or path, or edges like "a > b"`)
  return points
}

/** The point at a part of a way, counted by its length. */
function pointAt(points: Point[], lengths: number[], part: number): Point {
  const far = part * lengths.at(-1)!
  const i = Math.max(
    1,
    lengths.findIndex((length) => length >= far),
  )
  const [a, b] = [points[i - 1]!, points[i]!]
  const u = lengths[i]! > lengths[i - 1]! ? (far - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]!) : 0
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
}

/** Whether the way is the straight line from its first point to its last: as long as that, and no point off it. */
function isStraight(points: Point[], length: number): boolean {
  const [a, b] = [points[0]!, points.at(-1)!]
  const long = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (length - long > 0.5) return false
  if (long < 1e-6) return true
  return points.every((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / long < 0.5)
}

/** A way in the drawing, as the element of something turned sees it: its own frame is turned with it. */
function inFrame([dx, dy]: Point, turn = 0): Point {
  if (!turn) return [dx, dy]
  const a = (-turn * Math.PI) / 180
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)]
}

/**
 * `along`: the middle of a shape is put on the start of a line and goes to its end, where it stays (like `move`). A
 * straight way is one tween; a bent one is many short ones, slow at both ends unless the step says `ease: linear`.
 */
function readAlong({ step, where, main, ease }: Step, timeline: Timeline, stage: Stage): void {
  const { err, find, num } = stage
  const inAlong = `${where}.along`
  const ways = mapOf(
    step.along,
    `${inAlong}: write it as along: {id: line}, with the id of a line or path, or with edges like "a > b"`,
    stage,
  )
  const dur = num(step.dur, TWEEN, where)
  for (const [id, way] of Object.entries(ways)) {
    const forward = wayOf(way, inAlong, stage)
    const points = step.reverse ? forward.reverse() : forward
    if (points.length < 2) continue
    let length = 0
    const lengths = points.map(([px, py], i) => {
      const [bx, by] = points[i - 1] ?? [px, py]
      return (length += Math.hypot(px - bx, py - by))
    })
    for (const x of find.pick(id, inAlong)) {
      if (!x.box) {
        err(`${inAlong}: "${id}" has no place of its own that could go along a line`)
        continue
      }
      const [cx, cy] = centreOf(x.box)
      const el = movable(x)
      const key = settingKey(el, 'translate')
      const setting = timeline.settings.get(key) ?? {
        el,
        of: x.el,
        prop: 'translate',
        initial: SETTABLE.translate!,
        changes: [],
      }
      const there = ([px, py]: Point) => {
        const [dx, dy] = inFrame([px - cx, py - cy], x.turn)
        return `${short(dx)}px ${short(dy)}px`
      }
      setting.changes.push({ at: main, value: there(points[0]!), ramp: 0 })
      if (isStraight(points, lengths.at(-1)!))
        setting.changes.push({ at: main, value: there(points.at(-1)!), ramp: dur, ease })
      else {
        const count = Math.min(24, Math.max(6, Math.ceil(lengths.at(-1)! / 14)))
        const pace = (u: number) => (ease === 'linear' ? u : u * u * (3 - 2 * u))
        for (let i = 1; i <= count; i++)
          setting.changes.push({
            at: main + (dur * (i - 1)) / count,
            value: there(pointAt(points, lengths, pace(i / count))),
            ramp: dur / count,
            ease: 'linear',
          })
      }
      timeline.moved.add(x.el)
      timeline.settings.set(key, setting)
    }
  }
}

/** `glow`: a halo behind something while the step lasts. */
function readGlow({ step, where, main, end }: Step, { glows }: Timeline, { err, find }: Stage): void {
  for (const x of find.pick(step.glow, `${where}.glow`)) {
    if (!x.box) err(`${where}.glow: glow needs a node or a shape whose size is known, like a rect, circle or ellipse`)
    else glows.push({ box: x.box, from: main, until: end, color: step.color })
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
  const { err, num, find } = stage
  const start = step.at === undefined ? then : Math.max(0, num(step.at, then, where))
  stage.checkKeys(step, KEYS, where)
  const rawStagger = num(step.stagger, 0, where)
  if (rawStagger < 0) err(`${where}.stagger: ${rawStagger} is below 0; write seconds of 0 or more, like stagger: 0.15`)
  const stagger = Math.max(0, rawStagger)
  const drawn = drawable(step, where, stage)
  let ease = step.ease === undefined || step.ease === null ? undefined : String(step.ease)
  if (ease !== undefined && !isCssValue(ease)) {
    err(`${where}.ease: "${ease}" is no CSS easing; write e.g. linear, ease-in-out or cubic-bezier(...)`)
    ease = undefined
  }
  const rawDur = step.dur === undefined || step.dur === null ? undefined : num(step.dur, TWEEN, where)
  if (rawDur !== undefined && rawDur < 0)
    err(`${where}.dur: ${rawDur} is below 0; write seconds of 0 or more, like dur: 0.6`)
  const drawDur = rawDur === undefined ? DRAW : Math.max(0, rawDur)
  const wait = drawn.length ? drawDur : 0
  const shown = find.pick(step.show, `${where}.show`)
  const hidden = find.pick(step.hide, `${where}.hide`)
  const grown = find.pick(step.grow, `${where}.grow`)
  const wiped = find.pick(step.wipe, `${where}.wipe`)
  const most = Math.max(drawn.length, shown.length, hidden.length, grown.length, wiped.length)
  const span = stagger * Math.max(0, most - 1)
  // a tween that takes longer than the step would run into the next one
  const tweens = ['grow', 'wipe', 'move', 'along', 'set'].some((key) => step[key] !== undefined)
  const tween = tweens ? (rawDur === undefined ? TWEEN : Math.max(0, rawDur)) : 0
  const defaultHold = Math.max(1, wait + span + Math.max(0.7, tween))
  const rawHold = num(step.hold, defaultHold, where)
  if (rawHold < 0) err(`${where}.hold: ${rawHold} is below 0; write seconds of 0 or more, like hold: 1.5`)
  const end = start + Math.max(0, rawHold)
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
  readAlong(timed, timeline, stage)
  readGlow(timed, timeline, stage)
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
