import { editorToCard, slideToCard } from './adapters'
import type { ProjectDocument } from './documents'
import { useEditorStore } from '@/stores/useEditorStore'
import { useDecorStore } from '@/stores/useDecorStore'
import { useSeriesStore } from '@/stores/useSeriesStore'

export function captureProjectDocument(project: ProjectDocument): ProjectDocument | undefined {
  const editor = useEditorStore.getState()
  const campaign = project.campaigns[0]
  const artifact = campaign?.artifacts[0]
  const card = editorToCard(editor, useDecorStore.getState(), artifact?.cards[0]?.id)
  if (!card || !campaign || !artifact) return undefined
  const slides = useSeriesStore.getState().slides
  const cards = slides.length > 0 ? slides.map(slideToCard) : [card]
  return { ...project, updatedAt: Date.now(), campaigns: [{ ...campaign, artifacts: [
    { ...artifact, kind: cards.length > 1 ? 'carousel' : editor.format === 'portrait' ? 'story' : 'post', cards },
    ...campaign.artifacts.slice(1),
  ] }, ...project.campaigns.slice(1)] }
}
