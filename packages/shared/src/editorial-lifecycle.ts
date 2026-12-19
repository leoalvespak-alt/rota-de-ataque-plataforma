import { z } from 'zod'

export const EDITORIAL_STATES = [
  'awaiting_facts',
  'producing',
  'awaiting_review',
  'ready_for_queue',
  'scheduled',
  'dispatching',
  'uncertain_result',
  'published',
  'expired',
  'cancelled',
  'blocked',
  'failed',
] as const

export type EditorialState = (typeof EDITORIAL_STATES)[number]

export const EditorialStateSchema = z.enum(EDITORIAL_STATES)

export const EDITORIAL_STATE_LABELS_PT: Record<EditorialState, string> = {
  awaiting_facts: 'Aguardando fatos',
  producing: 'Em produção',
  awaiting_review: 'Aguardando revisão',
  ready_for_queue: 'Pronto para fila',
  scheduled: 'Agendado',
  dispatching: 'Em envio',
  uncertain_result: 'Resultado incerto',
  published: 'Publicado',
  expired: 'Expirado',
  cancelled: 'Cancelado',
  blocked: 'Bloqueado',
  failed: 'Falhou',
}

export const EDITORIAL_COMMANDS = [
  'decide_pauta',
  'generate_draft',
  'edit',
  'approve',
  'reject',
  'schedule',
  'reschedule',
  'cancel',
  'confirm_assisted_publish',
  'revalidate',
  'block',
  'expire',
  'dispatch',
  'mark_uncertain',
  'confirm_published',
  'mark_failed',
] as const

export type EditorialCommand = (typeof EDITORIAL_COMMANDS)[number]

export const SENSITIVE_PATCH_STATUSES = new Set([
  'scheduled',
  'published',
  'dispatching',
  'uncertain_result',
  'ready_for_queue',
  'ready',
  'approved',
])

export function isSensitiveCreativeStatus(status: string | null | undefined): boolean {
  if (!status) return false
  return SENSITIVE_PATCH_STATUSES.has(status.trim().toLowerCase())
}

export function projectLegacyStatus(state: EditorialState): string {
  switch (state) {
    case 'awaiting_facts':
      return 'draft'
    case 'producing':
      return 'producing'
    case 'awaiting_review':
      return 'ready_for_approval'
    case 'ready_for_queue':
      return 'ready'
    case 'scheduled':
      return 'scheduled'
    case 'dispatching':
      return 'dispatching'
    case 'uncertain_result':
      return 'uncertain_result'
    case 'published':
      return 'published'
    case 'expired':
      return 'expired'
    case 'cancelled':
      return 'cancelled'
    case 'blocked':
      return 'blocked'
    case 'failed':
      return 'failed'
  }
}

export function fromLegacyStatus(status: string | null | undefined, scheduledFor?: Date | string | null, now = new Date()): EditorialState {
  const normalized = (status ?? 'draft').trim().toLowerCase()
  if (normalized === 'published') return 'published'
  if (normalized === 'dispatching') return 'dispatching'
  if (normalized === 'uncertain_result') return 'uncertain_result'
  if (normalized === 'expired') return 'expired'
  if (normalized === 'cancelled' || normalized === 'archived' || normalized === 'rejected') return 'cancelled'
  if (normalized === 'blocked') return 'blocked'
  if (normalized === 'failed') return 'failed'
  if (normalized === 'scheduled') {
    if (scheduledFor) {
      const dt = scheduledFor instanceof Date ? scheduledFor : new Date(scheduledFor)
      if (!Number.isNaN(dt.getTime()) && dt.getTime() < now.getTime()) {
        return 'expired'
      }
    }
    return 'scheduled'
  }
  if (normalized === 'ready' || normalized === 'ready_for_queue') return 'ready_for_queue'
  if (normalized === 'approved' || normalized === 'ready_for_approval' || normalized === 'needs_revision' || normalized === 'awaiting_review') {
    return 'awaiting_review'
  }
  if (normalized === 'producing' || normalized === 'generating') return 'producing'
  return 'awaiting_facts'
}

export function isValidIanaTimezone(tz: string | null | undefined): boolean {
  if (!tz || !tz.trim()) return false
  try {
    Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(new Date())
    return true
  } catch {
    return false
  }
}

export function channelRequiresVisualMedia(channel: string | null | undefined, format: string | null | undefined): boolean {
  const ch = (channel ?? '').trim().toLowerCase()
  const fmt = (format ?? '').trim().toLowerCase()
  if (ch === 'threads') return false
  if (ch === 'instagram' || ch === 'feed' || ch === 'stories') return true
  return fmt === 'carrossel' || fmt === 'carousel' || fmt === 'stories' || fmt === 'feed' || fmt === 'static' || fmt === 'estatico'
}

const ALLOWED_SOURCE_STATES: Record<EditorialCommand, ReadonlySet<EditorialState>> = {
  decide_pauta: new Set(['awaiting_facts', 'blocked', 'expired']),
  generate_draft: new Set(['awaiting_facts', 'producing', 'blocked']),
  edit: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled', 'blocked', 'expired', 'failed']),
  approve: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'blocked']),
  reject: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled', 'blocked']),
  schedule: new Set(['awaiting_review', 'ready_for_queue', 'expired', 'blocked', 'failed']),
  reschedule: new Set(['scheduled', 'ready_for_queue', 'expired', 'blocked', 'failed']),
  cancel: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled', 'blocked', 'expired', 'failed']),
  confirm_assisted_publish: new Set(['awaiting_review', 'ready_for_queue', 'scheduled', 'uncertain_result', 'expired']),
  revalidate: new Set(['expired', 'blocked', 'failed', 'awaiting_review', 'ready_for_queue']),
  block: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled']),
  expire: new Set(['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled', 'blocked']),
  dispatch: new Set(['scheduled']),
  mark_uncertain: new Set(['dispatching', 'scheduled']),
  confirm_published: new Set(['dispatching', 'uncertain_result', 'scheduled']),
  mark_failed: new Set(['dispatching', 'scheduled', 'producing']),
}

export interface TransitionValidationInput {
  currentState: EditorialState
  currentRevision: number
  expectedRevision?: number
  command: EditorialCommand
  approvedBy?: string | null
  approvedRevision?: number | null
  channel?: string | null
  format?: string | null
  accountId?: string | null
  hasMedia?: boolean
  isExpired?: boolean
  scheduledFor?: string | Date | null
  timezone?: string | null
  categoryValid?: boolean
  reason?: string | null
  confirmation?: {
    externalId?: string | null
    permalink?: string | null
    evidenceNote?: string | null
  } | null
  now?: Date
}

export type TransitionValidationResult =
  | {
      ok: true
      nextState: EditorialState
      legacyStatus: string
      nextRevision: number
      invalidatesApproval: boolean
    }
  | {
      ok: false
      status: 400 | 409
      code: string
      message: string
    }

export function validateEditorialTransition(input: TransitionValidationInput): TransitionValidationResult {
  const now = input.now ?? new Date()

  if (input.expectedRevision !== undefined && input.expectedRevision !== input.currentRevision) {
    return {
      ok: false,
      status: 409,
      code: 'revision_conflict',
      message: `Conflito de revisão: esperada ${input.expectedRevision}, atual ${input.currentRevision}.`,
    }
  }

  const allowedSources = ALLOWED_SOURCE_STATES[input.command]
  if (!allowedSources.has(input.currentState)) {
    return {
      ok: false,
      status: 409,
      code: 'invalid_state_transition',
      message: `Comando '${input.command}' não permitido no estado '${input.currentState}'.`,
    }
  }

  switch (input.command) {
    case 'decide_pauta':
    case 'generate_draft':
      return {
        ok: true,
        nextState: input.command === 'decide_pauta' ? 'producing' : 'awaiting_review',
        legacyStatus: projectLegacyStatus(input.command === 'decide_pauta' ? 'producing' : 'awaiting_review'),
        nextRevision: input.currentRevision + 1,
        invalidatesApproval: true,
      }

    case 'edit': {
      const wasApproved = input.approvedRevision !== null && input.approvedRevision !== undefined
      const nextState: EditorialState =
        input.currentState === 'scheduled' || input.currentState === 'ready_for_queue'
          ? 'awaiting_review'
          : input.currentState === 'awaiting_facts'
            ? 'awaiting_review'
            : input.currentState
      return {
        ok: true,
        nextState,
        legacyStatus: projectLegacyStatus(nextState),
        nextRevision: input.currentRevision + 1,
        invalidatesApproval: wasApproved || input.currentState === 'scheduled' || input.currentState === 'ready_for_queue',
      }
    }

    case 'approve':
      return {
        ok: true,
        nextState: 'ready_for_queue',
        legacyStatus: projectLegacyStatus('ready_for_queue'),
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'reject':
      return {
        ok: true,
        nextState: 'awaiting_review',
        legacyStatus: 'needs_revision',
        nextRevision: input.currentRevision + 1,
        invalidatesApproval: true,
      }

    case 'schedule':
    case 'reschedule': {
      if (input.isExpired) {
        return { ok: false, status: 409, code: 'pauta_expired', message: 'Pauta expirada exige revalidação antes de agendar.' }
      }
      if (input.categoryValid === false) {
        return { ok: false, status: 409, code: 'invalid_category', message: 'Categoria editorial inválida ou fora de vigência.' }
      }
      const approvalValid = Boolean(input.approvedBy) && input.approvedRevision === input.currentRevision
      if (!approvalValid) {
        return { ok: false, status: 409, code: 'approval_required', message: 'Aprovação válida na revisão atual é obrigatória antes de agendar.' }
      }
      if (!input.channel || !input.format) {
        return { ok: false, status: 400, code: 'channel_and_format_required', message: 'Canal e formato são obrigatórios para agendar.' }
      }
      if (!input.accountId) {
        return { ok: false, status: 409, code: 'account_required', message: 'Selecione uma conta de destino válida antes de agendar.' }
      }
      if (channelRequiresVisualMedia(input.channel, input.format) && !input.hasMedia) {
        return { ok: false, status: 409, code: 'media_required', message: 'Arte/mídia verificada é obrigatória para agendar este formato.' }
      }
      if (!input.scheduledFor) {
        return { ok: false, status: 400, code: 'scheduled_for_required', message: 'Data e hora de agendamento são obrigatórias.' }
      }
      const targetDate = input.scheduledFor instanceof Date ? input.scheduledFor : new Date(input.scheduledFor)
      if (Number.isNaN(targetDate.getTime()) || targetDate.getTime() <= now.getTime()) {
        return { ok: false, status: 400, code: 'scheduled_for_must_be_future', message: 'O agendamento exige data e horário futuros.' }
      }
      if (!isValidIanaTimezone(input.timezone ?? 'America/Sao_Paulo')) {
        return { ok: false, status: 400, code: 'invalid_timezone', message: 'Fuso horário inválido.' }
      }
      return {
        ok: true,
        nextState: 'scheduled',
        legacyStatus: 'scheduled',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }
    }

    case 'cancel':
      if (!input.reason || !input.reason.trim()) {
        return { ok: false, status: 400, code: 'cancel_reason_required', message: 'Informe o motivo do cancelamento.' }
      }
      return {
        ok: true,
        nextState: 'cancelled',
        legacyStatus: 'cancelled',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'confirm_assisted_publish':
    case 'confirm_published': {
      const hasEvidence = Boolean(
        input.confirmation?.externalId?.trim() ||
        input.confirmation?.permalink?.trim() ||
        input.confirmation?.evidenceNote?.trim(),
      )
      if (!hasEvidence) {
        return {
          ok: false,
          status: 400,
          code: 'publication_confirmation_required',
          message: 'Publicação exige identificador externo, permalink ou comprovante registrado.',
        }
      }
      return {
        ok: true,
        nextState: 'published',
        legacyStatus: 'published',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }
    }

    case 'revalidate':
      return {
        ok: true,
        nextState: 'awaiting_review',
        legacyStatus: 'ready_for_approval',
        nextRevision: input.currentRevision + 1,
        invalidatesApproval: true,
      }

    case 'block':
      return {
        ok: true,
        nextState: 'blocked',
        legacyStatus: 'blocked',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'expire':
      return {
        ok: true,
        nextState: 'expired',
        legacyStatus: 'expired',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'dispatch':
      return {
        ok: true,
        nextState: 'dispatching',
        legacyStatus: 'dispatching',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'mark_uncertain':
      return {
        ok: true,
        nextState: 'uncertain_result',
        legacyStatus: 'uncertain_result',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }

    case 'mark_failed':
      return {
        ok: true,
        nextState: 'failed',
        legacyStatus: 'failed',
        nextRevision: input.currentRevision,
        invalidatesApproval: false,
      }
  }
}
