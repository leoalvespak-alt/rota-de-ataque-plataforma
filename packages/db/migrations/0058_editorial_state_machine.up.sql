BEGIN;

ALTER TABLE editorial.unified_creatives
  ADD COLUMN IF NOT EXISTS revision integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS editorial_state text NOT NULL DEFAULT 'awaiting_facts',
  ADD COLUMN IF NOT EXISTS approved_revision integer,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_reason text,
  ADD COLUMN IF NOT EXISTS state_reason text,
  ADD COLUMN IF NOT EXISTS finding_id uuid,
  ADD COLUMN IF NOT EXISTS external_permalink text,
  ADD COLUMN IF NOT EXISTS published_evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS design_project_id uuid,
  ADD COLUMN IF NOT EXISTS media_manifest jsonb NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'editorial.unified_creatives'::regclass
      AND conname = 'unified_creatives_editorial_state_check'
  ) THEN
    ALTER TABLE editorial.unified_creatives
      ADD CONSTRAINT unified_creatives_editorial_state_check
      CHECK (editorial_state IN (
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
        'failed'
      ));
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS unified_creatives_editorial_state_idx
  ON editorial.unified_creatives (editorial_state, scheduled_for);

CREATE INDEX IF NOT EXISTS unified_creatives_finding_idx
  ON editorial.unified_creatives (finding_id)
  WHERE finding_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS editorial.editorial_state_transitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id uuid NOT NULL REFERENCES editorial.unified_creatives(id) ON DELETE CASCADE,
  from_state text,
  to_state text NOT NULL,
  command text NOT NULL,
  actor_id text NOT NULL,
  revision integer NOT NULL,
  reason text,
  destination text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS editorial_state_transitions_creative_idx
  ON editorial.editorial_state_transitions (creative_id, created_at DESC);

GRANT SELECT, INSERT ON editorial.editorial_state_transitions TO prospector_app;
GRANT SELECT ON editorial.editorial_state_transitions TO prospector_reader;

-- Backfill canonical editorial_state, finding_id, approval revision, and legacy triage reasons
UPDATE editorial.unified_creatives
SET
  finding_id = CASE
    WHEN finding_id IS NOT NULL THEN finding_id
    WHEN (copy_data->>'findingId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN (copy_data->>'findingId')::uuid
    ELSE NULL
  END,
  approved_revision = CASE
    WHEN approved_by IS NOT NULL THEN revision
    ELSE approved_revision
  END,
  editorial_state = CASE
    WHEN status = 'published' THEN 'published'
    WHEN status = 'dispatching' THEN 'dispatching'
    WHEN status = 'uncertain_result' THEN 'uncertain_result'
    WHEN status IN ('cancelled', 'archived', 'rejected') THEN 'cancelled'
    WHEN status = 'failed' THEN 'failed'
    WHEN status = 'blocked' THEN 'blocked'
    WHEN status = 'expired' THEN 'expired'
    WHEN status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for < now() THEN 'expired'
    WHEN status = 'scheduled' THEN 'scheduled'
    WHEN status IN ('ready', 'ready_for_queue') THEN 'ready_for_queue'
    WHEN status IN ('approved', 'ready_for_approval', 'needs_revision', 'awaiting_review') THEN 'awaiting_review'
    WHEN status IN ('producing', 'generating') THEN 'producing'
    ELSE 'awaiting_facts'
  END,
  state_reason = CASE
    WHEN status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for < now() THEN 'expired_schedule'
    WHEN status = 'published' AND ig_media_id IS NULL AND external_id IS NULL THEN 'awaiting_confirmation'
    ELSE state_reason
  END,
  blocked_reason = CASE
    WHEN status IN ('ready', 'ready_for_queue', 'scheduled') AND (
      (scheduled_for IS NOT NULL AND scheduled_for < now())
      OR account_id IS NULL
      OR (channel = 'instagram' AND media_asset_ref IS NULL AND jsonb_array_length(media_manifest) = 0)
    ) THEN CONCAT_WS(',',
      CASE WHEN scheduled_for IS NOT NULL AND scheduled_for < now() THEN 'expired_schedule' END,
      CASE WHEN account_id IS NULL THEN 'missing_account' END,
      CASE WHEN channel = 'instagram' AND media_asset_ref IS NULL AND jsonb_array_length(media_manifest) = 0 THEN 'missing_media' END
    )
    ELSE blocked_reason
  END,
  published_evidence = CASE
    WHEN status = 'published' AND (ig_media_id IS NOT NULL OR external_id IS NOT NULL) AND published_evidence = '{}'::jsonb
      THEN jsonb_strip_nulls(jsonb_build_object(
        'externalId', COALESCE(ig_media_id, external_id),
        'source', 'legacy_backfill',
        'publishedAt', published_at
      ))
    ELSE published_evidence
  END;

CREATE OR REPLACE VIEW public.unified_creatives AS SELECT * FROM editorial.unified_creatives;
CREATE OR REPLACE VIEW design.unified_creatives AS SELECT * FROM editorial.unified_creatives;

ALTER TABLE public.radar_findings
  ADD COLUMN IF NOT EXISTS snooze_until timestamptz,
  ADD COLUMN IF NOT EXISTS snooze_reason text,
  ADD COLUMN IF NOT EXISTS dismiss_reason text,
  ADD COLUMN IF NOT EXISTS last_revalidated_at timestamptz,
  ADD COLUMN IF NOT EXISTS decision_actor text,
  ADD COLUMN IF NOT EXISTS decided_at timestamptz;

ALTER TABLE public.radar_findings
  DROP CONSTRAINT IF EXISTS radar_findings_action_status_check;

ALTER TABLE public.radar_findings
  ADD CONSTRAINT radar_findings_action_status_check
  CHECK (action_status IN ('pending', 'approved', 'dismissed', 'snoozed', 'draft_created'));

CREATE INDEX IF NOT EXISTS radar_findings_snooze_idx
  ON public.radar_findings (snooze_until)
  WHERE action_status = 'snoozed';

COMMIT;
