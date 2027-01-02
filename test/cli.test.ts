import { describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { main } from '../src/cli.js'

const FIXTURES = join(import.meta.dir, '..', 'fixtures')

async function call(...args: string[]) {
  const [out, err]: [string[], string[]] = [[], []]
  const code = await main(args, { out: (line) => out.push(line), err: (line) => err.push(line) })
  return { code, out: out.join('\n'), err: err.join('\n') }
}

function folder(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'formmotion-'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

describe('formmotion on the command line', () => {
  test('writes the SVG beside the file, or where -o says', async () => {
    const dir = folder({ 'a.draw.yaml': readFileSync(join(FIXTURES, 'sequence/small.draw.yaml'), 'utf8') })
    const beside = await call(join(dir, 'a.draw.yaml'))
    expect(beside).toMatchObject({ code: 0, err: '' })
    expect(beside.out).toMatch(/^ok .*a\.svg: \d+ x \d+/)
    const named = await call(join(dir, 'a.draw.yaml'), '-o', join(dir, 'b.svg'))
    expect(named.code).toBe(0)
    expect(readFileSync(join(dir, 'b.svg'), 'utf8')).toBe(readFileSync(join(dir, 'a.svg'), 'utf8'))
    expect(readFileSync(join(dir, 'b.svg'), 'utf8')).toBe(readFileSync(join(FIXTURES, 'sequence/small.svg'), 'utf8'))
  })

  test('with --check says what it would do and writes nothing', async () => {
    const dir = folder({ 'a.draw.yaml': 'version: 0\nedges: [one > two]' })
    const { code, out } = await call(join(dir, 'a.draw.yaml'), '--check')
    expect(code).toBe(0)
    expect(out).toStartWith('ok (not written): ')
    expect(() => readFileSync(join(dir, 'a.svg'))).toThrow()
  })

  test('says what is wrong with a drawing and ends with 1', async () => {
    const dir = folder({ 'a.draw.yaml': 'version: 0\nnodez: [one]' })
    const { code, err } = await call(join(dir, 'a.draw.yaml'))
    expect(code).toBe(1)
    expect(err).toContain('error: top level: there is no "nodez"; did you mean "nodes"?')
  })

  test('names the line of a program that fails', async () => {
    const dir = folder({ 'a.draw.ts': 'export default function drawing() {\n  return nothing.here\n}' })
    const { code, err } = await call(join(dir, 'a.draw.ts'))
    expect(code).toBe(1)
    expect(err).toMatch(/^error: .*a\.draw\.ts:2: .*nothing/)
  })

  test('hands --input to a program', async () => {
    const program = 'export default ({ wide = 100 }) => ({ version: 0, size: [wide, 60], shapes: [] })'
    const dir = folder({ 'a.draw.ts': program })
    expect((await call(join(dir, 'a.draw.ts'), '--check', '--input', '{"wide": 333}')).out).toContain('333 x 60')
    const bad = await call(join(dir, 'a.draw.ts'), '--input', '{wide}')
    expect(bad.code).toBe(1)
    expect(bad.err).toContain('--input is no JSON')
  })

  test('says what a kind says, and that the kind said it', async () => {
    const dir = folder({ 'a.draw.yaml': 'kind: sequence\nmessages: 3' })
    const { code, err } = await call(join(dir, 'a.draw.yaml'))
    expect(code).toBe(1)
    expect(err).toMatch(
      /^error: .*a\.draw\.yaml: messages: write a list .*\(says the kind "sequence", line \d+ of its program\)$/,
    )
  })

  test('finds a kind of the project in "kinds" beside the file', async () => {
    const kind = 'export default ({ wide }) => ({ version: 0, size: [wide, 40], shapes: [] })'
    const dir = folder({ 'a.draw.yaml': 'kind: strip\nwide: 222', 'kinds/strip.kind.ts': kind })
    expect((await call(join(dir, 'a.draw.yaml'), '--check')).out).toContain('222 x 40')
  })

  test('prints the guides for writers that come with it', async () => {
    expect((await call('guide')).out).toContain('formmotion guide sequence')
    expect((await call('guide', 'format')).out).toStartWith('# Drawings as data')
    expect((await call('guide', 'clips')).out).toContain('export function frame(t)')
    expect((await call('guide', 'sequence')).out).toContain('kind: sequence')
    expect(await call('guide', 'nothing')).toMatchObject({
      code: 1,
      err: 'error: there is no guide "nothing"; there are: format, clips, sequence, waterfall',
    })
  })

  test('with --help says how it is called and ends with 0', async () => {
    expect(await call('--help')).toMatchObject({ code: 0, err: '' })
    expect((await call('a.draw.yaml', '-h')).out).toContain('formmotion file.draw.yaml')
  })

  test.each([
    [['a.draw.yaml', '-o'], '-o needs something after it'],
    [['-o', '--frames', 'out', 'a.clip.js'], '-o needs something after it'],
    [['a.draw.yaml', '--chek'], 'there is no option --chek; there are: -o, --input, --kinds, --frames, --check'],
    [['--kind', 'mine', 'a.draw.yaml'], 'there is no option --kind;'],
    [['a.draw.yaml', 'b.draw.yaml'], 'one file at a time: b.draw.yaml is too much'],
  ])('refuses a call it does not understand: %j', async (args, says) => {
    const { code, err } = await call(...args)
    expect(code).toBe(2)
    expect(err).toStartWith(`error: ${says}`)
  })

  test('finds no guide in what every object has', async () => {
    expect((await call('guide', 'toString')).err).toStartWith('error: there is no guide "toString"')
  })

  test('without a file says how it is called and ends with 2', async () => {
    const { code, err } = await call()
    expect(code).toBe(2)
    expect(err).toContain('formmotion file.draw.yaml')
  })

  test('says so when the file is not there', async () => {
    expect(await call('/nowhere/a.draw.yaml')).toMatchObject({
      code: 1,
      err: 'error: there is no file /nowhere/a.draw.yaml',
    })
  })

  test('reports a write failure cleanly when -o points to a missing folder', async () => {
    const dir = folder({ 'a.draw.yaml': 'version: 0\nedges: [one > two]' })
    const missing = join(dir, 'no-such-folder', 'out.svg')
    const result = await call(join(dir, 'a.draw.yaml'), '-o', missing)
    expect(result.code).toBe(1)
    expect(result.err).toStartWith(`error: ${missing}:`)
  })
})
