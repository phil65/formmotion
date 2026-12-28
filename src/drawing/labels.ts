/** The labels of edges that run straight from node to node: each moves off what it would stand on. */
import { boxAround, grown, type Box, type Point } from './box.js'
import type { Frame } from './groups.js'
import { roomOf } from './nodes.js'
import { pointsAlong } from './path.js'
import type { Diagram } from './ranks.js'
import type { Side } from './sides.js'
import { textWidth } from './text.js'
import type { Wire } from './wires.js'

/** Where a label can stand at a point of its line. */
interface Place {
  label: Point
  side: Side
  anchor?: 'start' | 'end'
}

/** The box of the letters, as `write.ts` sets them. */
function boxOf(text: string, { label: [x, y], side, anchor }: Place): Box {
  const w = textWidth(text, 12) * 1.1
  if (side === 'left' || side === 'right') return { x: side === 'right' ? x + 8 : x - 8 - w, y: y - 5, w, h: 12 }
  const left = anchor === 'start' ? x + 4 : anchor === 'end' ? x - 4 - w : x - w / 2
  return { x: left, y: side === 'top' ? y - 16 : y + 7, w, h: 12 }
}

const meet = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const holds = (a: Box, b: Box) => a.x <= b.x && a.y <= b.y && a.x + a.w >= b.x + b.w && a.y + a.h >= b.y + b.h
const within = ([x, y]: Point, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h

/** How far along a line the label is tried: the middle first. */
const ALONG = [0.5, 0.36, 0.64, 0.24, 0.76]
const UPRIGHT: Side[] = ['right', 'left']
const LEVEL: Side[] = ['top', 'bottom']

/** The places along a line, the nearest to its middle first: above and below where it runs level, else beside. */
function placesOn(line: Point[]): Place[] {
  const far = line.map((p, i) => (i ? Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0))
  const total = far.reduce((sum, step) => sum + step, 0)
  return ALONG.flatMap((share) => {
    let [i, gone] = [0, 0]
    while (i < line.length - 1 && gone + far[i + 1]! < share * total) gone += far[++i]!
    const [before, label, after] = [line[Math.max(0, i - 2)]!, line[i]!, line[Math.min(line.length - 1, i + 2)]!]
    const level = Math.abs(after[0] - before[0]) >= Math.abs(after[1] - before[1])
    const leaning = LEVEL.flatMap((side) => [
      { label, side, anchor: 'start' as const },
      { label, side, anchor: 'end' as const },
    ])
    return [...(level ? LEVEL : UPRIGHT).map((side) => ({ label, side })), ...leaning]
  })
}

/** Points along the border of a frame, as near to each other as those of a line. */
function borderOf({ x, y, w, h }: Box, step = 4): Point[] {
  const level = Array.from({ length: Math.ceil(w / step) + 1 }, (_, i) => Math.min(x + w, x + i * step))
  const upright = Array.from({ length: Math.ceil(h / step) + 1 }, (_, i) => Math.min(y + h, y + i * step))
  return [
    ...level.flatMap((at): Point[] => [
      [at, y],
      [at, y + h],
    ]),
    ...upright.flatMap((at): Point[] => [
      [x, at],
      [x + w, at],
    ]),
  ]
}

/**
 * A label that stands on a node, on a line or on another label goes to the first place along its own line where it
 * stands on nothing; where there is none, off the nodes and the other labels at least. The border of a frame is a
 * line too, once the frames have their places. Loops and arcs keep theirs: the layout kept room for them.
 */
export function clearLabels(wires: Wire[], { nodes }: Diagram, frames: Frame[] = []): void {
  const rooms = [...nodes.values()].map(roomOf)
  if (!rooms.length) return
  const inside = grown(boxAround([...rooms, ...wires.flatMap((wire) => (wire.room ? [wire.room] : []))]), {
    left: 24,
    right: 24,
    top: 24,
    bottom: 24,
  })
  const lines = wires.map((wire) => pointsAlong(wire.d, 4))
  const borders = frames.map((frame) => borderOf(frame.box))
  const boxes = wires.map((wire) => (wire.edge.label ? boxOf(wire.edge.label, wire) : undefined))
  // a node hides the letters, another label makes both unreadable
  const seen = (box: Box, own: number) =>
    holds(inside, box) &&
    !rooms.some((room) => meet(room, box)) &&
    !boxes.some((other, i) => i !== own && other && meet(other, box))
  const off = (box: Box, all: Point[][]) => !all.some((line) => line.some((p) => within(p, box)))
  const clear = (box: Box, own: number) => seen(box, own) && off(box, lines)
  const free = (box: Box, own: number) => clear(box, own) && off(box, borders)
  wires.forEach((wire, i) => {
    const { edge } = wire
    if (!edge.label || wire.room || wire.on || edge.from === edge.to || free(boxes[i]!, i)) return
    const places = placesOn(lines[i]!)
    // on the border of a frame it can be read better than on an edge, and on a line still, when nothing else is free
    const first = (fits: (box: Box, own: number) => boolean) =>
      fits(boxes[i]!, i) ? undefined : places.find((one) => fits(boxOf(edge.label!, one), i))
    const place =
      places.find((one) => free(boxOf(edge.label!, one), i)) ??
      (clear(boxes[i]!, i) ? undefined : (first(clear) ?? first(seen)))
    if (!place) return
    boxes[i] = boxOf(edge.label, place)
    wire.label = place.label
    wire.side = place.side
    wire.anchor = place.anchor
  })
}
