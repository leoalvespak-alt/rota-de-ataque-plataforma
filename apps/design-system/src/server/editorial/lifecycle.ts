import { z } from 'zod'
import {
  EDITORIAL_STATES,
  SENSITIVE_PATCH_STATUSES,
  validateEditorialTransition,
  type EditorialCommand,
  type EditorialState,
  type TransitionValidationResult,
} from '../../../../../packages/shared/src/editorial-lifecycle.ts'

/**
 * O Design System não pode importar `apps/web` nem `workers` (regra do monorepo) e
 * `packages/shared` é publicado por `dist`, então este módulo importa o contrato
 * canônico direto do arquivo-fonte e NÃO reimplementa nenhuma regra de transição.
 * A paridade entre os dois pontos de entrada é coberta por teste dedicado.
 */
export const DESIGN_EDITORIAL_STATES = EDITORIAL_STATES
export type DesignEditorialState = EditorialState

export const DESIGN_EDITORIAL_COMMANDS = [
  'edit',
  'approve',
  'reject',
  'schedule',
  'reschedule',
  'cancel',
  'confirm_assisted_publish',
  'revalidate',
  'block',
] as const satisfies readonly EditorialCommand[]

export type DesignEditorialCommand = (typeof DESIGN_EDITORIAL_COMMANDS)[number]

export const SENSITIVE_CREATIVE_STATUSES = SENSITIVE_PATCH_STATUSES

export const EditorialCommandSchema = z.object({
  command: z.enum(DESIGN_EDITORIAL_COMMANDS),
  expectedRevision: z.number().int().positive().optional(),
  title: z.string().trim().min(1).max(300).optional(),
  caption: z.string().trim().max(8000).optional(),
  channel: z.string().trim().min(1).max(50).optional(),
  format: z.string().trim().min(1).max(50).optional(),
  accountId: z.string().uuid().nullable().optional(),
  scheduledFor: z.string().datetime().nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  reason: z.string().trim().max(1000).optional(),
  confirmation: z.object({
    externalId: z.string().trim().max(255).optional(),
    permalink: z.string().url().max(2048).optional(),
    evidenceNote: z.string().trim().max(1000).optional(),
  }).optional(),
}).strict()

export function validateDesignCreativeCommand(input: {
  currentState: string
  currentRevision: number
  command: z.infer<typeof EditorialCommandSchema>
  approvedBy: string | null
  approvedRevision: number | null
  accountId: string | null
  channel: string | null
  format: string | null
  hasMedia: boolean
  categoryValid?: boolean
  now?: Date
}): TransitionValidationResult {
  return validateEditorialTransition({
    currentState: input.currentState as EditorialState,
    currentRevision: input.currentRevision,
    expectedRevision: input.command.expectedRevision,
    command: input.command.command,
    approvedBy: input.approvedBy,
    approvedRevision: input.approvedRevision,
    channel: input.command.channel ?? input.channel,
    format: input.command.format ?? input.format,
    accountId: input.command.accountId !== undefined ? input.command.accountId : input.accountId,
    hasMedia: input.hasMedia,
    // Item expirado precisa de `revalidate` antes de voltar à fila (etapa 02.5 / 08.2).
    isExpired: input.currentState === 'expired',
    scheduledFor: input.command.scheduledFor ?? null,
    timezone: input.command.timezone ?? 'America/Sao_Paulo',
    categoryValid: input.categoryValid,
    reason: input.command.reason ?? null,
    confirmation: input.command.confirmation ?? null,
    now: input.now,
  })
}
