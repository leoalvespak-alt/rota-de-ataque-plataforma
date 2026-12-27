import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { motionDefaults, motionPrompt, normalizeMotion, validateMotion, type MotionCatalog, type MotionSelection } from './contract'

const root = join(process.cwd(), 'motion-release')
const current = JSON.parse(readFileSync(join(root, 'current.json'), 'utf8')) as { releaseId: string }
const catalog = { ...JSON.parse(readFileSync(join(root, current.releaseId, 'library/catalog.json'), 'utf8')), ...current } as MotionCatalog
const item = catalog.items.find(i => i.id === 'rota-template-urgente-plantao')!
const selection: MotionSelection = {
  catalogVersion: catalog.version, aspect: '9:16', renderer: 'hyperframes',
  items: [{ id: item.id, order: 1, params: motionDefaults(item) }],
}

describe('contrato Motion', () => {
  it('valida a seleção e mantém o JSON idêntico nos dois pedidos', () => {
    expect(validateMotion(selection, catalog)).toEqual([])
    for (const provider of ['codex', 'claude'] as const) {
      const prompt = motionPrompt(provider, selection)
      expect(JSON.parse(prompt.slice(prompt.indexOf('{')))).toEqual(selection)
    }
  })
  it('confere os padrões de todos os recursos compatíveis com 9:16', () => {
    const issues = catalog.items.filter(i => i.renderer !== 'ffmpeg' && i.aspects.includes('9:16')).flatMap(i => {
      const result = validateMotion({ ...selection, renderer: i.renderer as MotionSelection['renderer'],
        items: [{ id: i.id, order: 1, params: motionDefaults(i) }] }, catalog)
      return result.map(error => `${i.id}: ${error}`)
    })
    expect(issues).toEqual([])
  })
  it('recusa IDs, ordem, caminhos, versões e JSON inseguros', () => {
    const native = catalog.items.find(i => i.kind === 'native' && i.aspects.includes('9:16'))!
    const bad = { ...selection, catalogVersion: '0.1', items: [
      { id: native.id, order: 2, params: { ...motionDefaults(native), nativeConfig: '{"text":"<script>"}' } },
      { id: 'ausente', order: 3, params: {} },
    ] }
    expect(validateMotion(bad, catalog).length).toBeGreaterThanOrEqual(3)
    expect(normalizeMotion('Transições')).toBe('transicoes')
  })
})
