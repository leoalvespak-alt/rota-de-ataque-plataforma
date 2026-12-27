export type MotionRenderer = 'hyperframes' | 'remotion' | 'ffmpeg'
export interface MotionRule {
  type: 'number' | 'string' | 'color' | 'enum' | 'json' | 'media' | 'audio' | 'words'
  label: string
  default: string | number
  min?: number
  max?: number
  maxLength?: number
  options?: string[]
  accept?: string
}
export interface MotionItem {
  id: string
  name: string
  category: string
  kind: string
  renderer: MotionRenderer
  aspects: string[]
  duration: number
  description: string
  tags: string[]
  source: { label: string; repository: string; revision: string; license: string; file: string; sha256: string }
  parameters: Record<string, MotionRule>
  posterFile?: string
  previewVerified?: boolean
  level?: string
  family?: string
  style?: string
  scenes?: { id: string; label: string; duration: number }[]
}
export const motionAspects = ['9:16', '16:9', '4:5', '1:1'] as const
export type MotionAspect = typeof motionAspects[number]
export const motionDimensions = (aspect: MotionAspect) => ({
  '9:16': [1080, 1920], '16:9': [1920, 1080], '4:5': [1080, 1350], '1:1': [1080, 1080],
})[aspect]
export interface MotionSelection {
  catalogVersion: string
  aspect: MotionAspect
  renderer: 'hyperframes' | 'remotion'
  items: { id: string; order: number; params: Record<string, string | number> }[]
}
export interface MotionCatalog {
  version: string
  releaseId: string
  categories: string[]
  items: MotionItem[]
  presets: (MotionSelection & { id: string; name: string; description: string })[]
}
export type MotionIndexItem = Omit<MotionItem, 'parameters' | 'scenes' | 'source'> & { source: Pick<MotionItem['source'], 'label'> & Partial<Pick<MotionItem['source'], 'license'>> }
export type MotionIndex = Omit<MotionCatalog, 'items'> & { items: MotionIndexItem[] }
export const normalizeMotion = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const motionTerms = [
  ['concurso','concursos','edital','editais','banca','certame'], ['aula','aulas','explicacao','ensino','didatica'],
  ['estudo','estudos','revisao','memorizacao','aprendizagem'], ['grafico','graficos','metricas','estatistica','dados'],
  ['tutorial','passo','instrucao','configuracao'], ['humor','piada','sátira','meme'],
  ['entrevista','depoimento','entrevistado'], ['divulgacao','anuncio','campanha','oferta'],
]
export function motionRelevance(item: MotionIndexItem, query: string): number {
  const words = normalizeMotion(query).split(/\W+/).filter(Boolean)
  if (!words.length) return 0
  const title = normalizeMotion(item.name)
  const text = normalizeMotion([item.name,item.description,item.category,item.source.label,...item.tags].join(' '))
  return words.reduce((score, word) => {
    if (!Number.isFinite(score)) return score
    if (title.includes(word)) return score + 4
    if (text.includes(word)) return score + 2
    const group = motionTerms.find(terms => terms.some(term => normalizeMotion(term) === word))
    return group?.some(term => text.includes(normalizeMotion(term))) ? score + 1 : Number.NEGATIVE_INFINITY
  }, 0)
}
export const motionDefaults = (item: MotionItem) => Object.fromEntries(
  Object.entries(item.parameters).map(([key, rule]) => [key, rule.default]),
)
export const isMediaRule = (rule: MotionRule) => ['media', 'audio', 'words'].includes(rule.type)

export function validateMotion(selection: MotionSelection, catalog: MotionCatalog): string[] {
  const errors: string[] = []
  if (![catalog.version, '1.1.0', '1.0.0'].includes(selection.catalogVersion)) errors.push('Versão do catálogo incompatível.')
  if (!motionAspects.includes(selection.aspect)) errors.push('Proporção inválida.')
  if (!['hyperframes', 'remotion'].includes(selection.renderer)) errors.push('Motor inválido.')
  if (!Array.isArray(selection.items) || !selection.items.length) return [...errors, 'Adicione um recurso visual.']
  if (selection.items.length > 40) errors.push('A seleção aceita até 40 recursos.')
  const byId = new Map(catalog.items.map(item => [item.id, item]))
  let visuals = 0
  let duration = 0
  selection.items.forEach((entry, index) => {
    const item = byId.get(entry.id)
    if (!item) { errors.push(`Recurso desconhecido: ${entry.id}`); return }
    if (entry.order !== index + 1) errors.push(`${item.name}: ordem inválida.`)
    if (!item.aspects.includes(selection.aspect)) errors.push(`${item.name}: proporção incompatível.`)
    if (item.renderer !== 'ffmpeg') {
      visuals++
      duration += typeof entry.params?.duration === 'number' ? entry.params.duration : item.duration
      if (item.renderer !== selection.renderer) errors.push(`${item.name}: motor incompatível.`)
    }
    if (!entry.params || typeof entry.params !== 'object' || Array.isArray(entry.params)) {
      errors.push(`${item.name}: parâmetros inválidos.`); return
    }
    for (const key of Object.keys(entry.params)) if (!item.parameters[key]) errors.push(`${item.name}: campo desconhecido ${key}.`)
    for (const [key, rule] of Object.entries(item.parameters)) {
      const value = entry.params[key]
      let valid: boolean
      if (rule.type === 'number') valid = typeof value === 'number' && Number.isFinite(value) &&
        (rule.min === undefined || value >= rule.min) && (rule.max === undefined || value <= rule.max)
      else if (rule.type === 'color') valid = typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value)
      else if (rule.type === 'enum') valid = typeof value === 'string' && Boolean(rule.options?.includes(value))
      else if (rule.type === 'json') {
        try {
          const parsed = JSON.parse(String(value)) as unknown
          valid = typeof value === 'string' && value.length <= (rule.maxLength ?? 40000) && Boolean(parsed && typeof parsed === 'object' && !Array.isArray(parsed)) && safeMotionJson(parsed)
        } catch { valid = false }
      } else if (isMediaRule(rule)) valid = typeof value === 'string' && (!value || /^midia\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/i.test(value))
      else valid = typeof value === 'string' && value.length <= (rule.maxLength ?? 40000)
      if (!valid) errors.push(`${item.name}: revise ${rule.label}.`)
    }
  })
  if (!visuals) errors.push('Inclua ao menos um recurso visual.')
  if (duration > 1800) errors.push('A duração total deve ser de até 1800 segundos.')
  return errors
}

export function safeMotionJson(value: unknown): boolean {
  if (typeof value === 'string') {
    return !/[<>]/.test(value.replace(/<br\s*\/?\s*>/gi, '')) && !/(?:javascript:|data:|https?:|url\s*\()/i.test(value)
  }
  if (Array.isArray(value)) return value.every(safeMotionJson)
  if (value && typeof value === 'object') return Object.entries(value).every(([key, entry]) =>
    !['__proto__', 'prototype', 'constructor'].includes(key) && safeMotionJson(entry))
  return true
}

export function motionPrompt(provider: 'codex' | 'claude', selection: MotionSelection): string {
  const instruction = provider === 'codex'
    ? 'Abra $rota-motion-studio e leia o SKILL.md da skill canônica para produzir o vídeo com a seleção abaixo.'
    : 'Abra a skill canônica rota-motion-studio e leia seu SKILL.md para produzir o vídeo com a seleção abaixo.'
  return `${instruction} Reaproveite este JSON e a pasta midia/ sem reescrever os dados. Valide versão, IDs, ordem, motor, mídias e parâmetros com scripts/library.mjs validate, depois execute prepare conforme a skill. Adapte ao briefing e à marca, confira as fontes e exporte o MP4. Se houver cortes ou mudança de velocidade, mantenha uma linha do tempo canônica de palavras e confira a sincronização no MP4. Use Firecrawl, yt-dlp ou Gemini TTS quando o briefing exigir e houver acesso.\n\n${JSON.stringify(selection, null, 2)}`
}
