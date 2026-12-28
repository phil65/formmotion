/** Writes the snapshots of the drawings again, as the compiler gives them now, and says which ones changed. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expected, fixtures, made } from '../test/fixtures.js'

const FOLDER = join(import.meta.dir, '..', 'fixtures')

for (const fixture of ['drawings', 'sequence', 'waterfall'].flatMap(fixtures)) {
  const then = expected(fixture)
  const now = await made(fixture)
  const parts = [
    { file: `${fixture.name}.svg`, before: then.svg, after: now.svg ?? '' },
    { file: `${fixture.name}.txt`, before: then.said, after: now.said },
  ]
  for (const { file, before, after } of parts) {
    if (before === after) continue
    writeFileSync(join(FOLDER, file), after)
    console.log(file)
  }
}
