import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Importa somente instruções e ferramentas da skill canônica identificada na auditoria.
if (!process.argv[2]) throw Error('Informe a pasta da skill canônica 1.4.0.')
const source = resolve(process.argv[2])
const target = fileURLToPath(new URL('../motion-expansion/plugin/skills/rota-motion-studio/', import.meta.url))
const original = readFileSync(join(source, 'SKILL.md'))
const sha = createHash('sha256').update(original).digest('hex')
if (sha !== '383194c3204d7718cdeca08abd2010512d6797fa6ca1153ade7169a0e8d8a1ba') throw Error('SHA da skill de origem divergente.')
for (const dir of ['references', 'components', 'templates', 'engines']) {
  cpSync(join(source, dir), join(target, dir), { recursive:true,
    filter:path => !path.split(/[\\/]/).some(part => ['node_modules','__pycache__','.git'].includes(part)) })
}
mkdirSync(join(target, 'scripts'), { recursive:true })
for (const file of readdirSync(join(source, 'scripts'), { withFileTypes:true })) {
  if (!file.isFile() || !/\.(mjs|py|ps1)$/.test(file.name) || ['library.mjs','engine.mjs'].includes(file.name)) continue
  cpSync(join(source, 'scripts', file.name), join(target, 'scripts', file.name))
}
const importScript = join(target, 'scripts', 'import-acervo.py')
writeFileSync(importScript, readFileSync(importScript, 'utf8').replace(/[ \t]+(?=\r?$)/gm, ''))
for (const name of ['README.md','LICENSE','THIRD-PARTY-NOTICES.md','package.json','package-lock.json']) {
  if (existsSync(join(source,name))) cpSync(join(source,name),join(target,name))
}
for (const name of ['library','engine']) {
  writeFileSync(join(target,'scripts',name+'.mjs'), `import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const runtime = fileURLToPath(new URL('../runtime/', import.meta.url))
const { releaseId } = JSON.parse(readFileSync(join(runtime, 'current.json'), 'utf8'))
const result = spawnSync(process.execPath, [join(runtime, releaseId, 'scripts/${name}.mjs'), ...process.argv.slice(2)], { stdio:'inherit' })
if (result.error) throw result.error
process.exitCode = result.status ?? 2
`)
}
const addition = `

## Biblioteca expandida 1.2

O runtime atual está em \`runtime/current.json\`. Consulte a revisão indicada em \`runtime/<release>/library/catalog.json\`. O catálogo resumido em \`library/catalog.json\` serve à consulta. Os comandos \`scripts/library.mjs\` e \`scripts/engine.mjs\` encaminham para a release atual.

Preserve IDs, ordem, motor, proporção e parâmetros de \`proximo-video.json\`. As composições novas aceitam 9:16, 16:9, 4:5 e 1:1. Consulte [a execução](references/execucao.md) e [os direitos](references/licencas.md). As regras de direção, voz, auditoria e os modos anteriores continuam em vigor.
`
writeFileSync(join(target,'SKILL.md'), original.toString('utf8') + addition)
writeFileSync(join(target,'guidance-provenance.json'), JSON.stringify({sourceSkillVersion:'1.4.0',sha256:sha},null,2)+'\n')
