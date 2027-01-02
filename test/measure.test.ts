import { expect, test } from 'bun:test'
import { measure, wrap } from '../src/measure.js'

test('a text is as wide as its letters, wider in bold, and grows with the size', () => {
  expect(measure('', 14)).toBe(0)
  expect(measure('ill', 14)).toBeLessThan(measure('mmm', 14))
  expect(measure('Label', 14, { bold: true })).toBeGreaterThan(measure('Label', 14))
  expect(measure('Label', 28)).toBeCloseTo(2 * measure('Label', 14))
})

test('in a mono font every letter is as wide as the next', () => {
  expect(measure('iii', 10, { font: 'mono' })).toBe(measure('mmm', 10, { font: 'mono' }))
})

test('a text is broken into lines that fit and are evenly filled', () => {
  const lines = wrap('one two three four five six seven eight', 110, 14)
  expect(lines.join(' ')).toBe('one two three four five six seven eight')
  expect(lines.length).toBeGreaterThan(1)
  for (const line of lines) expect(measure(line, 14)).toBeLessThanOrEqual(110)
  expect(wrap('', 100, 14)).toEqual([])
  expect(wrap('unbreakable', 10, 14)).toEqual(['unbreakable'])
})

test('a text that fits one line is not walked down from a huge width', () => {
  expect(wrap('hello', Infinity, 14)).toEqual(['hello'])
  expect(wrap('hello there', 1e17, 14)).toEqual(['hello there'])
  expect(wrap('', 1e9, 14)).toEqual([])
})

test('a text as wide as the line it has to fit stays on it', () => {
  for (const font of ['sans', 'mono'] as const)
    for (const text of ['one two', 'a longer label with some words in it'])
      expect(wrap(text, measure(text, 14, { font }), 14, { font })).toEqual([text])
})

test('lines are narrowed in steps of 8 px as long as there are no more of them', () => {
  // at 114 px they stay as they are: 106 would make a line more
  const text = 'the quick brown fox jumps over the lazy dog and runs'
  expect(wrap(text, 114, 14)).toEqual(['the quick brown', 'fox jumps over', 'the lazy dog and', 'runs'])
  expect(wrap(text, 300, 14)).toEqual(['the quick brown fox jumps', 'over the lazy dog and runs'])
})

test('a multi-line wrap finishes promptly even for huge widths and many words', () => {
  expect(wrap('a b', 1e17, 1e17)).toEqual(['a', 'b'])
  const began = performance.now()
  const lines = wrap('a '.repeat(1000), 10_000, 14)
  expect(lines.length).toBeGreaterThan(1)
  expect(performance.now() - began).toBeLessThan(200)
})
