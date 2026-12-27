import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
const rendersPath = process.argv[2] && resolve(process.argv[2])
const renders = rendersPath && existsSync(rendersPath) ? JSON.parse(readFileSync(rendersPath, 'utf8')) : []
const rendered = new Set(renders.map(r => r.id))
const groups = new Map()
for (const item of audit.items) {
  const key = `${item.source}|${item.category}`
  const row = groups.get(key) ?? { source: item.source, category: item.category, found: 0, allowed: 0, previews: 0, rendered: 0 }
  row.found++; row.allowed += Number(item.decision === 'allow'); row.previews += Number(item.previewAutomated === true)
  row.rendered += Number(rendered.has(item.id)); groups.set(key, row)
}
const rows = [...groups.values()].sort((a, b) => a.source.localeCompare(b.source) || a.category.localeCompare(b.category))
const visual = audit.items.filter(item => item.previewAutomated !== null)
const allowed = audit.items.filter(item => item.decision === 'allow')
const lines = ['# Auditoria de publicação Motion', '', `Release \`${audit.releaseId}\`, catálogo \`${audit.catalogVersion}\`.`,
  `SHA-256 do catálogo \`${audit.catalogSha256}\`.`, '',
  'A lista por ID, com revisão, URL, hash, decisão e justificativa, está em [motion-publication-audit.json](../apps/design-system/motion-publication-audit.json).',
  `O teste local de prévia em Chromium por file://, com rede externa bloqueada, passou em ${visual.filter(item => item.previewAutomated).length}/${visual.length} recursos visuais. A projeção libera ${allowed.length} recursos, incluindo ${allowed.filter(item => item.previewAutomated).length} visuais. A projeção visual também foi testada por file://. A inspeção visual foi feita por amostra dos 12 templates. A origem de produção ainda exige aceite.`,
  'A coluna liberados indica a projeção estática após a auditoria. A publicação em produção permanece em zero nesta verificação. Render local por captura de quadros e FFmpeg aparece na coluna renderizados. O worker de produção ainda requer ensaio.', '',
  '| Fonte | Categoria | Encontrados | Liberados | Publicados | Prévias automáticas | Renderizados locais | Pendentes |',
  '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  ...rows.map(r => `| ${r.source} | ${r.category} | ${r.found} | ${r.allowed} | 0 | ${r.previews} | ${r.rendered} | ${r.found - r.allowed} |`), '',
  '## Direitos e condições', '',
  'Os objetos Git e avisos foram conferidos nas revisões fixadas. AI Video Library declara MIT para código original, temas, SFX sintetizados e assets gerados. Fontes vendorizadas conservam os avisos próprios. HyperFrames usa Apache-2.0, com itens de referência externa ou conteúdo incorporado retidos para revisão. Hyper Motion permanece pendente de conferência de SOURCE.json e avisos de componentes. React Video Editor declara MIT no README, com execução Remotion pendente.',
  'A licença padrão do GSAP restringe ferramentas visuais concorrentes do Webflow. O uso concreto exige confirmação operacional antes de ativar a flag. A execução Remotion no serviço depende de enquadramento e eventual licença de automação. Consulte [GSAP](https://gsap.com/community/standard-license/) e [Remotion](https://www.remotion.dev/docs/license/faq).',
  'A origem dos arquivos de fonte e seus avisos constam em [manifest.json](../apps/design-system/scripts/motion-preview/vendor/ai-fonts/manifest.json). Avisos dos repositórios estão em [notices](../apps/design-system/scripts/motion-preview/vendor/notices/).', '',
  '## Reprodução', '',
  'Na pasta `apps/design-system`, execute `node scripts/verify-motion-release.mjs`, `node scripts/test-motion-preview-file.mjs <pasta-de-evidencias>` e `python scripts/audit-motion-publication.py <pasta-de-evidencias>/preview-file-results.json`. O teste de prévia lê arquivos locais e não inicia servidor.',
  'A projeção pública é criada por `node scripts/stage-motion-public.mjs <diretório-novo>`. A API e o worker conferem a mesma lista e o hash do catálogo. As prévias e o render exigem a confirmação GSAP. Remotion permanece desligado.', '']
writeFileSync(join(app, '../../docs/MOTION-AUDITORIA-PUBLICACAO.md'), lines.join('\n'))
