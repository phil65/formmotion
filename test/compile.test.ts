import { describe, expect, test } from 'bun:test'
import { compile } from '../src/drawing/compile.js'
import { pointsAlong } from '../src/drawing/path.js'

const diagram = { version: 0, edges: ['a > b'] }

/** At how many percent of the loop the caption `d-say0` begins to fade out. */
function captionUntil(svg: string | undefined): number {
  const name = /#d-say0\{animation:(k\d+)/.exec(svg ?? '')?.[1]
  const frames = new RegExp(`@keyframes ${name}\\{([^@]*)`).exec(svg ?? '')?.[1] ?? ''
  const shown = [...frames.matchAll(/([\d.]+)%\{opacity:1\}/g)].map((found) => Number(found[1]))
  return Math.max(...shown)
}

describe('captions', () => {
  test('the same text said three times in a row stays until the last of them ends', () => {
    const steps = Array.from({ length: 3 }, () => ({ say: 'Working', hold: 2 }))
    const { svg, errors } = compile({ ...diagram, steps })
    expect(errors).toEqual([])
    expect(svg?.match(/id="d-say\d+"/g)).toEqual(['id="d-say0"'])
    expect(captionUntil(svg)).toBeGreaterThan(85)
  })
})

describe('ranks', () => {
  test('an empty rank is told so, and nothing is placed nowhere', () => {
    const { errors, svg } = compile({ version: 0, nodes: { a: 'A', b: 'B' }, ranks: ['a', '', 'b'] })
    expect(errors).toEqual(['ranks[1] is empty: write the ids of one rank per entry, like ranks: [a, "b, c", d]'])
    expect(svg).toBeUndefined()
  })

  test('a rank of nodes that are not there is told once', () => {
    const { errors } = compile({ version: 0, nodes: { a: 'A', b: 'B' }, ranks: ['a', 'x', 'b'] })
    expect(errors).toEqual(['ranks[1]: there is no node "x" Nodes: a, b'])
  })
})

describe('loop', () => {
  test.each([0, -2, 'long'])('loop: %p is an error that says what to write', (loop) => {
    const { errors } = compile({ ...diagram, steps: [{ show: 'a' }], loop })
    expect(errors).toEqual([
      `loop: "${loop}" is no time; write the seconds of a whole round, like loop: 8, or loop: false to play once`,
    ])
  })

  test('true, false and seconds are fine', () => {
    const seconds = (loop: unknown) => compile({ ...diagram, steps: [{ show: 'a' }], loop }).seconds
    expect([seconds(true), seconds(false), seconds(8), seconds('8')]).toEqual([3.1, 1, 8, 8])
  })
})

describe('names that every object has', () => {
  const NO_VERB =
    'Verbs: flow, glow, pulse, blink, flash, spin, move, dash, anim; write an entry like {pulse: hub, dur: 2}'

  test.each(['wobble', 'toString', 'constructor'])('%s is no verb of motion', (verb) => {
    for (const entry of [{ [verb]: 'a' }, { [verb]: 'a', dur: 2 }])
      expect(compile({ ...diagram, motion: [entry] }).errors).toEqual([
        `motion[0]: there is no verb "${verb}" ${NO_VERB}`,
      ])
  })

  test('a verb that is nearly right is told', () => {
    const { errors } = compile({ ...diagram, motion: [{ pulze: 'a' }] })
    expect(errors).toEqual([`motion[0]: there is no verb "pulze"; did you mean "pulse"? ${NO_VERB}`])
  })

  test('they are nothing that set can change', () => {
    const { errors } = compile({ ...diagram, steps: [{ set: { a: { toString: 1 } } }] })
    expect(errors).toEqual([expect.stringContaining('"toString" can\'t be set here')])
  })

  test('they are no colours of the palette', () => {
    for (const drawing of [
      { ...diagram, nodes: { a: { color: 'constructor' } } },
      { ...diagram, accent: 'constructor' },
    ])
      expect(compile(drawing).svg).not.toContain('native code')
  })
})

describe('size', () => {
  test.each(['big', 900, [900], [900, 0], ['wide', 400]])('size: %p is an error, with nodes and without', (size) => {
    const said = ['size: write it as [width, height] in px, like size: [900, 480]']
    expect(compile({ ...diagram, size }).errors).toEqual(said)
    expect(compile({ version: 0, shapes: [], size }).errors).toEqual(said)
  })

  test('without nodes it has to be there', () => {
    expect(compile({ version: 0, shapes: [] }).errors).toEqual([
      'without nodes the drawing needs "size: [width, height]"',
    ])
  })
})

describe('a second edge between the same two nodes', () => {
  const said = (edges: unknown[]) => compile({ version: 0, edges }).errors

  test('is an error when something of it would get lost', () => {
    expect(said(['a > b: one', 'a > b: two'])).toEqual([
      'edges[1]: there is an edge "a > b" already, and two nodes have only one in each direction; write one entry with both: a > b: "one, two"',
    ])
    expect(said(['a > b', { 'a > b': { dashed: true } }])).toEqual([
      'edges[1]: there is an edge "a > b" already, and two nodes have only one in each direction; write one entry for it, with label, dashed and color as they should be',
    ])
    expect(said(['a > b', 'a <> b'])).toEqual([
      'edges[1]: there is an edge "a > b" already, and two nodes have only one in each direction; keep one of "a > b" and "a <> b"',
    ])
  })

  test('is fine when it says the same again, as chains do, or goes the other way', () => {
    expect(said(['a > b > c', 'a > b > d', 'b > a: back'])).toEqual([])
  })
})

describe('an id that is not in nodes', () => {
  const warned = (nodes: string[], edges: string[]) =>
    compile({ version: 0, nodes: Object.fromEntries(nodes.map((id) => [id, null])), edges }).warnings

  test('is told when it is one letter away from a node', () => {
    expect(warned(['web', 'server'], ['web > sevrer'])).toEqual([
      'edges[0]: "sevrer" is not in nodes and got a node of its own; did you mean "server"?',
    ])
    expect(warned(['api'], ['api > db', 'aip > db'])).toHaveLength(1)
    expect(warned(['api'], ['API > db'])).toHaveLength(1)
  })

  test('is a node like any other when the two only look alike', () => {
    expect(warned(['Connecting'], ['Connecting > Reconnecting'])).toEqual([])
    expect(warned(['Encoder'], ['Encoder > Decoder'])).toEqual([])
    expect(warned(['node 1'], ['node 1 > node 2 > node 11'])).toEqual([])
  })
})

describe('colours', () => {
  const node = (color: string, more = {}) => compile({ version: 0, nodes: { a: { color } }, ...more })

  test('a node takes any CSS colour, with a fill that is a tint of it', () => {
    expect(node('tomato').svg).toContain('style="stroke:tomato;fill:color-mix(in srgb,tomato 14%,transparent)"')
    expect(node('rgb(9 9 9 / 50%)').svg).toContain('fill:color-mix(in srgb,rgb(9 9 9 / 50%) 14%,transparent)')
    expect(node('green').svg).toContain('style="stroke:#3fb950;fill:#3fb95024"')
  })

  test('an accent that is a CSS name can be made less opaque too', () => {
    expect(node('accent/30', { accent: 'tomato' }).svg).toContain('stroke:color-mix(in srgb,tomato 30%,transparent)')
  })

  test('an opacity that is none is an error, once for each colour', () => {
    const said = (color: string) => [
      `color "${color}": behind the "/" stands how opaque it is in percent, from 0 to 100, like "red/20"`,
    ]
    for (const color of ['red/x', 'red/', 'tomato/120', '#ffb31f/-1']) expect(node(color).errors).toEqual(said(color))
    expect(compile({ version: 0, edges: [{ 'a > b': { color: 'red/x' } }] }).errors).toEqual(said('red/x'))
    expect(node('red', { accent: 'blue/x' }).errors).toEqual(said('blue/x'))
  })
})

/** The keyframes of the first animation of an element, as [percent, declarations]. */
function framesOf(svg: string | undefined, el: string, nth = 0): [number, string][] {
  const rule = new RegExp(`#${el}\\{animation:([^;]*)`).exec(svg ?? '')?.[1] ?? ''
  const name = [...rule.matchAll(/\b(k\d+) /g)][nth]?.[1]
  const body = new RegExp(`@keyframes ${name}\\{((?:[^{}]*\\{[^}]*\\})*)`).exec(svg ?? '')?.[1] ?? ''
  return [...body.matchAll(/([^{}]*)\{([^}]*)\}/g)].flatMap(([, at, what]) =>
    at!.split(',').map((part): [number, string] => [Number.parseFloat(part), what!]),
  )
}
const valuesOf = (svg: string | undefined, el: string) => framesOf(svg, el).map(([, what]) => what)

describe('a shape with an opacity of its own', () => {
  const played = (opacity: number, steps: unknown[]) =>
    compile({ version: 0, size: [200, 100], shapes: [{ rect: [10, 10, 50, 50], id: 'a', opacity }], steps }).svg

  test('comes back to it with show, and goes from it with hide, move and set', () => {
    expect(valuesOf(played(0.4, [{ show: 'a' }]), 'd-a')).toContain('opacity:0.4')
    for (const step of [{ show: 'a' }, { hide: 'a' }, { move: { a: [9, 0] } }, { set: { a: { opacity: 0.2 } } }]) {
      const values = valuesOf(played(0.4, [step]), 'd-a')
      expect(values.length).toBeGreaterThan(2)
      expect(values).not.toContain('opacity:1')
    }
  })

  test('that is 0 is only hidden until show', () => {
    expect(valuesOf(played(0, [{ show: 'a' }]), 'd-a')).toContain('opacity:1')
  })
})

/** A drawing with one shape in it, or with these. */
const shapes = (all: unknown[], more = {}) => compile({ version: 0, size: [200, 200], shapes: all, ...more })
const dOf = (svg: string | undefined, nth = 0) => [...(svg ?? '').matchAll(/ d="([^"]*)"/g)][nth]?.[1]

describe('rotate', () => {
  test('turns a line and a path around their middle', () => {
    expect(dOf(shapes([{ line: [50, 100, 150, 100], rotate: 90 }]).svg)).toBe('M100 50L100 150')
    expect(dOf(shapes([{ path: 'M50 100h100', rotate: 90, id: 'p' }]).svg)).toBe('M100 50L100 150')
    // half a circle: its middle is not that of its ends
    expect(dOf(shapes([{ path: 'M50 100A50 50 0 0 1 150 100', rotate: 180 }]).svg)).toStartWith('M150 50C')
  })

  test('turns the dashes of a circle', () => {
    const { svg } = shapes([{ circle: [100, 100, 50], rotate: -90, stroke: 'accent', dash: [80, 400] }])
    expect(svg).toContain('transform="rotate(-90 100 100)"')
  })

  test('of what has no known middle is an error', () => {
    const middle =
      'its middle is not known, so it can\'t be turned; write the turn into it, as <g transform="rotate(30 50 50)">'
    expect(shapes([{ svg: '<g/>', rotate: 30 }]).errors).toEqual([`shapes[0]: ${middle}`])
    expect(shapes([{ path: 'M0 0 to 5 5', rotate: 30 }]).errors).toEqual([
      'shapes[0]: path "M0 0 to 5 5" can\'t be read; write path data like "M10 10C20 0 40 0 50 10"',
    ])
  })
})

describe('size with nodes', () => {
  const drawn = (more: object) => {
    const { width, height, warnings, errors } = compile({ version: 0, edges: ['a > b > c'], ...more })
    expect(errors).toEqual([])
    return { size: [width, height], warnings }
  }

  test('is the size of the drawing when all fits, frames and nodes of different widths too', () => {
    for (const more of [
      {},
      { groups: { all: 'a, b, c' } },
      { groups: { all: 'a, b, c' }, dir: 'down', title: 'Heading', steps: [{ say: 'one' }] },
      { edges: ['a > b', 'x > a name that is quite a bit wider than the others', 'x > y > z'], dir: 'down' },
    ])
      expect(drawn({ ...more, size: [900, 640] })).toEqual({ size: [900, 640], warnings: [] })
  })

  test('that is too small is told, with what is needed and what was taken', () => {
    expect(drawn({ size: [300, 200] })).toEqual({
      size: [444, 200],
      warnings: [
        'size [300, 200] is too small: the content needs a width of 444, so the drawing is 444 x 200; write size: [444, 200], make the texts shorter or place the nodes by hand with ranks (fewer ranks, several nodes in each)',
      ],
    })
    expect(drawn({ size: [300, 60] }).warnings[0]).toContain('needs a width of 444 and a height of 108, so')
  })

  test('that is too small along written ranks is told with fewer ranks as a way out', () => {
    const [across] = drawn({ size: [300, 200], ranks: ['a', 'b', 'c'] }).warnings
    expect(across).toEndWith(
      'make the texts shorter or put two nodes into one of the ranks ("- a, b"), so that there are fewer',
    )
    // down the page the ranks follow one another along the height
    const down = { dir: 'down', ranks: ['a', 'b', 'c'] }
    expect(drawn({ ...down, size: [300, 100] }).warnings[0]).toEndWith('so that there are fewer')
    expect(drawn({ ...down, size: [60, 400] }).warnings[0]).toEndWith('or make the texts shorter')
  })
})

describe('size with nodes of different heights', () => {
  test('keeps the middles in line when it spreads them', () => {
    const { svg, errors } = compile({
      version: 0,
      size: [960, 340],
      nodes: { hub: 'hub | with a second line' },
      edges: ['a, b, c > hub'],
    })
    expect(errors).toEqual([])
    const middle = (id: string) => boxOf(svg, id).y + boxOf(svg, id).h / 2
    expect(middle('hub')).toBeCloseTo(middle('b'), 5)
    expect(boxOf(svg, 'c').y - boxOf(svg, 'a').y).toBeGreaterThan(2 * 64)
  })
})

describe('how long a drawing has to be watched', () => {
  const plays = (more: object) => {
    const { seconds, plays } = compile({ ...diagram, ...more })
    return [seconds, plays]
  }
  const anim = { anim: 'a, b', prop: 'opacity', values: [0, 1], dur: 2 }

  test('is the longest round of its motion when there are no steps', () => {
    expect(plays({ motion: [{ flow: 'a > b' }, { glow: 'a' }, { pulse: 'b' }] })).toEqual([3, 'rounds'])
    expect(plays({ motion: [{ ...anim, alternate: true }] })).toEqual([4, 'rounds'])
    expect(plays({ motion: [{ ...anim, once: true, delay: 1, stagger: 0.5 }] })).toEqual([3.5, 'once'])
  })

  test('is the round of the steps when there are some, and nothing when all stands still', () => {
    expect(plays({ motion: [{ glow: 'a', dur: 9 }], steps: [{ show: 'a' }] })).toEqual([3.1, 'loop'])
    expect(plays({ steps: [{ show: 'a' }], loop: false })).toEqual([1, 'once'])
    expect(plays({})).toEqual([0, undefined])
  })

  test.each([
    [{ done: 'a' }, 2.2],
    [{ say: 'now' }, 2.25],
    [{ draw: 'a > b' }, 2.53],
  ])('lasts until a last step that holds nothing is done: %j', (step, seconds) => {
    const out = compile({ ...diagram, steps: [{ at: 2, ...step, hold: 0 }], loop: false })
    expect(out.seconds).toBeCloseTo(seconds, 5)
    // no two keyframes at one moment that say different things
    expect(out.svg).not.toMatch(/([\d.]+%)\{([^}]*)\}\1\{(?!\2\})/)
  })

  test('a round waits for a long change of its last step, unless its length is written', () => {
    const steps = [{ at: 2, set: { a: { opacity: 0.5 } }, dur: 2, hold: 0 }]
    expect(compile({ ...diagram, steps, end: 0 }).seconds).toBe(4.6)
    expect(compile({ ...diagram, steps, loop: 3 })).toMatchObject({ seconds: 3, warnings: [] })
  })

  test('lasts until what the last step began is done, when that step holds nothing and it plays once', () => {
    const { svg, seconds } = compile({ ...diagram, steps: [{ at: 2, show: 'a', hold: 0 }], loop: false })
    // the node comes in its 0.4 s, not over the whole time; its edge 0.15 s after it
    expect(seconds).toBe(2.55)
    expect(svg).toContain('0%{opacity:0}78.43%{opacity:0}94.12%{opacity:1}')
  })
})

describe('the end of a loop', () => {
  test('finds colours, borders and drawn lines as the steps left them', () => {
    const { svg, seconds = 0 } = compile({
      version: 0,
      size: [600, 300],
      edges: ['a > b'],
      shapes: [{ rect: [10, 10, 50, 50], id: 'box' }],
      steps: [{ draw: 'a > b', done: 'a', show: 'box' }, { set: { box: { fill: 'green' } } }],
    })
    const last = (el: string, nth = 0) => framesOf(svg, el, nth).at(-1)
    /** Its last value before it goes back, and how many seconds before the end that begins. */
    const kept = (el: string, nth = 0) => {
      const [at, value] = framesOf(svg, el, nth).at(-2)!
      return [value, Math.round((1 - at / 100) * seconds * 100) / 100]
    }
    expect(last('d-e-a-bp')).toEqual([100, 'stroke-dashoffset:0'])
    expect(last('d-e-a-bh')).toEqual([100, 'opacity:1'])
    expect(kept('d-ar')).toEqual(['stroke:#3fb950', 0.1])
    expect(kept('d-box', 1)).toEqual(['fill:#3fb950', 0.1])
    // the box itself has long begun to fade out
    expect(kept('d-box')).toEqual(['opacity:1', 0.6])
  })
})

describe('what is hidden at the end of a loop', () => {
  const played = (...steps: unknown[]) => {
    const shape = { rect: [10, 10, 50, 50], id: 'box' }
    return compile({ version: 0, size: [600, 300], shapes: [shape], steps }).svg
  }

  test('is there again when the next one starts, as in the first', () => {
    const frames = framesOf(played({ hold: 1 }, { hide: 'box' }), 'd-box')
    expect(frames[0]).toEqual([0, 'opacity:1'])
    expect(frames.at(-1)).toEqual([100, 'opacity:1'])
    // it comes back only when the rest is gone
    expect(frames.at(-2)![1]).toBe('opacity:0')
    expect(frames.at(-2)![0]).toBeGreaterThan(95)
  })

  test('goes back to its place before it is seen again', () => {
    const svg = played({ move: { box: [90, 0] } }, { hide: 'box' })
    const [opacity, translate] = [framesOf(svg, 'd-box', 0), framesOf(svg, 'd-box', 1)]
    expect(translate[0]![1]).toBe('translate:0px 0px')
    const home = translate.findLast(([, value]) => value === 'translate:90px 0px')![0]
    expect(home).toBeLessThan(opacity.at(-2)![0])
    expect(home).toBeGreaterThan(90)
  })
})

describe('blink and flash on what steps show and hide', () => {
  const nested = {
    version: 0,
    size: [400, 300],
    edges: ['a > b'],
    groups: { g: 'a' },
    shapes: [
      {
        group: [
          { rect: [0, 0, 9, 9], id: 'in' },
          { path: 'M0 0h9', id: 'p' },
        ],
        id: 'out',
        at: [9, 9],
      },
    ],
    steps: [{ show: 'a, out, in', draw: ['p', 'a > b'] }, { hide: 'out' }],
  }

  test('run on an element around it, so that both count', () => {
    const { svg } = compile({ ...nested, motion: [{ blink: 'a, out, in, p, g' }, { flash: 'a > b' }] })
    for (const el of ['d-a', 'd-out', 'd-in', 'd-p', 'd-g-g', 'd-e-a-b']) {
      expect(svg).toMatch(new RegExp(`<g id="${el}w"><(g|rect|path) id="${el}"`))
      expect(framesOf(svg, `${el}w`).length).toBeGreaterThan(2)
      // a path that is drawn has the rule for that first
      expect([0, 1].flatMap((nth) => framesOf(svg, el, nth)).map(([, value]) => value)).toContain('opacity:0')
    }
    const balance = (tag: RegExp) => svg!.match(tag)!.length
    expect(balance(/<g[ >]/g)).toBe(balance(/<\/g>/g))
  })

  test('need none where nothing else changes the opacity', () => {
    expect(compile({ ...nested, steps: [{ mark: 'a' }], motion: [{ blink: 'a, out' }] }).svg).not.toContain('d-aw')
  })
})

describe('draw on a dashed line', () => {
  const steps = [{ draw: ['a > b', 'wave'] }]
  const { svg } = compile({
    version: 0,
    size: [400, 300],
    edges: [{ 'a > b': { dashed: true, label: 'x' } }],
    shapes: [{ path: 'M10 10C50 90 90 0 150 10', stroke: 'accent', width: 4, dash: [9, 3], id: 'wave' }],
    steps,
  })

  test('draws a mask, through which its dashes show', () => {
    for (const el of ['d-e-a-bp', 'd-wave']) {
      const path = new RegExp(`<path id="${el}"[^>]*>`).exec(svg!)![0]
      expect(path).toContain(`mask="url(#${el}m)"`)
      expect(path).toContain('stroke-dasharray')
      expect(path).not.toContain('pathLength')
      const mask = new RegExp(`<mask id="${el}m"[^>]*><path id="${el}q" pathLength="1" d="([^"]*)"`).exec(svg!)!
      expect(path).toContain(` d="${mask[1]}"`)
      expect(valuesOf(svg, `${el}q`).at(-1)).toBe('stroke-dashoffset:0')
    }
  })

  test('lets its arrowhead and label come at the end, as on a solid one', () => {
    expect(valuesOf(svg, 'd-e-a-bh')).toContain('opacity:0')
  })
})

describe('draw together with other rules for the same line', () => {
  const lineOf = (more: object) =>
    compile({ version: 0, size: [300, 100], shapes: [{ line: [10, 50, 290, 50], id: 'l' }], ...more })
  const drawnAt = (svg: string | undefined, el: string) =>
    framesOf(svg, el).filter(
      ([, value], i, all) => value.startsWith('stroke-dashoffset:1') && all[i + 1]?.[1].endsWith(':0'),
    )

  test('draws it as often as it is asked to', () => {
    const { svg } = lineOf({ steps: [{ draw: 'l' }, { hide: 'l' }, { draw: 'l' }, { draw: 'l' }] })
    expect(drawnAt(svg, 'd-l')).toHaveLength(3)
    const edge = compile({ ...diagram, steps: [{ draw: 'a > b' }, { draw: 'a > b' }] }).svg
    expect(drawnAt(edge, 'd-e-a-bp')).toHaveLength(2)
    expect(
      valuesOf(edge, 'd-e-a-bh').filter((value, i, all) => value === 'opacity:1' && all[i - 1] !== value),
    ).toHaveLength(2)
  })

  test('leaves a line its marching dashes', () => {
    const { svg, errors } = lineOf({ steps: [{ draw: 'l' }], motion: [{ dash: 'l' }] })
    expect(errors).toEqual([])
    expect(svg).toMatch(/<path id="d-l" mask="url\(#d-lm\)"/)
    expect(svg).toMatch(/#d-l\{[^}]*stroke-dasharray:5 6\}/)
    expect(svg).not.toMatch(/#d-l\{[^}]*stroke-dasharray:1[;}]/)
    expect(drawnAt(svg, 'd-lq')).toHaveLength(1)
  })
})

describe('the label of an edge', () => {
  const labelOf = (more: object) =>
    /<text class="el"[^>]*>/.exec(compile({ version: 0, edges: ['a > b: text'], ...more }).svg!)![0]

  test('stands beside an edge that goes up or down, and above one that goes sideways', () => {
    const ranks = ['a', 'b']
    const [sideways, upright] = [{ ranks }, { ranks, dir: 'down' }].map(labelOf)
    expect(sideways).not.toContain('dx=')
    expect(upright).toContain('style="text-anchor:start" dx="8"')
    // both nodes in one column, and both in one row
    expect(labelOf({ ranks: ['a, b'] })).toContain('style="text-anchor:start" dx="8"')
    expect(labelOf({ ranks: ['a, b'], dir: 'down' })).not.toContain('dx=')
  })

  test('has room between two nodes of one row', () => {
    const width = (label: string) =>
      compile({ version: 0, dir: 'down', ranks: ['a, b'], edges: [`a > b: ${label}`] }).width!
    expect(width('a rather long label') - width('text')).toBeGreaterThan(60)
  })
})

describe('edges that would lie on each other', () => {
  const wiresOf = (more: object) => {
    const { svg } = compile({ version: 0, ...more })
    const ends = (el: string) => {
      const d = new RegExp(`<path id="d-e-${el}p"[^>]* d="([^"]*)"`).exec(svg!)![1]!
      const numbers = d.match(/-?[\d.]+/g)!.map(Number)
      return { start: numbers.slice(0, 2), end: numbers.slice(-2) }
    }
    const label = (text: string) => {
      const found = new RegExp(`<text class="el" x="([^"]*)" y="([^"]*)"[^>]*>${text}<`).exec(svg!)!
      return { x: Number(found[1]), y: Number(found[2]) }
    }
    return { ends, label }
  }

  test('go side by side when there is one in each direction, each with its label outside', () => {
    for (const dir of ['right', 'down']) {
      const { ends, label } = wiresOf({ dir, ranks: ['a', 'b'], edges: ['a > b: there', 'b > a: back'] })
      const across = dir === 'right' ? 1 : 0
      const apart = ends('b-a').start[across]! - ends('a-b').end[across]!
      expect(Math.abs(apart)).toBe(18)
      const [there, back] = [label('there'), label('back')]
      expect(dir === 'right' ? back.y - there.y : there.x - back.x).toBeGreaterThan(15)
    }
  })

  test('make a loop when they go from a node to itself, with its label beside it', () => {
    for (const more of [{}, { dir: 'down' }, { ranks: ['a, b'] }]) {
      const { ends, label } = wiresOf({ ...more, edges: ['a > a: again', 'a > b'] })
      const { start, end } = ends('a-a')
      expect(Math.hypot(end[0]! - start[0]!, end[1]! - start[1]!)).toBeGreaterThan(15)
      expect(label('again').x).toBeGreaterThan(0)
    }
  })

  test('get the room they need', () => {
    const size = (edges: string[]) => compile({ version: 0, edges }).height!
    expect(size(['a > b', 'a > a'])).toBe(size(['a > b']) + 28)
  })
})

describe('arrow on lines and paths', () => {
  const line = { line: [20, 50, 120, 50], stroke: 'accent', width: 2 }
  /** The points of all path data in the drawing. */
  const pathsOf = (svg: string | undefined) =>
    [...svg!.matchAll(/ d="([^"]*)"/g)].map(([, d]) => d!.match(/-?[\d.]+/g)!.map(Number))

  test('puts a head in the colour of the line at its end, its start or both', () => {
    const heads = ['end', 'start', 'both'].map((arrow) => pathsOf(shapes([{ ...line, arrow }]).svg))
    const [end, start, both] = heads.map(([own]) => own!)
    // the line itself stops inside the head
    expect([end![0], start![2], both![0]! > 20, both![2]! < 120]).toEqual([20, 120, true, true])
    expect(end![2]!).toBeLessThan(115)
    expect(start![0]!).toBeGreaterThan(25)
    expect(heads.map((paths) => paths.length)).toEqual([2, 2, 3])
    const { svg } = shapes([{ ...line, arrow: 'end' }])
    expect(svg).toContain('<g style="fill:none;stroke:#58a6ff;stroke-width:2"><path d=')
  })

  test('points the way a path goes at its end', () => {
    const [, head] = pathsOf(shapes([{ path: 'M20 20H100V120', arrow: 'end' }]).svg)
    const [x, y] = [0, 1].map((k) => head!.filter((_, i) => i % 2 === k))
    expect(Math.max(...x!) - 100).toBeCloseTo(100 - Math.min(...x!))
    expect(Math.max(...y!)).toBeLessThan(120)
    expect(Math.min(...y!)).toBeGreaterThan(105)
  })

  test('comes when the line has been drawn, and follows its colour', () => {
    const steps = [{ draw: 'a' }, { set: { a: { stroke: 'green' } } }]
    const { svg, errors } = shapes([{ ...line, id: 'a', arrow: 'end' }], { steps })
    expect(errors).toEqual([])
    expect(svg).toMatch(/<g id="d-a" style="[^"]*"><path id="d-ap" pathLength="1" d="[^"]*"\/><g id="d-ah"><path/)
    expect(valuesOf(svg, 'd-ap').at(-1)).toBe('stroke-dashoffset:0')
    expect(valuesOf(svg, 'd-ah')).toEqual(expect.arrayContaining(['opacity:0', 'opacity:1']))
  })

  test('says what to write when it can not be', () => {
    const said = (shape: object) => shapes([shape]).errors
    expect(said({ ...line, arrow: 'right' })).toEqual(['shapes[0]: arrow "right" is none of end, start, both'])
    expect(said({ rect: [0, 0, 9, 9], arrow: 'end' })).toEqual(['shapes[0]: arrow is for line and path, not for rect'])
    expect(said({ path: 'M0 0H50V50Z', arrow: 'end' })).toEqual([
      'shapes[0]: a closed path has no end for an arrow; leave out the Z, or the arrow',
    ])
    expect(said({ path: 'nope', arrow: 'end' })).toEqual([expect.stringContaining('path "nope" can\'t be read')])
  })
})

describe('ids of elements', () => {
  const idsOf = (svg: string) => [...svg.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id!)

  test('are never the same twice, whatever things are called, and every rule finds its element', () => {
    const line = { line: [0, 0, 90, 90], arrow: 'end' }
    const { svg, errors } = compile({
      version: 0,
      size: [900, 600],
      nodes: { a: 'A', ar: 'AR', 'a r': 'A R', aw: 'AW', 'e-a-ar': 'x' },
      edges: [{ 'a > ar': { dashed: true } }, 'ar > e-a-ar', 'a > arp'],
      groups: { a: 'a', b: 'ar' },
      shapes: [
        ...['dot1', 'say0', 'halo0', 'glow0', 'g-b', 'e-a-ar h', 'e-a-ar-pm', 'e-a-arpq'].map((id) => ({
          circle: [9, 9, 9],
          id,
        })),
        { ...line, id: 'l' },
        { ...line, id: 'lp', origin: [0, 0] },
        { ...line, id: 'lh', dash: true },
        { group: [{ rect: [0, 0, 9, 9], id: 'lp-o' }], id: 'lpp' },
        { svg: '<g id="d-raw"/><g id=\'d-dot1-2\'/>' },
        { rect: [0, 0, 9, 9], id: 'raw' },
      ],
      motion: [{ glow: 'a, ar' }, { blink: 'a, l, dot1' }, { spin: 'lp' }],
      steps: [
        { show: 'a, l, dot1', say: 'one' },
        { draw: ['a > ar', 'lh', 'lp'], flow: 'a > ar', say: 'two' },
      ],
    })
    expect(errors).toEqual([])
    const ids = idsOf(svg!)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    const named = [...svg!.matchAll(/#(d-[\w-]+)/g)].map(([, id]) => id!)
    expect(named.filter((id) => !ids.includes(id))).toEqual([])
  })

  test('are as they were where nothing collides', () => {
    const { svg } = compile({ ...diagram, steps: [{ flow: 'a > b', say: 'x' }], motion: [{ glow: 'a' }] })
    expect(idsOf(svg!)).toEqual([
      'd-glow0',
      'd-halo0',
      'd-e-a-b',
      'd-e-a-bp',
      'd-e-a-bh',
      'd-dot1',
      'd-a',
      'd-ar',
      'd-b',
      'd-br',
      'd-say0',
    ])
  })
})

describe('show or hide together with set: {opacity} on one thing', () => {
  const shape = { rect: [10, 10, 50, 50], id: 'box', opacity: 0 }
  const { svg } = compile({
    version: 0,
    size: [200, 100],
    shapes: [shape],
    steps: [{ show: 'box' }, { set: { box: { opacity: 0.3 } } }],
  })

  test('are two rules on two elements, so that both count', () => {
    const rules = [...(svg ?? '').matchAll(/#(d-box\w*)\{animation:([^;]*)/g)].map(([, el, rule]) => [el, rule])
    expect(rules).toHaveLength(2)
    for (const [, rule] of rules) expect(rule!.match(/\bk\d+ /g)).toHaveLength(1)
  })

  test('is unseen at the start and as pale as set says later', () => {
    expect(framesOf(svg, 'd-box')[0]).toEqual([0, 'opacity:0'])
    const around = /#(d-box\w+)\{animation/.exec(svg ?? '')![1]!
    expect(valuesOf(svg, around)).toContain('opacity:0.3')
  })
})

describe('a round', () => {
  const steps = [{ move: { box: [50, 0] }, dur: 0.3 }]
  const played = (more: object) =>
    compile({ version: 0, size: [200, 100], shapes: [{ rect: [10, 10, 50, 50], id: 'box' }], steps, ...more })
  const percents = (svg: string | undefined) =>
    [...(svg ?? '').matchAll(/(-?[\d.]+|NaN|Infinity)%/g)].map((found) => Number(found[1]))

  test('that is shorter than a second is an error that says how long it must be', () => {
    expect(played({ loop: 0.5 }).errors).toEqual(['loop: 0.5 s is too short: a round takes at least 1 s, like loop: 4'])
  })

  test('cannot end before its last step', () => {
    expect(played({ end: -3 }).errors[0]).toStartWith('end: -3 is before the last step is over; write the seconds')
  })

  test.each([[{ end: 0 }], [{ loop: 1 }], [{ loop: false, steps: [{ set: { box: { opacity: 0.5 } }, hold: 0 }] }]])(
    'has only keyframes from 0 to 100 %%: %j',
    (more) => {
      const { svg, errors } = played(more)
      expect(errors).toEqual([])
      const all = percents(svg)
      expect(all.length).toBeGreaterThan(1)
      for (const percent of all) expect(percent >= 0 && percent <= 100).toBe(true)
    },
  )
})

describe('an edge that is drawn in next to no time', () => {
  test('has its arrowhead when it is drawn', () => {
    const { svg } = compile({ ...diagram, steps: [{ draw: 'a > b', dur: 0.05 }] })
    const head = /<g id="(d-[\w-]+h)"/.exec(svg ?? '')![1]!
    const values = valuesOf(svg, head)
    expect(values[0]).toBe('opacity:0')
    expect(values.at(-2)).toBe('opacity:1')
  })
})

describe('the width of a line', () => {
  test.each([['2px'], [-5], [0]])('that is no thickness is an error: %j', (width) => {
    const { errors, svg } = shapes([{ line: [10, 10, 100, 10], width, arrow: 'end' }])
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('shapes[0].width')
    expect(svg).toBeUndefined()
  })
})

describe('loops at nodes of two columns', () => {
  const xOf = (svg: string | undefined, el: string) =>
    Number(new RegExp(`id="${el}r" x="([\\d.]+)"`).exec(svg ?? '')![1])

  test('stand side by side in the room between the columns', () => {
    const loops = {
      edges: ['a > b', 'b > c', 'a > a: retry on failure', 'b > b: retry on timeout'],
      ranks: ['a', 'b, c'],
    }
    const { svg, errors } = compile({ version: 0, ...loops })
    expect(errors).toEqual([])
    const one = compile({ version: 0, edges: ['a > b', 'b > c', 'a > a: retry on failure'], ranks: ['a', 'b, c'] })
    expect(xOf(svg, 'd-b')).toBeGreaterThanOrEqual(xOf(one.svg, 'd-b'))
  })
})

describe('what was hidden and shown again, and also moved', () => {
  test('goes home unseen at the end of a round', () => {
    const steps = [{ move: { box: [100, 0] } }, { hide: 'box' }, { show: 'box' }]
    const { svg } = compile({ version: 0, size: [400, 100], shapes: [{ rect: [10, 10, 50, 50], id: 'box' }], steps })
    const [opacity, translate] = [framesOf(svg, 'd-box', 0), framesOf(svg, 'd-box', 1)]
    const away = translate.findLast(([, value]) => value === 'translate:100px 0px')![0]
    const unseen = opacity.findLast(([, value]) => value === 'opacity:0')![0]
    expect(unseen).toBeGreaterThan(90)
    expect(away).toBeLessThanOrEqual(unseen)
    expect(opacity.at(-1)).toEqual([100, 'opacity:1'])
  })
})

/** The box of a node as it is drawn. */
function boxOf(svg: string | undefined, id: string): { x: number; y: number; w: number; h: number } {
  const found = new RegExp(`id="d-${id}r" x="([\\d.]+)" y="([\\d.]+)" width="([\\d.]+)" height="([\\d.]+)"`).exec(
    svg ?? '',
  )
  const [x, y, w, h] = found!.slice(1).map(Number)
  return { x: x!, y: y!, w: w!, h: h! }
}

/** Points along the curve of an edge. */
function wayOf(svg: string | undefined, edge: string): [number, number][] {
  const d = new RegExp(`id="d-e-${edge}p" class="w"[^>]* d="([^"]+)"`).exec(svg ?? '')![1]!
  const [sx, sy, ax, ay, bx, by, tx, ty] = d.match(/-?[\d.]+/g)!.map(Number) as [number, ...number[]]
  return Array.from({ length: 41 }, (_, i) => {
    const [u, v] = [i / 40, 1 - i / 40]
    const at = (s: number, a: number, b: number, t: number) =>
      v ** 3 * s + 3 * v * v * u * a + 3 * v * u * u * b + u ** 3 * t
    return [at(sx, ax!, bx!, tx!), at(sy!, ay!, by!, ty!)]
  })
}

describe('the reading order of a diagram with a circle', () => {
  const xOf = (svg: string | undefined, id: string) => boxOf(svg, id).x

  test('begins where the writer begins: the edge back is the one that closes the circle', () => {
    const { svg, errors } = compile({ version: 0, edges: ['idle > loading', 'loading > ready', 'ready > idle'] })
    expect(errors).toEqual([])
    expect(xOf(svg, 'idle')).toBeLessThan(xOf(svg, 'loading'))
    expect(xOf(svg, 'loading')).toBeLessThan(xOf(svg, 'ready'))
  })

  test('begins with the first edge, whatever `nodes` lists first', () => {
    const edges = ['plan > build', 'build > test', 'test > plan']
    const { svg } = compile({ version: 0, nodes: { test: { color: 'red' } }, edges })
    expect(xOf(svg, 'plan')).toBeLessThan(xOf(svg, 'build'))
    expect(xOf(svg, 'build')).toBeLessThan(xOf(svg, 'test'))
  })

  test('begins at a node that nothing points at, wherever it is written', () => {
    const { svg } = compile({ version: 0, edges: ['review > fix', 'fix > review', 'write > fix'] })
    expect(xOf(svg, 'write')).toBeLessThan(xOf(svg, 'fix'))
    expect(xOf(svg, 'fix')).toBeLessThan(xOf(svg, 'review'))
  })

  test('is as before without a circle: each node behind the last of those that point at it', () => {
    const { svg } = compile({ version: 0, edges: ['b > d', 'a > b', 'a > c', 'c > d', 'a > d'] })
    expect(xOf(svg, 'a')).toBeLessThan(xOf(svg, 'b'))
    expect(xOf(svg, 'b')).toBe(xOf(svg, 'c'))
    expect(xOf(svg, 'c')).toBeLessThan(xOf(svg, 'd'))
  })
})

describe('an edge with nodes between its ends, in ranks written by hand', () => {
  const row = ['a > b', 'b > c', 'c > d']
  const ranks = ['a', 'b', 'c', 'd']
  const behind = (svg: string | undefined, edge: string, node: string) => {
    const { x, y, w, h } = boxOf(svg, node)
    return wayOf(svg, edge).some(([px, py]) => px > x && px < x + w && py > y && py < y + h)
  }

  test('goes around them, back above and forward below, and the drawing has the room', () => {
    const { svg, errors, height } = compile({ version: 0, ranks, edges: [...row, 'a > d: skip', 'd > b: back'] })
    expect(errors).toEqual([])
    for (const node of ['b', 'c']) expect(behind(svg, 'a-d', node)).toBe(false)
    expect(behind(svg, 'd-b', 'c')).toBe(false)
    const { y, h } = boxOf(svg, 'c')
    expect(Math.max(...wayOf(svg, 'a-d').map(([, py]) => py))).toBeGreaterThan(y + h)
    expect(Math.min(...wayOf(svg, 'd-b').map(([, py]) => py))).toBeLessThan(y)
    expect(Math.min(...wayOf(svg, 'd-b').map(([, py]) => py))).toBeGreaterThan(0)
    expect(height).toBeGreaterThan(compile({ version: 0, ranks, edges: row }).height!)
  })

  test('goes around a shorter one on its side, and around its label', () => {
    const { svg } = compile({ version: 0, ranks, edges: [...row, 'a > c: skip one', 'a > d: skip all'] })
    const lowest = (edge: string) => Math.max(...wayOf(svg, edge).map(([, py]) => py))
    expect(lowest('a-d')).toBeGreaterThan(lowest('a-c') + 20)
  })

  test('goes beside them when they stand one below the other', () => {
    const edges = ['a > b', 'b > c', 'c > a: again']
    const { svg, errors } = compile({ version: 0, dir: 'down', ranks: ['a', 'b', 'c'], edges })
    expect(errors).toEqual([])
    expect(behind(svg, 'c-a', 'b')).toBe(false)
    const { x, w } = boxOf(svg, 'b')
    expect(Math.max(...wayOf(svg, 'c-a').map(([px]) => px))).toBeGreaterThan(x + w)
  })

  test('takes the other side when a node stands right above its foot', () => {
    const edges = ['idle > loading', 'loading > failed', 'loading > ready', 'ready > idle']
    const { svg } = compile({ version: 0, ranks: ['idle', 'loading', 'failed, ready'], edges })
    for (const node of ['loading', 'failed']) expect(behind(svg, 'ready-idle', node)).toBe(false)
  })

  test('stays as it was when nothing is between: a straight way', () => {
    const edges = ['a > b', 'a > c', 'b > d', 'c > d']
    const { svg } = compile({ version: 0, ranks: ['a', 'b, c', 'd'], edges })
    expect(svg).toContain('d="M136 ')
    const ys = wayOf(svg, 'a-b').map(([, py]) => py)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(boxOf(svg, 'b').y)
  })
})

describe('two arcs on one side', () => {
  const row = ['a > b', 'b > c', 'c > d']

  test('that would cross take different sides', () => {
    const { svg } = compile({ version: 0, ranks: ['a', 'b', 'c', 'd'], edges: [...row, 'a > c', 'b > d'] })
    const { y } = boxOf(svg, 'b')
    const above = (edge: string) => wayOf(svg, edge).every(([, py]) => py <= y + 1)
    expect(above('a-c')).not.toBe(above('b-d'))
  })
})

describe('an edge that would cut the corner of a node', () => {
  test('goes higher until it does not', () => {
    const edges = ['a > b', 'b > c', 'b > d', 'c > e', 'd > e', 'e > a']
    const nodes = { b: 'A node with a very long name that is wide' }
    const { svg } = compile({ version: 0, nodes, ranks: ['a', 'b', 'c, d', 'e'], edges })
    for (const node of ['b', 'c', 'd']) {
      const { x, y, w, h } = boxOf(svg, node)
      expect(wayOf(svg, 'e-a').some(([px, py]) => px > x && px < x + w && py > y && py < y + h)).toBe(false)
    }
  })
})

describe('dash on something that has dashes of its own', () => {
  const rules = (d: object) => compile({ version: 0, ...d }).svg ?? ''

  test('moves them on by one round of their pattern, so that they do not hop', () => {
    const svg = rules({
      edges: [{ 'a > b': { dashed: true } }, 'b > c'],
      motion: [{ dash: 'a > b' }, { dash: 'b > c' }],
    })
    expect(valuesOf(svg, 'd-e-a-bp')).toEqual(['stroke-dashoffset:-10'])
    expect(svg).not.toMatch(/#d-e-a-bp\{[^}]*stroke-dasharray/)
    expect(valuesOf(svg, 'd-e-b-cp')).toEqual(['stroke-dashoffset:-11'])
    expect(svg).toMatch(/#d-e-b-cp\{[^}]*stroke-dasharray:5 6/)
  })

  test.each([
    ['4 2 1', 14],
    [[6, 3], 9],
    [true, 10],
  ])('dash: %j repeats after %d px', (dash, period) => {
    const svg = rules({ size: [200, 100], shapes: [{ line: [0, 0, 100, 0], id: 'l', dash }], motion: [{ dash: 'l' }] })
    expect(valuesOf(svg, 'd-l')).toEqual([`stroke-dashoffset:-${period}`])
  })
})

describe('mark and done on a node with a colour', () => {
  test('give it back its own border, not the grey of the others', () => {
    const steps = [{ mark: 'a' }, { done: 'b' }]
    const { svg } = compile({ version: 0, nodes: { a: { color: 'red' } }, edges: ['a > b'], steps })
    const borders = valuesOf(svg, 'd-ar')
    expect(borders[0]).toBe(borders.at(-1)!)
    expect(borders[0]).not.toBe(valuesOf(svg, 'd-br')[0]!)
    expect(borders[0]).toMatch(/^stroke:#[0-9a-f]{6}$/)
  })
})

describe('an edge that no step names', () => {
  const seen = (svg: string | undefined, el: string) => framesOf(svg, el).map(([at, what]) => [at, what])

  test('goes when one of its nodes is hidden, and comes back with it', () => {
    const { svg } = compile({ version: 0, edges: ['a > b', 'b > c'], steps: [{ hide: 'b' }, { show: 'b' }] })
    for (const edge of ['d-e-a-b', 'd-e-b-c']) {
      const frames = seen(svg, edge)
      expect(frames[0]).toEqual([0, 'opacity:1'])
      expect(frames.some(([, what]) => what === 'opacity:0')).toBe(true)
      expect(frames.at(-1)).toEqual([100, 'opacity:1'])
    }
  })

  test('comes when both its nodes are there, as before', () => {
    const { svg } = compile({ version: 0, edges: ['a > b'], steps: [{ show: 'a' }, { show: 'b' }] })
    const frames = seen(svg, 'd-e-a-b')
    expect(frames[0]).toEqual([0, 'opacity:0'])
    const first = frames.find(([, what]) => what === 'opacity:1')![0]!
    const b = framesOf(svg, 'd-b').find(([, what]) => what === 'opacity:1')![0]
    expect(first).toBeGreaterThan(b)
  })

  test('stays out of it when a step names it', () => {
    const { svg } = compile({ version: 0, edges: ['a > b'], steps: [{ hide: 'a > b' }, { hide: 'a' }] })
    expect(seen(svg, 'd-e-a-b').filter(([, what]) => what === 'opacity:0').length).toBeLessThanOrEqual(2)
  })
})

describe('a frame that no step names', () => {
  /** When it comes (1) and goes (0), in seconds, and whether it is there at the start. */
  const comings = (steps: unknown[], el = 'd-g-pair') => {
    const {
      svg,
      seconds = 0,
      errors,
    } = compile({
      version: 0,
      edges: ['a > b', 'b > c'],
      groups: { pair: 'a, b' },
      steps,
      loop: 10,
    })
    expect(errors).toEqual([])
    if (!svg!.includes(`#${el}{animation`)) return 'always'
    const frames = framesOf(svg, el).map(([at, what]) => [(at / 100) * seconds, Number(what.split(':')[1])] as const)
    const turns = frames.flatMap(([at, now], i) =>
      frames[i + 1] && frames[i + 1]![1] !== now ? [[frames[i + 1]![1], Math.round(at * 10) / 10]] : [],
    )
    return { start: frames[0]![1], turns }
  }

  test('is there from the start when one of its nodes is', () => {
    expect(comings([{ hold: 2 }, { show: 'b' }])).toBe('always')
  })

  test('an edge does not come when one of its ends goes in the moment the other comes', () => {
    // the edge comes 0.15 s after its ends: b is gone before that
    for (const verb of ['show', 'grow']) {
      const steps = [{ at: 1, [verb]: 'c', hold: 0.1 }, { hide: 'b' }]
      expect(comings(steps, 'd-e-b-c')).toEqual({ start: 0, turns: [] })
    }
  })

  test('comes with the first of its nodes, when none is there before', () => {
    const turns = [
      [1, 1],
      // the fade-out of the round
      [0, 9.4],
    ]
    expect(comings([{ hold: 1 }, { show: 'b', hold: 2 }, { show: 'a' }])).toEqual({ start: 0, turns })
    // what grows is not there before either
    expect(comings([{ hold: 1 }, { grow: 'b', hold: 2 }, { grow: 'a' }])).toEqual({ start: 0, turns })
  })

  test('goes with the last of them and comes back with the first', () => {
    const steps = [{ hide: 'a' }, { hide: 'b' }, { show: 'a' }, { show: 'b' }]
    expect(comings(steps)).toEqual({
      start: 1,
      turns: [
        [0, 1],
        [1, 2],
      ],
    })
    // one goes while the other comes: there is always one
    expect(comings([{ hide: 'a' }, { hide: 'b', show: 'a' }])).toBe('always')
  })

  test('is left alone when a step names it, also with grow', () => {
    expect(comings([{ hide: 'pair' }, { hide: 'a, b' }])).toMatchObject({
      start: 1,
      turns: [[0, 0], expect.anything()],
    })
    expect(comings([{ show: 'a, b' }, { grow: 'pair' }])).toEqual({ start: 1, turns: [[0, 9.4]] })
  })

  test('an edge between nodes that grow comes behind the later one', () => {
    const { start, turns } = comings([{ grow: 'a' }, { grow: 'b' }], 'd-e-a-b') as Exclude<
      ReturnType<typeof comings>,
      string
    >
    expect([start, turns[0]![0]]).toEqual([0, 1])
    expect(turns[0]![1]).toBeGreaterThan(1)
  })
})

describe('what grows without being shown', () => {
  const shape = { rect: [10, 10, 50, 50], id: 'box', opacity: 0.8 }
  const played = (step: object) =>
    compile({ version: 0, size: [600, 300], shapes: [shape], steps: [{ ...step, at: 0 }], loop: 6 }).svg

  test('is there in full from the start of a round, and goes with the rest at its end', () => {
    const svg = played({ grow: 'box' })
    expect(framesOf(svg, 'd-box', 0)).toEqual([
      [0, 'opacity:0.8'],
      [90, 'opacity:0.8'],
      [100, 'opacity:0'],
    ])
    // it is not seen before it grows: it has no size
    expect(framesOf(svg, 'd-box', 1)[0]).toEqual([0, 'scale:0 1'])
  })

  test('what only moves still fades in where it stood', () => {
    expect(framesOf(played({ move: { box: [90, 0] } }), 'd-box', 0)[0]).toEqual([0, 'opacity:0'])
  })

  test('goes at the same pace as what was shown', () => {
    const { svg } = compile({
      version: 0,
      size: [600, 300],
      shapes: [shape, { ...shape, id: 'other' }],
      steps: [{ grow: 'box', show: 'other' }],
    })
    const pace = (el: string) => new RegExp(`#${el}\\{animation:k\\d+ [\\d.]+s ([^ ]+) infinite`).exec(svg!)![1]
    expect(pace('d-box')).toBe(pace('d-other'))
  })
})

describe('blink and flash on something pale', () => {
  const pale = { size: [200, 100], shapes: [{ rect: [0, 0, 10, 10], id: 'r', opacity: 0.4 }] }

  test('go from its own opacity to a part of it', () => {
    expect(valuesOf(compile({ version: 0, ...pale, motion: [{ blink: 'r' }] }).svg, 'd-r')).toEqual([
      'opacity:0.4',
      'opacity:0.4',
      'opacity:0.12',
    ])
    expect(valuesOf(compile({ version: 0, ...pale, motion: [{ flash: 'r', low: 0.5 }] }).svg, 'd-r')).toEqual([
      'opacity:0.4',
      'opacity:0.2',
      'opacity:0.2',
    ])
  })

  test('are a part of 1 around a rule that keeps it pale already', () => {
    const { svg } = compile({ version: 0, ...pale, motion: [{ blink: 'r' }, { blink: 'r', to: 0.5 }] })
    expect(valuesOf(svg, 'd-rw')).toEqual(['opacity:1', 'opacity:1', 'opacity:0.5'])
  })
})

describe('times of anim', () => {
  const said = (times: unknown) => {
    const motion = [{ anim: 'r', prop: 'opacity', values: [0, 1, 0], times }]
    return compile({ version: 0, size: [200, 100], shapes: [{ rect: [0, 0, 10, 10], id: 'r' }], motion }).errors
  }

  test.each([[['a', 'b', 'c']], [[0, 2, 3]], [[0, 0.8, 0.5]], [[-1, 0, 1]]])('%j are no times', (times) => {
    expect(said(times)).toEqual(['motion[0]: times are parts of a round, rising from 0 to 1, like times: [0, 0.2, 1]'])
  })

  test('from 0 to 1 are', () => {
    expect(said([0, 0.2, 1])).toEqual([])
  })
})

describe('the look of something made of several shapes', () => {
  const said = (shape: object) => compile({ version: 0, size: [200, 100], shapes: [shape] })

  test('is written inside: fill and its like on a group or on raw svg are told', () => {
    expect(said({ group: [{ rect: [0, 0, 10, 10] }], fill: 'red' }).errors).toEqual([
      'shapes[0]: fill does nothing here; write it on the shapes inside',
    ])
    expect(said({ svg: '<circle r="3"/>', stroke: 'red', width: 2 }).errors).toEqual([
      'shapes[0]: stroke, width do nothing here; write them inside the svg text',
    ])
  })

  test('opacity counts on raw svg, as on a group', () => {
    expect(said({ svg: '<circle r="3"/>', opacity: 0.5 }).svg).toContain('<g style="opacity:0.5"><circle r="3"/></g>')
    expect(said({ svg: '<circle r="3"/>' }).svg).toContain('<circle r="3"/>')
    expect(said({ svg: '<circle r="3"/>' }).svg).not.toContain('<g><circle r="3"/></g>')
  })
})

describe('animate', () => {
  const chain = { version: 0, edges: ['a > b', 'b > c', 'c > a: again'] }

  test('build is the steps one would write: rank after rank, an edge back when its rank is done', () => {
    const steps = [
      { show: ['a'], mark: ['a'], hold: 1.4 },
      { draw: ['a > b'], show: ['b'], mark: ['b'], done: ['a'], hold: 1.4 },
      { draw: ['b > c'], show: ['c'], mark: ['c'], done: ['b'], hold: 1.4 },
      { done: ['c'], draw: ['c > a'], hold: 1.4 },
    ]
    const built = compile({ ...chain, animate: 'build' })
    expect(built.errors).toEqual([])
    expect(built.svg).toBe(compile({ ...chain, steps }).svg!)
    expect(compile({ ...chain, animate: true }).svg).toBe(built.svg!)
  })

  test('build shows an edge inside a rank, or at one node, with the nodes', () => {
    const edges = ['a > b', 'a > c', 'b > c', 'b > b']
    const steps = [
      { show: ['a'], mark: ['a'], hold: 2 },
      { draw: ['a > b', 'a > c'], show: ['b', 'c', 'b > c', 'b > b'], mark: ['b', 'c'], done: ['a'], hold: 2 },
      { done: ['b', 'c'], hold: 0 },
    ]
    const ranks = ['a', 'b, c']
    const built = compile({ version: 0, edges, ranks, animate: { build: true, every: 2 } })
    expect(built.errors).toEqual([])
    expect(built.svg).toBe(compile({ version: 0, edges, ranks, steps }).svg!)
  })

  test('flow puts a dot on every edge, beside the motion that is written', () => {
    const { svg, errors, plays } = compile({ ...chain, animate: 'flow', motion: [{ pulse: 'a' }] })
    expect(errors).toEqual([])
    expect(svg?.match(/class="dot"/g)?.length).toBe(3)
    expect(svg).toContain('scale:1.06')
    expect(plays).toBe('rounds')
  })

  test('flow spreads the dots of edges that leave one rank over a round', () => {
    const fan = { version: 0, edges: ['a, b, c > hub'] }
    const written = [0, 1, 2].map((k) => ({ flow: `${'abc'[k]} > hub`, dur: 1.5, delay: (k / 3) * 1.5 }))
    const { svg, errors } = compile({ ...fan, animate: { flow: true, every: 1.5 } })
    expect(errors).toEqual([])
    expect(svg).toBe(compile({ ...fan, motion: written }).svg!)
    expect(new Set(svg?.match(/begin="[^"]+"/g)).size).toBe(3)
  })

  test('what the last step marks stays marked while the end is held, and for good when it plays once', () => {
    const steps = [
      { mark: 'a', hold: 1 },
      { mark: 'b', hold: 1 },
    ]
    const [line, accent] = ['#4b5563', '#58a6ff']
    const borders = (more: object) => {
      const { svg, seconds } = compile({ version: 0, edges: ['a > b'], steps, ...more })
      return { seconds, frames: svg!.match(/@keyframes k\d+\{[^@]*stroke[^@]*\}\}/g)!.at(-1)! }
    }
    // 2 s of steps, 1.5 s held, 0.6 s to fade out: the border goes back when nothing is seen any more
    const looped = borders({})
    expect(looped.seconds).toBeCloseTo(4.1)
    expect(looped.frames).toContain(`97.56%{stroke:${accent}}100%{stroke:${line}}`)
    const once = borders({ loop: false })
    expect(once.seconds).toBeCloseTo(2)
    expect(once.frames).toEndWith(`100%{stroke:${accent}}}`)
    // the mark of a step before the last one ends with that step, also when the last one holds nothing
    const done = borders({ steps: [...steps, { done: 'b', hold: 0 }] })
    expect(done.frames).not.toContain(`97.56%{stroke:${accent}}`)
  })

  test('walk is a dot from node to node, each marked while the dot leaves it', () => {
    const steps = [
      { flow: 'a > b', mark: 'a', hold: 1 },
      { flow: 'b > c', mark: 'b', hold: 1 },
      { flow: 'c > a', mark: 'c', hold: 1 },
      { mark: 'a', hold: 1 },
    ]
    const walked = compile({ ...chain, animate: { walk: 'a > b > c > a', every: 1 } })
    expect(walked.errors).toEqual([])
    expect(walked.svg).toBe(compile({ ...chain, steps }).svg!)
  })

  test.each([
    [{ walk: 'a > c' }, []],
    [
      { walk: 'a > x' },
      ['animate.walk: there is no edge between "a" and "x"; a walk follows the edges of the diagram'],
    ],
    [
      { walk: 'a > b, c' },
      ['animate.walk: "a > b, c" has a list in it; write one node after another, like walk: "a > b > c"'],
    ],
    [{ walk: 'a' }, ['animate.walk: "a" is no edge; write "a > b" (arrow), "a -- b" (line) or "a <> b" (both ways)']],
    [{ walk: true }, ['animate.walk: write the nodes it visits, like walk: "a > b > c"']],
    [{ build: true, every: 0 }, ['animate.every: 0 is no time; write seconds above 0, like every: 1.5']],
  ])('animate: %j says %j', (animate, errors) => {
    expect(compile({ ...chain, animate }).errors).toEqual(errors)
  })

  test.each(['fast', 3, { build: true, flow: true }, {}])('animate: %j is told what there is', (animate) => {
    const [error, ...more] = compile({ ...chain, animate }).errors
    expect(more).toEqual([])
    expect(error).toStartWith('animate: write animate: build (the diagram builds up in reading order), animate: flow')
  })

  test('does not go together with steps, and needs a diagram', () => {
    expect(compile({ ...chain, animate: 'build', steps: [{ show: 'a' }] }).errors).toEqual([
      'animate: build writes the steps; leave out one of the two, animate or steps',
    ])
    expect(compile({ version: 0, size: [100, 100], animate: 'flow' }).errors).toEqual([
      'animate works on a diagram: it needs nodes and edges; shapes move with motion and steps',
    ])
  })

  test('false or nothing leaves the drawing still', () => {
    const still = compile(chain).svg
    expect(compile({ ...chain, animate: false }).svg).toBe(still!)
    expect(compile({ ...chain, animate: null }).svg).toBe(still!)
  })
})

describe('a frame', () => {
  test('holds the arc of an edge between its nodes, and its label', () => {
    const edges = ['a > b', 'b > c', 'c > a: again', 'c > d']
    const { svg, errors } = compile({ version: 0, edges, groups: { loop: 'a, b, c' } })
    expect(errors).toEqual([])
    const frame = /id="d-g-loop" class="g"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(
      svg!,
    )!
    const [, y, , h] = frame.slice(1).map(Number)
    const ys = wayOf(svg, 'c-a').map(([, py]) => py)
    expect(Math.min(...ys)).toBeGreaterThan(y! + 12)
    expect(Math.max(...ys)).toBeLessThan(y! + h!)
  })
})

describe('a dot', () => {
  const start = { version: 0, nodes: { start: { shape: 'dot' } } }
  const dotOf = (svg: string | undefined) => {
    const [cx, cy, r] = /id="d-startr" cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/
      .exec(svg ?? '')!
      .slice(1)
      .map(Number)
    return { cx: cx!, cy: cy!, r: r! }
  }

  test('is a small filled circle without its name, near the node it points at', () => {
    const { svg, errors } = compile({ ...start, edges: ['start > idle > busy'] })
    expect(errors).toEqual([])
    expect(svg).not.toContain('>start<')
    const [dot, idle, busy] = [dotOf(svg), boxOf(svg, 'idle'), boxOf(svg, 'busy')]
    expect(dot.r).toBe(7)
    expect(dot.cy).toBeCloseTo(idle.y + idle.h / 2, 5)
    expect(idle.x - (dot.cx + dot.r)).toBeLessThanOrEqual(busy.x - (idle.x + idle.w))
  })

  test('in a rank of its own stands in line with its node, also when a size spreads the ranks', () => {
    const { svg, errors } = compile({
      ...start,
      dir: 'down',
      size: [700, 420],
      edges: ['start > idle', 'idle > busy', 'busy > failed', 'failed > idle'],
      ranks: ['start', 'idle, busy', 'failed'],
    })
    expect(errors).toEqual([])
    const [dot, idle] = [dotOf(svg), boxOf(svg, 'idle')]
    expect(dot.cx).toBeCloseTo(idle.x + idle.w / 2, 5)
    expect(idle.y - (dot.cy + dot.r)).toBeCloseTo(44, 5)
  })

  test('has no label and no second outline', () => {
    const { errors } = compile({ version: 0, nodes: { start: { shape: 'dot', label: 'Start' } }, edges: ['start > a'] })
    expect(errors).toEqual([
      'nodes.start: a dot is a small filled circle and has no label; write an edge to it with a label, or another shape',
    ])
  })

  test('comes with its node when the diagram builds up', () => {
    const edges = ['start > idle', 'idle > busy']
    const steps = [
      { show: ['start', 'idle', 'start > idle'], mark: ['idle'], hold: 1.4 },
      { draw: ['idle > busy'], show: ['busy'], mark: ['busy'], done: ['idle'], hold: 1.4 },
      { done: ['busy'], hold: 0 },
    ]
    const built = compile({ ...start, edges, animate: 'build' })
    expect(built.errors).toEqual([])
    expect(built.svg).toBe(compile({ ...start, edges, steps }).svg!)
  })
})

describe('the outline and the fill of a node', () => {
  test('border: double is a second outline inside, and steps colour both', () => {
    const { svg, errors } = compile({
      version: 0,
      nodes: { end: { border: 'double', color: 'red' } },
      edges: ['a > end'],
      steps: [{ show: 'a' }, { show: 'end', mark: 'end' }],
    })
    expect(errors).toEqual([])
    const group = /<g id="d-endr" style="stroke:([^"]+)">(.*?)<\/g>/.exec(svg ?? '')!
    expect(group[2]!.match(/<rect /g)?.length).toBe(2)
    expect(group[2]!.match(/stroke:inherit/g)?.length).toBe(2)
    expect(svg).toContain('#d-endr{animation:')
  })

  test('fill is a fill of its own: a border in a colour without its tint', () => {
    const plain = compile({ version: 0, nodes: { a: { color: 'red' } }, edges: ['a > b'] }).svg!
    const { svg, errors } = compile({ version: 0, nodes: { a: { color: 'red', fill: 'panel' } }, edges: ['a > b'] })
    expect(errors).toEqual([])
    const styleOf = (text: string) => /id="d-ar"[^>]* style="([^"]+)"/.exec(text)![1]!
    expect(styleOf(plain)).toMatch(/^stroke:(#\w+);fill:\1\w\w$/)
    expect(styleOf(svg!)).toMatch(/^stroke:#\w{6};fill:#\w{6}$/)
  })

  test('a border that is not known is told', () => {
    const { errors } = compile({ version: 0, nodes: { a: { border: 'dotted' } }, edges: ['a > b'] })
    expect(errors).toEqual([
      'nodes.a: border "dotted" is not known; there is border: double, a second outline inside the first',
    ])
  })
})

describe('edges that come and go at one side of a node', () => {
  test('have a point each there', () => {
    const { svg, errors } = compile({
      version: 0,
      dir: 'down',
      edges: ['idle > busy', 'busy > failed', 'failed > idle'],
      ranks: ['idle, busy', 'failed'],
    })
    expect(errors).toEqual([])
    const [arrives, leaves] = [wayOf(svg, 'busy-failed').at(-1)!, wayOf(svg, 'failed-idle')[0]!]
    expect(arrives[0] - leaves[0]).toBeCloseTo(18, 5)
  })

  test('share its middle when all of them arrive', () => {
    const { svg, errors } = compile({ version: 0, edges: ['a, b, c > hub'], ranks: ['a, b, c', 'hub'] })
    expect(errors).toEqual([])
    const ends = ['a', 'b', 'c'].map((id) => wayOf(svg, `${id}-hub`).at(-1)!)
    expect(new Set(ends.map(([x, y]) => `${x} ${y}`)).size).toBe(1)
  })

  test('are on their own halves when none of them runs straight', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['idle > busy', 'failed > idle'],
      ranks: ['idle', 'busy, failed'],
    })
    expect(errors).toEqual([])
    const middle = boxOf(svg, 'idle').y + boxOf(svg, 'idle').h / 2
    expect(wayOf(svg, 'idle-busy')[0]![1]).toBeCloseTo(middle - 9, 5)
    expect(wayOf(svg, 'failed-idle').at(-1)![1]).toBeCloseTo(middle + 9, 5)
  })

  test('leave the middle to the one that runs straight', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['idle > busy', 'failed > idle', 'other > failed'],
      ranks: ['idle, other', 'busy, failed'],
    })
    expect(errors).toEqual([])
    const middle = boxOf(svg, 'idle').y + boxOf(svg, 'idle').h / 2
    expect(wayOf(svg, 'idle-busy')[0]![1]).toBeCloseTo(middle, 5)
    expect(wayOf(svg, 'failed-idle').at(-1)![1]).toBeCloseTo(middle + 12, 5)
  })
})

describe('ranks written by hand', () => {
  const machine = {
    version: 0,
    nodes: { start: { shape: 'dot' } },
    edges: ['start > idle', 'idle > busy', 'busy > failed', 'failed > idle', 'busy > done'],
  }

  test('_ is a place that stays empty, so that a row runs straight', () => {
    const { svg, errors, warnings } = compile({ ...machine, ranks: ['idle, _', 'busy, failed', 'done, _'] })
    expect([errors, warnings]).toEqual([[], []])
    const [idle, busy, done] = ['idle', 'busy', 'done'].map((id) => boxOf(svg, id).y)
    expect(idle).toBe(busy!)
    expect(done).toBe(busy!)
    expect(svg).not.toContain('>_<')
  })

  test('a dot they leave out stands before the node it points at', () => {
    const { svg, warnings } = compile({ ...machine, ranks: ['idle, _', 'busy, failed', 'done, _'] })
    expect(warnings).toEqual([])
    const [cx, cy] = /id="d-startr" cx="([\d.]+)" cy="([\d.]+)"/
      .exec(svg ?? '')!
      .slice(1)
      .map(Number)
    const idle = boxOf(svg, 'idle')
    expect(cx).toBeLessThan(idle.x)
    expect(cy).toBeCloseTo(idle.y + idle.h / 2, 5)
  })

  test('a rank of empty places alone is left out, and animate: build knows nothing of them', () => {
    const { warnings } = compile({ ...machine, ranks: ['_', 'idle', 'busy, failed', 'done'] })
    expect(warnings).toEqual([])
    expect(compile({ ...machine, animate: 'build', ranks: ['idle, _', 'busy, failed', 'done, _'] }).errors).toEqual([])
  })
})

describe('the label of a slanted edge', () => {
  test('begins or ends at its point, on the side the line leaves free', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['hub > up: rises', 'hub > down: falls'],
      ranks: ['hub', 'up, down'],
    })
    expect(errors).toEqual([])
    expect(svg).toMatch(/style="text-anchor:end" dx="-4">rises</)
    expect(svg).toMatch(/style="text-anchor:start" dx="4">falls</)
  })

  test('stays in the middle above a level one', () => {
    const { svg } = compile({ version: 0, edges: ['a > b: level'] })
    expect(svg).toMatch(/<text class="el" x="[\d.]+" y="[\d.]+">level</)
  })
})

/** The keyframes of the animations of one element, in the order of its rule. */
function tracksOf(svg: string | undefined, el: string): string[] {
  const rule = new RegExp(`#${el}\\{animation:([^;]*)`).exec(svg ?? '')?.[1] ?? ''
  return [...rule.matchAll(/\b(k\d+) /g)].map(
    (found) => new RegExp(`@keyframes ${found[1]}\\{((?:[^{}]*\\{[^{}]*\\})*)\\}`).exec(svg ?? '')?.[1] ?? '',
  )
}

describe('a fill that runs from one colour into another', () => {
  const scene = (fill: unknown) => ({ version: 0, size: [200, 100], shapes: [{ rect: [20, 20, 80, 40], fill }] })

  test('is a gradient in the defs, with the colours of the palette', () => {
    const { svg, errors } = compile(scene({ down: ['blue', 'red/50', '#000'] }))
    expect(errors).toEqual([])
    expect(svg).toContain(
      '<linearGradient id="d-fill" x2="0" y2="1"><stop offset="0" style="stop-color:#58a6ff"/><stop offset="0.5" style="stop-color:#f8514980"/><stop offset="1" style="stop-color:#000"/></linearGradient>',
    )
    expect(svg).toContain('style="fill:url(#d-fill)"')
  })

  test('runs to the right or from the middle too', () => {
    expect(compile(scene({ right: ['blue', 'red'] })).svg).toContain('<linearGradient id="d-fill"><stop')
    expect(compile(scene({ radial: ['white', 'blue/0'] })).svg).toContain('<radialGradient id="d-fill"><stop')
  })

  test('is written once for all that have it, also for a node', () => {
    const fill = { down: ['#222', '#111'] }
    const { svg, errors } = compile({
      version: 0,
      nodes: { a: { label: 'A', fill } },
      edges: ['a > b'],
      shapes: [{ rect: [0, 0, 10, 10], fill, on: 'b', side: 'top' }],
    })
    expect(errors).toEqual([])
    expect(svg?.match(/<linearGradient/g)).toHaveLength(1)
    expect(svg?.match(/fill:url\(#d-fill\)/g)).toHaveLength(2)
  })

  test('a shape that hangs on a node keeps its id, whatever its fill is called', () => {
    const { svg } = compile({
      version: 0,
      nodes: { a: 'A' },
      shapes: [{ rect: [0, 0, 20, 20], id: 'fill', on: 'a', side: 'right', fill: { down: ['blue', 'red'] } }],
    })
    expect(svg).toContain('<rect id="d-fill" ')
    expect(svg).toContain('<linearGradient id="d-fill-2" ')
  })

  test('the outline of a node is one colour', () => {
    expect(compile({ version: 0, nodes: { a: { color: { down: ['blue', 'red'] } } } }).errors).toEqual([
      'nodes.a: color is one colour, for the outline; one that runs into another is a fill: {down: [blue, black]}',
    ])
  })

  test.each([
    [{ up: ['a', 'b'] }],
    [{ down: ['blue'] }],
    [{ down: 'blue' }],
    [['blue', 'red']],
    [{ down: ['a', 'b'], right: [] }],
    [{ down: ['blue', null] }],
    [{ down: [['blue', 'red'], 'green'] }],
    [{ down: ['blue', 'none'] }],
  ])('%j is told once, with the ways there are', (fill) => {
    const { errors } = compile(scene(fill))
    expect(errors).toHaveLength(1)
    expect(errors[0]).toStartWith(`color ${JSON.stringify(fill)}: a colour is a name or a CSS colour`)
  })
})

describe('background', () => {
  const scene = { version: 0, size: [200, 100], shapes: [{ text: 'x', at: [20, 40], fill: 'bg' }] }

  test('one colour is the card and what bg names', () => {
    const { svg, errors } = compile({ ...scene, background: '#dcf0fb' })
    expect(errors).toEqual([])
    expect(svg).toContain('rx="14" style="fill:#dcf0fb;stroke:')
    expect(svg).toContain('<text x="20" y="40" style="fill:#dcf0fb;')
  })

  test('colours that run into each other fill the card, and bg is the one in the middle', () => {
    const { svg, errors } = compile({ ...scene, background: { down: ['#0c2152', '#05070d'] } })
    expect(errors).toEqual([])
    expect(svg).toContain('rx="14" style="fill:url(#d-fill);stroke:')
    expect(svg).toContain('<text x="20" y="40" style="fill:#091430;')
    const three = compile({ ...scene, background: { right: ['red', 'teal', 'blue'] } }).svg
    expect(three).toContain('<text x="20" y="40" style="fill:#39c5cf;')
    const named = compile({ ...scene, background: { down: ['navy', 'black'] } }).svg
    expect(named).toContain('<text x="20" y="40" style="fill:color-mix(in srgb,navy,black);')
  })

  test("bg among the colours of the background is the theme's", () => {
    const { svg } = compile({ ...scene, background: { down: ['bg', 'blue', 'bg'] } })
    expect(svg).toContain(
      '<stop offset="0" style="stop-color:#0d1117"/><stop offset="0.5" style="stop-color:#58a6ff"/><stop offset="1" style="stop-color:#0d1117"/>',
    )
    expect(svg).toContain('<text x="20" y="40" style="fill:#58a6ff;')
  })

  test('the outline of an edge label has that colour', () => {
    const { svg } = compile({ version: 0, edges: ['a > b: go'], background: { down: ['#0c2152', '#05070d'] } })
    expect(svg).toContain('paint-order:stroke;stroke:#091430;')
  })

  test.each([[{ up: ['blue', 'red'] }], [['blue', 'red']], [{ down: ['blue/200', 'red'] }]])(
    '%j is an error, and nothing is drawn',
    (background) => {
      const { svg, errors } = compile({ ...scene, background })
      expect(errors).toHaveLength(1)
      expect(svg).toBeUndefined()
    },
  )

  test('is an error with theme: auto, where the page is the background', () => {
    const { errors } = compile({ ...scene, theme: 'auto', background: 'black' })
    expect(errors).toEqual([
      'background: with theme: auto the page is the background; write theme: dark or light to give the drawing its own',
    ])
  })
})

describe('blur and shadow', () => {
  test('are a filter that reaches as far past the shape as they do', () => {
    const { svg, errors } = compile({
      version: 0,
      size: [400, 200],
      shapes: [
        { circle: [100, 100, 40], blur: 10 },
        { rect: [200, 60, 100, 80], shadow: true, id: 'card' },
        { rect: [200, 60, 100, 80], shadow: 4, blur: 2 },
      ],
    })
    expect(errors).toEqual([])
    expect(svg).toContain(
      '<filter id="d-blur" filterUnits="userSpaceOnUse" x="30" y="30" width="140" height="140"><feGaussianBlur stdDeviation="10"/></filter>',
    )
    expect(svg).toContain(
      '<filter id="d-shadow" filterUnits="userSpaceOnUse" x="170" y="30" width="160" height="140"><feDropShadow dx="0" dy="6" stdDeviation="8" flood-opacity=".5"/></filter>',
    )
    expect(svg).toContain('<feGaussianBlur stdDeviation="2"/><feDropShadow dx="0" dy="3" stdDeviation="4"')
    expect(svg).toContain('#d-circle{filter:url(#d-blur)}#d-card{filter:url(#d-shadow)}#d-rect{filter:url(#d-blur-2)}')
  })

  test('a line can be blurred, though it has no height', () => {
    const { svg } = compile({ version: 0, size: [400, 200], shapes: [{ line: [50, 100, 350, 100], blur: 3 }] })
    expect(svg).toContain('<filter id="d-blur" filterUnits="userSpaceOnUse" x="40" y="90" width="320" height="20">')
  })

  test('a node has a shadow below its outline', () => {
    const { svg, errors } = compile({ version: 0, nodes: { a: { label: 'A', shadow: true } }, edges: ['a > b'] })
    expect(errors).toEqual([])
    expect(svg).toContain('#d-ar{filter:url(#d-shadow)}')
    expect(svg).toContain('<feDropShadow dx="0" dy="6" stdDeviation="8"')
  })

  test('on a group reach as far as what is in it at the moment: its parts may turn and move', () => {
    const { svg } = compile({
      version: 0,
      size: [400, 300],
      shapes: [{ group: [{ rect: [100, 140, 200, 20], rotate: 90 }], shadow: true }],
    })
    expect(svg).toContain('<filter id="d-shadow" x="-150%" y="-150%" width="400%" height="400%">')
  })

  test('reach past the stroke and the arrowheads of a line', () => {
    const { svg } = compile({
      version: 0,
      size: [400, 200],
      shapes: [{ line: [50, 100, 350, 100], width: 20, arrow: 'end', blur: 1 }],
    })
    expect(svg).toContain('filterUnits="userSpaceOnUse" x="-33" y="17" width="466" height="166">')
  })

  test.each([
    [{ blur: true }, 'shapes[0]: blur is how far the shape is blurred, in px, like blur: 40'],
    [{ blur: Infinity }, 'shapes[0]: blur is how far the shape is blurred, in px, like blur: 40'],
    [{ shadow: [4] }, 'shapes[0]: shadow is true, or how soft the shadow is in px, like shadow: 12'],
    [{ blur: 'soft' }, 'shapes[0]: blur is how far the shape is blurred, in px, like blur: 40'],
    [{ shadow: 'deep' }, 'shapes[0]: shadow is true, or how soft the shadow is in px, like shadow: 12'],
  ])('%j is an error', (look, message) => {
    const { errors } = compile({ version: 0, size: [200, 100], shapes: [{ circle: [50, 50, 10], ...look }] })
    expect(errors).toEqual([message])
  })
})

describe('what reaches past the card', () => {
  const scene = (shape: object, more: object = {}) => ({ version: 0, size: [400, 200], shapes: [shape], ...more })
  const clip = '<clipPath id="d-clip"><rect x=".5" y=".5" width="399" height="199" rx="14"/></clipPath>'

  test('is cut off at its round corners, and told', () => {
    const { svg, warnings } = compile(scene({ ellipse: [200, 220, 260, 60], fill: 'green' }))
    expect(svg).toContain(clip)
    expect(svg).toContain('<g clip-path="url(#d-clip)"><ellipse ')
    expect(warnings).toEqual(['shapes[0] reaches outside the drawing (400 x 200): x -60 to 460, y 160 to 280'])
  })

  test('is cut off without a word when it is blurred: a glow is meant to', () => {
    const { svg, warnings } = compile(scene({ circle: [40, 40, 60], blur: 30 }))
    expect(svg).toContain('<g clip-path="url(#d-clip)"><circle ')
    expect(warnings).toEqual([])
  })

  test('a blurred shape inside the card is cut off there as well: its blur reaches further than it', () => {
    expect(compile(scene({ circle: [60, 60, 40], blur: 30 })).svg).toContain('<g clip-path="url(#d-clip)"><circle ')
  })

  test('stays whole where the drawing has no card', () => {
    const { svg } = compile(scene({ circle: [40, 40, 60], blur: 30 }, { theme: 'auto' }))
    expect(svg).not.toContain('clip-path')
  })

  test('blur: 0 is no blur: the shape is told like any other', () => {
    expect(compile(scene({ circle: [450, 40, 20], blur: 0 })).warnings).toHaveLength(1)
  })

  test('what is inside the card is left as it is', () => {
    expect(compile(scene({ circle: [100, 100, 40] })).svg).not.toContain('clip')
  })
})

describe('wipe', () => {
  const scene = (steps: object[], more: object = {}) => ({
    version: 0,
    size: [400, 200],
    shapes: [
      { rect: [40, 40, 200, 20], id: 'bar' },
      { text: 'Done', at: [40, 120], id: 'word' },
    ],
    steps,
    ...more,
  })

  test('uncovers a shape from the left: nothing of it is seen before, all of it and what is around it after', () => {
    const { svg, errors } = compile(scene([{ at: 1, wipe: 'bar', dur: 1 }], { loop: 4 }))
    expect(errors).toEqual([])
    expect(tracksOf(svg, 'd-bar')[1]).toBe(
      '0%{clip-path:inset(-40px 100% -40px 0px)}25%{clip-path:inset(-40px 100% -40px 0px)}50%{clip-path:inset(-40px -2px -40px -2px)}50.01%{clip-path:inset(-40px -2px -40px -2px)}50.25%{clip-path:inset(-40px)}100%{clip-path:inset(-40px)}',
    )
  })

  test.each([
    ['right', 'inset(-40px 0px -40px 100%)'],
    ['top', 'inset(0px -40px 100% -40px)'],
    ['bottom', 'inset(100% -40px 0px -40px)'],
    ['center', 'inset(50%)'],
  ])('from: %s begins at %s', (from, cover) => {
    const { svg } = compile(scene([{ wipe: 'bar', from }]))
    expect(tracksOf(svg, 'd-bar')[1]).toStartWith(`0%{clip-path:${cover}}`)
  })

  test('goes one after the other with stagger, and the step lasts until the last one is there', () => {
    const { svg, seconds } = compile(scene([{ wipe: 'bar, word', stagger: 1, dur: 0.5 }], { loop: false }))
    expect(seconds).toBe(1.7)
    expect(tracksOf(svg, 'd-word')[0]).toContain('58.82%{clip-path:inset(-40px 100% -40px 0px)}')
  })

  test('in a loop it fades out with the rest and is covered again when the next round starts', () => {
    const { svg } = compile(scene([{ wipe: 'bar' }]))
    const [fade, clip] = tracksOf(svg, 'd-bar')
    expect(clip).toEndWith('100%{clip-path:inset(-40px)}')
    expect(fade).toEndWith('{opacity:1}100%{opacity:0}')
  })

  test('a side that is none is an error', () => {
    expect(compile(scene([{ wipe: 'bar', from: 'north' }])).errors).toEqual([
      'steps[0].from: "north" is none of left, right, top, bottom, center',
    ])
  })
})

describe('something shown inside a group that is shown', () => {
  const scene = (steps: object[] = [{ show: 'card' }, { show: 'word, alone' }]) => ({
    version: 0,
    size: [400, 200],
    shapes: [
      {
        id: 'card',
        group: [{ rect: [40, 40, 200, 100] }, { text: 'cached', at: [60, 80], id: 'word' }],
      },
      { text: 'alone', at: [300, 80], id: 'alone' },
    ],
    steps,
  })

  test('does not fade out a second time at the end of the round: the group takes it along', () => {
    const { svg, errors } = compile(scene())
    expect(errors).toEqual([])
    expect(tracksOf(svg, 'd-card')[0]).toEndWith('{opacity:1}100%{opacity:0}')
    expect(tracksOf(svg, 'd-alone')[0]).toEndWith('{opacity:1}100%{opacity:0}')
    expect(tracksOf(svg, 'd-word')[0]).toEndWith('100%{opacity:1}')
    expect(tracksOf(svg, 'd-word')[0]).toStartWith('0%{opacity:0}')
  })

  test('nor does one that moves in it', () => {
    const { svg } = compile(scene([{ show: 'card' }, { move: { word: [40, 0] } }]))
    expect(tracksOf(svg, 'd-word')).toHaveLength(1)
    expect(tracksOf(svg, 'd-word')[0]).toContain('translate')
  })

  test('fades by itself when the group is there all the time', () => {
    expect(tracksOf(compile(scene([{ show: 'word' }])).svg, 'd-word')[0]).toEndWith('{opacity:1}100%{opacity:0}')
  })
})

describe('the last caption of a round', () => {
  test('fades out together with all the rest', () => {
    const { svg, seconds } = compile({ ...diagram, steps: [{ show: 'a', say: 'One' }], loop: 4 })
    expect(seconds).toBe(4)
    expect(tracksOf(svg, 'd-say0')[0]).toBe(
      '0%{opacity:0}0.01%{opacity:0}6.25%{opacity:1}85%{opacity:1}100%{opacity:0}',
    )
  })

  test('one that the next follows at that moment makes room for it', () => {
    const steps = [
      { at: 0, show: 'a', say: 'First' },
      { at: 3.4, say: 'Second', hold: 0 },
    ]
    const { svg, warnings } = compile({ ...diagram, steps, loop: 4 })
    expect(warnings).toEqual([])
    expect(tracksOf(svg, 'd-say0')[0]).toEndWith('78.75%{opacity:1}85%{opacity:0}100%{opacity:0}')
  })

  test('one that ends before does so in its own time', () => {
    const { svg } = compile({ ...diagram, steps: [{ show: 'a', say: 'One' }, { say: '' }], loop: 4 })
    expect(tracksOf(svg, 'd-say0')[0]).toBe(
      '0%{opacity:0}0.01%{opacity:0}6.25%{opacity:1}18.75%{opacity:1}25%{opacity:0}100%{opacity:0}',
    )
  })
})

describe('anim with its moments in seconds', () => {
  const scene = (anim: object, more: object = {}) => ({
    version: 0,
    size: [200, 100],
    shapes: [{ rect: [20, 20, 40, 40], id: 'arm' }],
    motion: [{ anim: 'arm', prop: 'rotate', ...anim }],
    ...more,
  })

  test('holds the first value from the start and the last one to the end of the round', () => {
    const { svg, errors, seconds } = compile(scene({ at: [1, 2, 3], values: [0, 35, 0], dur: 8 }))
    expect(errors).toEqual([])
    expect(seconds).toBe(8)
    expect(tracksOf(svg, 'd-arm')[0]).toBe(
      '0%{rotate:0deg}12.5%{rotate:0deg}25%{rotate:35deg}37.5%{rotate:0deg}100%{rotate:0deg}',
    )
  })

  test('a round is as long as the loop of the steps, when that is written', () => {
    const { svg, errors } = compile(scene({ at: [0, 2], values: [0, 90] }, { loop: 4, steps: [{ show: 'arm' }] }))
    expect(errors).toEqual([])
    expect(svg).toContain('4s linear 0s infinite')
    expect(tracksOf(svg, 'd-arm')).toContain('0%{rotate:0deg}50%{rotate:90deg}100%{rotate:90deg}')
  })

  test('without either a round ends with the last moment', () => {
    const { svg, seconds } = compile(scene({ at: [0, 1, 3], values: [0, 90, 0] }))
    expect(seconds).toBe(3)
    expect(tracksOf(svg, 'd-arm')[0]).toBe('0%{rotate:0deg}33.33%{rotate:90deg}100%{rotate:0deg}')
  })

  test.each([
    [{ at: [0, 1], values: [0, 1, 2], dur: 4 }],
    [{ at: [2, 1], values: [0, 1], dur: 4 }],
    [{ at: [1, 9], values: [0, 1], dur: 4 }],
    [{ at: 'soon', values: [0, 1], dur: 4 }],
  ])('%j is an error that says what to write', (anim) => {
    expect(compile(scene(anim)).errors).toEqual([
      `motion[0]: at needs a moment in seconds for each of the ${(anim.values as number[]).length} values, rising, none after the round is over (dur: 4), like at: [1, 1.6, 4]`,
    ])
  })

  test('two values at one moment are a jump', () => {
    const { svg } = compile(scene({ at: [0, 2, 2, 4], values: [0, 0, 90, 90] }))
    expect(tracksOf(svg, 'd-arm')[0]).toBe('0%{rotate:0deg}50%{rotate:0deg}50.01%{rotate:90deg}100%{rotate:90deg}')
  })

  test('at and times together are an error', () => {
    expect(compile(scene({ at: [0, 1], times: [0, 1], values: [0, 1] })).errors).toEqual([
      'motion[0]: write the moments as at (seconds) or as times (parts of a round), not both',
    ])
  })
})

describe('fade: false', () => {
  const scene = (more: object = {}) => ({
    version: 0,
    size: [400, 200],
    shapes: [{ rect: [40, 40, 40, 40], id: 'box' }],
    steps: [
      { show: 'box', move: { box: [100, 0] }, set: { box: { fill: 'green' } }, say: 'Go' },
      { move: { box: [0, 0] } },
    ],
    ...more,
  })

  test('a round ends where the steps do, and nothing fades out or goes back before', () => {
    const { svg, errors, seconds } = compile(scene({ fade: false }))
    expect(errors).toEqual([])
    expect(seconds).toBe(2)
    const tracks = tracksOf(svg, 'd-box')
    expect(tracks.find((track) => track.includes('opacity'))).toEndWith('100%{opacity:1}')
    expect(tracks.find((track) => track.includes('fill'))).toEndWith('100%{fill:#3fb950}')
    expect(tracksOf(svg, 'd-say0')[0]).toEndWith('100%{opacity:1}')
  })

  test('with the fade-out, the same round holds its end and fades', () => {
    const { svg, seconds } = compile(scene())
    expect(seconds).toBe(4.1)
    expect(tracksOf(svg, 'd-box').find((track) => track.includes('opacity'))).toEndWith('{opacity:1}100%{opacity:0}')
  })

  test('end and loop count as written', () => {
    expect(compile(scene({ fade: false, end: 1 })).seconds).toBe(3)
    expect(compile(scene({ fade: false, loop: 8 })).seconds).toBe(8)
  })

  test('a caption that is ended goes, also at the very end of a round', () => {
    const steps = [
      { show: 'box', say: 'First' },
      { hide: 'box', say: 'Second' },
      { hold: 0, say: '' },
    ]
    const { svg } = compile(scene({ fade: false, loop: 2, steps }))
    expect(tracksOf(svg, 'd-say1')[0]).toEndWith('87.5%{opacity:1}100%{opacity:0}')
  })

  test('anything else is an error', () => {
    expect(compile(scene({ fade: 0.2 })).errors).toEqual([
      'fade: write fade: false for rounds that follow each other without fading out',
    ])
  })
})

describe('along', () => {
  const scene = (steps: object[], more: object = {}) => ({
    version: 0,
    size: [400, 300],
    shapes: [
      { line: [100, 50, 300, 50], id: 'wire' },
      { path: 'M100 100C200 100 200 200 300 200', id: 'bend' },
      { rect: [20, 20, 20, 20], id: 'job' },
    ],
    steps,
    loop: false,
    ...more,
  })
  const moves = (svg: string | undefined) => tracksOf(svg, 'd-job').find((track) => track.includes('translate')) ?? ''

  test('puts the middle of a shape on the start of a line and takes it to its end', () => {
    const { svg, errors, seconds } = compile(scene([{ along: { job: 'wire' }, dur: 2 }]))
    expect(errors).toEqual([])
    expect(seconds).toBe(2)
    expect(moves(svg)).toBe(
      '0%{translate:0px 0px}0.01%{translate:0px 0px}0.02%{translate:70px 20px}0.03%{translate:70px 20px}100%{translate:270px 20px}',
    )
  })

  test('goes the other way with reverse', () => {
    const { svg } = compile(scene([{ along: { job: 'wire' }, reverse: true, dur: 2 }]))
    expect(moves(svg)).toStartWith('0%{translate:0px 0px}0.01%{translate:0px 0px}0.02%{translate:270px 20px}')
    expect(moves(svg)).toEndWith('100%{translate:70px 20px}')
  })

  test('follows a bend in short steps, slow at both ends', () => {
    const { svg } = compile(scene([{ along: { job: 'bend' }, dur: 2 }]))
    const all = [...moves(svg).matchAll(/\{translate:(-?[\d.]+)px (-?[\d.]+)px/g)].map((found) => [
      Number(found[1]),
      Number(found[2]),
    ])
    const places = all.slice(all.findIndex(([x]) => x !== 0))
    expect(places.at(0)).toEqual([70, 70])
    expect(places.at(-1)).toEqual([270, 170])
    expect(new Set(places.map(String)).size).toBeGreaterThan(12)
    // the first step is shorter than one in the middle
    const far = (i: number) => Math.hypot(places[i + 2]![0]! - places[i]![0]!, places[i + 2]![1]! - places[i]![1]!)
    expect(far(0)).toBeLessThan(far(Math.floor(places.length / 2)) / 2)
    expect(moves(svg)).toContain('animation-timing-function:linear')
  })

  test('at one speed with ease: linear', () => {
    const { svg } = compile(scene([{ along: { job: 'bend' }, dur: 2, ease: 'linear' }]))
    const xs = [...moves(svg).matchAll(/\{translate:(-?[\d.]+)px (-?[\d.]+)px/g)].map((found) => Number(found[1]))
    const steps = [...new Set(xs)].slice(1)
    expect(Math.abs(steps[1]! - steps[0]! - (steps[9]! - steps[8]!))).toBeLessThan(6)
  })

  test('goes along the edges of a diagram, one after the other, whichever way they are written', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['a > b', 'c > b'],
      ranks: ['a', 'b', 'c'],
      shapes: [{ circle: [0, 0, 6], on: 'a', id: 'tok' }],
      steps: [{ along: { tok: 'a > b > c' }, dur: 2 }],
      loop: false,
    })
    expect(errors).toEqual([])
    const track = tracksOf(svg, 'd-tok').find((one) => one.includes('translate')) ?? ''
    const xs = [...track.matchAll(/\{translate:(-?[\d.]+)px/g)].map((found) => Number(found[1]))
    expect(xs.at(-1)).toBeGreaterThan(250)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
  })

  test('stays where it came to, and the next move counts from where it is drawn', () => {
    const { svg } = compile(scene([{ along: { job: 'wire' } }, { move: { job: [0, 0] } }]))
    expect(moves(svg)).toContain('{translate:270px 20px}80%{translate:0px 0px}')
  })

  test('on something turned, the way is still the one in the drawing', () => {
    const turned = scene([{ along: { job: 'wire' }, dur: 2 }])
    turned.shapes[2] = { rect: [20, 20, 20, 20], id: 'job', rotate: 90 } as never
    expect(moves(compile(turned).svg)).toEndWith('0.03%{translate:20px -70px}100%{translate:20px -270px}')
    const pushed = scene([{ move: { job: [100, 0] } }])
    pushed.shapes[2] = { rect: [20, 20, 20, 20], id: 'job', rotate: 90 } as never
    expect(moves(compile(pushed).svg)).toEndWith('{translate:0px -100px}')
  })

  test('something inside a group that stands somewhere else goes from where it stands', () => {
    const { svg, errors } = compile({
      version: 0,
      size: [400, 300],
      shapes: [
        { line: [100, 50, 300, 50], id: 'wire' },
        { group: [{ circle: [0, 0, 10], id: 'dot' }], at: [200, 100] },
      ],
      steps: [{ along: { dot: 'wire' }, glow: 'dot', dur: 2 }],
      loop: false,
    })
    expect(errors).toEqual([])
    const track = tracksOf(svg, 'd-dot').find((one) => one.includes('translate')) ?? ''
    expect(track).toEndWith('0.03%{translate:-100px -50px}100%{translate:100px -50px}')
    expect(svg).toContain('<ellipse id="d-halo0" cx="200" cy="100" ')
  })

  test('a way that turns back on itself is gone all the way', () => {
    const back = scene([{ along: { job: 'there' }, dur: 2, ease: 'linear' }])
    back.shapes.push({ path: 'M50 50L350 50L150 50', id: 'there' } as never)
    const xs = [...moves(compile(back).svg).matchAll(/\{translate:(-?[\d.]+)px/g)].map((found) => Number(found[1]))
    expect(Math.max(...xs)).toBeGreaterThan(300)
    expect(xs.at(-1)).toBe(120)
  })

  test('a closed path is gone around, back to where it begins', () => {
    const round = scene([{ along: { job: 'tri' }, dur: 2 }])
    round.shapes.push({ path: 'M100 100L200 100L200 180Z', id: 'tri' } as never)
    expect(moves(compile(round).svg)).toEndWith('100%{translate:70px 70px}')
  })

  test('a list of edges is gone along as it is written too', () => {
    const { svg, errors } = compile({
      version: 0,
      edges: ['a > b', 'c > b'],
      ranks: ['a', 'b', 'c'],
      shapes: [{ circle: [0, 0, 6], on: 'a', id: 'tok' }],
      steps: [{ along: { tok: ['a > b', 'b > c'] }, dur: 2 }],
      loop: false,
    })
    expect(errors).toEqual([])
    const track = tracksOf(svg, 'd-tok').find((one) => one.includes('translate')) ?? ''
    const xs = [...track.matchAll(/\{translate:(-?[\d.]+)px/g)].map((found) => Number(found[1]))
    expect(xs.at(-1)).toBeGreaterThan(250)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
  })

  test('a step lasts as long as its way takes', () => {
    expect(compile(scene([{ along: { job: 'wire' }, dur: 3 }, { hide: 'job' }])).seconds).toBe(4)
  })

  test.each([
    [{ job: 'job' }, 'steps[0].along: a shape goes along edges ("a > b") or along a path or line with an id'],
    [{ job: 'nothing' }, 'steps[0].along: nothing is called "nothing" Ids: wire, bend, job'],
    [{ job: '' }, 'steps[0].along: there is no way to go along; write the id of a line or path, or edges like "a > b"'],
    [
      'wire',
      'steps[0].along: write it as along: {id: line}, with the id of a line or path, or with edges like "a > b"',
    ],
  ])('%j is an error', (along, message) => {
    expect(compile(scene([{ along }])).errors).toEqual([message])
  })
})

describe('glow in a step', () => {
  const scene = (step: object) => ({
    version: 0,
    size: [400, 200],
    shapes: [
      { circle: [100, 100, 10], id: 'tip' },
      { svg: '<path d="M0 0h9"/>', id: 'raw' },
    ],
    steps: [{ hold: 1 }, step],
    loop: 4,
  })

  test('is a halo behind it that comes and goes with the step', () => {
    const { svg, errors } = compile(scene({ glow: 'tip', color: 'orange', hold: 1.5 }))
    expect(errors).toEqual([])
    expect(svg).toContain('<ellipse id="d-halo0" cx="100" cy="100" rx="44" ry="44" fill="url(#d-glow0)"/>')
    expect(svg).toContain('<radialGradient id="d-glow0"><stop offset="0" stop-color="#f0883e"')
    expect(tracksOf(svg, 'd-halo0')[0]).toBe(
      '0%{opacity:0}25%{opacity:0}32.5%{opacity:1}55%{opacity:1}62.5%{opacity:0}100%{opacity:0}',
    )
  })

  test('comes and goes in full, however short its step is', () => {
    const { svg, seconds } = compile({ ...scene({ glow: 'tip', hold: 0.2 }), loop: undefined, fade: false })
    expect(seconds).toBe(1.6)
    expect(tracksOf(svg, 'd-halo0')[0]).toBe(
      '0%{opacity:0}62.5%{opacity:0}81.25%{opacity:1}81.26%{opacity:1}100%{opacity:0}',
    )
  })

  test('needs something whose size is known', () => {
    expect(compile(scene({ glow: 'raw' })).errors).toEqual([
      'steps[1].glow: glow needs a node or a shape whose size is known, like a rect, circle or ellipse',
    ])
  })
})

describe('caption', () => {
  const scene = (caption: unknown) => ({ ...diagram, steps: [{ show: 'a', say: 'One' }], caption })

  test('says how the captions look', () => {
    const { svg, errors } = compile(scene({ size: 18, color: 'text', weight: 600 }))
    expect(errors).toEqual([])
    expect(svg).toContain('.cap{font-size:18px;fill:#e6edf3;text-anchor:middle;font-weight:600}')
  })

  test('a colour that runs into another is in the defs', () => {
    const { svg } = compile(scene({ color: { right: ['blue', 'pink'] } }))
    expect(svg).toContain('.cap{font-size:14px;fill:url(#d-fill);')
    expect(svg).toContain('<defs><linearGradient id="d-fill">')
  })

  test('without it they are small and muted', () => {
    expect(compile(scene(undefined)).svg).toContain('.cap{font-size:14px;fill:#8b949e;text-anchor:middle}')
  })

  test.each([
    ['big', 'caption: write how the captions look, like caption: {size: 18, color: text}'],
    [{ size: 0 }, 'caption.size: the height of the letters in px, like size: 18'],
    [{ colour: 'red' }, 'caption: there is no "colour"; did you mean "color"? Known: size, color, weight'],
  ])('%j is an error', (caption, message) => {
    expect(compile(scene(caption)).errors).toEqual([message])
  })
})

describe('a step with a tween that takes longer than a second', () => {
  test('lasts as long as the tween', () => {
    const shapes = [{ rect: [20, 20, 20, 20], id: 'box' }]
    const steps = [{ move: { box: [100, 0] }, dur: 2.5 }, { hide: 'box' }]
    expect(compile({ version: 0, size: [200, 100], shapes, steps, loop: false }).seconds).toBe(3.5)
  })
})

describe('CSS and attribute injection safety', () => {
  test.each([
    ['card background onload', { version: 0, size: [100, 100], shapes: [], background: 'red" onload="alert(1)" x="' }],
    [
      'card background script',
      { version: 0, size: [100, 100], shapes: [], background: 'red"/><script>alert(1)</script><rect x="()' },
    ],
    [
      'caption color style breakout',
      {
        version: 0,
        size: [100, 100],
        shapes: [],
        steps: [{ say: 'hi' }],
        caption: { color: 'red}</style><script>alert(1)</script><style>a{b:()' },
      },
    ],
    [
      'accent style breakout under auto theme',
      {
        version: 0,
        theme: 'auto',
        size: [100, 100],
        shapes: [],
        accent: 'red}</style><script>alert(1)</script><style>a{b:()',
      },
    ],
    [
      'anim values style breakout',
      {
        version: 0,
        size: [100, 100],
        shapes: [{ id: 'a', rect: [0, 0, 10, 10] }],
        motion: [
          { anim: 'a', prop: 'opacity', values: [0, '1}}</style><script>alert(1)</script><style>@keyframes x{0%{a:1'] },
        ],
      },
    ],
    [
      'anim prop style breakout',
      {
        version: 0,
        size: [100, 100],
        shapes: [{ id: 'a', rect: [0, 0, 10, 10] }],
        motion: [{ anim: 'a', prop: 'opacity:1}</style><script>alert(1)</script>', values: [0, 1] }],
      },
    ],
    [
      'step ease style breakout',
      {
        version: 0,
        size: [100, 100],
        shapes: [{ id: 'a', rect: [0, 0, 10, 10] }],
        steps: [{ move: { a: [10, 0] }, ease: 'linear}</style><script>alert(1)</script><style>a{' }],
      },
    ],
    [
      'group opacity attribute breakout',
      {
        version: 0,
        size: [100, 100],
        shapes: [{ group: [{ rect: [0, 0, 10, 10] }], opacity: '1"/><script>alert(1)</script><g style="' }],
      },
    ],
  ])('rejects %s', (_what, input) => {
    const { svg, errors } = compile(input)
    expect(errors.length).toBeGreaterThan(0)
    expect(svg).toBeUndefined()
  })
})

describe('validation, limits, and correctness fixes', () => {
  test('pointsAlong closes Z subpaths, resets here to begin, and caps huge paths', () => {
    const pts = pointsAlong('M0 0 L10 0 L10 10 Z L20 20', 5)
    // After Z, subpath returns to [0, 0] before moving toward [20, 20]
    expect(pts).toContainEqual([0, 0])
    const afterClose = pts.slice(pts.findLastIndex(([x, y]) => x === 0 && y === 0) + 1)
    expect(afterClose.length).toBeGreaterThan(0)
    expect(afterClose[0]![0]).toBeLessThan(10)
    expect(pointsAlong('M0 0 L1000000000 0', 4).length).toBeLessThanOrEqual(10_001)
  })

  test('a long path has points up to its end, evenly apart', () => {
    for (const long of [8000, 1e7]) {
      const points = pointsAlong(`M0 0 H${long} V${long} H0 V0 H${long} V50 Z`, 4)
      expect(points.at(-1)).toEqual([0, 0])
      expect(points.length).toBeLessThan(10_010)
      const gaps = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]))
      expect(Math.max(...gaps)).toBeLessThan((long * 6.01) / 9_990)
    }
  })

  test('a shape goes along many long lines without taking long', () => {
    const shapes = [
      { id: 'dot', circle: [0, 0, 5] },
      { id: 'way', path: 'M0 0 H8000' },
    ]
    const began = performance.now()
    const { errors, svg } = compile({
      version: 0,
      size: [100, 100],
      shapes,
      steps: [{ along: { dot: Array.from({ length: 100 }, () => 'way') } }],
    })
    expect(errors).toEqual([])
    expect(svg).toContain('translate:8000px 0px')
    expect(performance.now() - began).toBeLessThan(2000)
  })

  test('a label beside a very large frame costs no more than beside a small one', () => {
    const shapes = [{ on: 'a', rect: [0, 0, 1_000_000_000, 10] }]
    const began = performance.now()
    const { errors } = compile({ version: 0, edges: ['a > b: to'], groups: { g: 'a' }, shapes, ranks: ['a', 'b'] })
    expect(errors).toEqual([])
    expect(performance.now() - began).toBeLessThan(1000)
  })

  test('strings in CSS values are kept, and what the CSS holds is XML', () => {
    const shape = { id: 'a', path: 'M0 0L10 10' }
    const drawn = (values: string[], prop = 'd') =>
      compile({ version: 0, size: [100, 100], shapes: [shape], motion: [{ anim: 'a', prop, values }] })
    expect(drawn(['path("M0 0L10 10")', 'path("M0 0L10 20")']).svg).toContain('100%{d:path("M0 0L10 20")}')
    expect(drawn(['url(#a&b)', 'url("x?a;b<c")'], 'fill').svg).toContain(
      '0%{fill:url(#a&amp;b)}100%{fill:url("x?a;b&lt;c")}',
    )
    const fill = compile({ version: 0, size: [100, 100], shapes: [{ rect: [0, 0, 10, 10], fill: 'url("#a")' }] })
    expect(fill.svg).toContain('fill:url(&quot;#a&quot;)')
    for (const value of ['path("M0 0', "it's", '"a"}b{', 'red;fill:blue'])
      expect(drawn(['none', value]).errors).toHaveLength(1)
  })

  test('an empty ease or dur is none', () => {
    const shapes = [{ id: 'a', rect: [0, 0, 10, 10] }]
    const made = (more: object) =>
      compile({
        version: 0,
        size: [100, 100],
        shapes: [...shapes, { id: 'l', line: [0, 0, 9, 9] }],
        motion: [{ pulse: 'a', ...more }],
        steps: [{ draw: 'l', ...more }],
      }).svg
    expect(made({ ease: null, dur: null })).toBe(made({})!)
  })

  test.each([Infinity, 0, -1, 'soon'])('without steps too, loop: %p is an error', (loop) => {
    const { errors, svg } = compile({
      version: 0,
      size: [100, 100],
      shapes: [{ id: 'a', rect: [0, 0, 10, 10] }],
      motion: [{ anim: 'a', prop: 'opacity', values: [0, 1], at: [0, 1] }],
      loop,
    })
    expect(errors).toEqual([
      `loop: "${loop}" is no time; write the seconds of a whole round, like loop: 8, or loop: false to play once`,
    ])
    expect(svg).toBeUndefined()
  })

  test('motion flow dots is validated as an integer from 1 to 100', () => {
    for (const dots of [0, -2, 1.5, 101, 50_000]) {
      const { errors, svg } = compile({ ...diagram, motion: [{ flow: 'a > b', dots }] })
      expect(errors.length).toBeGreaterThan(0)
      expect(svg).toBeUndefined()
    }
  })

  test('wildcard target matching does not backtrack exponentially', () => {
    const began = performance.now()
    const { errors } = compile({
      version: 0,
      size: [100, 100],
      shapes: [{ id: 'a'.repeat(40), rect: [0, 0, 10, 10] }],
      motion: [{ pulse: '*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*a*b' }],
    })
    expect(errors.length).toBeGreaterThan(0)
    expect(performance.now() - began).toBeLessThan(50)
  })

  test('SMIL keyTimes for step flows are always monotonic within [0, 1]', () => {
    for (const input of [
      { ...diagram, steps: [{ draw: 'a > b', flow: 'a > b', hold: 0.5 }] },
      { ...diagram, loop: 1, steps: [{ hold: 2 }, { flow: 'a > b', hold: 2 }] },
    ]) {
      const { svg, errors } = compile(input)
      expect(errors).toEqual([])
      const match = /keyTimes="([^"]+)"/.exec(svg ?? '')
      expect(match).not.toBeNull()
      const times = match![1]!.split(';').map(Number)
      expect(times[0]).toBe(0)
      expect(times.at(-1)).toBe(1)
      for (let i = 1; i < times.length; i++) {
        expect(times[i]!).toBeGreaterThanOrEqual(times[i - 1]!)
        expect(times[i]!).toBeLessThanOrEqual(1)
      }
    }
  })

  test('a dot runs over all its links within its step, however short', () => {
    const names = Array.from({ length: 13 }, (_, i) => `n${i}`)
    const chain = names.join(' > ')
    const runs = (hold: number) => {
      const { svg, warnings } = compile({
        version: 0,
        edges: [chain],
        loop: 1,
        fade: false,
        steps: [{ flow: chain, hold }],
      })
      const times = [...svg!.matchAll(/keyTimes="0;([\d.]+);([\d.]+);1"/g)].map((m) => [Number(m[1]), Number(m[2])])
      return { times, warnings }
    }
    const { times, warnings } = runs(1)
    expect(warnings).toEqual([])
    expect(times).toHaveLength(12)
    times.forEach(([from, until], i) => {
      expect(until!).toBeGreaterThan(from!)
      expect(until!).toBeLessThanOrEqual(0.9)
      if (i) expect(from!).toBe(times[i - 1]![1]!)
    })
    expect(runs(0.2).warnings).toEqual([
      'steps[0].flow: the step leaves the dot 0.1 s, too little to be seen on its way; write hold: 6',
    ])
  })

  test('a step that is over when its line is drawn says that its dot has no time', () => {
    const { svg, warnings } = compile({ ...diagram, steps: [{ draw: 'a > b', flow: 'a > b', hold: 0.5 }] })
    expect(svg).toBeDefined()
    expect(warnings).toEqual([
      'steps[0].flow: the step leaves the dot 0 s, too little to be seen on its way; write hold: 1.5',
    ])
  })

  test('rejects non-numeric origin, translate, size/rect coercions, and negative step timings', () => {
    expect(
      compile({ version: 0, size: [100, 100], shapes: [{ id: 'a', rect: [0, 0, 10, 10], origin: ['left', 'top'] }] })
        .errors.length,
    ).toBeGreaterThan(0)
    expect(
      compile({
        version: 0,
        size: [100, 100],
        shapes: [{ id: 'a', rect: [0, 0, 10, 10] }],
        steps: [{ move: { a: ['bad', 10] } }],
      }).errors.length,
    ).toBeGreaterThan(0)
    expect(compile({ version: 0, size: [true, true], shapes: [] }).errors.length).toBeGreaterThan(0)
    expect(
      compile({ version: 0, size: [100, 100], shapes: [{ rect: ['', null, false, true] }] }).errors.length,
    ).toBeGreaterThan(0)
    for (const step of [
      { show: 'a', hold: -1 },
      { move: { a: [10, 0] }, dur: -1 },
      { show: 'a', stagger: -0.5 },
    ]) {
      expect(
        compile({ version: 0, size: [100, 100], shapes: [{ id: 'a', rect: [0, 0, 10, 10] }], steps: [step] }).errors
          .length,
      ).toBeGreaterThan(0)
    }
  })

  test('rejects duplicate nodes in ranks', () => {
    const { errors, svg } = compile({ version: 0, nodes: { a: 'A', b: 'B', c: 'C' }, ranks: ['a', 'b, a', 'c'] })
    expect(errors).toEqual(['ranks[1]: "a" is in ranks[0] already; each node stands in one rank'])
    expect(svg).toBeUndefined()
  })

  test('rejects boolean and numeric background values', () => {
    for (const background of [true, false, 123]) {
      const { errors, svg } = compile({ version: 0, size: [100, 100], shapes: [], background })
      expect(errors.length).toBeGreaterThan(0)
      expect(svg).toBeUndefined()
    }
  })
})
