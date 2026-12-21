import { z } from 'zod'

export const FACTUAL_PHASES = [
  'autorizacao',
  'comissao',
  'banca_definida',
  'edital_publicado',
  'retificacao',
  'suspensao',
  'adiamento',
  'resultado',
  'outro',
] as const

export type FactualPhase = (typeof FACTUAL_PHASES)[number]

export const FactualClaimSchema = z.object({
  field: z.string().min(1),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
  excerpt: z.string().min(1).max(600),
  sourceUrl: z.string().url().optional(),
  pageRef: z.string().max(80).optional(),
  sourceVersionHash: z.string().max(128).optional(),
})

export const FactualPacketSchema = z.object({
  schemaVersion: z.literal('factual-packet.v1'),
  sourceUrl: z.string().url().nullable(),
  sourceName: z.string().nullable(),
  publishedAt: z.string().nullable(),
  collectedAt: z.string(),
  contentHash: z.string().nullable(),
  uf: z.string().length(2).nullable(),
  orgao: z.string().nullable(),
  banca: z.string().nullable(),
  cargo: z.string().nullable(),
  vagasImediatas: z.number().int().nonnegative().nullable(),
  cadastroReserva: z.boolean().nullable(),
  fase: z.enum(FACTUAL_PHASES),
  isRectification: z.boolean(),
  remuneracao: z.string().nullable(),
  taxa: z.string().nullable(),
  prazos: z.array(z.string()).max(20),
  claims: z.array(FactualClaimSchema).max(50),
  unknownFields: z.array(z.string()),
  conflicts: z.array(z.string()),
  requiresHumanReview: z.boolean(),
  sourceRevision: z.object({ supersedesFindingId: z.string().uuid(), reason: z.string().min(1) }).optional(),
})

export type FactualPacket = z.infer<typeof FactualPacketSchema>

const UF_LIST = new Set([
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
])

const KNOWN_BANCAS = [
  'Instituto AOCP', 'Instituto Consulplan', 'Cebraspe', 'CESPE', 'FGV', 'Vunesp',
  'FCC', 'IBFC', 'IDECAN', 'AOCP', 'Consulplan', 'Quadrix', 'IADES',
  'FUNDATEC', 'Idecan', 'Fadesp', 'UPENET', 'CETREDE', 'NUCEPE',
]

export function detectRectificationPhase(text: string, fallbackPhase: FactualPhase = 'outro'): { fase: FactualPhase; isRectification: boolean } {
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/\b(suspensao|suspenso|suspensa|cancelado|cancelada|anulado|anulada)\b/u.test(normalized)) {
    return { fase: 'suspensao', isRectification: true }
  }
  if (/\b(retificacao|retificado|retificada|errata|alteracao\s+d[eo]\s+edital)\b/u.test(normalized)) {
    return { fase: 'retificacao', isRectification: true }
  }
  if (/\b(prorrogacao|prorrogado|prorrogada|adiamento|adiado|adiada|novo\s+prazo|reabertura)\b/u.test(normalized)) {
    return { fase: 'adiamento', isRectification: true }
  }
  if (/\b(sai\s+edital|edital\s+publicado|abertas\s+as\s+inscricoes|abre\s+inscricoes)\b/u.test(normalized)) {
    return { fase: 'edital_publicado', isRectification: false }
  }
  if (/\b(banca\s+definida|banca\s+contratada|organizadora\s+definida)\b/u.test(normalized)) {
    return { fase: 'banca_definida', isRectification: false }
  }
  if (/\b(comissao\s+formada|comissao\s+definida)\b/u.test(normalized)) {
    return { fase: 'comissao', isRectification: false }
  }
  if (/\b(autorizad[ao])\b/u.test(normalized)) {
    return { fase: 'autorizacao', isRectification: false }
  }
  if (/\b(resultado\s+final|homologac[ao]|aprovados)\b/u.test(normalized)) {
    return { fase: 'resultado', isRectification: false }
  }
  return { fase: fallbackPhase, isRectification: false }
}

function parseBrInteger(raw: string): number | null {
  const digits = raw.replace(/\./g, '').replace(/[^\d]/g, '')
  if (!digits) return null
  const num = Number.parseInt(digits, 10)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function extractExcerpt(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 60)
  const end = Math.min(text.length, index + length + 90)
  return text.slice(start, end).replace(/\s+/g, ' ').trim()
}

export function extractFactualPacket(input: {
  title: string
  summary?: string | null
  body?: string | null
  sourceUrl?: string | null
  sourceName?: string | null
  publishedAt?: string | null
  collectedAt?: string
  contentHash?: string | null
  hintUf?: string | null
  hintBanca?: string | null
  hintPhase?: FactualPhase
}): FactualPacket {
  const combined = [input.title, input.summary ?? '', input.body ?? ''].filter(Boolean).join('\n')
  const claims: z.infer<typeof FactualClaimSchema>[] = []
  const conflicts: string[] = []
  const unknownFields: string[] = []

  // UF
  let uf: string | null = input.hintUf && UF_LIST.has(input.hintUf.toUpperCase()) ? input.hintUf.toUpperCase() : null
  if (!uf) {
    const ufMatch = combined.match(/\b(?:PM|PC|PP|BM|GCM|CBM)[-\s]?([A-Z]{2})\b/u)
    if (ufMatch && ufMatch[1] && UF_LIST.has(ufMatch[1])) {
      uf = ufMatch[1]
      claims.push({ field: 'uf', value: uf, excerpt: extractExcerpt(combined, ufMatch.index ?? 0, ufMatch[0].length), sourceUrl: input.sourceUrl ?? undefined })
    }
  }
  if (!uf) unknownFields.push('uf')

  // Banca
  let banca: string | null = input.hintBanca ?? null
  if (!banca) {
    for (const candidate of KNOWN_BANCAS) {
      const idx = combined.toLowerCase().indexOf(candidate.toLowerCase())
      if (idx >= 0) {
        banca = candidate
        claims.push({ field: 'banca', value: banca, excerpt: extractExcerpt(combined, idx, candidate.length), sourceUrl: input.sourceUrl ?? undefined })
        break
      }
    }
  }
  if (!banca) unknownFields.push('banca')

  const labeled = (field: string, pattern: RegExp): string | null => {
    const match = combined.match(pattern)
    const value = match?.[1]?.trim()
    if (!match || !value) { unknownFields.push(field); return null }
    claims.push({ field, value, excerpt: extractExcerpt(combined, match.index ?? 0, match[0].length),
      sourceUrl: input.sourceUrl ?? undefined })
    return value
  }
  const orgao = labeled('orgao', /(?:^|\n)\s*(?:órgão|orgao|instituição|instituicao)\s*:\s*([^\n.;]{3,100})/iu)
  const cargo = labeled('cargo', /(?:^|\n)\s*(?:cargo|carreira)\s*:\s*([^\n.;]{3,100})/iu)

  // Vagas (detect conflicting counts in same article!)
  const vagasMatches = [...combined.matchAll(/\b(\d{1,3}(?:\.\d{3})+|\d{1,5})\s+vagas\b/giu)]
  const distinctVagas = [...new Set(vagasMatches.map((m) => parseBrInteger(m[1] ?? '')).filter((n): n is number => n !== null && n > 0))]
  const vagasImediatas = distinctVagas[0] ?? null
  if (vagasMatches[0] && vagasImediatas !== null) {
    claims.push({
      field: 'vagasImediatas',
      value: vagasImediatas,
      excerpt: extractExcerpt(combined, vagasMatches[0].index ?? 0, vagasMatches[0][0].length),
      sourceUrl: input.sourceUrl ?? undefined,
    })
  } else {
    unknownFields.push('vagasImediatas')
  }
  if (distinctVagas.length > 1) {
    conflicts.push(`multiple_vacancy_counts:${distinctVagas.join(',')}`)
  }

  // Cadastro reserva
  const crMatch = combined.match(/\b(cadastro(?:\s+de)?\s+reserva|\bCR\b)\b/iu)
  const cadastroReserva = crMatch ? true : null
  if (crMatch) {
    claims.push({ field: 'cadastroReserva', value: true, excerpt: extractExcerpt(combined, crMatch.index ?? 0, crMatch[0].length), sourceUrl: input.sourceUrl ?? undefined })
  } else {
    unknownFields.push('cadastroReserva')
  }

  // Remuneração
  const remMatch = combined.match(/(?:remunera[cç][aã]o|sal[aá]rio|subs[ií]dio|vencimentos?)[^\n.;]{0,45}?(R\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{2})?)/iu)
  const remuneracao = remMatch?.[1]?.replace(/\s+/g, ' ') ?? null
  if (remMatch && remuneracao) {
    claims.push({ field: 'remuneracao', value: remuneracao, excerpt: extractExcerpt(combined, remMatch.index ?? 0, remMatch[0].length), sourceUrl: input.sourceUrl ?? undefined })
  } else {
    unknownFields.push('remuneracao')
  }

  // Taxa de inscrição
  const taxaMatch = combined.match(/taxa[^.\n]{0,40}(R\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{2})?)/iu)
  const taxa = taxaMatch?.[1]?.replace(/\s+/g, ' ') ?? null
  if (taxaMatch && taxa) {
    claims.push({ field: 'taxa', value: taxa, excerpt: extractExcerpt(combined, taxaMatch.index ?? 0, taxaMatch[0].length), sourceUrl: input.sourceUrl ?? undefined })
  }

  // Datas / prazos (DD/MM/YYYY)
  const dateMatches = [...combined.matchAll(/\b\d{2}\/\d{2}\/20\d{2}\b/gu)].slice(0, 20)
  const prazos = [...new Set(dateMatches.map(m => m[0]))]
  for (const match of dateMatches) {
    const before = combined.slice(Math.max(0, (match.index ?? 0) - 65), match.index).toLowerCase()
    const event = /(?:prova|exame)[^\n.;]{0,35}$/iu.test(before) ? 'prova'
      : /(?:inscri[cç][oõ]es|inscri[cç][aã]o)[^\n.;]{0,35}$/iu.test(before) ? 'inscricao' : 'prazo'
    claims.push({ field: `data:${event}`, value: match[0], excerpt: extractExcerpt(combined, match.index ?? 0, match[0].length),
      sourceUrl: input.sourceUrl ?? undefined })
  }
  if (prazos.length === 0) unknownFields.push('prazos')

  // Phase & rectification
  const { fase, isRectification } = detectRectificationPhase(combined, input.hintPhase ?? 'outro')
  if (fase !== 'outro') claims.push({ field: 'fase', value: fase,
    excerpt: combined.slice(0, 600), sourceUrl: input.sourceUrl ?? undefined })
  if (!input.publishedAt) {
    conflicts.push('missing_published_at')
  }

  const requiresHumanReview = conflicts.length > 0 || isRectification || !input.sourceUrl || !input.publishedAt

  return {
    schemaVersion: 'factual-packet.v1',
    sourceUrl: input.sourceUrl ?? null,
    sourceName: input.sourceName ?? null,
    publishedAt: input.publishedAt ?? null,
    collectedAt: input.collectedAt ?? new Date().toISOString(),
    contentHash: input.contentHash ?? null,
    uf,
    orgao,
    banca,
    cargo,
    vagasImediatas,
    cadastroReserva,
    fase,
    isRectification,
    remuneracao,
    taxa,
    prazos,
    claims: claims.slice(0, 50).map(claim => {
      const offset = combined.indexOf(claim.excerpt)
      const preceding = offset >= 0 ? combined.slice(0, offset + claim.excerpt.length) : ''
      const markers = [...preceding.matchAll(/\[PDF (https:\/\/[^\s]+) · página (\d+) · (?:text|ocr)\]/gu)]
      const marker = markers.at(-1)
      return { ...claim, ...(marker && preceding.length - (marker.index ?? 0) < 12000
        ? { sourceUrl: marker[1], pageRef: `página ${marker[2]}` } : {}), sourceVersionHash: input.contentHash ?? undefined }
    }),
    unknownFields,
    conflicts,
    requiresHumanReview,
  }
}

export function verifyCopyAgainstPacket(copyText: string, packet: FactualPacket): { ok: boolean; issues: string[] } {
  const issues: string[] = []
  const numericTokens = (text: string) => (text.match(/\d+(?:[.,/]\d+)*/gu) ?? [])
    .map(value => /^\d{1,3}(?:\.\d{3})+$/u.test(value) ? value.replace(/\./gu, '') : value)
  const evidenceNumbers = new Set(packet.claims.flatMap(claim => numericTokens(String(claim.value ?? ''))))
  for (const value of new Set(numericTokens(copyText))) {
    if (!evidenceNumbers.has(value)) issues.push(`unverified_number:${value}`)
  }
  const copyPhase = detectRectificationPhase(copyText).fase
  if (copyPhase !== 'outro' && copyPhase !== packet.fase) issues.push(`phase_mismatch:${copyPhase}`)
  for (const name of KNOWN_BANCAS) {
    if (copyText.toLowerCase().includes(name.toLowerCase()) && packet.banca?.toLowerCase() !== name.toLowerCase()) {
      issues.push(`unverified_banca:${name}`)
    }
  }
  if (copyText.includes('—')) {
    issues.push('forbidden_em_dash')
  }
  const copyVagas = [...new Set([...copyText.matchAll(/\b(\d{1,3}(?:\.\d{3})+|\d{1,5})\s+vagas\b/giu)].map((m) => parseBrInteger(m[1] ?? '')).filter((n): n is number => n !== null && n > 0))]
  if (copyVagas.length && packet.vagasImediatas === null) issues.push('unverified_vacancies')
  if (packet.vagasImediatas !== null && copyVagas.some((n) => n !== packet.vagasImediatas)) {
    issues.push(`vacancy_mismatch:copy=${copyVagas.join(',')},source=${packet.vagasImediatas}`)
  }
  const copyDates = [...new Set([...copyText.matchAll(/\b\d{2}\/\d{2}\/20\d{2}\b/gu)].map((m) => m[0]))]
  const sourceDates = new Set(packet.prazos)
  for (const dt of copyDates) {
    if (!sourceDates.has(dt)) issues.push(`unverified_date:${dt}`)
    const index = copyText.indexOf(dt)
    const before = copyText.slice(Math.max(0, index - 55), index)
    const event = /(?:prova|exame)[^\n.;]{0,35}$/iu.test(before) ? 'prova'
      : /(?:inscri[cç][oõ]es|inscri[cç][aã]o)[^\n.;]{0,35}$/iu.test(before) ? 'inscricao' : null
    if (event && !packet.claims.some(c => c.value === dt && c.field === `data:${event}`)) issues.push(`date_event_mismatch:${event}:${dt}`)
  }
  for (const money of copyText.match(/R\$\s*\d{1,3}(?:\.\d{3})*(?:,\d{2})?/gu) ?? []) {
    if (![packet.remuneracao, packet.taxa].some(v => v?.replace(/\s/gu, '') === money.replace(/\s/gu, ''))) issues.push(`unverified_amount:${money}`)
  }
  return { ok: issues.length === 0, issues }
}

export function editorialApprovalIssues(copy: string | null, data: unknown): string[] {
  if (!copy?.trim()) return ['copy_required']
  const parsed = FactualPacketSchema.safeParse((data as { factualPacket?: unknown } | null)?.factualPacket)
  if (!parsed.success) return ['factual_packet_required']
  const packet = parsed.data
  if (!packet.sourceUrl || !packet.contentHash || !packet.claims.length || packet.conflicts.length) return ['factual_evidence_required']
  return verifyCopyAgainstPacket(copy, packet).issues
}
