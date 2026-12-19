import { describe, expect, it } from 'vitest'
import {
  DESIGN_EDITORIAL_STATES,
  validateDesignCreativeCommand,
} from './lifecycle'
import {
  EDITORIAL_STATES,
  validateEditorialTransition,
} from '../../../../../packages/shared/src/editorial-lifecycle.ts'

const future = new Date(Date.now() + 3_600_000).toISOString()

function base(overrides: Partial<Parameters<typeof validateDesignCreativeCommand>[0]> = {}) {
  return {
    currentState: 'awaiting_review',
    currentRevision: 2,
    command: { command: 'approve' as const },
    approvedBy: null,
    approvedRevision: null,
    accountId: 'acc-1',
    channel: 'instagram',
    format: 'carrossel',
    hasMedia: true,
    ...overrides,
  }
}

describe('paridade entre o Design e o contrato canônico de estados', () => {
  it('usa exatamente a mesma lista de estados do pacote compartilhado', () => {
    expect([...DESIGN_EDITORIAL_STATES]).toEqual([...EDITORIAL_STATES])
  })

  it('recusa aprovar ou editar peça já publicada (antes era aceito sem guarda)', () => {
    expect(
      validateDesignCreativeCommand(base({ currentState: 'published', command: { command: 'approve' } })),
    ).toMatchObject({ ok: false, status: 409, code: 'invalid_state_transition' })
    expect(
      validateDesignCreativeCommand(base({ currentState: 'published', command: { command: 'edit', caption: 'x' } })),
    ).toMatchObject({ ok: false, status: 409, code: 'invalid_state_transition' })
  })

  it('delega ao validador canônico em todos os comandos do Design', () => {
    const commands = ['edit', 'approve', 'reject', 'schedule', 'reschedule', 'cancel', 'confirm_assisted_publish', 'revalidate', 'block'] as const
    const states = ['awaiting_facts', 'producing', 'awaiting_review', 'ready_for_queue', 'scheduled', 'dispatching', 'uncertain_result', 'published', 'expired', 'cancelled', 'blocked', 'failed'] as const
    for (const state of states) {
      for (const command of commands) {
        const designResult = validateDesignCreativeCommand(
          base({
            currentState: state,
            approvedBy: command === 'schedule' || command === 'reschedule' ? 'operator-1' : null,
            approvedRevision: command === 'schedule' || command === 'reschedule' ? 2 : null,
            command: {
              command,
              ...(command === 'schedule' || command === 'reschedule'
                ? { scheduledFor: future, timezone: 'America/Sao_Paulo' }
                : {}),
              ...(command === 'cancel' ? { reason: 'fora de vigência' } : {}),
              ...(command === 'confirm_assisted_publish' ? { confirmation: { permalink: 'https://instagram.com/p/1' } } : {}),
            },
          }),
        )
        const canonicalResult = validateEditorialTransition({
          currentState: state,
          currentRevision: 2,
          command,
          approvedBy: command === 'schedule' || command === 'reschedule' ? 'operator-1' : null,
          approvedRevision: command === 'schedule' || command === 'reschedule' ? 2 : null,
          channel: 'instagram',
          format: 'carrossel',
          accountId: 'acc-1',
          hasMedia: true,
          isExpired: state === 'expired',
          scheduledFor: command === 'schedule' || command === 'reschedule' ? future : null,
          timezone: 'America/Sao_Paulo',
          reason: command === 'cancel' ? 'fora de vigência' : null,
          confirmation: command === 'confirm_assisted_publish' ? { permalink: 'https://instagram.com/p/1' } : null,
        })
        expect(designResult).toEqual(canonicalResult)
      }
    }
  })

  it('exige mídia para Instagram, dispensa para Threads e bloqueia item expirado', () => {
    const ready = base({
      currentState: 'ready_for_queue',
      approvedBy: 'operator-1',
      approvedRevision: 2,
      command: { command: 'schedule', scheduledFor: future, timezone: 'America/Sao_Paulo' },
    })
    expect(validateDesignCreativeCommand({ ...ready, hasMedia: false })).toMatchObject({ ok: false, code: 'media_required' })
    expect(validateDesignCreativeCommand({ ...ready, channel: 'threads', format: 'text', hasMedia: false })).toMatchObject({
      ok: true,
      nextState: 'scheduled',
    })
    expect(
      validateDesignCreativeCommand({
        ...ready,
        currentState: 'expired',
        command: { command: 'reschedule', scheduledFor: future, timezone: 'America/Sao_Paulo' },
      }),
    ).toMatchObject({ ok: false, status: 409, code: 'pauta_expired' })
  })

  it('recusa conflito de revisão e agendamento sem aprovação na revisão atual', () => {
    expect(
      validateDesignCreativeCommand(base({ command: { command: 'approve', expectedRevision: 1 } })),
    ).toMatchObject({ ok: false, status: 409, code: 'revision_conflict' })
    expect(
      validateDesignCreativeCommand(
        base({
          currentState: 'ready_for_queue',
          approvedBy: 'operator-1',
          approvedRevision: 1,
          command: { command: 'schedule', scheduledFor: future, timezone: 'America/Sao_Paulo' },
        }),
      ),
    ).toMatchObject({ ok: false, status: 409, code: 'approval_required' })
  })
})
