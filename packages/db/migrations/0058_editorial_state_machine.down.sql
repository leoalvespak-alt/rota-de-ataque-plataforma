BEGIN;

ALTER TABLE public.radar_findings
  DROP CONSTRAINT IF EXISTS radar_findings_action_status_check;

UPDATE public.radar_findings
SET action_status = 'pending'
WHERE action_status IN ('snoozed', 'draft_created');

ALTER TABLE public.radar_findings
  ADD CONSTRAINT radar_findings_action_status_check
  CHECK (action_status IN ('pending', 'approved', 'dismissed'));

DROP INDEX IF EXISTS public.radar_findings_snooze_idx;

ALTER TABLE public.radar_findings
  DROP COLUMN IF EXISTS snooze_until,
  DROP COLUMN IF EXISTS snooze_reason,
  DROP COLUMN IF EXISTS dismiss_reason,
  DROP COLUMN IF EXISTS last_revalidated_at,
  DROP COLUMN IF EXISTS decision_actor,
  DROP COLUMN IF EXISTS decided_at;

DROP TABLE IF EXISTS editorial.editorial_state_transitions;

DROP INDEX IF EXISTS editorial.unified_creatives_editorial_state_idx;
DROP INDEX IF EXISTS editorial.unified_creatives_finding_idx;

DROP VIEW IF EXISTS public.unified_creatives;
DROP VIEW IF EXISTS design.unified_creatives;

ALTER TABLE editorial.unified_creatives
  DROP CONSTRAINT IF EXISTS unified_creatives_editorial_state_check;

ALTER TABLE editorial.unified_creatives
  DROP COLUMN IF EXISTS revision,
  DROP COLUMN IF EXISTS editorial_state,
  DROP COLUMN IF EXISTS approved_revision,
  DROP COLUMN IF EXISTS approved_at,
  DROP COLUMN IF EXISTS blocked_reason,
  DROP COLUMN IF EXISTS state_reason,
  DROP COLUMN IF EXISTS finding_id,
  DROP COLUMN IF EXISTS external_permalink,
  DROP COLUMN IF EXISTS published_evidence,
  DROP COLUMN IF EXISTS design_project_id,
  DROP COLUMN IF EXISTS media_manifest;

CREATE VIEW public.unified_creatives AS SELECT * FROM editorial.unified_creatives;
CREATE VIEW design.unified_creatives AS SELECT * FROM editorial.unified_creatives;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.unified_creatives, design.unified_creatives TO prospector_app;
GRANT SELECT ON public.unified_creatives, design.unified_creatives TO prospector_reader;

COMMIT;
