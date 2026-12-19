import { describe, expect, it } from 'vitest'
import { extractFactualPacket, verifyCopyAgainstPacket } from './factual-packet.js'

describe('factual packet extractor and verifier', () => {
  it('extrai UF, banca, vagas, remuneração, prazos e marca retificação para revisão humana', () => {
    const packet = extractFactualPacket({
      title: 'Retificação do concurso PM-PE 2026 altera prazo de inscrição',
      summary: 'Organizadora Instituto AOCP confirma 1.320 vagas imediatas mais cadastro reserva.',
      body: 'Salário inicial R$ 3.419,88. Taxa de inscrição R$ 180,00. Novo prazo até 28/01/2027.',
      sourceUrl: 'https://www.in.gov.br/exemplo',
      sourceName: 'DOU',
      publishedAt: '2026-12-18T12:00:00Z',
    })

    expect(packet.uf).toBe('PE')
    expect(packet.banca).toBe('Instituto AOCP')
    expect(packet.vagasImediatas).toBe(1320)
    expect(packet.cadastroReserva).toBe(true)
    expect(packet.remuneracao).toBe('R$ 3.419,88')
    expect(packet.taxa).toBe('R$ 180,00')
    expect(packet.prazos).toEqual(['28/01/2027'])
    expect(packet.fase).toBe('retificacao')
    expect(packet.isRectification).toBe(true)
    expect(packet.requiresHumanReview).toBe(true)
  })

  it('detecta divergência de vagas, data não comprovada e travessão na copy final', () => {
    const packet = extractFactualPacket({
      title: 'Edital PM-MG com 2.000 vagas',
      body: 'Inscrições até 15/02/2027.',
      sourceUrl: 'https://www.example.gov.br/edital',
      publishedAt: '2026-12-18T10:00:00Z',
    })

    expect(verifyCopyAgainstPacket('Concurso PM-MG tem 2.000 vagas. Prazo até 15/02/2027.', packet)).toEqual({
      ok: true,
      issues: [],
    })

    const bad = verifyCopyAgainstPacket('PM-MG — 2.500 vagas até 20/02/2027!', packet)
    expect(bad.ok).toBe(false)
    expect(bad.issues).toContain('forbidden_em_dash')
    expect(bad.issues).toContain('vacancy_mismatch:copy=2500,source=2000')
    expect(bad.issues).toContain('unverified_date:20/02/2027')
  })
})
