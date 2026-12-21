ALTER TABLE editorial.theses
  ADD COLUMN IF NOT EXISTS allowed_cta text[],
  ADD COLUMN IF NOT EXISTS recommended_formats text[],
  ADD COLUMN IF NOT EXISTS vocabulary text[],
  ADD COLUMN IF NOT EXISTS forbidden_words text[],
  ADD COLUMN IF NOT EXISTS beliefs_to_reinforce text[],
  ADD COLUMN IF NOT EXISTS beliefs_to_combat text[],
  ADD COLUMN IF NOT EXISTS common_errors text[],
  ADD COLUMN IF NOT EXISTS tags text[];

-- Preserve Design fields using the identity recorded by the cutover.
UPDATE editorial.theses t SET
  allowed_cta = COALESCE(t.allowed_cta, d.allowed_cta),
  recommended_formats = COALESCE(t.recommended_formats, d.recommended_formats),
  vocabulary = COALESCE(t.vocabulary, d.vocabulary),
  forbidden_words = COALESCE(t.forbidden_words, d.forbidden_words),
  beliefs_to_reinforce = COALESCE(t.beliefs_to_reinforce, d.beliefs_to_reinforce),
  beliefs_to_combat = COALESCE(t.beliefs_to_combat, d.beliefs_to_combat),
  common_errors = COALESCE(t.common_errors, d.common_errors),
  tags = COALESCE(t.tags, d.tags)
FROM design.editorial_theses_legacy d WHERE t.design_thesis_id = d.id;

ALTER TABLE editorial.theses
  ALTER COLUMN allowed_cta SET DEFAULT '{}',
  ALTER COLUMN recommended_formats SET DEFAULT '{}',
  ALTER COLUMN vocabulary SET DEFAULT '{}',
  ALTER COLUMN forbidden_words SET DEFAULT '{}',
  ALTER COLUMN beliefs_to_reinforce SET DEFAULT '{}',
  ALTER COLUMN beliefs_to_combat SET DEFAULT '{}',
  ALTER COLUMN common_errors SET DEFAULT '{}',
  ALTER COLUMN tags SET DEFAULT '{}';

CREATE TABLE design.creative_upload_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL,
  project_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  actor_id text NOT NULL,
  object_key text NOT NULL,
  storage_ref text NOT NULL,
  filename text NOT NULL,
  media_order integer NOT NULL CHECK (media_order BETWEEN 1 AND 20),
  mime_type text NOT NULL CHECK (mime_type IN ('image/png','image/jpeg','image/webp')),
  width integer NOT NULL CHECK (width > 0),
  height integer NOT NULL CHECK (height > 0),
  checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  alt_text text,
  verified_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX creative_upload_receipts_delivery_idx ON design.creative_upload_receipts(delivery_id, revision);
GRANT SELECT, INSERT ON design.creative_upload_receipts TO prospector_app;
GRANT SELECT ON design.creative_upload_receipts TO prospector_reader;
GRANT SELECT ON public.schema_migrations TO prospector_app, prospector_reader;
