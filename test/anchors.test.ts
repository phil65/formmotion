import { describe, expect, test } from 'bun:test'
import { compile } from '../src/drawing/compile.js'

const edges = ['api > db']
const drawn = (shapes: object[], more: object = {}) => compile({ version: 0, edges, ...more, shapes })

function boxOf(svg: string | undefined, id: string) {
  const found = new RegExp(`id="d-${id}r" x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`)
  const [x, y, w, h] = found
    .exec(svg ?? '')!
    .slice(1)
    .map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

const attrs = (svg: string | undefined, tag: string, names: string[]) => {
  const el = new RegExp(`<${tag}[^>]*>`).exec(svg ?? '')![0]
  return names.map((name) => Number(new RegExp(` ${name}="([-\\d.]+)"`).exec(el)![1]))
}

describe('a shape on a node', () => {
  test('counts its numbers from the side that is named', () => {
    const { svg, errors } = drawn([{ circle: [2, -3, 6], on: 'api', side: 'top right' }])
    expect(errors).toEqual([])
    const api = boxOf(svg, 'api')
    expect(attrs(svg, 'circle', ['cx', 'cy'])).toEqual([api.x + api.w + 2, api.y - 3])
  })

  test('is in the middle without a side, and a text there needs no at', () => {
    const { svg, errors } = drawn([{ text: 'note', on: 'db', size: 10 }])
    expect(errors).toEqual([])
    const db = boxOf(svg, 'db')
    expect(attrs(svg, 'text id', ['x', 'y'])).toEqual([db.x + db.w / 2, db.y + db.h / 2 + 3.5])
    expect(svg).toMatch(/<text id="d-on"[^>]*text-anchor:middle/)
  })

  test('a text without at stands clear of the side it is on', () => {
    const place = (side: string) => {
      const { svg } = drawn([{ text: 'note', on: 'db', side, size: 10 }])
      const db = boxOf(svg, 'db')
      const [x, y] = attrs(svg, 'text id', ['x', 'y'])
      return [x! - db.x, y! - db.y, db.w, db.h]
    }
    const [, , w, h] = place('center') as [number, number, number, number]
    expect(place('right').slice(0, 2)).toEqual([w + 6, h / 2 + 3.5])
    // the edge from api ends on the left of db: there the text stands above the line
    expect(place('left').slice(0, 2)).toEqual([-6, h / 2 - 5])
    expect(place('bottom').slice(0, 2)).toEqual([w / 2, h + 14])
    expect(place('top').slice(0, 2)).toEqual([w / 2, -6])
    expect(place('bottom right').slice(0, 2)).toEqual([w + 6, h + 14])
  })

  test('a text begins at a right side and ends at a left one, unless it says otherwise', () => {
    const anchor = (shape: object) =>
      /<text id="d-on"[^>]*>/.exec(drawn([{ text: 'note', on: 'api', ...shape }]).svg!)![0]
    expect(anchor({ side: 'right' })).not.toContain('text-anchor')
    expect(anchor({ side: 'bottom left' })).toContain('text-anchor:end')
    expect(anchor({ side: 'left', anchor: 'middle' })).toContain('text-anchor:middle')
  })

  test('moves every kind: lines, polygons, paths, groups and raw svg', () => {
    const shapes = [
      { line: [0, 0, 10, 5], on: 'api', side: 'bottom' },
      {
        poly: [
          [0, 0],
          [8, 0],
          [4, 6],
        ],
        on: 'api',
        side: 'bottom',
      },
      { path: 'M0 0l10 -10', on: 'api', side: 'bottom' },
      { group: [{ rect: [0, 0, 4, 4] }], on: 'api', side: 'bottom', at: [1, 2] },
      { svg: '<g/>', on: 'api', side: 'bottom' },
    ]
    const { svg, errors } = drawn(shapes)
    expect(errors).toEqual([])
    const api = boxOf(svg, 'api')
    const [x, y] = [api.x + api.w / 2, api.y + api.h]
    expect(svg).toContain(`d="M${x} ${y}L${x + 10} ${y + 5}"`)
    expect(svg).toContain(`points="${x} ${y} ${x + 8} ${y} ${x + 4} ${y + 6}"`)
    expect(svg).toContain(`d="M${x} ${y}L${x + 10} ${y - 10}"`)
    expect(svg).toContain(`transform="translate(${x + 1} ${y + 2})"`)
    expect(svg).toContain(`<g transform="translate(${x} ${y})"><g/></g>`)
  })

  test('the corner of a round node is on its outline', () => {
    const { svg } = drawn([{ circle: [0, 0, 3], on: 'api', side: 'top right' }], { nodes: { api: { shape: 'pill' } } })
    const api = boxOf(svg, 'api')
    const [cx, cy] = attrs(svg, 'circle', ['cx', 'cy'])
    const r = api.h / 2
    expect(Math.hypot(cx! - (api.x + api.w - r), cy! - (api.y + r))).toBeCloseTo(r, 1)
  })

  test('can be the frame of a group', () => {
    const { svg, errors } = drawn([{ circle: [0, 0, 3], on: 'store', side: 'top left' }], { groups: { store: 'db' } })
    expect(errors).toEqual([])
    const [x, y] = /id="d-g-store" class="g"><rect x="([\d.]+)" y="([\d.]+)"/
      .exec(svg ?? '')!
      .slice(1)
      .map(Number)
    expect(attrs(svg, 'circle', ['cx', 'cy'])).toEqual([x!, y!])
  })

  test('says what is wrong: a name nothing has, a side that is none, a side alone, a path that cannot be read', () => {
    expect(drawn([{ circle: [0, 0, 3], on: 'apii' }]).errors).toEqual([
      'shapes[0]: on: there is no node or group "apii"; did you mean "api"? Nodes and groups: api, db',
    ])
    expect(drawn([{ circle: [0, 0, 3], on: 'api', side: 'middle' }]).errors).toEqual([
      'shapes[0]: side "middle" is none of center, left, right, top, bottom, top left, top right, bottom left, bottom right',
    ])
    expect(drawn([{ circle: [0, 0, 3], side: 'left' }]).errors).toEqual([
      'shapes[0]: side says where on a node; write on: with its name too',
    ])
    expect(drawn([{ path: 'M0 0 to 5 5', on: 'api' }]).errors[0]).toStartWith(
      'shapes[0]: path "M0 0 to 5 5" can\'t be read, so it can\'t be moved to "api"',
    )
  })

  test('a text on a name nothing has is told that, and not to write at', () => {
    expect(drawn([{ text: 'note', on: 'apii' }]).errors).toEqual([
      'shapes[0]: on: there is no node or group "apii"; did you mean "api"? Nodes and groups: api, db',
    ])
  })

  test('takes on or names as points, not both in one shape', () => {
    expect(drawn([{ line: [0, 0, 'db.left'], on: 'api', side: 'right' }]).errors).toEqual([
      'shapes[0]: with on the numbers count from "api", and a name like "api.right" is a place in the drawing; write one of the two in a shape',
    ])
  })

  test('turns around a pivot that counts from the same point', () => {
    const { svg, errors } = drawn([{ rect: [0, 0, 20, 10], on: 'api', side: 'right', origin: [0, 5], id: 'arm' }], {
      motion: [{ spin: 'arm' }],
    })
    expect(errors).toEqual([])
    const api = boxOf(svg, 'api')
    // the unseen square around the pivot has it in its middle
    const [x, y, w, h] = /<g id="d-arm-o"><rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)" height="([\d.]+)"/
      .exec(svg!)!
      .slice(1)
      .map(Number)
    expect([x! + w! / 2, y! + h! / 2]).toEqual([api.x + api.w, api.y + api.h / 2 + 5])
  })
})

describe('the name of a node as a point', () => {
  test('stands wherever a point is written, with how far from it', () => {
    const shapes = [
      { line: ['api.bottom 0 6', 'db.top'] },
      { rect: ['db.top right -20 -8', 20, 16] },
      { text: 'hit', at: 'api.right 8 4' },
      { poly: ['api.top', 'db.top', [0, 0]] },
    ]
    const { svg, errors } = drawn(shapes, { dir: 'down' })
    expect(errors).toEqual([])
    const [api, db] = [boxOf(svg, 'api'), boxOf(svg, 'db')]
    const mid = (b: typeof api) => b.x + b.w / 2
    expect(svg).toContain(`d="M${mid(api)} ${api.y + api.h + 6}L${mid(db)} ${db.y}"`)
    expect(svg).toContain(`<rect id="d-on-2" x="${db.x + db.w - 20}" y="${db.y - 8}" width="20" height="16"`)
    expect(svg).toContain(`<text id="d-on-3" x="${api.x + api.w + 8}" y="${api.y + api.h / 2 + 4}"`)
    expect(svg).toContain(`points="${mid(api)} ${api.y} ${mid(db)} ${db.y} 0 0"`)
  })

  test('finds ids with spaces and sides of two words', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['Web UI > hub'],
      shapes: [{ circle: ['Web UI.bottom left 1 2', 4] }],
    })
    expect(errors).toEqual([])
    const ui = boxOf(svg, 'web-ui')
    expect(attrs(svg, 'circle', ['cx', 'cy'])).toEqual([ui.x + 1, ui.y + ui.h + 2])
  })

  test('is an error when nothing has it, and inside a group that is moved', () => {
    expect(drawn([{ line: ['cache.right', 'db.left'] }]).errors).toEqual([
      'shapes[0]: "cache.right": there is no node or group "cache" Nodes and groups: api, db',
    ])
    expect(drawn([{ group: [{ circle: ['api.top', 3] }], at: [10, 10] }]).errors).toEqual([
      'shapes[0].group[0]: "api.top" is a place in the drawing, but this shape is inside a group that is moved; write it on the group',
    ])
    expect(drawn([{ group: [{ circle: ['api.top', 3] }] }]).errors).toEqual([])
  })
})

describe('the room of shapes that hang on nodes', () => {
  const note = { text: 'a note that is rather long', on: 'db', side: 'right', at: [10, 4] }

  test('is part of the drawing', () => {
    const [plain, noted] = [drawn([]), drawn([note])]
    expect(noted.warnings).toEqual([])
    expect(noted.width!).toBeGreaterThan(plain.width! + 100)
  })

  test('is taken off a size before the nodes are spread over it', () => {
    const { svg, warnings, width } = drawn([note], { size: [700, 200] })
    expect([width, warnings]).toEqual([700, []])
    const db = boxOf(svg, 'db')
    // the note has its room right of db, and the margin of the drawing after it
    expect(db.x + db.w).toBeLessThan(700 - 32 - 150)
  })
})

describe('a shape that hangs on a node, in steps', () => {
  const opacityRule = (svg: string | undefined, el: string) => new RegExp(`#${el}\\{[^}]*animation:`).test(svg ?? '')

  test('comes with its node when no step names it', () => {
    const shapes = [{ circle: [0, 0, 4], on: 'db', side: 'top right' }, { circle: [10, 10, 4] }]
    const { svg, errors } = drawn(shapes, { animate: 'build' })
    expect(errors).toEqual([])
    expect(opacityRule(svg, 'd-on')).toBe(true)
    // one with coordinates stays as it is
    expect(svg).toContain('<circle cx="10" cy="10"')
  })

  test('is left alone when a step grows it', () => {
    const steps = [{ grow: 'bar', from: 'left' }, { show: 'db' }]
    const on = drawn([{ rect: [0, 0, 40, 10], on: 'db', side: 'right', id: 'bar' }], { steps })
    expect(on.errors).toEqual([])
    // the same as one that stands there by its numbers
    const db = boxOf(on.svg, 'db')
    const by = drawn([{ rect: [db.x + db.w, db.y + db.h / 2, 40, 10], id: 'bar' }], {
      steps,
      size: [on.width, on.height],
    })
    const style = (svg: string | undefined) => /<style>.*<\/style>/s.exec(svg ?? '')![0]
    expect(style(on.svg)).toBe(style(by.svg))
  })

  test('in a group that stands still, each comes with its own node', () => {
    const group = [
      { circle: [0, 0, 4], on: 'api', side: 'top' },
      { circle: [0, 0, 4], on: 'db', side: 'top' },
    ]
    const { svg, errors } = drawn([{ group }], { animate: 'build' })
    expect(errors).toEqual([])
    expect(/<circle id="d-on"[^>]*>.*<circle id="d-on-2"/s.test(svg!)).toBe(true)
    expect(opacityRule(svg, 'd-on') && opacityRule(svg, 'd-on-2')).toBe(true)
    expect(svg).not.toContain('<g id="d-on')
  })

  test('in a group, one that a step names is left alone', () => {
    const shapes = [{ group: [{ circle: [0, 0, 4], on: 'api', side: 'top', id: 'badge' }] }]
    const { svg, errors } = drawn(shapes, { steps: [{ show: 'badge' }, { show: 'api' }] })
    expect(errors).toEqual([])
    expect(svg).not.toContain('d-on')
  })

  test('is left alone when a step names it', () => {
    const shapes = [{ circle: [0, 0, 4], on: 'db', side: 'top right', id: 'badge' }]
    const steps = [{ show: 'api' }, { show: 'db' }, { show: 'badge' }]
    const { errors, svg } = drawn(shapes, { steps })
    expect(errors).toEqual([])
    expect(opacityRule(svg, 'd-badge')).toBe(true)
  })
})

describe('the room for a shape that hangs on a node', () => {
  const chain = { edges: ['web > api > worker > db'], groups: { app: 'api, worker' } }
  const made = (shapes: object[], more: object = {}) => compile({ version: 0, ...chain, ...more, shapes })
  const frameOf = (svg: string | undefined, name: string) => {
    const [x, y, w, h] = new RegExp(
      `id="d-g-${name}"[^>]*><rect x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`,
    )
      .exec(svg ?? '')!
      .slice(1)
      .map(Number)
    return { x: x!, y: y!, w: w!, h: h! }
  }
  const note = { text: 'a note of some length', size: 12 }

  test('is inside the frame of its node, where the frame ends there', () => {
    // the last node of the frame, by hand and by the layout
    for (const more of [
      { ranks: ['web', 'api', 'worker'], edges: ['web > api > worker'] },
      { edges: ['web > api > worker'] },
    ]) {
      const plain = made([], more)
      const { svg, errors } = made([{ ...note, on: 'worker', side: 'right' }], more)
      expect(errors).toEqual([])
      const [frame, worker] = [frameOf(svg, 'app'), boxOf(svg, 'worker')]
      expect(frame.x + frame.w).toBeGreaterThan(worker.x + worker.w + 100)
      expect(frame.w).toBeGreaterThan(frameOf(plain.svg, 'app').w + 80)
    }
  })

  test('leaves the frame as it is when it would come over a node that is not in it', () => {
    const { svg } = made([{ ...note, on: 'worker', side: 'top right' }])
    const [frame, db] = [frameOf(svg, 'app'), boxOf(svg, 'db')]
    expect(frame.x + frame.w).toBeLessThan(db.x)
  })

  test('moves the nodes of a rank apart, across the flow', () => {
    const fan = { edges: ['web > api, worker'], groups: {} }
    const gap = (svg: string | undefined) => boxOf(svg, 'worker').y - boxOf(svg, 'api').y
    const plain = gap(made([], fan).svg)
    expect(gap(made([{ ...note, on: 'api', side: 'bottom' }], fan).svg)).toBeGreaterThan(plain + 20)
    // and when the nodes stand as written
    const ranks = { ...fan, ranks: ['web', 'api, worker'] }
    expect(gap(made([{ ...note, on: 'api', side: 'bottom' }], ranks).svg)).toBeGreaterThan(
      gap(made([], ranks).svg) + 15,
    )
  })

  test('is none for a small thing like a badge: the nodes stay where they are', () => {
    const where = (svg: string | undefined) => ['web', 'api', 'worker', 'db'].map((id) => boxOf(svg, id))
    const badge = { circle: [0, 0, 8], on: 'api', side: 'top right', fill: 'red' }
    expect(where(made([badge]).svg)).toEqual(where(made([]).svg))
  })

  test('is not kept with room: false', () => {
    const plain = made([])
    const { svg, width, warnings } = made([{ ...note, on: 'db', side: 'right', room: false }])
    expect(width).toBe(plain.width)
    expect(frameOf(svg, 'app')).toEqual(frameOf(plain.svg, 'app'))
    expect(warnings[0]).toContain('reaches outside the drawing')
    expect(made([{ ...note, on: 'db', room: 3 }]).errors).toEqual([
      'shapes[0]: room is false for a shape that takes no room in the drawing',
    ])
  })

  test('is kept for each shape inside a group, and room: false counts there too', () => {
    const plain = made([])
    const two = [
      { ...note, on: 'web', side: 'bottom' },
      { ...note, on: 'db', side: 'right' },
    ]
    const both = made([{ group: two }])
    expect(both.width).toBeGreaterThan(plain.width! + 100)
    expect(both.height).toBeGreaterThan(plain.height!)
    expect(both.warnings).toEqual([])
    for (const shapes of [[{ group: two, room: false }], [{ group: two.map((s) => ({ ...s, room: false })) }]])
      expect(made(shapes).width).toBe(plain.width)
    expect(made([{ group: [{ ...note, on: 'db', room: 3 }] }]).errors).toEqual([
      'shapes[0].group[0]: room is false for a shape that takes no room in the drawing',
    ])
  })

  test('is none for a shape with a point that is a number: that one stands in the drawing', () => {
    const where = (svg: string | undefined) => ['web', 'api', 'worker', 'db'].map((id) => boxOf(svg, id))
    expect(where(made([{ line: ['api.right', 0, 0] }]).svg)).toEqual(where(made([]).svg))
  })

  test('leaves the name of the frame free when the shape is above its node', () => {
    const down = { dir: 'down', edges: ['a > b'], groups: { inner: 'a', outer: 'a, b' } }
    const { svg } = made([{ ...note, on: 'a', side: 'top' }], down)
    const [inner, outer, a] = [frameOf(svg, 'inner'), frameOf(svg, 'outer'), boxOf(svg, 'a')]
    // the note is 6 above the node and 12 high; the names are written 18 below the top of their frames
    expect(a.y - 18 - inner.y).toBeGreaterThanOrEqual(24)
    expect(inner.y - outer.y).toBeGreaterThanOrEqual(24)
  })

  test('stays inside the frames around its frame, and off the frame beside it', () => {
    // the outer frame can't follow: d is in the way
    const nested = { edges: ['a > b', 'a > c', 'c > d'], groups: { inner: 'b', outer: 'a, b, c' } }
    const one = made([{ ...note, on: 'b', side: 'right' }], nested)
    const [inner, outer] = [frameOf(one.svg, 'inner'), frameOf(one.svg, 'outer')]
    expect(inner.x + inner.w).toBeLessThan(outer.x + outer.w)
    const beside = { dir: 'down', edges: ['a > b'], groups: { g1: 'a', g2: 'b' } }
    const two = made([{ circle: [0, 45, 45], on: 'a', side: 'bottom' }], beside)
    const [g1, g2] = [frameOf(two.svg, 'g1'), frameOf(two.svg, 'g2')]
    expect(g1.y + g1.h).toBeLessThan(g2.y)
  })

  test('is kept along the flow too: the next rank moves away, and the edge goes on under the text', () => {
    const chain = { edges: ['a > b > c', 'a > d'], groups: {} }
    for (const dir of ['right', 'down']) {
      const [pos, len, side] = dir === 'right' ? (['x', 'w', 'right'] as const) : (['y', 'h', 'bottom'] as const)
      const plain = made([], { ...chain, dir })
      const { svg, errors, warnings } = made([{ ...note, on: 'b', side }], { ...chain, dir })
      expect([errors, warnings]).toEqual([[], []])
      const gap = (of: string | undefined) => boxOf(of, 'c')[pos] - boxOf(of, 'b')[pos] - boxOf(of, 'b')[len]
      expect(gap(svg)).toBeGreaterThan(gap(plain.svg) + (dir === 'right' ? 100 : 15))
      // the nodes of the rank stay in line, and the edge still begins at its node
      expect(boxOf(svg, 'd')[pos]).toBe(boxOf(svg, 'b')[pos])
      const [x, y] = /id="d-e-b-cp" class="w" d="M([\d.]+),([\d.]+)/.exec(svg!)!.slice(1).map(Number)
      const b = boxOf(svg, 'b')
      expect(dir === 'right' ? [x, y] : [y, x]).toEqual(
        dir === 'right' ? [b.x + b.w, b.y + b.h / 2] : [b.y + b.h, b.x + b.w / 2],
      )
    }
  })

  test('a text that is left to itself keeps off the edges on its side', () => {
    const fan = { edges: ['a > b', 'a > c', 'a > d'], groups: {} }
    const at = (side: string, more: object) => {
      const { svg } = made([{ ...note, on: 'a', side }], { ...fan, ...more })
      const [a, [x, y]] = [boxOf(svg, 'a'), attrs(svg, 'text id', ['x', 'y'])]
      return { dx: x! - a.x, dy: y! - a.y, w: a.w, h: a.h, svg }
    }
    // three edges end on the right of a, 12 apart at most: the text stands above the first
    const right = at('right', {})
    expect([right.dx, right.dy]).toEqual([right.w + 6, right.h / 2 - 12 - 5])
    // downwards they end on the bottom, 16 apart: it begins right of the last
    const below = at('bottom', { dir: 'down' })
    expect([below.dx, Math.round(below.dy * 10) / 10]).toEqual([below.w / 2 + 16 + 6, below.h + 6 + 9.6])
    expect(/<text id="d-on"[^>]*>/.exec(below.svg!)![0]).not.toContain('text-anchor')
    // no edge on the left of a: in the middle as ever; and with an at of its own it stands where that says
    const left = at('left', {})
    expect([left.dx, Math.round(left.dy * 10) / 10]).toEqual([-6, left.h / 2 + 4.2])
    const own = made([{ ...note, on: 'a', side: 'right', at: [10, 4] }], fan).svg
    expect(attrs(own, 'text id', ['x', 'y'])).toEqual([
      boxOf(own, 'a').x + boxOf(own, 'a').w + 10,
      boxOf(own, 'a').y + 22 + 4,
    ])
  })

  test('keeps off the edges where they really end: a wide node, an edge that the layout turned round', () => {
    // the two edges leave the wide node far apart: the text begins right of the second
    const hub = { nodes: { a: 'a wide hub node here', b: 'left branch', c: 'right branch' }, edges: ['a > b', 'a > c'] }
    const down = made([{ ...note, on: 'a', side: 'bottom' }], { ...hub, dir: 'down', groups: {} }).svg!
    const last = Number(/id="d-e-a-cp" class="w" d="M([\d.]+),/.exec(down)![1])
    expect(attrs(down, 'text id', ['x'])).toEqual([last + 6])
    // b > c arrives from the left here too, below a > b: the text is above both
    const turned = { edges: ['a > b', 'b > c', 'c > d'], groups: { g: 'a, c' } }
    const { svg } = made([{ ...note, on: 'b', side: 'left' }], turned)
    const first = Number(/id="d-e-a-bp" class="w" d="M[\d.]+,([\d.]+)/.exec(svg!)![1])
    expect(attrs(svg, 'text id', ['y'])).toEqual([first - 5])
  })

  test('along the flow: ranks stay in line beside wide nodes, and only the rank of the note makes way', () => {
    const wide = 'a very very long node label in this rank'
    const one = { nodes: { a: 'a', b: wide, c: { label: 'c', shape: 'circle' }, e: wide }, edges: ['a > c', 'b > e'] }
    const first = made([{ ...note, on: 'e', side: 'left' }], { ...one, groups: {} }).svg
    expect(boxOf(first, 'c').x).toBe(boxOf(first, 'e').x)
    const two = { nodes: { a: 'a', b: wide, c: 'c', d: 'd' }, edges: ['a > c', 'b > d'], groups: {} }
    const gap = (svg: string | undefined) => boxOf(svg, 'c').x - boxOf(svg, 'a').x - boxOf(svg, 'a').w
    expect(gap(made([{ ...note, on: 'c', side: 'right' }], two).svg)).toBe(gap(made([], two).svg))
  })

  test('along the flow: a frame holds the room of its own nodes only, and a short room bends no edge back', () => {
    const beside = { edges: ['a > b > c', 'a > d > c'], groups: { g: 'b' } }
    const plain = frameOf(made([], beside).svg, 'g')
    expect(frameOf(made([{ ...note, on: 'd', side: 'right' }], beside).svg, 'g').w).toBe(plain.w)
    // the loop of the dot reaches 2 px past it: the edge with an arrowhead there is one straight line
    const dot = { nodes: { a: { shape: 'dot' }, b: 'b' }, edges: ['a > a', 'a <> b'], groups: {} }
    expect(made([], dot).svg).toMatch(/id="d-e-a-bp" class="w" d="M[\d.]+,[\d.]+L[\d.]+,[\d.]+"/)
  })

  test('a frame that shares only some nodes with another stays off the node above a note', () => {
    const shared = { edges: ['a > c', 'a > b', 'b > d'], groups: { g1: 'a, b, c', g2: 'b, d' } }
    const { svg, warnings } = made([{ ...note, on: 'b', side: 'top' }], shared)
    expect(warnings).toEqual([])
    expect(frameOf(svg, 'g2').y).toBeGreaterThanOrEqual(boxOf(svg, 'c').y + boxOf(svg, 'c').h)
  })

  test('is kept beside a dot that stands right before its node', () => {
    const start = { nodes: { start: { shape: 'dot' } }, edges: ['start > api'], groups: {}, ranks: ['start', 'api'] }
    const x = (svg: string | undefined) => boxOf(svg, 'api').x
    const plain = x(made([], start).svg)
    expect(x(made([{ ...note, on: 'start', side: 'right' }], start).svg)).toBeGreaterThan(plain + 80)
  })
})
