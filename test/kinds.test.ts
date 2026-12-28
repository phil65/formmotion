import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { KINDS } from '../src/kinds.js'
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
