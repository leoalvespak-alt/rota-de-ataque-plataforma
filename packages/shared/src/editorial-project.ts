export interface EditorialProjectBrief {
  topic?: string
  thesis?: string
  hook?: string
  copy?: string
  cta?: string | null
  format?: string
  template_recommendation?: string | null
  slide_structure?: Array<Record<string, unknown>>
  source_references?: Array<{ label?: string; url?: string }>
}

export function makeEditorialProjectDocument(id: string, payload: EditorialProjectBrief, newId: () => string, now = Date.now()) {
  const slides = payload.slide_structure?.length ? payload.slide_structure : [{ title: payload.hook, body: payload.copy }]
  const kind = payload.format?.includes('story') ? 'story' : slides.length > 1 ? 'carousel' : 'post'
  const templateId = payload.template_recommendation || (kind === 'story' ? 'st-headline' : kind === 'carousel' ? 'cr-cover' : 'fd-headline')
  return {
    id, schemaVersion: 1, name: payload.topic || payload.thesis || 'Pauta editorial', editorialCaption: payload.copy || '',
    createdAt: now, updatedAt: now, preferences: {},
    campaigns: [{ id: newId(), name: payload.topic || 'Pauta editorial', status: 'draft', linkedComponents: [], featurePreferences: {},
      artifacts: [{ id: newId(), kind, cards: slides.map(slide => ({
        id: newId(), templateId, darkMode: false,
        elements: { eyebrow: payload.topic || '', sourceName: payload.source_references?.[0]?.label || '',
          sourceUrl: payload.source_references?.[0]?.url || '', title: typeof slide.title === 'string' ? slide.title : payload.hook || '',
          subtitle: typeof slide.body === 'string' ? slide.body : '', body: payload.copy || '', cta: payload.cta || '' },
        decor: { texture: { type: 'none', opacity: 0 }, watermark: { visible: false, text: '', position: 'bottom-right', opacity: 1 }, bgLibraryId: 'none' },
      })) }],
    }],
  }
}
