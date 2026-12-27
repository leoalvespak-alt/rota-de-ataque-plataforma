CREATE TABLE motion_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  object_key text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('media','audio','words')),
  mime_type text NOT NULL,
  extension text NOT NULL,
  sha256 text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
--> statement-breakpoint
CREATE TABLE motion_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text NOT NULL,
  idempotency_key text NOT NULL,
  request_hash text NOT NULL,
  release_id text NOT NULL,
  selection jsonb NOT NULL,
  asset_map jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','preparing','rendering','validating','ready','failed','canceled')),
  cancel_requested boolean NOT NULL DEFAULT false,
  attempts integer NOT NULL DEFAULT 0,
  lease_token uuid,
  lease_until timestamptz,
  output_key text,
  output_sha256 text,
  result jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  UNIQUE(owner_id, idempotency_key)
);
--> statement-breakpoint
CREATE INDEX motion_jobs_queue ON motion_jobs(status, created_at);
--> statement-breakpoint
CREATE INDEX motion_jobs_owner ON motion_jobs(owner_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE motion_job_assets (
  job_id uuid NOT NULL REFERENCES motion_jobs(id),
  asset_id uuid NOT NULL REFERENCES motion_assets(id),
  PRIMARY KEY(job_id, asset_id)
);
