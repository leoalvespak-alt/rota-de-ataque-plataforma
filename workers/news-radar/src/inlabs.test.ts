import { describe, expect, it } from 'vitest'
import { parseInlabsArticle } from './inlabs.js'

describe('INLABS XML pilot', () => {
  it('keeps the source identity, publication date and page', () => {
    const xml = `<article id="12345678" urlTitle="edital-publicado" numberPage="42">
      <Identifica>EDITAL Nº 1</Identifica><Titulo>Edital de concurso</Titulo>
      <Ementa>Concurso público</Ementa><Texto><![CDATA[<p>Publicação para 20 vagas.</p>]]></Texto>
    </article>`
    expect(parseInlabsArticle(xml, '2026-12-20')).toMatchObject({
      guid: 'inlabs:12345678', link: 'https://www.in.gov.br/web/dou/-/edital-publicado',
      publishedAt: '2026-12-20', title: 'Edital de concurso',
    })
    expect(parseInlabsArticle(xml, '2026-12-20')?.content).toContain('Página: 42')
    expect(parseInlabsArticle(xml, '2026-12-20')?.content).toContain('Publicação para 20 vagas.')
    expect(parseInlabsArticle(xml, '2026-12-20')?.content).not.toContain(']]>')
  })
  it('ignores records without an identity or a relevant subject', () => {
    expect(parseInlabsArticle('<article><Titulo>Concurso</Titulo><Texto>Texto</Texto></article>', '2026-12-20')).toBeNull()
    expect(parseInlabsArticle('<article id="12345678"><Titulo>Portaria</Titulo><Texto>Texto</Texto></article>', '2026-12-20')).toBeNull()
  })
})
