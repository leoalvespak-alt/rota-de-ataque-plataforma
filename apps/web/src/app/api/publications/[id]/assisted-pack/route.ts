import { createDatabase } from '@plataforma/db'
import JSZip from 'jszip'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse } from '@/lib/api-errors'
import { readVerifiedCreativeObject } from '@/lib/creative-upload-storage'
import { requireRole } from '@/lib/permissions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { await requireRole('operator') } catch (error) { return apiErrorResponse(error) }
  const id = z.string().uuid().safeParse((await params).id)
  const revision = z.coerce.number().int().positive().safeParse(new URL(request.url).searchParams.get('revision'))
  if (!id.success || !revision.success) return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  try {
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const creative = (await pool.query<{
      id: string; revision: number; title: string | null; caption: string | null; channel: string; format: string;
      scheduled_for: string | null; timezone: string | null; facts: unknown; references: unknown; media_count: number; media_valid: boolean
    }>(`SELECT id,revision,title,caption,channel,format,scheduled_for,timezone,
      copy_data->'factualPacket' AS facts,payload->'source_references' AS references,
      CASE WHEN jsonb_typeof(media_manifest)='array' THEN jsonb_array_length(media_manifest) ELSE 0 END AS media_count,
      editorial.has_reviewed_media(id,revision) AS media_valid
      FROM editorial.unified_creatives WHERE id=$1 AND revision=$2`, [id.data,revision.data])).rows[0]
    if (!creative) return NextResponse.json({ error: 'revision_changed' }, { status: 409 })
    if ((creative.media_count > 0 && !creative.media_valid) || creative.media_count > 10) {
      return NextResponse.json({ error: 'media_review_required' }, { status: 409 })
    }
    const receipts = (await pool.query<{
      object_key: string; filename: string; media_order: number; checksum: string; size_bytes: string; alt_text: string | null
    }>(`SELECT r.object_key,r.filename,r.media_order,r.checksum,r.size_bytes,r.alt_text
      FROM editorial.unified_creatives c
      CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(c.media_manifest)='array' THEN c.media_manifest ELSE '[]'::jsonb END) m
      JOIN design.creative_upload_receipts r ON r.id::text=m->>'receiptId'
      JOIN public.creative_bridge_deliveries d ON d.id=r.delivery_id AND d.variant_id=c.id
      WHERE c.id=$1 AND c.revision=$2 AND r.revision <= c.revision ORDER BY r.media_order`,
    [id.data,revision.data])).rows
    if (receipts.length !== creative.media_count || receipts.reduce((total, r) => total + Number(r.size_bytes), 0) > 80 * 1024 * 1024) {
      return NextResponse.json({ error: 'invalid_media_receipts' }, { status: 409 })
    }
    const zip = new JSZip()
    const media = []
    for (const receipt of receipts) {
      const filename = `${String(receipt.media_order).padStart(2, '0')}-${receipt.filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`
      zip.file(filename, await readVerifiedCreativeObject(receipt.object_key, receipt.checksum, Number(receipt.size_bytes)))
      media.push({ order: receipt.media_order, filename, checksum: receipt.checksum, altText: receipt.alt_text })
    }
    const metadata = { id: creative.id, revision: creative.revision, title: creative.title, channel: creative.channel,
      format: creative.format, scheduledFor: creative.scheduled_for, timezone: creative.timezone, caption: creative.caption,
      factualPacket: creative.facts, sourceReferences: creative.references, media }
    zip.file('publicacao.json', JSON.stringify(metadata, null, 2))
    zip.file('legenda.txt', creative.caption ?? '')
    const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'STORE' })
    return new Response(new Uint8Array(bytes), { headers: { 'content-type': 'application/zip',
      'content-disposition': `attachment; filename="pacote-${creative.id}-rev${creative.revision}.zip"`,
      'cache-control': 'private, no-store' } })
  } catch (error) { return apiErrorResponse(error) }
}
