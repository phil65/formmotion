import { describe, expect, test } from 'bun:test'
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { clips, snapshot } from '../scripts/clips.js'
import { main } from '../src/cli.js'
import { framesOf } from '../src/clip/check.js'
import { pageOf } from '../src/clip/page.js'
import { clipProgram, FrameError } from '../src/clip/program.js'

const FOLDER = join(import.meta.dir, '..', 'fixtures', 'clips')
const NUMBER = /-?\d+\.?\d*(?:e-?\d+)?/g
const CLIP = 'export const clip = { size: [200, 100], seconds: 1, fps: 10 }\n'
const svg = (inner: string) => `\`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">${inner}</svg>\``

const wrong = async (text: string): Promise<FrameError> => {
  try {
    await framesOf(await clipProgram({ name: 'a.clip.js', text }))
  } catch (error) {
    return error as FrameError
  }
  throw new Error('it ran')
}

describe.each(clips())('the clip %s of the trial', (file) => {
  test('gives the same frames as before (else: bun scripts/clips.ts)', async () => {
    expect((await snapshot(file)) === readFileSync(join(FOLDER, file.replace('.clip.js', '.txt')), 'utf8')).toBe(true)
  })

  test('gives what it gives outside the sandbox, but for the last digits', async () => {
    const plain = (await import(join(FOLDER, file))) as { frame: (t: number) => string }
    const program = await clipProgram({ name: file, text: readFileSync(join(FOLDER, file), 'utf8') })
    const frames = await framesOf(program)
    frames.forEach((frame, i) => {
      const other = plain.frame(program.times[i]!)
      expect(frame.replace(NUMBER, '#')).toBe(other.replace(NUMBER, '#'))
      const [here, there] = [frame.match(NUMBER) ?? [], other.match(NUMBER) ?? []]
      here.forEach((number, k) => expect(Math.abs(Number(number) - Number(there[k]))).toBeLessThan(1e-5))
    })
  })
})

describe('a clip', () => {
  test('has a frame every 1/fps from 0, and one at the end', async () => {
    const text = `${CLIP}export function frame(t) { return ${svg('<circle cx="${t * 100}" cy="50" r="5"/>')} }`
    const program = await clipProgram({ name: 'a.clip.js', text })
    expect(program.clip).toEqual({ size: [200, 100], seconds: 1, fps: 10 })
    expect(program.times).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1])
    const frames = await framesOf(program)
    expect(frames[5]).toContain('cx="50"')
    expect(frames.at(-1)).toContain('cx="100"')
  })

  test('can measure a text', async () => {
    const text = `${CLIP}export function frame(t) { return ${svg('<rect width="${measure("Label", 20)}" height="9"/>')} }`
    const frames = await framesOf(await clipProgram({ name: 'a.clip.js', text }))
    expect(frames[0]).toMatch(/<rect width="\d+\.\d+"/)
  })

  test.each([
    ['no clip', 'export function frame(t) { return "<svg/>" }', 'there is no "clip": write export const clip'],
    ['a size that is none', 'export const clip = { size: 720, seconds: 2 }', 'clip.size is the width and height'],
    ['no seconds', 'export const clip = { size: [200, 100] }', 'clip.seconds is how long the clip runs'],
    ['too many frames', 'export const clip = { size: [9, 9], seconds: 999, fps: 60 }', 'are more than 20000 frames'],
    ['no frame', CLIP, 'there is no function "frame": write export function frame(t)'],
    [
      'a frame that is no SVG',
      `${CLIP}export function frame(t) { return { t } }`,
      'frame(0) gives object: it must give text',
    ],
    [
      'a number that is none',
      `${CLIP}export function frame(t) { return ${svg('<circle r="${Math.sqrt(0.55 - t)}"/>')} }`,
      'frame(0.6) contains "NaN"',
    ],
    [
      'an animation',
      `${CLIP}export function frame(t) { return ${svg('<circle r="5"><animate/></circle>')} }`,
      'a frame is a still picture',
    ],
  ])('with %s is told what to write', async (_what, text, says) => {
    expect((await wrong(text)).message).toContain(says)
  })

  test('that fails at some moment is told the moment and the line', async () => {
    const text = `${CLIP}export function frame(t) {\n  if (t > 0.45) nothing.here()\n  return ${svg('')}\n}`
    const error = await wrong(text)
    expect(error).toBeInstanceOf(FrameError)
    expect(error).toMatchObject({ t: 0.5, line: 3 })
    expect(error.message).toContain('nothing')
  })
})

describe('the page of a clip', () => {
  const clip = { size: [200, 100] as [number, number], seconds: 1, fps: 2 }

  test('says what the clip is and holds each different frame once', () => {
    const page = pageOf(clip, ['<svg>a</svg>', '<svg>a</svg>', '<svg>b</script></svg>'], 'a.clip.js')
    expect(page).toContain(`<meta name="formmotion-clip" content='{"size":[200,100],"seconds":1,"fps":2}'>`)
    expect(page).toContain('const which = [0,0,1]')
    expect(page.match(/svg>a/g)?.length).toBe(1)
    expect(page).not.toContain('b</script></svg>')
  })
})

describe('formmotion on the command line, with a clip', () => {
  const lines = async (...args: string[]) => {
    const said: string[] = []
    const code = await main(args, { out: (line) => said.push(line), err: (line) => said.push(line) })
    return { code, said: said.join('\n') }
  }
  const text = `${CLIP}export function frame(t) {\n  return ${svg('<circle cx="${t * 100}" cy="50" r="5"/>')}\n}`

  test('writes the page and, when asked, the frames', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'formmotion-'))
    writeFileSync(join(dir, 'a.clip.js'), text)
    const { code, said } = await lines(join(dir, 'a.clip.js'), '--frames', join(dir, 'frames'))
    expect(code).toBe(0)
    expect(said).toContain('a.html: 200 x 100, 1 s at 10 fps, 11 frames')
    expect(said).toContain('framesheet inspect')
    expect(readFileSync(join(dir, 'a.html'), 'utf8')).toContain('formmotion-clip')
    expect(readdirSync(join(dir, 'frames'))).toHaveLength(11)
    expect(readFileSync(join(dir, 'frames', '00010.svg'), 'utf8')).toContain('cx="100"')
  })

  test('says what is wrong with it, where and when', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'formmotion-'))
    writeFileSync(join(dir, 'a.clip.js'), text.replace('return', 'if (t > 0.75) throw new Error("too late")\n  return'))
    const { code, said } = await lines(join(dir, 'a.clip.js'), '--check')
    expect(code).toBe(1)
    expect(said).toMatch(/^error: .*a\.clip\.js:3: too late \(at 0\.8 s\)$/)
  })
})
