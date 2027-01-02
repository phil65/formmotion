/**
 * A shape over a diagram can hang on a node or on the frame of a group, so that nobody has to read coordinates out of
 * the result: `on: api, side: right` moves the whole shape there (its own numbers count from that point), and a name
 * like `api.right` or `api.right 8 4` stands for a point wherever one is written. Here the shape somebody wrote
 * becomes one with numbers only.
 */
import type { Box, Point } from './box.js'
import type { Frame } from './groups.js'
import { isObj, type Obj } from './input.js'
import { toNumber, type Messages } from './messages.js'
import { didYouMean } from './nearest.js'
import type { DiagramNode, Nodes } from './nodes.js'
import { pathText, segmentsOf } from './path.js'
import { short } from './text.js'

export const SIDES = [
  'center',
  'left',
  'right',
  'top',
  'bottom',
  'top left',
  'top right',
  'bottom left',
  'bottom right',
]

/** A node or a frame that a shape can hang on. Its box is the one that is moved when the diagram is placed. */
export interface Anchor {
  el: string
  box: Box
  /** Its ends are half circles (a pill, a circle, a dot): a corner is the point of the outline towards it. */
  round: boolean
  /** How far from the middle of this side the ends of its edges lie; nothing when no edge ends there. */
  ends?: (side: string) => number | undefined
}

/** By the name somebody writes: the id of a node, else the name of a group. */
export type Anchors = Map<string, Anchor>

/** Where the edges meet each node, as they are drawn now: the layouts say it before the shapes are drawn. */
export interface Meetings {
  at: Map<DiagramNode, Point[]>
  /** The edges run straight through the room of a node before they turn (the layered layout). */
  straight: boolean
}

/** What stays free before the corner of a node. */
const CORNER = 10

/**
 * How far past the middle of a side the ends of the edges on it lie, towards where a text beside them goes: up on a
 * left or right side, to the right on a top or bottom one. Nothing when no edge ends on that side. Edges that turn
 * right at the node fan out over the text: there it counts as far as the corner.
 */
function endsOn(n: DiagramNode, meetings: Meetings, side: string): number | undefined {
  const { x, y, w, h } = n
  const sideOf = ([px, py]: Point) => {
    const far = [px - x, x + w - px, py - y, y + h - py].map(Math.abs)
    return ['left', 'right', 'top', 'bottom'][far.indexOf(Math.min(...far))]
  }
  const here = (meetings.at.get(n) ?? []).filter((p) => sideOf(p) === side)
  if (!here.length) return undefined
  const level = side === 'left' || side === 'right'
  const least = meetings.straight ? 0 : Math.max(0, (level ? h : w) / 2 - CORNER)
  return Math.max(least, ...here.map(([px, py]) => (level ? y + h / 2 - py : px - x - w / 2)))
}

export function anchorsOf(nodes: Nodes, frames: Frame[], meetings: Meetings): Anchors {
  const anchors: Anchors = new Map()
  for (const n of nodes.values())
    anchors.set(n.id, { el: n.el, box: n, round: n.shape !== 'box', ends: (side) => endsOn(n, meetings, side) })
  for (const frame of frames)
    if (!anchors.has(frame.name)) anchors.set(frame.name, { el: frame.el, box: frame.box, round: false })
  return anchors
}

/** The point of an anchor that a side names. */
export function pointOn({ box, round }: Anchor, side: string): Point {
  const words = side.split(' ')
  const [across, upright] = [
    words.find((w) => w === 'left' || w === 'right'),
    words.find((w) => w === 'top' || w === 'bottom'),
  ]
  const { x, y, w, h } = box
  if (across && upright && round) {
    const r = Math.min(w, h) / 2
    const reach = r * Math.SQRT1_2
    const [cx, cy] = [across === 'left' ? x + r : x + w - r, upright === 'top' ? y + r : y + h - r]
    return [cx + (across === 'left' ? -reach : reach), cy + (upright === 'top' ? -reach : reach)]
  }
  return [
    across === 'left' ? x : across === 'right' ? x + w : x + w / 2,
    upright === 'top' ? y : upright === 'bottom' ? y + h : y + h / 2,
  ]
}

const NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)`
/** `name.side`, and after it how far from there: `api.right`, `Web UI.top left 8 -4`. The longer sides come first. */
const NAMED = new RegExp(
  String.raw`^(.+)\.(${SIDES.toSorted((a, b) => b.length - a.length).join('|')})(?:\s+(${NUMBER})\s+(${NUMBER}))?$`,
)

/** The fields of a shape in which points stand as a flat list. */
const LISTS = ['rect', 'circle', 'ellipse', 'line']

/** Whether a shape, or one inside it, hangs on something: only then it is looked at before the drawing has its size. */
export function hangs(s: unknown): boolean {
  if (!isObj(s)) return false
  if (s.on !== undefined) return true
  const named = (v: unknown) => typeof v === 'string' && NAMED.test(v.trim())
  const lists = [...LISTS, 'poly', 'at'].map((key) => s[key])
  if (lists.some((v) => named(v) || (Array.isArray(v) && v.some(named)))) return true
  return Array.isArray(s.group) && s.group.some(hangs)
}

/** Whether all of a shape hangs on what it names: it is `on` something, or each of its points is a name. */
export function hangsWhole(s: Obj, kind: string): boolean {
  if (s.on !== undefined) return true
  const named = (v: unknown) => typeof v === 'string' && NAMED.test(v.trim())
  if (kind === 'line' || kind === 'poly') return Array.isArray(s[kind]) && s[kind].every(named)
  if (LISTS.includes(kind)) return Array.isArray(s[kind]) && named(s[kind][0])
  return (kind === 'text' || kind === 'group') && named(s.at)
}

export interface Hanging {
  anchors: Anchors
  /** Inside a group that is moved (`at`, `on`): there the numbers count from the group, and names have no place. */
  moved: boolean
  /** Inside a group with `room: false`. */
  roomless: boolean
  /** What the shapes hang on, filled in as they are read. */
  used: Set<Anchor>
  /** The element of the nearest group around the shape that has one. */
  parent?: string
}

/**
 * Where a text of this size stands by itself, counted from a side: clear of the border, in line with the middle.
 * Where edges end on that side (`ends`: that far from the middle), it stands past the last of them: above it beside a
 * node, right of it above or below one.
 */
function besideFor(side: string, size: number, ends?: number): Point {
  const GAP = 6
  const past = ends === undefined ? undefined : ends + GAP
  const level = side === 'left' || side === 'right'
  const dx = side.includes('left') ? -GAP : side.includes('right') ? GAP : (past ?? 0)
  const dy = side.includes('top') ? -GAP : side.includes('bottom') ? GAP + size * 0.8 : size * 0.35
  return [dx, Math.round((level && past !== undefined ? 1 - past : dy) * 10) / 10]
}

const finite = (v: unknown[]) => v.every((x) => Number.isFinite(toNumber(x)))

/** The first `points` points of a flat list, moved. What is no such list stays: its kind says what is wrong. */
function movedList(list: unknown, points: number, [dx, dy]: Point): unknown {
  if (!Array.isArray(list) || list.length < 2 * points || !finite(list.slice(0, 2 * points))) return list
  return list.map((v, i) => (i < 2 * points ? Number(v) + (i % 2 ? dy : dx) : v))
}

/** The shape with numbers in place of names, and moved to what it is `on`. */
export function hung(s: Obj, kind: string, where: string, { anchors, moved, used }: Hanging, { err }: Messages): Obj {
  const find = (name: string, said: string): Anchor | undefined => {
    const anchor = anchors.get(name)
    const known = [...anchors.keys()]
    if (!anchor)
      err(
        `${where}: ${said}: there is no node or group "${name}"${didYouMean(name, known)} ${known.length ? `Nodes and groups: ${known.join(', ')}` : 'The drawing has no nodes'}`,
      )
    else if (moved)
      err(
        `${where}: ${said} is a place in the drawing, but this shape is inside a group that is moved; write it on the group`,
      )
    else used.add(anchor)
    return anchor && !moved ? anchor : undefined
  }
  /** The point a name stands for; nothing when the text is no such name, [0, 0] (with an error) when nothing has it. */
  let names = 0
  const pointFor = (v: unknown): Point | undefined => {
    const found = typeof v === 'string' ? NAMED.exec(v.trim()) : null
    if (!found) return undefined
    names++
    const anchor = find(found[1]!, `"${v}"`)
    if (!anchor) return [0, 0]
    const [x, y] = pointOn(anchor, found[2]!)
    return [x + Number(found[3] ?? 0), y + Number(found[4] ?? 0)]
  }
  const numbers = (list: unknown) => (Array.isArray(list) ? list.flatMap((v) => pointFor(v) ?? [v]) : list)

  const out: Obj = { ...s }
  if (LISTS.includes(kind)) out[kind] = numbers(s[kind])
  if (kind === 'poly' && Array.isArray(s.poly)) out.poly = s.poly.map((v: unknown) => pointFor(v) ?? v)
  if ((kind === 'text' || kind === 'group') && s.at !== undefined) out.at = pointFor(s.at) ?? numbers(s.at)

  if (s.side !== undefined && s.on === undefined)
    err(`${where}: side says where on a node; write on: with its name too`)
  if (s.on === undefined) return out
  delete out.on
  delete out.side
  // a group that is on something needs no place of its own, and a text stands a little off the side it is on
  if (kind === 'group') out.at ??= [0, 0]
  if (kind === 'text') out.at ??= besideFor(String(s.side ?? 'center'), Number(s.size) || 14)
  if (names)
    err(
      `${where}: with on the numbers count from "${s.on}", and a name like "api.right" is a place in the drawing; write one of the two in a shape`,
    )
  const side = String(s.side ?? 'center')
  if (!SIDES.includes(side)) err(`${where}: side "${side}" is none of ${SIDES.join(', ')}`)
  const anchor = find(String(s.on), 'on')
  if (!anchor || !SIDES.includes(side) || names) return out
  const by = pointOn(anchor, side)
  // a text that somebody left to itself keeps off the edges that end on its side
  const ends = kind === 'text' && s.at === undefined ? anchor.ends?.(side) : undefined
  if (ends !== undefined) {
    out.at = besideFor(side, Number(s.size) || 14, ends)
    if (side === 'top' || side === 'bottom') out.anchor ??= 'start'
  }
  // the pivot is written in the shape's own numbers too; those of a group count from the group anyway
  if (kind !== 'group' && Array.isArray(s.origin) && s.origin.length === 2) out.origin = movedList(s.origin, 1, by)
  if (kind === 'line') out.line = movedList(out.line, 2, by)
  else if (LISTS.includes(kind)) out[kind] = movedList(out[kind], 1, by)
  else if (kind === 'poly' && Array.isArray(out.poly)) {
    const flat = out.poly.flat()
    if (flat.length % 2 === 0 && finite(flat)) out.poly = movedList(flat, flat.length / 2, by)
  } else if (kind === 'text' || kind === 'group') {
    out.at = movedList(out.at, 1, by)
    // a text beside a node begins there, or ends there
    if (kind === 'text') out.anchor ??= side.includes('left') ? 'end' : side.includes('right') ? 'start' : 'middle'
  } else if (kind === 'path') {
    const segments = segmentsOf(s.path)
    if (segments)
      out.path = pathText(
        segments.map((segment) => ({
          ...segment,
          points: segment.points.map(([x, y]): Point => [x + by[0], y + by[1]]),
        })),
      )
    else
      err(
        `${where}: path "${s.path}" can't be read, so it can't be moved to "${s.on}"; write path data like "M0 0C10 -10 30 -10 40 0"`,
      )
  } else if (kind === 'svg') out.svg = `<g transform="translate(${short(by[0])} ${short(by[1])})">${s.svg}</g>`
  return out
}
