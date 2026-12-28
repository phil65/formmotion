import { describe, expect, test } from 'bun:test'
import { compile } from '../src/drawing/compile.js'

/** A diagram that leaves its placing to the layered layout. */
const drawn = (d: object) => compile({ version: 0, ...d, layout: 'layered' })

interface Box {
  x: number
  y: number
  w: number
  h: number
}
type P = [number, number]

function boxOf(svg: string | undefined, id: string, tag = 'r'): Box {
  const found = new RegExp(`id="d-${id}${tag}"[^>]*? x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`)
  const [x, y, w, h] = found
    .exec(svg ?? '')!
    .slice(1)
    .map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

/** The frame of a group: the rect inside its `<g>`. */
function frameOf(svg: string | undefined, name: string): Box {
  const found = new RegExp(
    `id="d-g-${name}" class="g"><rect x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`,
  )
  const [x, y, w, h] = found
    .exec(svg ?? '')!
    .slice(1)
    .map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

/** Points along the line of an edge: lines and curves, each curve in 16 steps. */
function wayOf(svg: string | undefined, edge: string): P[] {
  const d = new RegExp(`id="d-e-${edge}p" class="w"[^>]* d="([^"]+)"`).exec(svg ?? '')![1]!
  const out: P[] = []
  let at: P = [0, 0]
  for (const [, cmd, rest] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const q = (rest!.match(/-?[\d.]+/g) ?? []).map(Number)
    const per = cmd === 'C' ? 6 : 2
    for (let k = 0; k + per <= q.length; k += per) {
      const p: P[] = [at, ...Array.from({ length: per / 2 }, (_, i): P => [q[k + 2 * i]!, q[k + 2 * i + 1]!])]
      for (let i = cmd === 'M' ? 16 : 1; i <= 16; i++) {
        const [u, v] = [i / 16, 1 - i / 16]
        const w = per === 6 ? [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3] : [v, u]
        out.push([0, 1].map((c) => p.reduce((sum, pt, j) => sum + w[j]! * pt[c]!, 0)) as P)
      }
      at = p.at(-1)!
    }
  }
  return out
}

const inside = ([px, py]: P, { x, y, w, h }: Box) => px > x && px < x + w && py > y && py < y + h
const within = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h
const apart = (a: Box, b: Box) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y

describe('the layered layout', () => {
  test('orders the nodes of a rank so that edges do not cross', () => {
    // as written, x stands before y, and the edges to them would cross
    const { svg, errors } = drawn({ edges: ['top > a, b', 'b > x', 'a > y'] })
    expect(errors).toEqual([])
    expect(boxOf(svg, 'a').y).toBeLessThan(boxOf(svg, 'b').y)
    expect(boxOf(svg, 'y').y).toBeLessThan(boxOf(svg, 'x').y)
  })

  test('leads a long edge past the nodes between its ends', () => {
    for (const dir of ['right', 'down']) {
      const { svg, errors } = drawn({ dir, edges: ['a > b > c > d', 'a > d', 'a > c'] })
      expect(errors).toEqual([])
      for (const [edge, others] of [
        ['a-d', ['b', 'c']],
        ['a-c', ['b', 'd']],
      ] as const)
        for (const p of wayOf(svg, edge)) for (const id of others) expect(inside(p, boxOf(svg, id))).toBe(false)
    }
  })

  test('begins a circle where its writer begins, whatever `nodes` lists first', () => {
    const edges = ['plan > build', 'build > test', 'test > plan']
    const { svg } = drawn({ nodes: { test: { color: 'red' } }, edges })
    expect(boxOf(svg, 'plan').x).toBeLessThan(boxOf(svg, 'build').x)
    expect(boxOf(svg, 'build').x).toBeLessThan(boxOf(svg, 'test').x)
    // and the edges are where the nodes are: its head ends at the side of build
    const [build, [x, y]] = [boxOf(svg, 'build'), wayOf(svg, 'plan-build').at(-1)!]
    expect(build.x - x).toBeCloseTo(8, 5)
    expect(y).toBeCloseTo(build.y + build.h / 2, 5)
  })

  test('keeps room on the line for the label of an edge', () => {
    const { svg, errors } = drawn({ edges: ['a > b: a long label here', 'a > c'] })
    expect(errors).toEqual([])
    const [a, b] = [boxOf(svg, 'a'), boxOf(svg, 'b')]
    const [, x, y] = /<text class="el" x="([\d.]+)" y="([\d.]+)">a long label here</.exec(svg ?? '')!.map(Number)
    expect(x).toBeGreaterThan(a.x + a.w + 60)
    expect(x).toBeLessThan(b.x - 60)
    // on the line: its baseline is a little below the line that arrives at b
    const end = wayOf(svg, 'a-b').at(-1)!
    expect(y! - end[1]).toBeCloseTo(4, 5)
  })

  test('makes the nodes of a rank as wide as the widest of them', () => {
    const { svg } = drawn({ edges: ['hub > a, a much longer name'] })
    expect(boxOf(svg, 'a').w).toBe(boxOf(svg, 'a-much-longer-name').w)
    expect(boxOf(svg, 'a').x).toBe(boxOf(svg, 'a-much-longer-name').x)
  })

  test('spreads the diagram over a size that has room, and tells when there is too little', () => {
    const edges = ['in > hub > one, two, three']
    const [plain, wide] = [drawn({ edges }), drawn({ edges, size: [960, 400] })]
    expect([wide.width, wide.height, wide.warnings]).toEqual([960, 400, []])
    const span = (svg: string | undefined) => boxOf(svg, 'one').x - boxOf(svg, 'in').x
    expect(span(wide.svg)).toBeGreaterThan(1.5 * span(plain.svg))
    const small = drawn({ edges, size: [200, 400] })
    expect(small.warnings).toEqual([expect.stringContaining('size [200, 400] is too small')])
    expect(small.width).toBeLessThan(plain.width!)
  })

  test('keeps the room of a loop free', () => {
    const { svg, errors, height } = drawn({ edges: ['a > b', 'b > b: again', 'c > b'] })
    expect(errors).toEqual([])
    for (const [px, py] of wayOf(svg, 'b-b')) {
      expect(py).toBeGreaterThan(0)
      expect(py).toBeLessThan(height!)
      for (const id of ['a', 'c']) expect(inside([px, py], boxOf(svg, id))).toBe(false)
    }
  })

  test('is not asked when the ranks are written out', () => {
    const d = { edges: ['top > a, b', 'b > x', 'a > y'], ranks: ['top', 'a, b', 'x, y'] }
    expect(drawn(d).svg).toBe(compile({ version: 0, ...d }).svg)
  })

  test('another layout is an error', () => {
    expect(compile({ version: 0, edges: ['a > b'], layout: 'force' }).errors).toEqual([
      'layout: the only one to ask for is "layered"',
    ])
  })
})

describe('groups in the layered layout', () => {
  const edges = ['users > gateway > auth, orders, search', 'orders > queue > mailer', 'search > index']

  test('a frame holds its nodes and no other', () => {
    const groups = { services: 'auth, search', async: 'queue, mailer' }
    const { svg, errors, warnings } = drawn({ edges, groups })
    expect([errors, warnings]).toEqual([[], []])
    const services = frameOf(svg, 'services')
    for (const id of ['auth', 'search']) expect(within(boxOf(svg, id), services)).toBe(true)
    // orders stands between the two as written, and is led out of the frame
    for (const id of ['users', 'gateway', 'orders', 'queue', 'mailer', 'index'])
      expect(apart(boxOf(svg, id), services)).toBe(true)
    expect(apart(services, frameOf(svg, 'async'))).toBe(true)
  })

  test('a group of nodes that are all in another one lies inside its frame', () => {
    const groups = { backend: 'auth, orders, search, queue, mailer', async: 'queue, mailer' }
    const { svg, warnings } = drawn({ dir: 'down', edges, groups })
    expect(warnings).toEqual([])
    const [backend, async] = [frameOf(svg, 'backend'), frameOf(svg, 'async')]
    expect(within(async, backend)).toBe(true)
    // the name of the outer one stays free
    expect(async.y - backend.y).toBeGreaterThanOrEqual(34)
    for (const id of ['users', 'gateway', 'index']) expect(apart(boxOf(svg, id), backend)).toBe(true)
  })

  test('a group that shares only some nodes with another gets its frame around them afterwards', () => {
    const groups = { services: 'auth, orders', odd: 'orders, queue' }
    const { svg, errors } = drawn({ edges, groups })
    expect(errors).toEqual([])
    for (const id of ['orders', 'queue']) expect(within(boxOf(svg, id), frameOf(svg, 'odd'))).toBe(true)
  })
})
