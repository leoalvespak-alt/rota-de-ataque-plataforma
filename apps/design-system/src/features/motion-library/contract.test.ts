import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { motionDefaults, motionDimensions, motionPrompt, motionRelevance, normalizeMotion, validateMotion, type MotionCatalog, type MotionItem, type MotionSelection } from './contract'

const root = join(process.cwd(), 'motion-release')
const current = JSON.parse(readFileSync(join(root, 'current.json'), 'utf8')) as { releaseId: string }
const catalog = { ...JSON.parse(readFileSync(join(root, current.releaseId, 'library/catalog.json'), 'utf8')), ...current } as MotionCatalog
const item = catalog.items.find(i => i.id === 'rota-template-urgente-plantao')!
const selection: MotionSelection = {
  catalogVersion: catalog.version, aspect: '9:16', renderer: 'hyperframes',
  items: [{ id: item.id, order: 1, params: motionDefaults(item) }],
}

describe('contrato Motion', () => {
  it('confere proporções e duração de composições longas', () => {
    const durationRule = item.parameters.duration
    if (!durationRule) throw Error('Parâmetro de duração ausente.')
    const expanded: MotionItem = { ...item, aspects: ['9:16','16:9','4:5','1:1'], parameters: {
      ...item.parameters, duration: { ...durationRule, max: 1800 },
    } }
    const longItem = { id:item.id, order:1, params:{...motionDefaults(expanded),duration:1800} }
    const long = { ...selection, aspect: '16:9' as const, items: [longItem] }
    expect(motionDimensions('16:9')).toEqual([1920,1080])
    expect(validateMotion(long,{...catalog,items:[expanded]})).toEqual([])
    expect(validateMotion({...long,items:[{...longItem,params:{...longItem.params,duration:1801}}]},
      {...catalog,items:[expanded]}).length).toBeGreaterThan(0)
  })
  it('ordena termos equivalentes e descarta consultas sem correspondência', () => {
    const indexItem = {...item,source:{label:item.source.label}}
    expect(motionRelevance(indexItem,'edital')).toBeGreaterThanOrEqual(0)
    expect(motionRelevance(indexItem,'edital inexistente')).toBeLessThan(0)
  })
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
