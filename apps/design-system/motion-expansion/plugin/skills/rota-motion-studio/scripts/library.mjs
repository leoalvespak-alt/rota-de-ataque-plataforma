import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const runtime = fileURLToPath(new URL('../runtime/', import.meta.url))
const { releaseId } = JSON.parse(readFileSync(join(runtime, 'current.json'), 'utf8'))
const result = spawnSync(process.execPath, [join(runtime, releaseId, 'scripts/library.mjs'), ...process.argv.slice(2)], { stdio:'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 2
