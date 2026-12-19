/**
 * copy-matrix.ts
 * Doutrina editorial unificada ancorada ao snapshot aprovado da skill
 * `rota-social-criativos` (hash db63969140f529b8036fcff21217fa1a871284c634afd7067fb854253c7c89ce).
 * Mantém COPY_MATRIX_V1 para leitores legados enquanto expõe ROTA_COPY_DOCTRINE_V2.
 */
export const ROTA_SKILL_SNAPSHOT_HASH = 'db63969140f529b8036fcff21217fa1a871284c634afd7067fb854253c7c89ce' as const
export const COPY_MATRIX_VERSION = 'copy-doctrine.v2' as const

export const ROTA_COPY_DOCTRINE_V2 = {
  version: COPY_MATRIX_VERSION,
  skillSnapshotHash: ROTA_SKILL_SNAPSHOT_HASH,
  regras_globais: {
    idioma: 'pt-BR',
    proibido_travessao: true,
    proibido_numeracao_cards: true,
    max_logos_por_criativo: 1,
    cta_orientacao: 'Escolha um CTA proporcional e coerente com a pauta (ex.: consultar o edital oficial, salvar o checklist, comentar uma dúvida ou conhecer o plano quando pertinente). Nunca force CTA fixo de BIO em toda notícia.',
    canvas: {
      feed: { width: 1080, height: 1350 },
      carrossel: { width: 1080, height: 1350 },
      story: { width: 1080, height: 1920, safeTopPx: 250, safeBottomPx: 200 },
    },
    pisos_px: { titulo: 67, corpo_preferencial: 30, minimo_absoluto: 20 },
    fatos_obrigatorios: 'Toda alegação factual (datas, vagas, remuneração, banca, taxa, retificação) deve derivar do pacote factual fornecido. Se faltar prova, registre a lacuna e não invente.',
  },
  tipos: {
    noticia: {
      copy: 'O que mudou, fonte e data, grau de confirmação e efeito prático para quem estuda. Destaque retificações ou suspensões explicitamente.',
      formatos_permitidos: ['estatico', 'carrossel', 'story'],
    },
    prova_social: {
      copy: 'Caso real autorizado, contexto, fonte e limites; sem depoimento, resultado ou métrica inventados. Exige revisão humana.',
      formatos_permitidos: ['estatico', 'carrossel'],
    },
    feature: {
      copy: 'Recurso demonstrado, benefício específico e evidência real da interface. Exige revisão humana.',
      formatos_permitidos: ['estatico', 'carrossel', 'story'],
    },
    educativo: {
      copy: 'Critério, passo aplicável, exemplo e condição de uso. Exige revisão humana.',
      formatos_permitidos: ['carrossel', 'estatico', 'story'],
    },
  },
  templates: {
    estatico: ['SqCover', 'fd-headline'],
    carrossel: ['CrCover', 'CrSlide', 'CrFact', 'CrList', 'CrCta'],
    story: ['PtCover', 'PtContent', 'PtCta', 'st-headline'],
  },
} as const

export const COPY_MATRIX_V1 = ROTA_COPY_DOCTRINE_V2
