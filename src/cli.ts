#!/usr/bin/env bun
/** `formmotion file.draw.yaml | file.draw.ts | file.clip.js [-o out] [--check] …`: see USAGE. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { framesOf } from './clip/check.js'
import { pageOf } from './clip/page.js'
import { clipProgram, FrameError } from './clip/program.js'
import { compile } from './drawing/compile.js'
import { KINDS } from './kinds.js'
import { drawingOf, KindError } from './source.js'

/** The guides for writers that come with the package. */
const GUIDES: Record<string, string> = { format: 'docs/format.md', clips: 'docs/clips.md' }
const PACKAGE = join(import.meta.dir, '..')

export interface Io {
  out: (line: string) => void
  err: (line: string) => void
}

const USAGE = `formmotion file.draw.yaml | file.draw.ts [-o out.svg] [--check] [--input '{"json": 1}'] [--kinds folder]
  A drawing as data becomes one SVG (animated with CSS and SMIL, no script).
  --check   say what is wrong, write nothing
  --input   what a .draw.ts program gets as its input
  --kinds   a folder with kinds of your own (<name>.kind.ts); "kinds" beside the file is looked at anyway
  Kinds of the package: ${Object.keys(KINDS).join(', ')}

formmotion file.clip.js [-o out.html] [--check] [--frames folder]
  A clip as a program (clip = {size, seconds, fps} and frame(t), which gives one SVG) becomes a page that plays it.
  --frames  also write every frame as an SVG file into this folder

formmotion guide [name]
  How to write these files: ${Object.keys(GUIDES).join(', ')}, or a kind's name`

const VALUED = ['-o', '--input', '--kinds', '--frames']
const ENDING = /\.(draw|clip)\.(yaml|yml|ts|js|mjs)$|\.(yaml|yml|ts|js|mjs)$/
const CLIP = /\.clip\.(ts|js|mjs)$/
/** Renders a clip's page to a video; it comes with the package. */
const RENDER = join(PACKAGE, 'scripts', 'clip.py')

interface Asked {
  file?: string
  out?: string
  input?: string
  kinds?: string
  frames?: string
  check: boolean
}

function asked(args: readonly string[]): Asked {
  const valueOf = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined)
  const values = VALUED.map((flag) => args.indexOf(flag) + 1).filter((at) => at > 0)
  const file = args.find((arg, at) => !arg.startsWith('-') && !values.includes(at))
  const given = {
    file,
    out: valueOf('-o'),
    input: valueOf('--input'),
    kinds: valueOf('--kinds'),
    frames: valueOf('--frames'),
  }
  const there = Object.fromEntries(Object.entries(given).filter(([, value]) => value !== undefined))
  return { ...there, check: args.includes('--check') }
}

/** The kinds somebody keeps beside the drawing, or in the folder that was named. */
const ownKinds = (file: string, folder: string | undefined) => (name: string) => {
  const places = [folder, join(dirname(file), 'kinds')].filter((place) => place !== undefined)
  const found = places.map((place) => join(place, `${name}.kind.ts`)).find((path) => existsSync(path))
  return found === undefined ? undefined : readFileSync(found, 'utf8')
}

function told(file: string, error: unknown): string {
  if (error instanceof KindError) {
    const where = error.line === undefined ? '' : `, line ${error.line} of its program`
    return `error: ${file}: ${error.message} (says the kind "${error.kind}"${where})`
  }
  const { line, message } = error as { line?: number; message?: string }
  return `error: ${file}${line ? `:${line}` : ''}: ${message ?? String(error)}`
}

function inputOf(text: string | undefined): unknown {
  if (text === undefined) return {}
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`--input is no JSON: ${text}. Write it like --input '{"count": 3}'`)
  }
}

function toldOfClip(file: string, error: unknown): string {
  if (!(error instanceof FrameError)) return told(file, error)
  const when = error.t === undefined ? '' : ` (at ${Math.round(error.t * 1000) / 1000} s)`
  return `error: ${file}${error.line ? `:${error.line}` : ''}: ${error.message}${when}`
}

function writeFrames(folder: string, frames: readonly string[]) {
  mkdirSync(folder, { recursive: true })
  frames.forEach((frame, i) => writeFileSync(join(folder, `${String(i).padStart(5, '0')}.svg`), frame))
}

async function clip(file: string, { out, frames: folder, check }: Asked, io: Io): Promise<number> {
  try {
    const program = await clipProgram({ name: basename(file), text: readFileSync(file, 'utf8') })
    const frames = await framesOf(program)
    const { size, seconds, fps } = program.clip
    const path = out ?? `${resolve(file).replace(ENDING, '')}.html`
    if (!check) writeFileSync(path, pageOf(program.clip, frames, basename(file)))
    if (!check && folder) writeFrames(folder, frames)
    const facts = `${size[0]} x ${size[1]}, ${seconds} s at ${fps} fps, ${frames.length} frames`
    io.out(`ok ${check ? '(not written)' : path}: ${facts}`)
    if (check) return 0
    io.out(
      `  look at it: uvx framesheet inspect ${path} --duration ${seconds} --size ${size[0]}x${size[1]} --out <folder>`,
    )
    io.out(`  as a video: uv run ${RENDER} ${path} -o ${path.replace(/\.html$/, '')}.mp4`)
    return 0
  } catch (error) {
    io.err(toldOfClip(file, error))
    return 1
  }
}

function guide(name: string | undefined, io: Io): number {
  const kinds = Object.keys(KINDS)
  if (name === undefined) {
    io.out('formmotion guide format     a drawing as data: nodes and edges, shapes, motion, steps')
    io.out('formmotion guide clips      a clip as a program: frame(t) gives one SVG')
    for (const kind of kinds) io.out(`formmotion guide ${kind.padEnd(10)} the kind "${kind}"`)
    return 0
  }
  const path = join(PACKAGE, GUIDES[name] ?? `kinds/${name}.md`)
  if ((!GUIDES[name] && !kinds.includes(name)) || !existsSync(path)) {
    io.err(`error: there is no guide "${name}"; there are: ${[...Object.keys(GUIDES), ...kinds].join(', ')}`)
    return 1
  }
  io.out(readFileSync(path, 'utf8').trimEnd())
  return 0
}

const loopOf = (data: unknown, seconds: number) =>
  `, ${Math.round(seconds * 10) / 10} s ${(data as { loop?: unknown } | null)?.loop === false ? 'once' : 'loop'}`

/** Does what was asked and gives back the exit code: 0 done, 1 something is wrong with the file, 2 with the call. */
export async function main(args: readonly string[], io: Io): Promise<number> {
  const all = asked(args)
  const { file, out, input, kinds, check } = all
  if (file === 'guide') return guide(args[args.indexOf('guide') + 1], io)
  if (!file || args.includes('--help') || args.includes('-h')) {
    io.err(USAGE)
    return file ? 0 : 2
  }
  if (!existsSync(file)) {
    io.err(`error: there is no file ${file}`)
    return 1
  }
  if (CLIP.test(file)) return clip(file, all, io)
  let data: unknown
  try {
    const given = { name: basename(file), text: readFileSync(file, 'utf8') }
    data = await drawingOf(given, { input: inputOf(input), kind: ownKinds(file, kinds) })
  } catch (error) {
    io.err(told(file, error))
    return 1
  }
  const result = compile(data)
  for (const warning of result.warnings) io.err(`warning: ${warning}`)
  for (const error of result.errors) io.err(`error: ${error}`)
  if (!result.svg) return 1
  const path = out ?? `${resolve(file).replace(ENDING, '')}.svg`
  if (!check) writeFileSync(path, result.svg)
  const time = result.seconds ? loopOf(data, result.seconds) : ''
  io.out(`ok ${check ? '(not written)' : path}: ${result.width} x ${result.height}${time}`)
  return 0
}

if (import.meta.main) process.exit(await main(process.argv.slice(2), { out: console.log, err: console.error }))
