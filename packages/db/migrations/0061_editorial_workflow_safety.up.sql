ALTER TABLE editorial.unified_creatives ADD COLUMN schedule_generation uuid;
ALTER TABLE editorial.publication_attempts
  ADD COLUMN schedule_generation uuid,
  ADD COLUMN remote_account_id text,
  ADD COLUMN approved_format text;

CREATE TABLE design.editorial_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL UNIQUE REFERENCES public.creative_bridge_deliveries(id),
  editorial_revision integer NOT NULL CHECK (editorial_revision > 0),
  document_version integer NOT NULL DEFAULT 1 CHECK (document_version > 0),
  document jsonb NOT NULL,
  owner_id text,
  updated_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE design.editorial_project_versions (
  project_id uuid NOT NULL REFERENCES design.editorial_projects(id),
  document_version integer NOT NULL,
  editorial_revision integer NOT NULL,
  document jsonb NOT NULL,
  updated_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_id, document_version)
);
GRANT SELECT, INSERT, UPDATE ON design.editorial_projects TO prospector_app;
GRANT SELECT, INSERT ON design.editorial_project_versions TO prospector_app;
GRANT SELECT ON design.editorial_projects, design.editorial_project_versions TO prospector_reader;

CREATE TABLE editorial.finding_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id uuid NOT NULL REFERENCES public.radar_findings(id),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  opportunity_id uuid NOT NULL REFERENCES public.content_opportunities(id),
  content_item_id uuid NOT NULL REFERENCES editorial.content_items(id),
  creative_id uuid NOT NULL REFERENCES editorial.unified_creatives(id),
  slot_decision_id uuid REFERENCES editorial.slot_decisions(id),
  delivery_id uuid REFERENCES public.creative_bridge_deliveries(id),
  factual_packet jsonb NOT NULL DEFAULT '{}',
  knowledge_context jsonb,
  state text NOT NULL CHECK (state IN ('queued','blocked','ready_for_design','superseded','failed')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX finding_workflows_current_source ON editorial.finding_workflows(finding_id,source_hash)
  WHERE state <> 'superseded';
GRANT SELECT, INSERT, UPDATE ON editorial.finding_workflows TO prospector_app;
GRANT SELECT ON editorial.finding_workflows TO prospector_reader;
GRANT SELECT, UPDATE ON public.radar_findings TO prospector_app;
GRANT SELECT ON public.news_items, public.accounts TO prospector_app;
GRANT SELECT, INSERT, UPDATE ON public.content_opportunities, public.creative_bridge_deliveries, public.review_inbox TO prospector_app;
GRANT SELECT, INSERT ON public.audit_log, editorial.slot_decisions TO prospector_app;
INSERT INTO public.news_sources(name,url,source_type,portal,active,disabled_reason)
VALUES('Diário Oficial da União · INLABS','https://inlabs.in.gov.br/','api','dou-inlabs',false,'pilot_credentials_required')
ON CONFLICT(url) DO NOTHING;

ALTER TABLE public.radar_findings
  ADD COLUMN supersedes_finding_id uuid REFERENCES public.radar_findings(id),
  ADD COLUMN source_revision_reason text,
  ADD CONSTRAINT radar_finding_not_self_superseded CHECK (supersedes_finding_id IS DISTINCT FROM id);

CREATE FUNCTION editorial.invalidate_finding_workflows(finding uuid, why text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  WITH prior AS (
    SELECT c.id,c.editorial_state FROM editorial.unified_creatives c
    JOIN editorial.finding_workflows w ON w.creative_id=c.id
    WHERE w.finding_id=finding AND c.editorial_state NOT IN ('published','dispatching','uncertain_result','cancelled')
    FOR UPDATE OF c
  ), blocked AS (
    UPDATE editorial.unified_creatives c SET editorial_state='blocked',status='blocked',
      blocked_reason='source_revision_changed',state_reason=why,schedule_generation=NULL,
      approved_by=NULL,approved_revision=NULL,approved_at=NULL,updated_at=now()
    FROM prior WHERE prior.id=c.id
    RETURNING c.id,c.revision,prior.editorial_state
  ), trail AS (
    INSERT INTO editorial.editorial_state_transitions(creative_id,from_state,to_state,command,actor_id,revision,reason)
    SELECT id,editorial_state,'blocked','block','source-monitor',revision,why FROM blocked RETURNING creative_id
  ) UPDATE editorial.task_runs SET status='completed',completed_at=now(),updated_at=now(),
      result='{"superseded":true}'::jsonb
    WHERE item_id IN (SELECT id FROM blocked) AND status IN ('accepted','retry_scheduled');
  UPDATE editorial.finding_workflows SET state='superseded',reason=why,updated_at=now()
    WHERE finding_id=finding AND state<>'superseded';
END $$;

CREATE FUNCTION editorial.has_reviewed_media(creative uuid, expected_revision integer) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM editorial.unified_creatives c
    WHERE c.id=creative AND c.revision=expected_revision
      AND c.payload->'visual_qa'->>'passed'='true'
      AND c.payload->'visual_qa'->>'revision'=expected_revision::text
      AND jsonb_typeof(c.media_manifest)='array'
      AND CASE WHEN c.format IN ('carousel','carrossel','instagram_carousel')
        THEN jsonb_array_length(c.media_manifest) BETWEEN 2 AND 10
        ELSE jsonb_array_length(c.media_manifest)=1 END
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_array_elements(c.media_manifest) m
        WHERE NOT EXISTS (
          SELECT 1 FROM design.creative_upload_receipts r
          JOIN public.creative_bridge_deliveries d ON d.id=r.delivery_id AND d.variant_id=c.id
          JOIN design.editorial_projects p ON p.id=r.project_id AND p.delivery_id=d.id
          WHERE r.id::text=m->>'receiptId' AND r.checksum=m->>'checksum'
            AND r.revision <= expected_revision
            AND r.media_order::text=m->>'order' AND r.width::text=m->>'width' AND r.height::text=m->>'height'
        )
      )
  )
$$;

ALTER TABLE editorial.social_inbox_events
  ADD COLUMN operator_id text,
  ADD COLUMN operator_notes jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN reply_draft text,
  ADD COLUMN operator_version integer NOT NULL DEFAULT 0,
  ADD COLUMN resolution text,
  ADD COLUMN reply_state text CHECK (reply_state IN ('queued','sending','sent','uncertain','failed')),
  ADD COLUMN reply_external_id text,
  ADD COLUMN reply_requested_by text,
  ADD COLUMN reply_updated_at timestamptz;
CREATE TABLE editorial.channel_metric_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id uuid NOT NULL REFERENCES editorial.unified_creatives(id),
  run_id uuid NOT NULL REFERENCES editorial.task_runs(id),
  account_id uuid NOT NULL REFERENCES public.accounts(id),
  external_media_id text NOT NULL,
  revision integer NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  window_start timestamptz,
  window_end timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('ready','permission_missing','unavailable')),
  metrics jsonb,
  reason text,
  UNIQUE (creative_id,run_id),
  CHECK ((status='ready' AND metrics IS NOT NULL) OR (status<>'ready' AND metrics IS NULL))
);
CREATE INDEX channel_metric_snapshots_lookup ON editorial.channel_metric_snapshots(creative_id,observed_at DESC);
GRANT SELECT,INSERT ON editorial.channel_metric_snapshots TO prospector_app;
GRANT SELECT ON editorial.channel_metric_snapshots TO prospector_reader;
INSERT INTO editorial.task_schedules(task_name,cadence,enabled,lane,priority)
VALUES('performance.sync','daily',false,'default',15) ON CONFLICT(task_name) DO NOTHING;

CREATE FUNCTION editorial.plan_batch_command(plan uuid, action text, actor text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE p editorial.editorial_plans%ROWTYPE; j editorial.generation_jobs%ROWTYPE; k text;
BEGIN
  SELECT * INTO p FROM editorial.editorial_plans WHERE id=plan FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('error','plan_not_found'); END IF;
  SELECT * INTO j FROM editorial.generation_jobs WHERE plan_id=plan
    AND status IN ('pending','active','paused','failed') ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF action='start' THEN
    IF FOUND THEN RETURN jsonb_build_object('jobId',j.id,'status',j.status,'replay',true); END IF;
    IF p.status<>'approved' THEN RETURN jsonb_build_object('error','plan_not_approved'); END IF;
    INSERT INTO editorial.generation_jobs(plan_id,campaign_id,type,status,input_data)
      VALUES(plan,p.campaign_id,'plan_campaign','pending',jsonb_build_object('actor',actor)) RETURNING * INTO j;
  ELSIF action IN ('pause','resume','cancel','retry') THEN
    IF NOT FOUND THEN RETURN jsonb_build_object('error','job_not_found'); END IF;
    IF action='pause' AND j.status IN ('pending','active') THEN
      UPDATE editorial.generation_jobs SET status='paused' WHERE id=j.id;
      UPDATE editorial.editorial_plans SET status='approved',updated_at=now() WHERE id=plan;
      RETURN jsonb_build_object('jobId',j.id,'status','paused');
    ELSIF action='cancel' AND j.status IN ('pending','active','paused','failed') THEN
      UPDATE editorial.generation_jobs SET status='cancelled',completed_at=now() WHERE id=j.id;
      UPDATE editorial.editorial_plans SET status='needs_review',updated_at=now() WHERE id=plan;
      RETURN jsonb_build_object('jobId',j.id,'status','cancelled');
    ELSIF (action='resume' AND j.status='paused') OR (action='retry' AND j.status='failed') THEN
      UPDATE editorial.generation_jobs SET status='active',completed_at=NULL,error=NULL WHERE id=j.id;
      UPDATE editorial.editorial_plan_items i SET status='generating',updated_at=now()
        WHERE i.plan_id=plan AND i.status='failed' AND EXISTS (
          SELECT 1 FROM editorial.unified_creatives c WHERE c.plan_item_id=i.id AND c.editorial_state='producing');
      UPDATE editorial.task_runs SET status='accepted',available_at=now(),completed_at=NULL,updated_at=now(),
        max_attempts=GREATEST(max_attempts,attempt+1)
        WHERE task_name='creative.render' AND payload->>'jobId'=j.id::text AND status IN ('completed','failed','retry_scheduled')
          AND EXISTS (SELECT 1 FROM editorial.editorial_plan_items i WHERE i.id::text=editorial.task_runs.payload->>'planItemId' AND i.status='generating');
    ELSE RETURN jsonb_build_object('error','invalid_job_state'); END IF;
  ELSE RETURN jsonb_build_object('error','invalid_action'); END IF;
  k := 'editorial-batch.15day:job:' || j.id::text;
  INSERT INTO editorial.task_runs(task_name,idempotency_key,payload,status,available_at,priority,lane,max_attempts,item_id)
    VALUES('editorial-batch.15day',k,jsonb_build_object('planId',plan,'generationJobId',j.id),'accepted',now(),20,'heavy',4,plan)
    ON CONFLICT(idempotency_key) DO UPDATE SET status='accepted',available_at=now(),completed_at=NULL,
      max_attempts=GREATEST(editorial.task_runs.max_attempts,editorial.task_runs.attempt+1),updated_at=now()
      WHERE editorial.task_runs.status IN ('completed','failed','retry_scheduled');
  UPDATE editorial.editorial_plans SET status='generating',updated_at=now() WHERE id=plan;
  RETURN jsonb_build_object('jobId',j.id,'status','pending','taskKey',k);
END $$;
