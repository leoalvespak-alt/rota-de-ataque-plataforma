import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createDatabase, editorialTable } from '@plataforma/db'
import { creativeBridgeAssetItemSchema } from '@plataforma/organic-intelligence'
import { requireRole } from '@/lib/permissions'
import { apiErrorResponse, invalidRequestResponse } from '@/lib/api-errors'

type CreativeBridgeAssetItem = ReturnType<typeof creativeBridgeAssetItemSchema.parse>

const AssetItemSchema: z.ZodType<CreativeBridgeAssetItem> = z.object({
  objectId: z.string().min(1).max(512).optional(),
  storageRef: z.string().trim().min(3).max(2048),
  filename: z.string().trim().min(1).max(255),
  order: z.number().int().min(1).max(20),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'video/mp4']),
  // O checksum é sempre o SHA-256 calculado pelo endpoint de upload verificado do Design.
  checksum: z.string().trim().regex(/^[0-9a-f]{64}$/iu, 'checksum deve ser SHA-256 em hexadecimal emitido pelo upload verificado'),
  sizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
  altText: z.string().trim().max(1000).optional(),
}).strict()

const BodySchema = z.object({
  expectedRevision: z.number().int().positive().optional(),
  editorProjectId: z.string().trim().min(1).max(256).optional(),
  copy: z.string().trim().max(16000).optional(),
  caption: z.string().trim().max(8000).optional(),
  // Manifesto obrigatório: não existe mais retorno por referência digitada.
  assets: z.array(AssetItemSchema).min(1).max(20),
}).strict()

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('operator')
    const body = BodySchema.safeParse(await request.json().catch(() => null))
    if (!body.success) return invalidRequestResponse('invalid_request')

    const deliveryId = (await params).id
    const data = body.data
    const sortedAssets = [...data.assets].sort((a, b) => a.order - b.order)
    // Chave idempotente calculada no servidor a partir do conteúdo do manifesto:
    // reenvio idêntico é replay; manifesto diferente cria revisão nova.
    const manifestHash = createHash('sha256')
      .update(sortedAssets.map((asset) => `${asset.order}:${asset.checksum}`).join('|'))
      .digest('hex')
    const idempotencyKey = `bridge-return:${deliveryId}:${manifestHash}`

    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const delivery = (await client.query<{
        id: string
        content_item_id: string
        variant_id: string
        correlation_id: string
        status: string
        returned_asset_id: string | null
        return_payload: { idempotencyKey?: string; assetIds?: string[]; revision?: number } | null
      }>(
        `SELECT id, content_item_id, variant_id, correlation_id, status, returned_asset_id, return_payload
         FROM creative_bridge_deliveries WHERE id = $1 FOR UPDATE`,
        [deliveryId],
      )).rows[0]

      if (!delivery) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'not_found' }, { status: 404 })
      }

      // Idempotent replay: return existing persisted delivery without duplicating assets
      if (delivery.status === 'returned' && delivery.return_payload?.idempotencyKey === idempotencyKey) {
        await client.query('COMMIT')
        return NextResponse.json({
          ok: true,
          replay: true,
          deliveryId: delivery.id,
          assetId: delivery.returned_asset_id,
          assetIds: delivery.return_payload.assetIds ?? (delivery.returned_asset_id ? [delivery.returned_asset_id] : []),
          revision: delivery.return_payload.revision ?? null,
        })
      }

      const creativesTable = editorialTable('unified_creatives')
      const assetsTable = editorialTable('content_assets')
      const transitionsTable = editorialTable('editorial_state_transitions')

      const variant = (await client.query<{
        id: string
        revision: number
        editorial_state: string | null
        status: string
        approved_revision: number | null
      }>(
        `SELECT id, COALESCE(revision, 1) AS revision, editorial_state, status, approved_revision
         FROM ${creativesTable} WHERE id = $1 FOR UPDATE`,
        [delivery.variant_id],
      )).rows[0]

      if (!variant) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'variant_not_found' }, { status: 404 })
      }

      if (data.expectedRevision !== undefined && data.expectedRevision !== Number(variant.revision)) {
        await client.query('ROLLBACK')
        return NextResponse.json(
          { error: 'revision_conflict', message: `Revisão esperada ${data.expectedRevision}, atual ${variant.revision}.` },
          { status: 409 },
        )
      }

      const assetIds: string[] = []
      for (const asset of sortedAssets) {
        const inserted = (await client.query<{ id: string }>(
          `INSERT INTO ${assetsTable}(content_item_id, variant_id, storage_ref, filename, mime_type, width, height, checksum, status, source, created_by)
           VALUES($1, $2, $3, $4, $5, $6, $7, $8, 'pending_review', 'creative_bridge', $9)
           RETURNING id`,
          [
            delivery.content_item_id,
            delivery.variant_id,
            asset.storageRef,
            asset.filename,
            asset.mimeType,
            asset.width,
            asset.height,
            asset.checksum,
            user.id ?? null,
          ],
        )).rows[0]!
        assetIds.push(inserted.id)
      }

      const primaryAsset = sortedAssets[0]!
      const nextRevision = Number(variant.revision) + 1
      const finalCaption = data.caption ?? data.copy ?? null
      const designProjectUuid = data.editorProjectId && /^[0-9a-f-]{36}$/i.test(data.editorProjectId) ? data.editorProjectId : null
      // Identidade estável do operador na trilha; nenhum dado pessoal é persistido aqui.
      const actor = user.id ?? 'operator-unknown'

      const manifestWithIds = sortedAssets.map((asset, idx) => ({
        ...asset,
        assetId: assetIds[idx],
      }))

      // Returning new media/copy always bumps revision and invalidates prior approvals for safety
      await client.query(
        `UPDATE ${creativesTable}
         SET media_asset_ref = $2,
             media_manifest = $3::jsonb,
             caption = COALESCE($4, caption),
             payload = CASE WHEN $4 IS NOT NULL THEN payload || jsonb_build_object('caption', $4) ELSE payload END,
             design_project_id = COALESCE($5::uuid, design_project_id),
             revision = $6,
             editorial_state = 'awaiting_review',
             status = 'ready_for_approval',
             approved_by = NULL,
             approved_revision = NULL,
             approved_at = NULL,
             blocked_reason = NULL,
             state_reason = 'media_returned_from_design',
             updated_at = now()
         WHERE id = $1`,
        [delivery.variant_id, primaryAsset.storageRef, JSON.stringify(manifestWithIds), finalCaption, designProjectUuid, nextRevision],
      )

      await client.query(
        `INSERT INTO ${transitionsTable}(creative_id, from_state, to_state, command, actor_id, revision, reason, metadata)
         VALUES($1, $2, 'awaiting_review', 'edit', $3, $4, 'Retorno de arte e manifesto do Design System', $5::jsonb)`,
        [
          delivery.variant_id,
          variant.editorial_state ?? variant.status,
          actor,
          nextRevision,
          JSON.stringify({ deliveryId: delivery.id, assetIds, assetCount: assetIds.length, invalidatedApproval: variant.approved_revision !== null }),
        ],
      )

      await client.query(
        `UPDATE creative_bridge_deliveries
         SET status = 'returned',
             returned_at = now(),
             returned_asset_id = $2,
             return_payload = $3::jsonb,
             updated_at = now()
         WHERE id = $1`,
        [
          delivery.id,
          assetIds[0]!,
          JSON.stringify({
            idempotencyKey,
            copy: finalCaption,
            editorProjectId: data.editorProjectId ?? null,
            assetIds,
            manifest: manifestWithIds,
            revision: nextRevision,
          }),
        ],
      )

      await client.query(
        `INSERT INTO review_inbox(item_type, item_ref_id, reason, suggested_action, context)
         VALUES('content_variant', $1, 'Nova revisão retornou do Design System e requer aprovação humana', $2::jsonb, $3::jsonb)`,
        [
          delivery.variant_id,
          JSON.stringify({ action: 'approve_instagram_variant', revision: nextRevision }),
          JSON.stringify({ correlationId: delivery.correlation_id, deliveryId: delivery.id, assetIds, revision: nextRevision }),
        ],
      )

      await client.query(
        `INSERT INTO audit_log(actor_id, action, target, after)
         VALUES($1, 'creative_bridge.returned', $2, $3::jsonb)`,
        [actor, delivery.id, JSON.stringify({ correlationId: delivery.correlation_id, assetIds, revision: nextRevision, idempotencyKey })],
      )

      await client.query('COMMIT')
      return NextResponse.json({
        ok: true,
        replay: false,
        assetId: assetIds[0],
        assetIds,
        deliveryId: delivery.id,
        revision: nextRevision,
        editorialState: 'awaiting_review',
      })
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined)
      throw error
    } finally {
      client.release()
    }
  } catch (error) {
    return apiErrorResponse(error)
  }
}
