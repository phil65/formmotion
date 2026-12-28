import { describe, expect, test } from 'bun:test'
import { compile } from '../src/drawing/compile.js'

/** Every name in `ranks` is a node, also one that no edge names. */
function drawn(d: Record<string, unknown>) {
  const named = ((d.ranks ?? []) as string[]).flatMap((rank) => rank.split(', ')).filter((id) => id !== '_')
  const out = compile({
    version: 0,
    ...d,
    nodes: { ...Object.fromEntries(named.map((id) => [id, id])), ...(d.nodes as object) },
  })
  expect(out.errors).toEqual([])
  return out
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}
type P = [number, number]

function boxOf(svg: string | undefined, id: string): Box {
  const found = new RegExp(`id="d-${id}r"[^>]*? x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`)
  const [x, y, w, h] = found
    .exec(svg ?? '')!
    .slice(1)
    .map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

/** The frame of a group and how its name is written. */
function frameOf(svg: string | undefined, name: string): Box & { text: string } {
  const found = new RegExp(
    `id="d-g-${name}" class="g"><rect x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"[^>]*/>(<text[^>]*>)`,
  ).exec(svg ?? '')!
  const [x, y, w, h] = found.slice(1, 5).map(Number)
  return { x: x!, y: y!, w: w!, h: h!, text: found[5]! }
}

/** Points along the line of an edge: each curve in 24 steps. */
function wayOf(svg: string | undefined, edge: string): P[] {
  const d = new RegExp(`id="d-e-${edge}p" class="w"[^>]* d="([^"]+)"`).exec(svg ?? '')![1]!
  const out: P[] = []
  let at: P = [0, 0]
  for (const [, cmd, rest] of d.matchAll(/([MLC])([^MLC]*)/g)) {
    const q = (rest!.match(/-?[\d.]+/g) ?? []).map(Number)
    const per = cmd === 'C' ? 6 : 2
    for (let k = 0; k + per <= q.length; k += per) {
      const p: P[] = [at, ...Array.from({ length: per / 2 }, (_, i): P => [q[k + 2 * i]!, q[k + 2 * i + 1]!])]
      for (let i = 1; i <= (per === 6 ? 24 : 1); i++) {
        const [u, v] = per === 6 ? [i / 24, 1 - i / 24] : [1, 0]
        const w = per === 6 ? [v ** 3, 3 * v * v * u, 3 * v * u * u, u ** 3] : [v, u]
        out.push([0, 1].map((c) => p.reduce((sum, pt, j) => sum + w[j]! * pt[c]!, 0)) as P)
      }
      at = p.at(-1)!
    }
  }
  return out
}

/** Where the label of an edge is written, and what else its tag says. */
function labelOf(svg: string | undefined, edge: string): { at: P; tag: string } {
  const found = new RegExp(`id="d-e-${edge}h">(?:<path[^>]*>)?<text class="el" x="([-\\d.]+)" y="([-\\d.]+)"([^>]*)>`)
  const [, x, y, tag] = found.exec(svg ?? '')!
  return { at: [Number(x), Number(y)], tag: tag! }
}

const meet = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
const holds = (a: Box, b: Box) => a.x < b.x && a.y < b.y && a.x + a.w > b.x + b.w && a.y + a.h > b.y + b.h
const inside = ([x, y]: P, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h

describe('frames around nodes whose ranks are written', () => {
  test('two groups in neighbouring rows keep apart, and neither covers a node of the other', () => {
    const { svg, warnings } = drawn({
      ranks: ['a, c', 'b, d'],
      edges: ['a > b', 'c > d'],
      groups: { one: 'a, b', two: 'c, d' },
    })
    expect(warnings).toEqual([])
    const [one, two] = [frameOf(svg, 'one'), frameOf(svg, 'two')]
    expect(meet(one, two)).toBe(false)
    expect(two.y - one.y - one.h).toBeGreaterThanOrEqual(12)
    for (const id of ['c', 'd']) expect(meet(one, boxOf(svg, id))).toBe(false)
  })

  test('two groups in neighbouring columns keep apart as well', () => {
    const { svg, warnings } = drawn({
      dir: 'down',
      ranks: ['a, c', 'b, d'],
      edges: ['a > b', 'c > d'],
      groups: { one: 'a, b', two: 'c, d' },
    })
    expect(warnings).toEqual([])
    const [one, two] = [frameOf(svg, 'one'), frameOf(svg, 'two')]
    expect(two.x - one.x - one.w).toBeGreaterThanOrEqual(12)
  })

  test('the frames of two ranks that follow each other keep apart', () => {
    const { svg } = drawn({
      dir: 'down',
      ranks: ['a, b', 'c, d'],
      edges: ['a > c'],
      groups: { one: 'a, b', two: 'c, d' },
    })
    const [one, two] = [frameOf(svg, 'one'), frameOf(svg, 'two')]
    expect(two.y - one.y - one.h).toBeGreaterThanOrEqual(24)
  })

  test('a frame goes around the frame of a group inside it, with its name above', () => {
    const { svg } = drawn({
      ranks: ['web', 'api, cache', 'db'],
      edges: ['web > api', 'web > cache', 'api > db', 'cache > db'],
      groups: { core: 'api, cache, db', store: 'db' },
    })
    const [core, store] = [frameOf(svg, 'core'), frameOf(svg, 'store')]
    expect(holds(core, store)).toBe(true)
    expect(core.x + core.w - store.x - store.w).toBeGreaterThanOrEqual(16)
  })

  test('of two groups around the same nodes the first written is the outer one', () => {
    const { svg } = drawn({
      ranks: ['web', 'api, cache'],
      edges: ['web > api'],
      groups: { core: 'api, cache', hot: 'api, cache' },
    })
    expect(holds(frameOf(svg, 'core'), frameOf(svg, 'hot'))).toBe(true)
  })

  test('the name of a frame stands at the right when an edge runs through it at the left', () => {
    const groups = { core: { of: 'api, cache', label: 'the core services' } }
    const d = { dir: 'down', ranks: ['web, _', 'api, cache'], edges: ['web > api'], groups }
    const { svg } = drawn(d)
    const core = frameOf(svg, 'core')
    // the edge comes down to api, the first node of the frame: through the place of the name
    expect(wayOf(svg, 'web-api').some(([x, y]) => x < core.x + 100 && y > core.y && y < core.y + 24)).toBe(true)
    expect(core.text).toContain('text-anchor:end')
    expect(frameOf(drawn({ ...d, edges: ['web > cache'] }).svg, 'core').text).not.toContain('text-anchor')
  })

  test('an arc inside a frame needs no room for the name above it', () => {
    const { svg, warnings } = drawn({
      dir: 'down',
      nodes: { b: 'b', d: 'd', e: 'e', f: 'f' },
      ranks: ['a, b, c', 'd, e, f', 'g, h, i'],
      edges: [{ 'i > g': 'back' }, 'a > h'],
      groups: { one: 'g, h, i' },
    })
    expect(warnings).toEqual([])
    for (const id of ['d', 'e', 'f']) expect(meet(frameOf(svg, 'one'), boxOf(svg, id))).toBe(false)
  })
})

describe('a start dot before framed nodes', () => {
  const d = { dir: 'down', nodes: { start: { shape: 'dot' } }, ranks: ['start', 'a, b'], edges: ['start > a'] }
  const dotOf = (svg: string | undefined) => Number(/id="d-startr" cx="[\d.]+" cy="([\d.]+)"/.exec(svg ?? '')![1])

  test('stands above the frames of its node, however many', () => {
    const { svg, warnings } = drawn({ ...d, groups: { outer: 'a, b', inner: 'a, b' } })
    expect(warnings).toEqual([])
    expect(dotOf(svg) + 7).toBeLessThan(frameOf(svg, 'outer').y)
  })

  test('keeps its own frame off the frame of its node', () => {
    const { svg } = drawn({ ...d, groups: { g1: 'start', g2: 'a, b' } })
    const [g1, g2] = [frameOf(svg, 'g1'), frameOf(svg, 'g2')]
    expect(g2.y - g1.y - g1.h).toBeGreaterThanOrEqual(12)
  })
})

describe('nodes whose ranks are written', () => {
  test('an empty place inside a group takes no room for a frame', () => {
    const { svg } = drawn({ ranks: ['a, _, b', 'c, d, e'], groups: { all: 'a, b, c, d, e' } })
    const top = (id: string) => boxOf(svg, id).y
    expect(top('d') - top('c')).toBe(top('e') - top('d'))
    expect(top('d') - top('c')).toBe(64)
  })

  test('the longest ranks are a grid: a loop in one of them moves the place in all', () => {
    const { svg } = drawn({
      ranks: ['in', 'a, c', 'b, d', 'out'],
      edges: ['in > a', 'in > c', 'a > b', 'c > d', 'b > out', 'd > out', 'c > c'],
    })
    const middle = (id: string) => boxOf(svg, id).y + boxOf(svg, id).h / 2
    expect(middle('a')).toBeCloseTo(middle('b'), 5)
    expect(middle('c')).toBeCloseTo(middle('d'), 5)
    // the shorter ranks stand in the middle of the grid
    expect(middle('in')).toBeCloseTo((middle('a') + middle('c')) / 2, 5)
  })

  test('a box does not grow with a circle in its rank', () => {
    const { svg } = drawn({
      dir: 'down',
      nodes: { hub: { shape: 'circle', label: 'A longer name' } },
      ranks: ['a, hub', 'b'],
      edges: ['a > b'],
    })
    expect(boxOf(svg, 'hub').h).toBeGreaterThan(100)
    expect(boxOf(svg, 'a').h).toBe(44)
  })
})

describe('edges between nodes whose ranks are written', () => {
  test('an arc that would run behind nodes on both sides gives way to the straight line', () => {
    // the dot stands between two nodes of its column: an arc above or below leads through one of them
    const { svg } = drawn({
      nodes: { big: { shape: 'circle', label: 'A longer name' }, c: { shape: 'dot' } },
      ranks: ['a, big, c, d', 'e, f, g'],
      edges: [{ 'c > e': 'label c > e' }, { 'f > c': 'label f > c' }, 'f > d'],
    })
    const way = wayOf(svg, 'c-e')
    for (const id of ['a', 'big', 'd', 'f', 'g']) expect(way.some((p) => inside(p, boxOf(svg, id)))).toBe(false)
  })

  test('a label moves along its line, off the node it would stand on', () => {
    const { svg } = drawn({
      nodes: { big: { shape: 'circle', label: 'A longer name' }, c: { shape: 'dot' } },
      ranks: ['a, big, c, d', 'e, f, g'],
      edges: [{ 'c > e': 'label c > e' }, { 'f > c': 'label f > c' }, 'f > d'],
    })
    const big = boxOf(svg, 'big')
    for (const edge of ['c-e', 'f-c']) {
      const { at, tag } = labelOf(svg, edge)
      const [w, left] = [70, tag.includes('end') ? -74 : tag.includes('start') ? 4 : -35]
      expect(meet({ x: at[0] + left, y: at[1] - 10, w, h: 12 }, big)).toBe(false)
    }
  })

  test('a label that stands free stays in the middle of its line', () => {
    const { svg } = drawn({ ranks: ['a', 'b'], edges: [{ 'a > b': 'calls' }] })
    const [a, b, { at }] = [boxOf(svg, 'a'), boxOf(svg, 'b'), labelOf(svg, 'a-b')]
    // the line ends 8 px before the node, inside the arrowhead
    expect(at[0]).toBeCloseTo((a.x + a.w + b.x - 8) / 2, 0)
  })
})

describe('a size smaller than the diagram needs by itself', () => {
  const chain = { edges: ['a > b: first step', 'b > c: second step', 'c > d'], ranks: ['a', 'b', 'c', 'd'] }
  const fewer = 'put two nodes into one of the ranks ("- a, b"), so that there are fewer'

  test('brings the gaps between the ranks to their least, and the nodes fill it', () => {
    expect(drawn(chain).width).toBe(818)
    const { svg, width, warnings } = drawn({ ...chain, size: [760, 120] })
    expect([width, warnings]).toEqual([760, []])
    const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => boxOf(svg, id))
    expect([a!.x, d!.x + d!.w]).toEqual([32, 728])
    // a gap with a label stays wider than one without
    expect(b!.x - a!.x - a!.w).toBeGreaterThan(d!.x - c!.x - c!.w + 40)
  })

  test('is told with the least the diagram can be, not with what it is by itself', () => {
    const { width, warnings } = drawn({ ...chain, size: [600, 120] })
    expect(width).toBe(718)
    expect(warnings).toEqual([
      `size [600, 120] is too small: the content needs a width of 718, so the drawing is 718 x 120; write size: [718, 120], make the texts shorter or ${fewer}`,
    ])
  })

  test('does the same down the page', () => {
    const down = { dir: 'down', edges: ['a > b > c'], ranks: ['a', 'b', 'c'] }
    expect(drawn(down).height).toBe(324)
    expect(drawn({ ...down, size: [300, 280] })).toMatchObject({ height: 280, warnings: [] })
    expect(drawn({ ...down, size: [300, 200] }).height).toBe(276)
  })
})

describe('a size that the diagram fits as it is', () => {
  const gapOf = (svg: string | undefined, first: string, second: string, pos: 'x' | 'y') => {
    const [a, b] = [boxOf(svg, first), boxOf(svg, second)]
    return pos === 'x' ? b.x - a.x - a.w : b.y - a.y - a.h
  }

  test('leaves the gaps alone: with a start dot whose edge has a label, and with a title above', () => {
    const start = { nodes: { start: { shape: 'dot' } }, edges: ['start > a: initialize system', 'a > b'] }
    const { svg, width } = drawn({ ...start, ranks: ['start', 'a', 'b'], size: [420, 120] })
    expect([width, gapOf(svg, 'a', 'b', 'x')]).toEqual([420, 84])
    const titled = { title: 'Flow', dir: 'down', ranks: ['a', 'b', 'c'], edges: ['a > b > c'], size: [300, 364] }
    expect(gapOf(drawn(titled).svg, 'a', 'b', 'y')).toBe(64)
  })

  test('leaves them alone with two groups that share a node', () => {
    const shared = {
      dir: 'down',
      ranks: ['a, b', 'c, d'],
      edges: ['a > c', 'b > d'],
      groups: { one: 'a, c', two: 'a, b' },
    }
    expect(gapOf(drawn({ ...shared, size: [360, 266] }).svg, 'a', 'c', 'y')).toBe(64)
  })

  test('a title that is wider than the size takes nothing off the gaps: they are not what is too wide', () => {
    const title = 'A very long title that needs a lot of horizontal space to fit cleanly'
    const { svg, width, warnings } = drawn({ title, size: [600, 180], ranks: ['a', 'b', 'c'], edges: ['a > b > c'] })
    expect([width, warnings.length]).toEqual([838, 1])
    expect(gapOf(svg, 'a', 'b', 'x')).toBeGreaterThanOrEqual(84)
  })
})

describe('the label of an edge next to frames', () => {
  test('keeps off their borders', () => {
    const { svg } = drawn({
      size: [960, 400],
      ranks: ['users', 'cdn', 'lb', 'appa, appb', 'dba, dbb'],
      nodes: { users: 'Users', lb: 'Load balancer', dba: 'DB primary', dbb: 'DB replica' },
      edges: ['users > cdn: HTTPS', 'cdn > lb: origin', 'lb > appa, appb: 50 %', 'appb > dba: write'],
      groups: { region: 'lb, appa, appb, dba, dbb', one: 'appa, dba', two: 'appb, dbb' },
    })
    const frames = ['region', 'one', 'two'].map((name) => frameOf(svg, name))
    for (const edge of ['lb-appa', 'lb-appb', 'appb-dba']) {
      const { at, tag } = labelOf(svg, edge)
      const w = edge.startsWith('lb') ? 26 : 30
      const left = tag.includes('end') ? -4 - w : tag.includes('start') ? 4 : -w / 2
      const box = { x: at[0] + left, y: at[1] - 10, w, h: 12 }
      // a label that meets a frame lies inside it
      for (const frame of frames) expect(!meet(box, frame) || holds(frame, box)).toBe(true)
    }
  })
})

describe('two groups around the same nodes, placed by the layout', () => {
  test('the one written first is the outer one', () => {
    const { svg, warnings } = drawn({ edges: ['a > b', 'b > c'], groups: { outer: 'a, b', inner: 'a, b' } })
    expect(warnings).toEqual([])
    expect(holds(frameOf(svg, 'outer'), frameOf(svg, 'inner'))).toBe(true)
  })
})

describe('edges at round nodes, placed by the layout', () => {
  test('two edges between two circles run side by side and end at different points', () => {
    const { svg } = drawn({
      nodes: { g: { shape: 'circle', label: 'g' }, c: { shape: 'circle', label: 'c' } },
      edges: ['g > c', 'c > g'],
    })
    const [there, back] = [wayOf(svg, 'g-c'), wayOf(svg, 'c-g')]
    expect(Math.abs(there[0]![1] - back.at(-1)![1])).toBeGreaterThan(8)
    // each runs level: they do not twist around each other
    for (const way of [there, back]) expect(Math.abs(way[0]![1] - way.at(-1)![1])).toBeLessThan(1)
    // and begins on the outline, not on the box around it
    const g = boxOf(svg, 'g')
    expect(there[0]![0]).toBeLessThan(g.x + g.w)
    expect(Math.hypot(there[0]![0] - g.x - g.w / 2, there[0]![1] - g.y - g.h / 2)).toBeCloseTo(g.w / 2, 0)
  })
})
