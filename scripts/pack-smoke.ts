/** Packs the package, installs the file in an empty folder and runs the command there: what somebody gets from npm. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { $ } from 'bun'

const root = join(import.meta.dir, '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }
const folder = mkdtempSync(join(tmpdir(), 'formmotion-pack-'))
const packed = join(folder, `formmotion-${version}.tgz`)

try {
  await $`bun pm pack --filename ${packed}`.cwd(root).quiet()
  writeFileSync(join(folder, 'package.json'), '{"name": "try", "private": true}')
  await $`bun add ${packed}`.cwd(folder).quiet()

  const run = (...args: string[]) => $`bun x formmotion ${args}`.cwd(folder).text()
  for (const guide of ['format', 'clips', 'sequence', 'waterfall'])
    if (!(await run('guide', guide)).startsWith('# ')) throw new Error(`guide ${guide} prints no guide`)
  for (const [kind, name] of [
    ['drawings', 'h-e-draw.draw.yaml'],
    ['drawings', 'n-a-draw2.draw.ts'],
  ] as const) {
    await run(join(root, 'fixtures', kind, name), '-o', join(folder, 'out.svg'))
    const svg = readFileSync(join(folder, 'out.svg'), 'utf8')
    const expected = readFileSync(join(root, 'fixtures', kind, name.replace(/\.draw\.(yaml|ts)$/, '.svg')), 'utf8')
    if (svg !== expected) throw new Error(`${name}: the packed command draws something else than the source`)
  }

  await Bun.write(join(folder, 'use.ts'), "import * as lib from 'formmotion'\nconsole.log(Object.keys(lib).length)\n")
  if (!(Number(await $`bun use.ts`.cwd(folder).text()) > 0)) throw new Error('the library exports nothing')
  if (!existsSync(join(folder, 'node_modules/formmotion/dist/index.d.ts'))) throw new Error('no types in the package')
  console.log(`formmotion ${version} works from its packed file`)
} finally {
  rmSync(folder, { recursive: true, force: true })
}
