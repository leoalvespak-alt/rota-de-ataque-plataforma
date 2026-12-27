import { get, set, createStore } from 'idb-keyval'
import JSZip from 'jszip'
import { motionAspects, type MotionSelection } from './contract'

export type DraftEntry = MotionSelection['items'][number] & { instance: string }
export interface MotionDraft {
  renderer: MotionSelection['renderer']
  aspect?: MotionSelection['aspect']
  items: DraftEntry[]
}
const key = 'rota-design-motion-draft-v1'
const mediaStore = createStore('rota-design-motion-v1', 'media')
export const emptyDraft = (): MotionDraft => ({ renderer: 'hyperframes', items: [] })
export function readDraft(): MotionDraft {
  try {
    const draft = JSON.parse(localStorage.getItem(key) ?? 'null') as MotionDraft | null
    if (!draft || !['hyperframes', 'remotion'].includes(draft.renderer) || !Array.isArray(draft.items)) return emptyDraft()
    return { ...draft, aspect: draft.aspect && motionAspects.includes(draft.aspect) ? draft.aspect : '9:16' }
  } catch { return emptyDraft() }
}
export function saveDraft(draft: MotionDraft) { localStorage.setItem(key, JSON.stringify(draft)) }
export function serializeDraft(draft: MotionDraft, version: string): MotionSelection {
  return { catalogVersion: version, aspect: draft.aspect ?? '9:16', renderer: draft.renderer,
    items: draft.items.map(({ id, params }, index) => ({ id, order: index + 1, params: { ...params } })) }
}
export async function storeMotionFile(file: File): Promise<string> {
  const ext = file.name.split('.').at(-1)?.toLowerCase() ?? ''
  if (!/^(png|jpe?g|webp|mp4|mov|webm|wav|mp3|m4a|aac|ogg|json)$/.test(ext)) throw Error('Formato de arquivo inválido.')
  const path = `midia/${crypto.randomUUID()}.${ext}`
  await set(path, file, mediaStore)
  return path
}
export const readMotionFile = (path: string): Promise<Blob | undefined> => get(path, mediaStore)
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function exportMotionZip(selection: MotionSelection) {
  const zip = new JSZip()
  zip.file('proximo-video.json', JSON.stringify(selection, null, 2))
  const paths = new Set(selection.items.flatMap(item => Object.values(item.params).filter(
    (value): value is string => typeof value === 'string' && /^midia\/[\w-]+\.[a-z0-9]+$/i.test(value),
  )))
  for (const path of paths) {
    const blob = await readMotionFile(path)
    if (!blob) throw Error(`Mídia ausente neste navegador: ${path}`)
    zip.file(path, blob)
  }
  downloadBlob(await zip.generateAsync({ type: 'blob' }), 'proximo-video.zip')
}
export async function readMotionImport(file: File): Promise<MotionSelection> {
  if (file.size > 128 * 1024 * 1024) throw Error('Arquivo acima do limite de 128 MiB.')
  let json: string
  let zip: JSZip | undefined
  if (file.name.toLowerCase().endsWith('.zip')) {
    zip = await JSZip.loadAsync(file)
    const entry = zip.file('proximo-video.json')
    if (!entry) throw Error('O ZIP precisa conter proximo-video.json.')
    json = await entry.async('string')
  } else json = await file.text()
  const selection = JSON.parse(json) as MotionSelection
  if (!selection || !Array.isArray(selection.items)) throw Error('Seleção inválida.')
  const paths = new Set(selection.items.flatMap(item => Object.values(item.params ?? {}).filter(
    (value): value is string => typeof value === 'string' && /^midia\/[\w-]+\.[a-z0-9]+$/i.test(value),
  )))
  if (zip) {
    let total = 0
    const files: [string, Blob][] = []
    for (const path of paths) if (!zip.file(path)) throw Error(`Mídia ausente no ZIP: ${path}`)
    for (const [path, member] of Object.entries(zip.files)) {
      if (!/^midia\/[\w-]+\.[a-z0-9]+$/i.test(path) || member.dir) continue
      if (!paths.has(path)) continue
      const size = (member as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0
      total += size
      if (size > 64 * 1024 * 1024 || total > 128 * 1024 * 1024) throw Error('Mídias do ZIP acima do limite.')
      const blob = await member.async('blob')
      if (blob.size > 64 * 1024 * 1024) throw Error('Mídia acima do limite.')
      files.push([path, blob])
    }
    for (const [path, blob] of files) await set(path, blob, mediaStore)
  } else {
    for (const path of paths) if (!await readMotionFile(path)) throw Error(`Mídia ausente neste navegador: ${path}. Importe o ZIP com mídia.`)
  }
  return selection
}
