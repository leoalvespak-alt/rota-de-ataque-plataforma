import { createDatabase } from '@plataforma/db'
import { EDITORIAL_COMMANDS } from '@plataforma/shared'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, invalidRequestResponse } from '@/lib/api-errors'
import { applyEditorialCommand } from '@/lib/editorial-command'
import { requireRole } from '@/lib/permissions'

const BodySchema = z.object({
  command: z.enum(EDITORIAL_COMMANDS),
  expectedRevision: z.number().int().positive().optional(),
  title: z.string().trim().min(1).max(300).optional(),
  caption: z.string().trim().max(8000).optional(),
  channel: z.enum(['instagram', 'threads', 'feed', 'stories']).optional(),
  format: z.string().trim().min(1).max(50).optional(),
  accountId: z.string().uuid().nullable().optional(),
  scheduledFor: z.string().datetime().nullable().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  reason: z.string().trim().max(1000).optional(),
  visualConfirmed: z.boolean().optional(),
  confirmation: z.object({
    externalId: z.string().trim().max(255).optional(),
    permalink: z.string().url().max(2048).optional(),
    evidenceNote: z.string().trim().max(1000).optional(),
  }).optional(),
}).strict()

const IdSchema = z.string().uuid()

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>
  try { user = await requireRole('operator') } catch (error) { return apiErrorResponse(error) }
  const id = IdSchema.safeParse((await params).id)
  const parsed = BodySchema.safeParse(await request.json().catch(() => null))
  if (!id.success || !parsed.success) {
    return invalidRequestResponse('invalid_request')
  }

  // Identidade estável do operador; nenhum dado pessoal entra na trilha editorial.
  const actorId = user.id ?? 'operator-unknown'
  try {
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const result = await applyEditorialCommand(pool, { creativeId: id.data, actorId, body: parsed.data })
    if (!result.ok) {
      return NextResponse.json(
        {
          error: result.code,
          message: result.message,
          currentState: result.currentState,
          currentRevision: result.currentRevision,
        },
        { status: result.status },
      )
    }
    return NextResponse.json({
      item: result.item,
      editorialState: result.editorialState,
      revision: result.revision,
      scheduledTaskKey: result.scheduledTaskKey,
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
