import { describe, expect, it } from 'vitest'
import {
  fromLegacyStatus,
  isSensitiveCreativeStatus,
  projectLegacyStatus,
  validateEditorialTransition,
} from './editorial-lifecycle.js'

describe('editorial lifecycle state machine', () => {
  it('recusa aprovação de estados bloqueados ou sem fatos', () => {
    for (const currentState of ['blocked', 'awaiting_facts', 'producing'] as const) {
      expect(validateEditorialTransition({ currentState, currentRevision: 1, expectedRevision: 1, command: 'approve' }))
        .toMatchObject({ ok: false, code: 'invalid_state_transition' })
    }
  })
  const future = new Date(Date.now() + 3_600_000).toISOString()
  const past = new Date(Date.now() - 3_600_000).toISOString()

  it('recusa conflito de revisão explicitamente com HTTP 409', () => {
    const res = validateEditorialTransition({
      currentState: 'awaiting_review',
      currentRevision: 3,
      expectedRevision: 2,
      command: 'approve',
    })
    expect(res).toEqual({
      ok: false,
      status: 409,
      code: 'revision_conflict',
      message: expect.stringContaining('esperada 2, atual 3'),
    })
  })

  it('invalida aprovação anterior ao editar uma peça aprovada ou agendada', () => {
    const res = validateEditorialTransition({
      currentState: 'scheduled',
      currentRevision: 2,
      expectedRevision: 2,
      command: 'edit',
      approvedBy: 'op@rota.com',
      approvedRevision: 2,
    })
    expect(res).toEqual({
      ok: true,
      nextState: 'awaiting_review',
      legacyStatus: 'ready_for_approval',
      nextRevision: 3,
      invalidatesApproval: true,
    })
  })

  it('exige data futura, fuso, mídia, conta e aprovação na revisão atual para agendar', () => {
    expect(
      validateEditorialTransition({
        currentState: 'ready_for_queue',
        currentRevision: 2,
        command: 'schedule',
        approvedBy: 'op@rota.com',
        approvedRevision: 1,
        channel: 'instagram',
        format: 'feed',
        accountId: 'acc-1',
        hasMedia: true,
        scheduledFor: future,
        timezone: 'America/Sao_Paulo',
      }),
    ).toMatchObject({ ok: false, status: 409, code: 'approval_required' })

    expect(
      validateEditorialTransition({
        currentState: 'ready_for_queue',
        currentRevision: 2,
        command: 'schedule',
        approvedBy: 'op@rota.com',
        approvedRevision: 2,
        channel: 'instagram',
        format: 'carrossel',
        accountId: 'acc-1',
        hasMedia: false,
        scheduledFor: future,
        timezone: 'America/Sao_Paulo',
      }),
    ).toMatchObject({ ok: false, status: 409, code: 'media_required' })

    expect(
      validateEditorialTransition({
        currentState: 'ready_for_queue',
        currentRevision: 2,
        command: 'schedule',
        approvedBy: 'op@rota.com',
        approvedRevision: 2,
        channel: 'instagram',
        format: 'carrossel',
        accountId: 'acc-1',
        hasMedia: true,
        scheduledFor: past,
        timezone: 'America/Sao_Paulo',
      }),
    ).toMatchObject({ ok: false, status: 400, code: 'scheduled_for_must_be_future' })

    expect(
      validateEditorialTransition({
        currentState: 'ready_for_queue',
        currentRevision: 2,
        command: 'schedule',
        approvedBy: 'op@rota.com',
        approvedRevision: 2,
        channel: 'instagram',
        format: 'carrossel',
        accountId: 'acc-1',
        hasMedia: true,
        scheduledFor: future,
        timezone: 'America/Sao_Paulo',
      }),
    ).toEqual({
      ok: true,
      nextState: 'scheduled',
      legacyStatus: 'scheduled',
      nextRevision: 2,
      invalidatesApproval: false,
    })
  })

  it('exige confirmação registrada para publicar e motivo para cancelar', () => {
    expect(
      validateEditorialTransition({
        currentState: 'scheduled',
        currentRevision: 1,
        command: 'confirm_assisted_publish',
        confirmation: {},
      }),
    ).toMatchObject({ ok: false, status: 400, code: 'publication_confirmation_required' })

    expect(
      validateEditorialTransition({
        currentState: 'scheduled',
        currentRevision: 1,
        command: 'confirm_assisted_publish',
        confirmation: { permalink: 'https://instagram.com/p/123' },
      }),
    ).toMatchObject({ ok: true, nextState: 'published', legacyStatus: 'published' })

    expect(
      validateEditorialTransition({
        currentState: 'scheduled',
        currentRevision: 1,
        command: 'cancel',
        reason: '',
      }),
    ).toMatchObject({ ok: false, status: 400, code: 'cancel_reason_required' })
  })

  it('recusa comandos fora do estado de origem permitido', () => {
    expect(
      validateEditorialTransition({ currentState: 'published', currentRevision: 4, command: 'approve' }),
    ).toMatchObject({ ok: false, status: 409, code: 'invalid_state_transition' })
    expect(
      validateEditorialTransition({ currentState: 'published', currentRevision: 4, command: 'edit' }),
    ).toMatchObject({ ok: false, status: 409, code: 'invalid_state_transition' })
    for (const state of ['dispatching', 'uncertain_result'] as const) {
      for (const command of ['approve', 'schedule', 'cancel', 'edit'] as const) {
        expect(
          validateEditorialTransition({ currentState: state, currentRevision: 2, command }),
        ).toMatchObject({ ok: false, code: 'invalid_state_transition' })
      }
    }
    expect(
      validateEditorialTransition({ currentState: 'cancelled', currentRevision: 1, command: 'approve' }),
    ).toMatchObject({ ok: false, code: 'invalid_state_transition' })
  })

  it('bloqueia agendar e reagendar item expirado até haver revalidacao', () => {
    const base = {
      currentState: 'expired' as const,
      currentRevision: 3,
      approvedBy: 'operator-1',
      approvedRevision: 3,
      channel: 'instagram',
      format: 'carrossel',
      accountId: 'acc-1',
      hasMedia: true,
      scheduledFor: future,
      timezone: 'America/Sao_Paulo',
      isExpired: true,
    }
    expect(validateEditorialTransition({ ...base, command: 'schedule' })).toMatchObject({
      ok: false,
      status: 409,
      code: 'pauta_expired',
    })
    expect(validateEditorialTransition({ ...base, command: 'reschedule' })).toMatchObject({
      ok: false,
      status: 409,
      code: 'pauta_expired',
    })
    expect(
      validateEditorialTransition({ currentState: 'expired', currentRevision: 3, command: 'revalidate' }),
    ).toEqual({
      ok: true,
      nextState: 'awaiting_review',
      legacyStatus: 'ready_for_approval',
      nextRevision: 4,
      invalidatesApproval: true,
    })
  })

  it('exige canal, formato, conta, midia, categoria e fuso coerentes', () => {
    const base = {
      currentState: 'ready_for_queue' as const,
      currentRevision: 2,
      approvedBy: 'operator-1',
      approvedRevision: 2,
      accountId: 'acc-1',
      hasMedia: true,
      scheduledFor: future,
      timezone: 'America/Sao_Paulo',
    }
    expect(validateEditorialTransition({ ...base, command: 'schedule', channel: 'instagram' })).toMatchObject({
      ok: false,
      code: 'channel_and_format_required',
    })
    expect(
      validateEditorialTransition({ ...base, command: 'schedule', channel: 'instagram', format: 'carrossel', categoryValid: false }),
    ).toMatchObject({ ok: false, status: 409, code: 'invalid_category' })
    expect(
      validateEditorialTransition({ ...base, command: 'schedule', channel: 'threads', format: 'text', hasMedia: false }),
    ).toMatchObject({ ok: true, nextState: 'scheduled' })
    expect(
      validateEditorialTransition({ ...base, command: 'schedule', channel: 'instagram', format: 'feed', hasMedia: false }),
    ).toMatchObject({ ok: false, code: 'media_required' })
    expect(
      validateEditorialTransition({ ...base, command: 'schedule', channel: 'instagram', format: 'feed', timezone: 'Marte/Olympus' }),
    ).toMatchObject({ ok: false, status: 400, code: 'invalid_timezone' })
    expect(
      validateEditorialTransition({ ...base, command: 'schedule', channel: 'instagram', format: 'feed', accountId: null }),
    ).toMatchObject({ ok: false, status: 409, code: 'account_required' })
  })

  it('projeta estados legados e identifica status sensíveis no PATCH genérico', () => {
    expect(fromLegacyStatus('scheduled', past)).toBe('expired')
    expect(fromLegacyStatus('ready')).toBe('ready_for_queue')
    expect(projectLegacyStatus('ready_for_queue')).toBe('ready')
    expect(isSensitiveCreativeStatus('scheduled')).toBe(true)
    expect(isSensitiveCreativeStatus('published')).toBe(true)
    expect(isSensitiveCreativeStatus('draft')).toBe(false)
  })
})
