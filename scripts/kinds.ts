/** Writes `src/kinds.ts` again from the programs in `kinds/`: the package carries them as texts. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = join(import.meta.dir, '..')
const names = readdirSync(join(ROOT, 'kinds'))
  .filter((file) => file.endsWith('.kind.ts'))
  .map((file) => file.replace('.kind.ts', ''))
  .sort()
const entry = (name: string) =>
  `  ${JSON.stringify(name)}: ${JSON.stringify(readFileSync(join(ROOT, 'kinds', `${name}.kind.ts`), 'utf8'))},`
const text = `/** The kinds that come with the package, as the texts of their programs. Written by \`bun run kinds\`: change kinds/ instead. */
export const KINDS: Readonly<Record<string, string>> = {
${names.map(entry).join('\n')}
}
`
writeFileSync(join(ROOT, 'src', 'kinds.ts'), text)
console.log(`src/kinds.ts: ${names.join(', ')}`)
