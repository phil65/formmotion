/** From the data of a drawing to one animated SVG (CSS and SMIL, no script). */
import { boxOfPath, type Box } from './box.js'
import { placeOnCanvas } from './canvas.js'
import { idMaker, type Context } from './context.js'
import { edgeKey, readEdges, type DiagramEdge } from './edges.js'
import { readGroups } from './groups.js'
import { hasCaptions, hasTitle, isObj, list, type Obj } from './input.js'
import { layOut, PAD } from './layout.js'
import { newMessages } from './messages.js'
import { nearest } from './nearest.js'
import { readNodes } from './nodes.js'
import { rankNodes, readDirection, type Diagram } from './ranks.js'
import { parseSpec, type Hop } from './specs.js'
import { esc, MONO, SANS, short as f, textWidth as textW } from './text.js'
import { readTheme } from './theme.js'
import { drawWires } from './wires.js'

interface Target {
  kind: 'node' | 'edge' | 'shape' | 'frame'
  el: string
  tfEl?: string
  box?: Box
  strokeEl?: string
  pathEl?: string
  dashed?: boolean
  base?: Record<string, string>
}

interface Ev {
  t: number
  v: string
  ramp: number
  ease?: string
}

const FADE = 0.6
const DRAW = 0.5
const TOP = [
  'version',
  'title',
  'size',
  'theme',
  'accent',
  'dir',
  'ranks',
  'nodes',
  'edges',
  'groups',
  'shapes',
  'motion',
  'steps',
  'loop',
  'end',
]
const AMBIENT: Record<string, string[]> = {
  flow: ['dur', 'dots', 'r', 'color', 'reverse', 'delay'],
  glow: ['dur', 'color'],
  pulse: ['dur', 'scale', 'stagger', 'delay', 'ease'],
  blink: ['dur', 'to', 'stagger', 'delay', 'ease'],
  flash: ['dur', 'low', 'decay', 'stagger', 'delay'],
  spin: ['dur', 'reverse', 'delay'],
  move: ['by', 'dur', 'yoyo', 'stagger', 'delay', 'ease'],
  dash: ['dur', 'reverse'],
  anim: ['prop', 'values', 'times', 'dur', 'ease', 'alternate', 'once', 'stagger', 'delay'],
}
const STEP = [
  'at',
  'ease',
  'show',
  'hide',
  'draw',
  'grow',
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
const SETTABLE: Record<string, string> = { opacity: '1', translate: '0px 0px', scale: '1', rotate: '0deg' }
const SHAPE_KINDS = ['rect', 'circle', 'ellipse', 'line', 'path', 'poly', 'text', 'group', 'svg']
const SHAPE_KEYS = [
  'id',
  'fill',
  'stroke',
  'width',
  'opacity',
  'dash',
  'cap',
  'under',
  'r',
  'at',
  'size',
  'weight',
  'anchor',
  'font',
  'spacing',
  'rotate',
  'origin',
]

export interface Result {
  svg?: string
  errors: string[]
  warnings: string[]
  width?: number
  height?: number
  seconds?: number
}

export function compile(d: unknown): Result {
  const messages = newMessages()
  const { errors, warnings, err, warn, checkKeys, num, nums } = messages
  if (!isObj(d)) {
    err('the drawing is a map with keys like title, nodes, edges, shapes, motion, steps')
    return { errors, warnings }
  }
  checkKeys(d, TOP, 'top level')
  if (d.version !== 0) err('write "version: 0" at the top: this format is a trial')
  const { auto, palette, dark: darkToo, paint } = readTheme(d, messages)
  const elId = idMaker()
  const ctx: Context = { ...messages, paint, elId }

  const nodes = readNodes(d, ctx)
  const edges = readEdges(d, nodes, ctx)
  const horiz = readDirection(d, ctx)
  const diagram: Diagram = { nodes, edges, across: horiz }
  layOut(d, rankNodes(d, diagram, ctx), diagram)
  const frames = readGroups(d, nodes, ctx)
  const { width: W, height: H } = placeOnCanvas(d, nodes, frames, ctx)
  const wires = drawWires(diagram)
  const targets = new Map<string, Target>()
  const origins = new Map<string, string>()

  // ---- shapes
  const styleOf = (s: Obj, fill: unknown, extra = '') => {
    const out: string[] = []
    const fillOf = s.fill ?? (s.stroke !== undefined && fill !== 'text' ? 'none' : fill)
    out.push(`fill:${paint(fillOf)}`)
    if (s.stroke !== undefined) out.push(`stroke:${paint(s.stroke)}`, `stroke-width:${s.width ?? 1.5}`)
    if (s.opacity !== undefined) out.push(`opacity:${s.opacity}`)
    if (s.dash !== undefined && s.dash !== false)
      out.push(`stroke-dasharray:${Array.isArray(s.dash) ? s.dash.join(' ') : s.dash === true ? '5 5' : s.dash}`)
    if (s.cap !== undefined) out.push(`stroke-linecap:${s.cap}`)
    return `style="${esc(out.join(';') + extra)}"`
  }
  const shapeOf = (s: unknown, where: string): { svg: string; box?: Box } => {
    if (!isObj(s)) return (err(`${where}: a shape is a map like {rect: [x, y, w, h], fill: accent}`), { svg: '' })
    const kinds = Object.keys(s).filter((k) => SHAPE_KINDS.includes(k))
    if (kinds.length !== 1) return (err(`${where}: a shape has exactly one of ${SHAPE_KINDS.join(', ')}`), { svg: '' })
    const kind = kinds[0]!
    checkKeys(s, SHAPE_KEYS, where, kind)
    const el = s.id === undefined ? '' : elId(String(s.id))
    const idAttr = el ? ` id="${el}"` : ''
    let svg = ''
    let box: Box | undefined
    let pathEl: string | undefined
    let own: Box | undefined
    let outer = ''
    const turn = (b: Box | undefined) => {
      if (s.rotate === undefined || !b) return ''
      const tf = `rotate(${num(s.rotate, 0, where)} ${f(b.x + b.w / 2)} ${f(b.y + b.h / 2)})`
      if (el) return ((outer = tf), '')
      return ` transform="${tf}"`
    }
    if (kind === 'rect') {
      const v = nums(s.rect, 4, where, 'rect: [x, y, width, height]')
      if (v) {
        box = { x: v[0]!, y: v[1]!, w: v[2]!, h: v[3]! }
        svg = `<rect${idAttr} x="${f(v[0]!)}" y="${f(v[1]!)}" width="${f(v[2]!)}" height="${f(v[3]!)}"${s.r === undefined ? '' : ` rx="${num(s.r, 0, where)}"`}${turn(box)} ${styleOf(s, 'muted')}/>`
      }
    } else if (kind === 'circle') {
      const v = nums(s.circle, 3, where, 'circle: [cx, cy, r]')
      if (v) {
        box = { x: v[0]! - v[2]!, y: v[1]! - v[2]!, w: 2 * v[2]!, h: 2 * v[2]! }
        svg = `<circle${idAttr} cx="${f(v[0]!)}" cy="${f(v[1]!)}" r="${f(v[2]!)}" ${styleOf(s, 'muted')}/>`
      }
    } else if (kind === 'ellipse') {
      const v = nums(s.ellipse, 4, where, 'ellipse: [cx, cy, rx, ry]')
      if (v) {
        box = { x: v[0]! - v[2]!, y: v[1]! - v[3]!, w: 2 * v[2]!, h: 2 * v[3]! }
        svg = `<ellipse${idAttr} cx="${f(v[0]!)}" cy="${f(v[1]!)}" rx="${f(v[2]!)}" ry="${f(v[3]!)}"${turn(box)} ${styleOf(s, 'muted')}/>`
      }
    } else if (kind === 'line') {
      const v = nums(s.line, 4, where, 'line: [x1, y1, x2, y2]')
      if (v) {
        box = {
          x: Math.min(v[0]!, v[2]!),
          y: Math.min(v[1]!, v[3]!),
          w: Math.abs(v[2]! - v[0]!),
          h: Math.abs(v[3]! - v[1]!),
        }
        pathEl = el
        svg = `<path${idAttr} d="M${f(v[0]!)} ${f(v[1]!)}L${f(v[2]!)} ${f(v[3]!)}" ${styleOf({ stroke: 'line', ...s }, 'none')}/>`
      }
    } else if (kind === 'path') {
      pathEl = el
      box = boxOfPath(s.path)
      svg = `<path${idAttr} d="${esc(s.path)}" ${styleOf(s.fill === undefined && s.stroke === undefined ? { stroke: 'line', ...s } : s, 'none')}/>`
    } else if (kind === 'poly') {
      const pts = Array.isArray(s.poly) ? s.poly.flat() : []
      if (pts.length < 6 || pts.length % 2 || !pts.every((x: unknown) => Number.isFinite(Number(x))))
        err(`${where}: write it as poly: [[x, y], [x, y], [x, y], …]`)
      else {
        const [xs, ys] = [
          pts.filter((_: unknown, i: number) => i % 2 === 0).map(Number),
          pts.filter((_: unknown, i: number) => i % 2 === 1).map(Number),
        ]
        box = {
          x: Math.min(...xs),
          y: Math.min(...ys),
          w: Math.max(...xs) - Math.min(...xs),
          h: Math.max(...ys) - Math.min(...ys),
        }
        svg = `<polygon${idAttr} points="${pts.map((x: unknown) => f(Number(x))).join(' ')}"${turn(box)} ${styleOf(s, 'muted')}/>`
      }
    } else if (kind === 'text') {
      const at = nums(s.at, 2, where, 'text: the words, at: [x, y]')
      const size = num(s.size, 14, where)
      const anchor = s.anchor ?? 'start'
      if (!['start', 'middle', 'end'].includes(anchor))
        err(`${where}: anchor "${anchor}" is none of start, middle, end`)
      if (at) {
        const w = textW(s.text, size, Number(s.weight ?? 400) >= 600)
        box = {
          x: at[0]! - (anchor === 'middle' ? w / 2 : anchor === 'end' ? w : 0),
          y: at[1]! - size,
          w,
          h: size * 1.2,
        }
        const extra = `;font-size:${size}px${s.weight === undefined ? '' : `;font-weight:${s.weight}`}${anchor === 'start' ? '' : `;text-anchor:${anchor}`}${s.font === 'mono' ? `;font-family:${MONO}` : ''}${s.spacing === undefined ? '' : `;letter-spacing:${s.spacing}px`}`
        svg = `<text${idAttr} x="${f(at[0]!)}" y="${f(at[1]!)}"${turn(box)} ${styleOf(s, 'text', extra)}>${esc(s.text)}</text>`
      }
    } else if (kind === 'group') {
      if (!Array.isArray(s.group)) err(`${where}: group is a list of shapes`)
      const at = s.at === undefined ? [0, 0] : (nums(s.at, 2, where, 'at: [x, y]') ?? [0, 0])
      const inner = (Array.isArray(s.group) ? s.group : []).map((c: unknown, i: number) =>
        shapeOf(c, `${where}.group[${i}]`),
      )
      const bs = inner.map((c) => c.box).filter(Boolean) as Box[]
      if (bs.length) {
        const [x1, y1] = [Math.min(...bs.map((b) => b.x)), Math.min(...bs.map((b) => b.y))]
        box = {
          x: x1 + at[0]!,
          y: y1 + at[1]!,
          w: Math.max(...bs.map((b) => b.x + b.w)) - x1,
          h: Math.max(...bs.map((b) => b.y + b.h)) - y1,
        }
        if (bs.length === inner.length) own = { ...box, x: x1, y: y1 }
      }
      const move = at[0] || at[1] ? `translate(${f(at[0]!)} ${f(at[1]!)})` : ''
      const rot =
        s.rotate !== undefined && box
          ? `rotate(${num(s.rotate, 0, where)} ${f(box.x + box.w / 2)} ${f(box.y + box.h / 2)})`
          : ''
      const tf = [rot, move].filter(Boolean).join(' ')
      if (el) outer = tf
      svg = `<g${idAttr}${tf && !el ? ` transform="${tf}"` : ''}${s.opacity === undefined ? '' : ` style="opacity:${s.opacity}"`}>${inner.map((c) => c.svg).join('')}</g>`
    } else svg = el ? `<g${idAttr}>${s.svg}</g>` : String(s.svg)
    let tfEl: string | undefined
    if (s.origin !== undefined && el) {
      const names = ['center', 'left', 'right', 'top', 'bottom']
      if (Array.isArray(s.origin) && s.origin.length === 2) {
        const [px, py] = [Number(s.origin[0]), Number(s.origin[1])]
        tfEl = `${el}-o`
        const known = kind === 'group' ? own : box
        if (known) {
          // an unseen square around the pivot that holds the shape: its centre is the pivot
          const reach =
            Math.max(
              Math.abs(known.x - px),
              Math.abs(known.x + known.w - px),
              Math.abs(known.y - py),
              Math.abs(known.y + known.h - py),
            ) *
              (kind === 'text' ? 1.3 : 1) +
            6
          svg = `<g id="${tfEl}"><rect x="${f(px - reach)}" y="${f(py - reach)}" width="${f(2 * reach)}" height="${f(2 * reach)}" style="fill:none;visibility:hidden"/>${svg}</g>`
        } else {
          origins.set(tfEl, 'transform-box:view-box;transform-origin:0 0')
          svg = `<g transform="translate(${f(px)} ${f(py)})"><g id="${tfEl}"><g transform="translate(${f(-px)} ${f(-py)})">${svg}</g></g></g>`
        }
      } else if (typeof s.origin === 'string' && s.origin.split(' ').every((w: string) => names.includes(w)))
        origins.set(el, `transform-box:fill-box;transform-origin:${s.origin}`)
      else err(`${where}: origin is [x, y] in the shape's own coordinates, or words like "bottom", "top left"`)
    }
    if (outer) svg = `<g transform="${outer}">${svg}</g>`
    if (el) {
      const id = String(s.id)
      if (targets.has(id)) err(`${where}: the id "${id}" is taken already`)
      else {
        const line = kind === 'line' || (kind === 'path' && s.fill === undefined && s.stroke === undefined)
        const fill = s.fill ?? (kind === 'text' ? 'text' : s.stroke !== undefined || line ? 'none' : 'muted')
        targets.set(id, {
          kind: 'shape',
          el,
          ...(tfEl && { tfEl }),
          ...(s.dash !== undefined && s.dash !== false && { dashed: true }),
          ...(box && { box }),
          ...(pathEl && { pathEl }),
          base: { fill: paint(fill), stroke: paint(s.stroke ?? (line ? 'line' : 'none')) },
        })
      }
    }
    return { svg, ...(box && { box }) }
  }
  for (const n of nodes.values())
    targets.set(n.id, {
      kind: 'node',
      el: n.el,
      box: n,
      strokeEl: `${n.el}r`,
      base: { fill: paint(n.color === undefined ? 'panel' : `${n.color}/14`), stroke: paint(n.color ?? 'line') },
    })
  for (const fr of frames) if (!targets.has(fr.name)) targets.set(fr.name, { kind: 'frame', el: fr.el, box: fr.box })
  if (d.shapes !== undefined && !Array.isArray(d.shapes)) err('shapes: write a list of shapes')
  const under: string[] = []
  const over: string[] = []
  for (const [i, s] of (Array.isArray(d.shapes) ? d.shapes : []).entries()) {
    const made = shapeOf(s, `shapes[${i}]`)
    ;(isObj(s) && s.under ? under : over).push(made.svg)
    const b = made.box
    if (b && W && (b.x < -1 || b.y < -1 || b.x + b.w > W + 1 || b.y + b.h > H + 1))
      warn(
        `shapes[${i}]${isObj(s) && s.id !== undefined ? ` (${s.id})` : ''} reaches outside the drawing (${W} x ${H}): x ${f(b.x)} to ${f(b.x + b.w)}, y ${f(b.y)} to ${f(b.y + b.h)}`,
      )
  }

  // ---- who is meant
  const edgeTarget = (e: DiagramEdge): Target => ({ kind: 'edge', el: e.el, pathEl: `${e.el}p`, dashed: e.dashed })
  const findEdge = (h: Hop, where: string): { edge: DiagramEdge; reverse: boolean } | undefined => {
    const fwd = edges.get(edgeKey(h.from, h.to))
    if (fwd) return { edge: fwd, reverse: false }
    const back = edges.get(edgeKey(h.to, h.from))
    if (back) return { edge: back, reverse: true }
    err(
      `${where}: there is no edge between "${h.from}" and "${h.to}"; edges: ${[...edges.values()].map((e) => `${e.from} > ${e.to}`).join(', ') || 'none'}`,
    )
    return undefined
  }
  const isSpec = (tok: string) => /<>|--|>/.test(tok)
  const pick = (v: unknown, where: string): Target[] => {
    const out: Target[] = []
    const tokens = Array.isArray(v) ? v.map(String) : isSpec(String(v)) ? [String(v)] : list(v)
    for (const tok of tokens) {
      if (isSpec(tok)) {
        for (const hop of parseSpec(tok, where, ctx))
          for (const h of hop) {
            const found = findEdge(h, where)
            if (found) out.push(edgeTarget(found.edge))
          }
      } else if (tok.includes('*')) {
        const re = new RegExp(
          `^${tok
            .split('*')
            .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*')}$`,
        )
        const hits = [...targets].filter(([id]) => re.test(id)).map(([, t]) => t)
        if (!hits.length)
          err(`${where}: nothing has an id like "${tok}"; ids: ${[...targets.keys()].join(', ') || 'none'}`)
        out.push(...hits)
      } else {
        const t = targets.get(tok)
        if (t) out.push(t)
        else {
          const hint = nearest(tok, [...targets.keys()])
          err(
            `${where}: nothing is called "${tok}"${hint ? `; did you mean "${hint}"?` : ''} Ids: ${[...targets.keys()].join(', ') || 'none (give a shape an id)'}`,
          )
        }
      }
    }
    return out
  }

  // ---- motion
  const keyframes = new Map<string, string>()
  const anims = new Map<string, string[]>()
  const decl = new Map<string, string[]>()
  const attrs = new Map<string, string>()
  const halos: string[] = []
  const dots: string[] = []
  const gradients = new Map<string, string>()
  const kf = (body: string) => keyframes.get(body) ?? (keyframes.set(body, `k${keyframes.size}`), keyframes.get(body)!)
  const play = (el: string, body: string, spec: string, extra?: string) => {
    anims.set(el, [...(anims.get(el) ?? []), `${kf(body)} ${spec}`])
    if (extra) decl.set(el, [...(decl.get(el) ?? []), extra])
  }
  const steps: Obj[] = Array.isArray(d.steps) ? d.steps.filter(isObj) : []
  if (d.steps !== undefined && (!Array.isArray(d.steps) || steps.length !== d.steps.length))
    err('steps: write a list; each step is a map like {show: a, mark: a}')
  const loop = d.loop !== false
  const track = (prop: string, initial: string, events: Ev[], T: number, snap = false): string => {
    const pts: [number, string][] = [[0, initial]]
    let cur = initial
    for (const ev of [...events].sort((a, b) => a.t - b.t)) {
      if (ev.v === cur) continue
      pts.push(
        [ev.t, ev.ease ? `${cur};animation-timing-function:${ev.ease}` : cur],
        [Math.min(ev.t + ev.ramp, T), ev.v],
      )
      cur = ev.v
    }
    if (loop && cur !== initial && !snap) pts.push([T - FADE, cur], [T, initial])
    else pts.push([T, cur])
    let last = -1
    return pts
      .map(([t, v]) => {
        let p = Math.max(0, Math.min(100, (t / T) * 100))
        if (p <= last) p = Math.min(100, last + 0.01)
        last = p
        return `${f(p)}%{${prop}:${v}}`
      })
      .join('')
  }
  let dotCount = 0
  const dot = (pathEl: string, color: unknown, r: number, motion: string, id?: string) => {
    dots.push(
      `<circle${id ? ` id="${id}"` : ''} class="dot" r="${f(r)}"${color === undefined ? '' : ` style="fill:${esc(paint(color))}"`}><animateMotion ${motion}><mpath href="#${pathEl}"/></animateMotion></circle>`,
    )
  }

  // steps: one after another
  let T = 0
  if (steps.length) {
    const vis = new Map<string, Ev[]>()
    const firstShow = new Map<string, number>()
    const marks = new Map<string, [number, number][]>()
    const doneAt = new Map<string, number>()
    const drawAt = new Map<string, { t: number; target: Target; dur: number; ease?: string }>()
    const grows: { el: string; base: string; t: number; from: string; dur: number; ease?: string }[] = []
    const faders = new Set<string>()
    const MOVES = ['translate', 'scale', 'rotate']
    let stepEase: string | undefined
    const says: { text: string; a: number; b: number }[] = []
    const flows: { hop: Hop[]; a: number; b: number; where: string }[] = []
    const sets = new Map<string, { el: string; prop: string; initial: string; events: Ev[] }>()
    const change = (x: Target, prop: string, value: unknown, at: number, ramp: number, where: string) => {
      const paintProp = prop === 'fill' || prop === 'stroke'
      const initial = paintProp ? x.base?.[prop] : SETTABLE[prop]
      if (initial === undefined)
        return void err(
          `${where}: "${prop}" can't be set here; it can be one of ${Object.keys(SETTABLE).join(', ')}, fill, stroke (the last two on nodes and shapes)`,
        )
      const el =
        paintProp && x.strokeEl ? x.strokeEl : ['translate', 'scale', 'rotate'].includes(prop) ? (x.tfEl ?? x.el) : x.el
      const v = paintProp
        ? paint(value)
        : prop === 'translate'
          ? Array.isArray(value) && value.length === 2
            ? `${f(Number(value[0]))}px ${f(Number(value[1]))}px`
            : (err(`${where}: translate is [dx, dy], counted from where the shape is drawn`), '0px 0px')
          : prop === 'rotate'
            ? `${num(value, 0, where)}deg`
            : Array.isArray(value)
              ? value.join(' ')
              : String(value)
      const key = `${el}|${prop}`
      const entry = sets.get(key) ?? { el, prop, initial, events: [] }
      entry.events.push({ t: at, v, ramp, ...(stepEase && { ease: stepEase }) })
      if (MOVES.includes(prop)) faders.add(x.el)
      sets.set(key, entry)
    }
    const see = (el: string, ev: Ev) => {
      vis.set(el, [...(vis.get(el) ?? []), ev])
      if (ev.v === '1' && !firstShow.has(el)) firstShow.set(el, ev.t)
    }
    let t = 0
    let latest = 0
    steps.forEach((step, i) => {
      const where = `steps[${i}]`
      if (step.at !== undefined) t = Math.max(0, num(step.at, t, where))
      checkKeys(step, STEP, where)
      const stagger = num(step.stagger, 0, where)
      const drawn =
        step.draw === undefined
          ? []
          : pick(step.draw, `${where}.draw`).filter(
              (x) =>
                x.kind === 'edge' ||
                !!x.pathEl ||
                (err(`${where}.draw: only edges, paths and lines can be drawn; use show`), false),
            )
      stepEase = step.ease === undefined ? undefined : String(step.ease)
      const drawDur = num(step.dur, DRAW, where)
      const later = drawn.length ? drawDur : 0
      const shown = pick(step.show, `${where}.show`)
      const hidden = pick(step.hide, `${where}.hide`)
      const grown = pick(step.grow, `${where}.grow`)
      const span = stagger * Math.max(0, Math.max(drawn.length, shown.length, hidden.length, grown.length) - 1)
      const hold = num(step.hold, Math.max(1, later + span + 0.7), where)
      drawn.forEach((x, j) =>
        drawAt.set(x.el, { t: t + j * stagger, target: x, dur: drawDur, ...(stepEase && { ease: stepEase }) }),
      )
      shown.forEach((x, j) => see(x.el, { t: t + later + j * stagger, v: '1', ramp: 0.4 }))
      hidden.forEach((x, j) => see(x.el, { t: t + later + j * stagger, v: '0', ramp: 0.4 }))
      const from = step.from ?? 'left'
      if (!['left', 'right', 'top', 'bottom', 'center'].includes(from))
        err(`${where}.from: "${from}" is none of left, right, top, bottom, center`)
      grown.forEach((x, j) =>
        grows.push({
          el: x.tfEl ?? x.el,
          base: x.el,
          t: t + later + j * stagger,
          from,
          dur: num(step.dur, 0.6, where),
          ...(stepEase && { ease: stepEase }),
        }),
      )
      for (const x of pick(step.mark, `${where}.mark`)) {
        if (!x.strokeEl) err(`${where}.mark: only nodes can be marked`)
        else marks.set(x.strokeEl, [...(marks.get(x.strokeEl) ?? []), [t + later, t + hold]])
      }
      for (const x of pick(step.done, `${where}.done`)) {
        if (!x.strokeEl) err(`${where}.done: only nodes can be done`)
        else if (!doneAt.has(x.strokeEl)) doneAt.set(x.strokeEl, t)
      }
      if (step.flow !== undefined) {
        const hops = parseSpec(String(step.flow), `${where}.flow`, ctx)
        const [a, b] = [t + later + 0.05, t + hold - 0.1]
        hops.forEach((hop, h) =>
          flows.push({
            hop,
            a: a + ((b - a) * h) / hops.length,
            b: a + ((b - a) * (h + 1)) / hops.length,
            where: `${where}.flow`,
          }),
        )
      }
      const ramp = num(step.dur, 0.6, where)
      for (const [id, by] of Object.entries(
        isObj(step.move)
          ? step.move
          : step.move === undefined
            ? {}
            : (err(`${where}.move: write it as move: {id: [dx, dy]}, counted from where the shape is drawn`), {}),
      ))
        for (const x of pick(id, `${where}.move`)) change(x, 'translate', by, t + later, ramp, `${where}.move`)
      for (const [id, props] of Object.entries(
        isObj(step.set)
          ? step.set
          : step.set === undefined
            ? {}
            : (err(`${where}.set: write it as set: {id: {fill: green, opacity: 0.4}}`), {}),
      )) {
        if (!isObj(props)) err(`${where}.set.${id}: write it as {fill: green, opacity: 0.4}`)
        else
          for (const x of pick(id, `${where}.set`))
            for (const [prop, value] of Object.entries(props))
              change(x, prop, value, t + later, ramp, `${where}.set.${id}`)
      }
      if (step.say !== undefined) says.push({ text: String(step.say), a: t, b: 0 })
      t += hold
      latest = Math.max(latest, t)
    })
    T = typeof d.loop === 'number' ? d.loop : loop ? latest + num(d.end, 1.5, 'end') + FADE : latest
    if (typeof d.loop === 'number' && d.loop < latest + FADE)
      warn(`loop: ${d.loop} s is shorter than the steps (${f(latest)} s) plus the fade-out (${FADE} s): the end is cut`)
    says.sort((x, y) => x.a - y.a)
    says.forEach((s, i) => (s.b = says[i + 1]?.a ?? (loop ? T - FADE : T)))
    const run = `${f(T)}s cubic-bezier(.3,.6,.3,1) ${loop ? 'infinite' : '1 both'}`
    // an edge nobody named comes with its ends, a frame with what is inside
    for (const e of edges.values()) {
      if (vis.has(e.el) || drawAt.has(e.el)) continue
      const times = [nodes.get(e.from)!.el, nodes.get(e.to)!.el]
        .map((el) => firstShow.get(el))
        .filter((x) => x !== undefined) as number[]
      if (times.length) see(e.el, { t: Math.max(...times) + 0.15, v: '1', ramp: 0.4 })
    }
    for (const fr of frames) {
      if (vis.has(fr.el)) continue
      const times = fr.of.map((n) => firstShow.get(n.el)).filter((x) => x !== undefined) as number[]
      if (times.length) see(fr.el, { t: Math.min(...times), v: '1', ramp: 0.4 })
    }
    for (const [el, { t: at, target, dur, ease }] of drawAt) {
      if (target.dashed) {
        see(el, { t: at, v: '1', ramp: dur })
        continue
      }
      see(el, { t: at, v: '1', ramp: 0.02 })
      attrs.set(target.pathEl!, ' pathLength="1"')
      play(
        target.pathEl!,
        track('stroke-dashoffset', '1', [{ t: at, v: '0', ramp: dur, ...(ease && { ease }) }], T),
        run,
        'stroke-dasharray:1',
      )
      if (target.kind === 'edge')
        play(`${el}h`, track('opacity', '0', [{ t: at + dur - 0.12, v: '1', ramp: 0.15 }], T), run)
    }
    for (const g of grows) faders.add(g.base)
    // what moved or grew fades out at the end of a loop and is back in place when the next one starts
    if (loop)
      for (const el of faders)
        if (!vis.has(el) && !sets.has(`${el}|opacity`))
          play(
            el,
            `0%{opacity:0}${f((0.3 / T) * 100)}%,${f(((T - FADE) / T) * 100)}%{opacity:1}100%{opacity:0}`,
            `${f(T)}s linear infinite`,
          )
    for (const [el, events] of vis) {
      const sorted = [...events].sort((a, b) => a.t - b.t)
      // there from the start and hidden at the end: it comes back at the start of the next round, not before
      if (loop && sorted[0]!.v === '0' && sorted.at(-1)!.v === '0')
        play(el, track('opacity', '0', [{ t: 0, v: '1', ramp: 0.3 }, ...sorted], T, true), run)
      else play(el, track('opacity', sorted[0]!.v === '1' ? '0' : '1', sorted, T), run)
    }
    const base = paint('line')
    for (const el of new Set([...marks.keys(), ...doneAt.keys()])) {
      const [ms, dn] = [marks.get(el) ?? [], doneAt.get(el) ?? Infinity]
      const at = (x: number) =>
        ms.some(([a, b]) => x >= a && x < b) ? paint('accent') : x >= dn ? paint('green') : base
      const cuts = [...new Set([...ms.flat(), dn].filter((x) => Number.isFinite(x)))].sort((a, b) => a - b)
      play(
        el,
        track(
          'stroke',
          base,
          cuts.map((x) => ({ t: x, v: at(x + 1e-6), ramp: 0.2 })),
          T,
        ),
        run,
      )
    }
    for (const g of grows) {
      const zero = g.from === 'center' ? '0' : g.from === 'left' || g.from === 'right' ? '0 1' : '1 0'
      const origin =
        g.from === 'center'
          ? 'center'
          : g.from === 'left' || g.from === 'right'
            ? `${g.from} center`
            : `center ${g.from}`
      play(
        g.el,
        track('scale', zero, [{ t: g.t, v: '1', ramp: g.dur, ...(g.ease && { ease: g.ease }) }], T, true),
        run,
        `transform-origin:${origin}`,
      )
    }
    for (const { el, prop, initial, events } of sets.values())
      play(el, track(prop, initial, events, T, MOVES.includes(prop)), run)
    for (const fl of flows)
      for (const h of fl.hop) {
        const found = findEdge(h, fl.where)
        if (!found) continue
        const id = `d-dot${++dotCount}`
        const [a, b] = [fl.a / T, fl.b / T]
        dot(
          `${found.edge.el}p`,
          undefined,
          4,
          `dur="${f(T)}s" ${loop ? 'repeatCount="indefinite"' : 'fill="freeze"'} calcMode="linear" keyTimes="0;${Math.round(a * 1000) / 1000};${Math.round(b * 1000) / 1000};1" keyPoints="${found.reverse ? '1;1;0;0' : '0;0;1;1'}"`,
          id,
        )
        play(
          id,
          track(
            'opacity',
            '0',
            [
              { t: fl.a, v: '1', ramp: 0.05 },
              { t: fl.b - 0.08, v: '0', ramp: 0.08 },
            ],
            T,
          ),
          `${f(T)}s linear ${loop ? 'infinite' : '1 both'}`,
        )
      }
    const spoken = says.filter(
      (s, i) => s.text !== '' && !(i > 0 && says[i - 1]!.text === s.text && ((says[i - 1]!.b = s.b), true)),
    )
    spoken.forEach((s, i) => {
      const id = `d-say${i}`
      over.push(`<text id="${id}" class="cap" x="${f(W / 2)}" y="${f(H - 22)}">${esc(s.text)}</text>`)
      play(
        id,
        track(
          'opacity',
          '0',
          [{ t: s.a, v: '1', ramp: 0.25 }, ...(loop || s.b < T ? [{ t: s.b - 0.25, v: '0', ramp: 0.25 }] : [])],
          T,
        ),
        `${f(T)}s linear ${loop ? 'infinite' : '1 both'}`,
      )
    })
  }

  // motion: all the time
  if (d.motion !== undefined && !Array.isArray(d.motion))
    err('motion: write a list; each entry is a map like {pulse: hub}')
  for (const [i, m] of (Array.isArray(d.motion) ? d.motion : []).entries()) {
    const where = `motion[${i}]`
    const verbs = isObj(m) ? Object.keys(m).filter((k) => k in AMBIENT) : []
    if (!isObj(m) || verbs.length !== 1) {
      err(`${where}: an entry has exactly one of ${Object.keys(AMBIENT).join(', ')}, like {pulse: hub, dur: 2}`)
      continue
    }
    const verb = verbs[0]!
    checkKeys(m, AMBIENT[verb]!, `${where} (${verb})`, verb)
    const dur = num(
      m.dur,
      { flow: 1.6, glow: 3, pulse: 2, blink: 2, flash: 1.2, spin: 6, move: 4, dash: 0.8, anim: 2 }[verb]!,
      where,
    )
    if (dur <= 0) {
      err(`${where}: dur is seconds, more than 0`)
      continue
    }
    const stagger = num(m.stagger, 0, where)
    const delayOf = (j: number) => {
      const off = (((num(m.delay, 0, where) + j * stagger) % dur) + dur) % dur
      return off < 1e-9 ? 0 : off - dur
    }
    const ease = m.ease ?? 'ease-in-out'
    if (verb === 'flow') {
      const spec = String(m.flow)
      const n = Math.max(1, Math.round(num(m.dots, 1, where)))
      const emit = (pathEl: string, phase: number, reverse: boolean) => {
        for (let j = 0; j < n; j++) {
          const start = ((((phase + j / n) * dur + num(m.delay, 0, where)) % dur) + dur) % dur
          dot(
            pathEl,
            m.color,
            num(m.r, 3.5, where),
            `dur="${f(dur)}s" begin="${f(start - dur)}s" repeatCount="indefinite"${reverse !== !!m.reverse ? ' keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : ''}`,
          )
        }
      }
      if (isSpec(spec)) {
        for (const hop of parseSpec(spec, where, ctx))
          hop.forEach((h, j) => {
            const found = findEdge(h, where)
            if (found) emit(`${found.edge.el}p`, j / hop.length, found.reverse)
          })
      } else
        pick(m.flow, where).forEach((x, j, all) => {
          if (!x.pathEl) err(`${where}: flow runs along edges ("a > b") or along a path or line with an id`)
          else emit(x.pathEl, j / all.length, false)
        })
      continue
    }
    const chosen = pick(m[verb], where)
    chosen.forEach((x, j) => {
      const moves =
        ['pulse', 'spin', 'move'].includes(verb) ||
        (verb === 'anim' && ['translate', 'scale', 'rotate'].includes(m.prop))
      const el = verb === 'dash' ? x.pathEl : moves ? (x.tfEl ?? x.el) : x.el
      const d0 = `${f(delayOf(j))}s`
      if (verb === 'glow') {
        if (!x.box) return void err(`${where}: glow needs a node or a rect, circle or ellipse`)
        const color = paint(m.color ?? 'accent')
        const grad = gradients.get(color) ?? (gradients.set(color, `d-glow${gradients.size}`), gradients.get(color)!)
        const id = `d-halo${halos.length}`
        halos.push(
          `<ellipse id="${id}" cx="${f(x.box.x + x.box.w / 2)}" cy="${f(x.box.y + x.box.h / 2)}" rx="${f(x.box.w / 2 + 34)}" ry="${f(x.box.h / 2 + 34)}" fill="url(#${grad})"/>`,
        )
        play(id, '0%,100%{opacity:.35}50%{opacity:1}', `${f(dur)}s ease-in-out infinite`)
      } else if (verb === 'pulse')
        play(el!, `0%,100%{scale:1}50%{scale:${num(m.scale, 1.06, where)}}`, `${f(dur)}s ${ease} ${d0} infinite`)
      else if (verb === 'blink')
        play(el!, `0%,100%{opacity:1}50%{opacity:${num(m.to, 0.3, where)}}`, `${f(dur)}s ${ease} ${d0} infinite`)
      else if (verb === 'flash') {
        const low = num(m.low, 0.25, where)
        const decay = Math.min(95, Math.max(5, (num(m.decay, dur / 2, where) / dur) * 100))
        play(el!, `0%{opacity:1}${f(decay)}%,100%{opacity:${low}}`, `${f(dur)}s ease-out ${d0} infinite`)
      } else if (verb === 'spin')
        play(el!, `to{rotate:${m.reverse ? -360 : 360}deg}`, `${f(dur)}s linear ${d0} infinite`)
      else if (verb === 'move') {
        const by = nums(m.by, 2, where, 'move: id, by: [dx, dy]')
        if (!by) return
        if (m.yoyo)
          play(
            el!,
            `0%,100%{translate:0 0}50%{translate:${f(by[0]!)}px ${f(by[1]!)}px}`,
            `${f(dur)}s ${ease} ${d0} infinite`,
          )
        else
          play(
            el!,
            `from{translate:0 0}to{translate:${f(by[0]!)}px ${f(by[1]!)}px}`,
            `${f(dur)}s ${m.ease ?? 'linear'} ${d0} infinite`,
          )
      } else if (verb === 'dash') {
        if (!el) return void err(`${where}: dash runs along edges or along a path or line with an id`)
        play(el, `to{stroke-dashoffset:${m.reverse ? 11 : -11}}`, `${f(dur)}s linear infinite`, 'stroke-dasharray:5 6')
      } else if (verb === 'anim') {
        const values: unknown[] = Array.isArray(m.values) ? m.values : []
        if (typeof m.prop !== 'string' || values.length < 2)
          return void err(`${where}: write it as {anim: id, prop: opacity, values: [0, 1, 0], dur: 2}`)
        const times: number[] = Array.isArray(m.times)
          ? m.times.map(Number)
          : values.map((_, k) => k / (values.length - 1))
        if (times.length !== values.length)
          return void err(`${where}: times needs as many entries as values (${values.length}), from 0 to 1`)
        const unit = (v: unknown) =>
          Array.isArray(v)
            ? v.map((x) => (typeof x === 'number' && m.prop === 'translate' ? `${x}px` : x)).join(' ')
            : typeof v === 'number' && m.prop === 'rotate'
              ? `${v}deg`
              : v
        const body = values.map((v, k) => `${f(times[k]! * 100)}%{${m.prop}:${unit(v)}}`).join('')
        const start = m.once ? `${f(num(m.delay, 0, where) + j * stagger)}s` : d0
        play(
          el!,
          body,
          `${f(dur)}s ${m.ease ?? 'linear'} ${start} ${m.once ? '1 both' : 'infinite'}${m.alternate ? ' alternate' : ''}`,
        )
      }
    })
  }
  if (errors.length) return { errors, warnings }

  // ---- write it
  const vars = (p: Record<string, string>) =>
    Object.entries(p)
      .map(([k, v]) => `--${k}:${v}`)
      .join(';')
  const css: string[] = []
  if (auto) css.push(`svg{${vars(palette)}}@media(prefers-color-scheme:dark){svg{${vars(darkToo)}}}`)
  css.push(`text{font-family:${SANS}}`)
  if (hasTitle(d)) css.push(`.t{font-size:20px;font-weight:600;fill:${paint('text')}}`)
  if (nodes.size)
    css.push(
      `.n rect{fill:${paint('panel')};stroke:${paint('line')};stroke-width:1.5}`,
      `.n text{text-anchor:middle;fill:${paint('text')};font-size:15px;font-weight:600}`,
      `.n .s{font-size:12px;font-weight:400;fill:${paint('muted')}}`,
    )
  if (edges.size)
    css.push(
      `.w{fill:none;stroke:${paint('line')};stroke-width:1.6}`,
      `.a{fill:${paint('line')}}`,
      `.el{font-size:12px;fill:${paint('muted')};text-anchor:middle${auto ? '' : `;paint-order:stroke;stroke:${paint('bg')};stroke-width:5px`}}`,
    )
  if (frames.length)
    css.push(
      `.g rect{fill:none;stroke:${paint('line')};stroke-dasharray:5 5}`,
      `.g text{font-size:12px;fill:${paint('muted')}}`,
    )
  if (dots.length) css.push(`.dot{fill:${paint('accent')}}`)
  if (hasCaptions(d)) css.push(`.cap{font-size:14px;fill:${paint('muted')};text-anchor:middle}`)
  for (const [body, name] of keyframes) css.push(`@keyframes ${name}{${body}}`)
  for (const [el, list] of anims)
    css.push(
      `#${el}{animation:${list.join(',')};${origins.get(el) ?? 'transform-box:fill-box;transform-origin:center'}${(decl.get(el) ?? []).map((x) => `;${x}`).join('')}}`,
    )
  if (anims.size || dots.length)
    css.push(`@media(prefers-reduced-motion:reduce){*{animation:none!important}.dot{display:none}}`)
  const lengthed = (svg: string) =>
    [...attrs].reduce((text, [el, attr]) => text.replace(`<path id="${el}"`, `<path id="${el}"${attr}`), svg)
  const out: string[] = []
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(d.title ?? 'drawing')}">`,
  )
  out.push(`<style>${css.join('')}</style>`)
  if (gradients.size)
    out.push(
      `<defs>${[...gradients].map(([color, id]) => `<radialGradient id="${id}"><stop offset="0" stop-color="${esc(color)}" stop-opacity=".45"/><stop offset="1" stop-color="${esc(color)}" stop-opacity="0"/></radialGradient>`).join('')}</defs>`,
    )
  if (!auto)
    out.push(
      `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="14" style="fill:${paint('bg')};stroke:${paint('border')}"/>`,
    )
  if (hasTitle(d)) out.push(`<text class="t" x="${PAD}" y="${PAD + 20}">${esc(d.title)}</text>`)
  out.push(...under.map(lengthed), ...halos)
  for (const fr of frames)
    out.push(
      `<g id="${fr.el}" class="g"><rect x="${f(fr.box.x)}" y="${f(fr.box.y)}" width="${f(fr.box.w)}" height="${f(fr.box.h)}" rx="12"/><text x="${f(fr.box.x + 12)}" y="${f(fr.box.y + 18)}">${esc(fr.label)}</text></g>`,
    )
  for (const { edge: e, d: way, head, label } of wires) {
    const color = e.color === undefined ? '' : paint(e.color)
    const wire = `${color ? `stroke:${color};` : ''}${e.dashed ? 'stroke-dasharray:5 5' : ''}`
    out.push(
      `<g id="${e.el}"><path id="${e.el}p" class="w"${attrs.get(`${e.el}p`) ?? ''} d="${way}"${wire ? ` style="${esc(wire)}"` : ''}/><g id="${e.el}h">${head ? `<path class="a" d="${head}"${color ? ` style="fill:${esc(color)}"` : ''}/>` : ''}${e.label ? `<text class="el" x="${f(label[0])}" y="${f(label[1] - (horiz ? 7 : -4))}"${horiz ? '' : ' style="text-anchor:start" dx="8"'}>${esc(e.label)}</text>` : ''}</g></g>`,
    )
  }
  out.push(...dots)
  for (const n of nodes.values()) {
    const rx = n.shape === 'box' ? 10 : n.h / 2
    const own =
      n.color === undefined ? '' : ` style="stroke:${esc(paint(n.color))};fill:${esc(paint(`${n.color}/14`))}"`
    const [mx, my] = [n.x + n.w / 2, n.y + n.h / 2]
    out.push(
      `<g id="${n.el}" class="n"><rect id="${n.el}r" x="${f(n.x)}" y="${f(n.y)}" width="${f(n.w)}" height="${f(n.h)}" rx="${f(rx)}"${own}/><text x="${f(mx)}" y="${f(my + (n.sub ? -3 : 5))}">${esc(n.label)}</text>${n.sub ? `<text class="s" x="${f(mx)}" y="${f(my + 15)}">${esc(n.sub)}</text>` : ''}</g>`,
    )
  }
  out.push(...over.map(lengthed), '</svg>')
  return { svg: out.join('\n'), errors, warnings, width: W, height: H, seconds: T }
}
