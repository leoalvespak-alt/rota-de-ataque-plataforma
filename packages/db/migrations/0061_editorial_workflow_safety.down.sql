DROP FUNCTION editorial.invalidate_finding_workflows(uuid,text);
DELETE FROM public.news_sources s WHERE s.url='https://inlabs.in.gov/' AND s.portal='dou-inlabs'
  AND s.active=false AND s.disabled_reason='pilot_credentials_required'
  AND NOT EXISTS (SELECT 1 FROM public.news_items n WHERE n.source_id=s.id);
ALTER TABLE public.radar_findings DROP CONSTRAINT radar_finding_not_self_superseded,
  DROP COLUMN source_revision_reason, DROP COLUMN supersedes_finding_id;
DROP TABLE design.editorial_project_versions;
DROP TABLE design.editorial_projects;
ALTER TABLE editorial.publication_attempts
  DROP COLUMN approved_format, DROP COLUMN remote_account_id, DROP COLUMN schedule_generation;
ALTER TABLE editorial.unified_creatives DROP COLUMN schedule_generation;
DROP TABLE editorial.finding_workflows;
DROP FUNCTION editorial.has_reviewed_media(uuid,integer);
DROP TABLE editorial.channel_metric_snapshots;
ALTER TABLE editorial.social_inbox_events DROP COLUMN reply_updated_at, DROP COLUMN reply_requested_by,
  DROP COLUMN reply_external_id, DROP COLUMN reply_state, DROP COLUMN resolution, DROP COLUMN operator_version,
  DROP COLUMN reply_draft, DROP COLUMN operator_notes, DROP COLUMN operator_id;
DELETE FROM editorial.task_schedules WHERE task_name='performance.sync';
DROP FUNCTION editorial.plan_batch_command(uuid,text,text);
