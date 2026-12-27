import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app=fileURLToPath(new URL('../',import.meta.url))
if(!process.argv[2]||!process.argv[3]) throw Error('Informe a pasta runtime de staging e um destino novo fora do repositório.')
const stage=resolve(process.argv[2]), out=resolve(process.argv[3]), plugin=join(out,'rota-motion-studio')
if(existsSync(plugin)) throw Error('O destino do pacote já existe.')
const current=JSON.parse(readFileSync(join(stage,'current.json'),'utf8'))
if(!/^1\.2\.0-[a-f0-9]{16}$/.test(current.releaseId)) throw Error('Release expandida inválida.')
const source=join(app,'motion-expansion/plugin')
mkdirSync(out,{recursive:true}); cpSync(source,plugin,{recursive:true})
const skill=join(plugin,'skills/rota-motion-studio'), runtime=join(skill,'runtime')
mkdirSync(runtime,{recursive:true})
cpSync(join(stage,current.releaseId),join(runtime,current.releaseId),{recursive:true,filter:src=>!src.split(/[\\/]/).includes('node_modules')})
mkdirSync(join(skill,'library'),{recursive:true})
cpSync(join(runtime,current.releaseId,'library/catalog.json'),join(skill,'library/catalog.json'))
writeFileSync(join(runtime,'current.json'),JSON.stringify(current,null,2)+'\n')
cpSync(join(stage,'expansion-audit.json'),join(runtime,current.releaseId,'publication-audit.json'))
writeFileSync(join(out,'LEIA-ME-ATUALIZACAO.md'),`# Atualização Rota Motion Studio\n\nO pacote contém a skill e o runtime da release ${current.releaseId}. Preserve a identidade e as regras adicionais da instalação existente ao aplicar a atualização. A busca da conta não identificou o plugin original.\n\nPara uso local, copie a skill para a instalação autorizada. No runtime da release, execute npm ci e instale as dependências do motor escolhido conforme a licença. Para atualizar o plugin existente, use este diretório como fonte e o fluxo de atualização da conta.\n`)
const archive=join(out,'rota-motion-studio-1.5.0.tar.gz')
execFileSync('tar',['-czf',archive,'-C',out,'rota-motion-studio'],{stdio:'pipe'})
console.log(`Pacote ${archive}`)
