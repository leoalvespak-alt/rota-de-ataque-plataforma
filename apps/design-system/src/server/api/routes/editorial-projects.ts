import { Hono } from 'hono'
import { z } from 'zod'
import { projectDocumentSchema } from '@/domain/documents'
import { openEditorialProject, saveEditorialProject } from '@/server/editorial/editorial-projects'
import { pool } from '../db'
import { getAuthenticatedUserId } from '../auth'
import { ApiError } from './helpers'

export const editorialProjectRoutes = new Hono()
  .post('/open', async c => {
    const body = z.object({ deliveryId: z.string().uuid() }).safeParse(await c.req.json().catch(() => null))
    if (!body.success) throw new ApiError(400, 'Entrega inválida.')
    const result = await openEditorialProject(pool, body.data.deliveryId, getAuthenticatedUserId(c))
    if ('error' in result) throw new ApiError(409, result.error)
    return c.json(result.project)
  })
  .put('/:id', async c => {
    const id = z.string().uuid().safeParse(c.req.param('id'))
    const body = z.object({ expectedVersion: z.number().int().positive(), revision: z.number().int().positive(), document: projectDocumentSchema })
      .safeParse(await c.req.json().catch(() => null))
    if (!id.success || !body.success || body.data.document.id !== id.data) throw new ApiError(400, 'Projeto inválido.')
    const version = await saveEditorialProject(pool, id.data, body.data.expectedVersion, body.data.revision, body.data.document, getAuthenticatedUserId(c))
    if (!version) throw new ApiError(409, 'Conflito de revisão do projeto. Reabra a entrega para comparar as versões.')
    return c.json({ documentVersion: version })
  })
