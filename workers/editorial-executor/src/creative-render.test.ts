import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { editorialCardHtml, renderEditorialCards } from './creative-render.js'

const card = { templateId: 'fd-headline', darkMode: false, elements: {
  sourceName: 'Diário oficial', title: 'Órgão publica edital', subtitle: 'Confira o cronograma na fonte oficial.',
} }

describe('editorial composition', () => {
  it('uses the official panel kit and omits card numbering', () => {
    const html = editorialCardHtml(card, 1350, 0, 2)
    expect(html).toContain('data-variante="C9"')
    expect(html).toContain('Deslize →')
    expect(html).toContain('data:image/png;base64,')
    expect(html).not.toContain('1/2')
    expect(editorialCardHtml(card, 1920, 0, 1)).toContain('story')
  })
})

describe.skipIf(process.env.TEST_EDITORIAL_RENDER !== '1')('Chromium editorial render', () => {
  it('renders feed and story PNGs with the installed fonts', async () => {
    const doc = { campaigns: [{ artifacts: [{ kind: 'post', cards: [card] }] }] }
    for (const height of [1350, 1920]) {
      const images = await renderEditorialCards(doc, height, new AbortController().signal)
      expect(images[0]).toMatchObject({ width: 1080, height })
      expect(images[0]!.buffer.length).toBeGreaterThan(1000)
      if (process.env.TEST_EDITORIAL_RENDER_OUTPUT) {
        await mkdir(process.env.TEST_EDITORIAL_RENDER_OUTPUT, { recursive: true })
        await writeFile(join(process.env.TEST_EDITORIAL_RENDER_OUTPUT, `qa-${height}.png`), images[0]!.buffer)
      }
    }
  }, 60000)
})
