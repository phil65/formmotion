import { describe, expect, test } from 'bun:test'
import { compile } from '../src/drawing/compile.js'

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
