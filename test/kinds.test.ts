import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KINDS } from '../src/kinds.js'
import { measure } from '../src/measure.js'
import { drawingOf, KindError } from '../src/source.js'

const FOLDER = join(import.meta.dir, '..', 'kinds')
const names = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.kind.ts'))
  .map((file) => file.replace('.kind.ts', ''))

const wrong = async (text: string, kind?: (name: string) => string | undefined): Promise<Error> => {
  try {
    await drawingOf({ name: 'a.draw.yaml', text }, kind ? { kind } : {})
  } catch (error) {
    return error as Error
  }
  throw new Error('it ran')
}

describe('the kinds of the package', () => {
  test('are those in kinds/, as they stand there (else: bun run kinds)', () => {
    expect(Object.keys(KINDS).sort()).toEqual(names.sort())
    for (const name of names) expect(KINDS[name] === readFileSync(join(FOLDER, `${name}.kind.ts`), 'utf8')).toBe(true)
  })

  test.each(names)('%s has a guide for writers', (name) => {
    expect(readFileSync(join(FOLDER, `${name}.md`), 'utf8').length).toBeGreaterThan(200)
  })
})

describe('a file that names a kind', () => {
  test('is told which kinds there are when it names none of them', async () => {
    const { message } = await wrong('kind: sequenz\nmessages: []')
    expect(message).toContain('there is no kind "sequenz"; the kinds are: sequence')
  })

  test.each(['../../elsewhere/secret', 'a/b', '.hidden', '__proto__', ''])(
    'cannot name a path as its kind: "%s"',
    async (name) => {
      let asked = false
      const error = await wrong(`kind: ${JSON.stringify(name)}`, () => ((asked = true), undefined))
      expect(error.message).toContain('is no name of a kind')
      expect(asked).toBe(false)
    },
  )

  test.each(['toString', 'constructor'])('finds no kind in what every object has: %s', async (name) => {
    expect((await wrong(`kind: ${name}`)).message).toContain(`there is no kind "${name}"`)
  })

  test('gets what the kind says, with the kind and the line in its program', async () => {
    const error = await wrong('kind: sequence\nmessages: 3')
    expect(error).toBeInstanceOf(KindError)
    expect(error.message).toContain('messages: write a list')
    expect(error).toMatchObject({ kind: 'sequence', line: expect.any(Number) })
  })

  test('takes a kind of its own before one of the package', async () => {
    const own =
      'export default ({ wide }) => ({ version: 0, size: [wide, measure("ab", 10) > 0 ? 50 : 0], shapes: [] })'
    const data = await drawingOf({ name: 'a.draw.yaml', text: 'kind: sequence\nwide: 80' }, { kind: () => own })
    expect(data).toEqual({ version: 0, size: [80, 50], shapes: [] })
  })
})

describe('measure and wrap, called by a program', () => {
  const says = async (call: string) => {
    try {
      await drawingOf({ name: 'a.draw.ts', text: `export default function drawing() {\n  return ${call}\n}` })
    } catch (error) {
      return [(error as Error).message, (error as { line?: number }).line]
    }
    throw new Error('it ran')
  }

  test.each([
    ['wrap("a b", 100)', 'wrap(text, max, size, {bold, font}): size is a number of px above 0, got nothing'],
    ['wrap("a b", NaN, 14)', 'max is a number of px above 0'],
    ['measure({}, 14)', 'measure(text, size, {bold, font}): the text is a string'],
    ['measure("a", 14, true)', "the options are written {bold: true} or {font: 'mono'}"],
    ['measure("a", 14, { font: "serif" })', "font is 'sans' or 'mono'"],
  ])('%s is told what to write, with the line', async (call, message) => {
    const [said, line] = await says(call)
    expect(said).toContain(message)
    expect(line).toBe(2)
  })

  test('take null for no options', async () => {
    const text = 'export default () => ({ wide: measure("ab", 10, null), lines: wrap("a b", 100, 10, null) })'
    expect(await drawingOf({ name: 'a.draw.ts', text })).toEqual({ wide: measure('ab', 10), lines: ['a b'] })
  })
})
