import { createDatabase } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse } from '@/lib/api-errors'
import { readVerifiedCreativeObject } from '@/lib/creative-upload-storage'
import { requireRole } from '@/lib/permissions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string; order: string }> }) {
  try { await requireRole('operator') } catch (error) { return apiErrorResponse(error) }
  const p = await params
  const id = z.string().uuid().safeParse(p.id)
  const order = z.coerce.number().int().min(1).max(10).safeParse(p.order)
  const revision = z.coerce.number().int().positive().safeParse(new URL(request.url).searchParams.get('revision'))
  if (!id.success || !order.success || !revision.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  try {
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const receipt = (await pool.query<{ object_key: string; checksum: string; size_bytes: string; mime_type: string }>(
      `SELECT r.object_key,r.checksum,r.size_bytes,r.mime_type
       FROM editorial.unified_creatives c
       CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.media_manifest)='array' THEN c.media_manifest ELSE '[]'::jsonb END) m
       JOIN design.creative_upload_receipts r ON r.id::text=m->>'receiptId'
       JOIN public.creative_bridge_deliveries d ON d.id=r.delivery_id AND d.variant_id=c.id
       WHERE c.id=$1 AND c.revision=$2 AND r.media_order=$3 AND r.checksum=m->>'checksum'
         AND r.revision <= c.revision AND editorial.has_reviewed_media(c.id,c.revision)`,
      [id.data,revision.data,order.data])).rows[0]
    if (!receipt) return NextResponse.json({ error: 'media_not_found' }, { status: 404 })
    const bytes = await readVerifiedCreativeObject(receipt.object_key, receipt.checksum, Number(receipt.size_bytes))
    return new Response(new Uint8Array(bytes), { headers: { 'content-type': receipt.mime_type, 'cache-control': 'private, no-store' } })
  } catch (error) { return apiErrorResponse(error) }
}
