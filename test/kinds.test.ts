import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { compile } from '../src/drawing/compile.js'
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

  test.each(names)('%s has a guide for writers, and the example in it runs as it stands', async (name) => {
    const guide = readFileSync(join(FOLDER, `${name}.md`), 'utf8')
    expect(guide.length).toBeGreaterThan(200)
    const text = /```yaml\n(.*?)```/s.exec(guide)![1]!
    const { errors, warnings } = compile(await drawingOf({ name: 'a.draw.yaml', text }))
    expect([...errors, ...warnings]).toEqual([])
  })
})

describe('a file that names a kind', () => {
  test('is told which kinds there are when it names none of them', async () => {
    const { message } = await wrong('kind: sequenz\nmessages: []')
    expect(message).toContain('there is no kind "sequenz"; the kinds are: sequence, waterfall')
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

const says = async (call: string) => {
  try {
    await drawingOf({ name: 'a.draw.ts', text: `export default function drawing() {\n  return ${call}\n}` })
  } catch (error) {
    return [(error as Error).message, (error as { line?: number }).line]
  }
  throw new Error('it ran')
}

describe('a program', () => {
  test.each([
    ['Date.now()', 'there is no clock here'],
    ['Math.random()', 'Math.random is another number each time'],
    ['require("node:fs")', 'nothing can be loaded here'],
  ])('has no %s, as its guides say', async (call, message) => {
    expect(await says(call)).toEqual([expect.stringContaining(message), 2])
  })
})

describe('measure and wrap, called by a program', () => {
  test.each([
    ['wrap("a b", 100)', 'wrap(text, max, size, {bold, font}): size is a number of px above 0, got nothing'],
    ['wrap("a b", NaN, 14)', 'max is a number of px above 0'],
    ['measure({}, 14)', 'measure(text, size, {bold, font}): the text is a string'],
    ['measure("a", 14, true)', "the options are written {bold: true} or {font: 'mono'}"],
    ['measure("a", 14, { font: "serif" })', "font is 'sans' or 'mono'"],
    ['wrap("a b", 1e17, 1e17)', 'is more than 100000 px'],
    ['measure("a", 1e9)', 'is more than 100000 px'],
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

describe('kind: sequence', () => {
  const made = async (rest: string) =>
    (await drawingOf({
      name: 'a.draw.yaml',
      text: `kind: sequence\nparticipants: [a, b, c]\nmessages:\n  - a > c: across b\n  - c > c: wait\n${rest}`,
    })) as { loop: number | false; motion: { anim: string; values: number[]; times: number[] }[] }

  test('leaves the fade-out to the round: nothing of it goes before', async () => {
    const data = await made('every: 1\nend: 2')
    expect(data.loop).toBe(4.6)
    expect(data.motion.map((m) => m.anim)).toEqual(['head0', 'gap0_1'])
    // the piece of the lifeline behind a text comes back in the last 0.3 s, when the text is all but gone
    const { values, times } = data.motion[1]!
    expect(values.slice(-2)).toEqual([0, 1])
    expect((1 - times.at(-2)!) * 4.6).toBeCloseTo(0.3)
    expect(times.at(-1)).toBe(1)
  })

  test.each(['every: 1\nend: 0', 'every: 0.2\nend: 0', 'loop: 2', 'loop: false'])(
    'has room for its steps in a round: %s',
    async (rest) => {
      expect(compile(await made(rest))).toMatchObject({ warnings: [], errors: [] })
    },
  )

  test('says how long a round has to be', async () => {
    const { message } = await wrong('kind: sequence\nloop: 2\nend: 2\nmessages: [a > b]')
    expect(message).toContain('loop = messages × every + end + 0.6')
  })

  test('holds a very short one until a round of a second is over', async () => {
    const text = 'kind: sequence\nmessages: [a > b]\nevery: 0.2\nend: 0'
    const data = (await drawingOf({ name: 'a.draw.yaml', text })) as { loop: number }
    expect(data.loop).toBe(1)
    expect(compile(data).errors).toEqual([])
  })

  test('takes a loop that is exactly as long as its messages', async () => {
    // 1.2 - 0.6 - 3 × 0.2 is a hair below 0
    const text = 'kind: sequence\nmessages: [a > b, b > a, a > b]\nevery: 0.2\nloop: 1.2'
    expect(((await drawingOf({ name: 'a.draw.yaml', text })) as { loop: number }).loop).toBe(1.2)
  })

  test.each(['width: .inf', 'every: .inf', 'size: [.inf, 200]', 'size: ["800", "500"]', 'size: [true, true]'])(
    'rejects non-finite or non-numeric option: %s',
    async (line) => {
      await expect(
        drawingOf({ name: 'a.draw.yaml', text: `kind: sequence\nmessages: [a > b]\n${line}` }),
      ).rejects.toThrow()
    },
  )
})

describe('kind: waterfall', () => {
  interface Shape {
    text?: string
    group?: Shape[]
    id?: string
  }
  interface Text {
    text: string
    at: [number, number]
  }
  interface Bar {
    rect: [number, number, number, number]
    poly: number[][]
    fill: string
  }
  const made = async (
    rest: string,
    rows = '  all: 0 800\n    part: 100 300\n      deep: 150..250 red\n  done: 800 0',
  ) =>
    (await drawingOf({ name: 'a.draw.yaml', text: `kind: waterfall\n${rest}\nrows: |\n${rows}` })) as {
      size: number[]
      shapes: Shape[]
      steps?: object[]
      motion?: { anim: string; prop: string; once?: boolean }[]
      loop?: number | false
    }
  const says = async (rest: string, rows?: string) => {
    try {
      await made(rest, rows)
    } catch (error) {
      return (error as Error).message
    }
    throw new Error('it ran')
  }
  const texts = (shapes: Shape[]): Text[] =>
    shapes.flatMap((s) => (s.group ? texts(s.group) : s.text ? [s as Text] : []))
  const bars = (shapes: Shape[]): Bar[] =>
    shapes.flatMap((s) => (s.group ? bars(s.group) : s.id?.startsWith('bar') ? [s as unknown as Bar] : []))

  test('nests rows by how far they are indented: the name stands further right, the bar has the colour of its level', async () => {
    const { shapes } = await made('unit: ms')
    const names = texts(shapes).filter((t) => ['all', 'part', 'deep', 'done'].includes(t.text))
    expect(names.map((t) => t.at[0])).toEqual([32, 46, 60, 32])
    expect(bars(shapes).map((b) => b.fill)).toEqual(['accent', 'purple', 'red', 'accent'])
  })

  test('draws each bar from its start over its length, on an axis with round steps', async () => {
    const { shapes } = await made('unit: ms')
    const [all, part, deep, done] = bars(shapes) as [Bar, Bar, Bar, Bar]
    const perUnit = all.rect[2] / 800
    expect(part.rect[0] - all.rect[0]).toBeCloseTo(100 * perUnit, 0)
    expect(part.rect[2]).toBeCloseTo(300 * perUnit, 0)
    expect(deep.rect[2]).toBeCloseTo(100 * perUnit, 0)
    // no length: a moment
    expect(done.poly).toHaveLength(4)
    const said = texts(shapes).map((t) => t.text)
    expect(said.filter((t) => t.endsWith(' ms'))).toEqual([
      '0 ms',
      '200 ms',
      '400 ms',
      '600 ms',
      '800 ms',
      '800 ms',
      '300 ms',
      '100 ms',
    ])
  })

  test('says a length right of its bar, and inside the one that reaches the end of the axis', async () => {
    const { shapes } = await made('unit: ms')
    const last = (text: string) => texts(shapes).findLast((t) => t.text === text)!
    expect(last('800 ms')).toMatchObject({ anchor: 'end', fill: 'bg' })
    const bar = bars(shapes)[1]!.rect
    expect(last('300 ms').at[0]).toBeGreaterThan(bar[0] + bar[2])
    expect(texts((await made('values: false')).shapes).map((t) => t.text)).not.toContain('300')
  })

  test('takes tick, from and to for the axis, and a name with a colon in it', async () => {
    const { shapes } = await made('tick: 5\nfrom: 2020\nto: 2030', '  unit: fast: 2021..2024')
    const said = texts(shapes).map((t) => t.text)
    expect(said).toEqual(['2020', '2025', '2030', 'unit: fast', '3'])
  })

  test('takes a list too, with the level as a third number', async () => {
    const text = 'kind: waterfall\nrows:\n  - all: [0, 10]\n  - part: [2, 3, 1]\n  - other: 4 5 green'
    const { shapes } = (await drawingOf({ name: 'a.draw.yaml', text })) as { shapes: Shape[] }
    expect(bars(shapes).map((b) => b.fill)).toEqual(['accent', 'purple', 'green'])
  })

  test('is as high as its rows need, or as it is told', async () => {
    expect((await made('')).size).toEqual([900, 24 + 24 + 4 * 28 + 28])
    expect((await made('title: T\nsize: [700, 400]')).size).toEqual([700, 400])
  })

  test('replays at constant speed: a bar grows from its start for its length, its text comes when it is complete', async () => {
    const { steps, motion, loop } = await made('play: 4\nend: 1')
    // the replay, the hold, and the 0.6 s in which the tool fades all out: the kind fades nothing itself
    expect(loop).toBe(5.6)
    expect(steps).toContainEqual({ at: 0.5, grow: 'bar1', from: 'left', dur: 1.5, ease: 'linear', hold: 0 })
    expect(steps).toContainEqual({ at: 2, show: 'value1', hold: 0 })
    expect(steps).toContainEqual({ at: 4, show: 'bar3', hold: 0 })
    expect(motion!.map((m) => [m.anim, m.prop])).toEqual([
      ['sweep', 'translate'],
      ['sweep', 'opacity'],
    ])
    const once = await made('animate: true\nloop: false')
    expect(once.loop).toBe(false)
    expect(once.motion!.every((m) => m.anim === 'sweep' && m.once)).toBe(true)
    expect((await made('')).steps).toBeUndefined()
  })

  test.each([
    ['', '  no numbers here', 'row 1 (no numbers here): no ": " in it; write "name: start duration"'],
    ['', '  a: 3 x', 'row 1 (a): "3 x" is no start and duration'],
    ['', '  a: 9..3', 'row 1 (a): it ends before it starts'],
    ['to: .inf', undefined, 'to: write the number the axis ends at'],
    ['from: .nan', undefined, 'from: write the number the axis starts at'],
    ['tick: .inf', undefined, 'tick: write a number, at least 0'],
    ['to: 500', undefined, 'the rows go from 0 to 800, the axis from 0 to 500; widen from / to or leave them out'],
    ['tick: 1', undefined, 'tick: 1 gives more than 40 grid lines'],
    ['size: [900, 90]', undefined, 'size: too low for 4 rows; height at least 140, or write only "width: 900"'],
    ['width: 150', undefined, 'width 150 is too small for these names'],
    ['bars: 3', undefined, 'unknown key bars; a waterfall has title, rows'],
    ['animate: 4', undefined, 'animate: write true or false; the seconds of the replay are "play"'],
    ['loop: 2\nend: 2', undefined, 'loop: 2 s is too short; loop = play + end + 0.6'],
    ['play: 2\nend: 2\nloop: 9', undefined, 'give two of play, end and loop'],
  ])('says what to write: %s %s', async (rest, rows, message) => {
    expect(await says(rest, rows)).toContain(message)
  })

  test('takes numbers that are a hair off: 0.1 + 0.2 on an axis to 0.3, a loop of 2.3 s with 1.3 s of it played', async () => {
    expect((await made('to: 0.3', '  a: 0.1 0.2')).size[0]).toBe(900)
    expect((await made('', '  a: 0 0.01\n  b: 0.01 0.05')).size[0]).toBe(900)
    expect((await made('loop: 2.3\nplay: 1.3')).loop).toBe(2.3)
  })

  test('writes small numbers out', async () => {
    const said = texts((await made('', '  a: 0 0.003')).shapes).map((t) => t.text)
    expect(said).toEqual(['0', '0.0005', '0.001', '0.0015', '0.002', '0.0025', '0.003', 'a', '0.003'])
  })

  test('draws a very short bar as a bar with its length, not as a moment', async () => {
    const { shapes } = await made('unit: ms', '  all: 0 2000\n    hit: 50 1')
    expect(bars(shapes)[1]!.rect[2]).toBe(1.5)
    expect(texts(shapes).map((t) => t.text)).toContain('1 ms')
  })

  test('takes a CSS colour with spaces in it', async () => {
    expect(
      bars((await made('', '  a: 0 100 rgb(255, 0, 0)\n  b: 0..50 hsl(200 80% 50%)')).shapes).map((b) => b.fill),
    ).toEqual(['rgb(255, 0, 0)', 'hsl(200 80% 50%)'])
  })

  test('keeps a text in the drawing when another row makes the axis shorter', async () => {
    const data = await made('width: 450\nfrom: 0\nto: 1000', '  a: 839.877 160.123\n  b: 980 10')
    expect(compile(data).warnings).toEqual([])
  })

  test('played once, it lasts until the line is across, also when the last bar ends before', async () => {
    const data = await made('to: 100\nplay: 4\nloop: false', '  req: 0 50')
    expect(compile(data).seconds).toBeGreaterThanOrEqual(4)
  })

  test('plays without a pause at the end when it is told to', async () => {
    const data = await made('play: 4\nend: 0')
    expect(compile(data)).toMatchObject({ warnings: [], errors: [], seconds: 4.6 })
  })

  test.each([
    ['- ""', 'row 1: write "name: start duration"'],
    ['- a: [0, 10, -3]', 'row 1 (a): the third number says how deep the row is nested: 0, 1, 2'],
    ['- a: [0, 10, 1.5]', 'row 1 (a): the third number says how deep the row is nested: 0, 1, 2'],
  ])('says what is wrong in a list: %s', async (row, message) => {
    expect((await wrong(`kind: waterfall\nrows:\n  ${row}`)).message).toContain(message)
  })

  test('takes a colour behind the level in a list', async () => {
    const text = 'kind: waterfall\nrows:\n  - a: [0, 10, 1, red]'
    const { shapes } = (await drawingOf({ name: 'a.draw.yaml', text })) as { shapes: Shape[] }
    expect(bars(shapes)[0]!.fill).toBe('red')
  })

  test('says that there are no rows', async () => {
    const error = await wrong('kind: waterfall\nrows: 3')
    expect(error.message).toContain('rows: write "name: start duration"')
  })

  test.each(['size: [.inf, 200]', 'size: ["800", "500"]', 'size: [true, true]'])(
    'rejects non-finite or non-numeric %s',
    async (line) => {
      await expect(
        drawingOf({ name: 'a.draw.yaml', text: `kind: waterfall\nrows: |\n  a: 0 10\n${line}` }),
      ).rejects.toThrow()
    },
  )
})
