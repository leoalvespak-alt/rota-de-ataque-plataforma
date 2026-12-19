BEGIN;

-- 0059: tentativas e recibos de publicação + agenda de expiração (desligada por padrão).
-- Requer 0058_editorial_state_machine aplicada.

CREATE TABLE IF NOT EXISTS editorial.publication_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creative_id uuid NOT NULL REFERENCES editorial.unified_creatives(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  channel text NOT NULL,
  account_id uuid,
  idempotency_key text NOT NULL,
  task_run_id uuid,
  attempt integer NOT NULL DEFAULT 1 CHECK (attempt >= 1),
  state text NOT NULL DEFAULT 'started'
    CHECK (state IN ('started','container_created','published','uncertain','failed','reconciled')),
  container_id text,
  external_id text,
  permalink text,
  error text,
  response jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  UNIQUE (idempotency_key, attempt)
);

CREATE INDEX IF NOT EXISTS publication_attempts_creative_idx
  ON editorial.publication_attempts (creative_id, revision, started_at DESC);

CREATE INDEX IF NOT EXISTS publication_attempts_open_idx
  ON editorial.publication_attempts (creative_id)
  WHERE state = 'started';

CREATE INDEX IF NOT EXISTS publication_attempts_container_idx
  ON editorial.publication_attempts (container_id)
  WHERE container_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS publication_attempts_external_idx
  ON editorial.publication_attempts (external_id)
  WHERE external_id IS NOT NULL;

-- Conta/plataforma por canal: habilitação independente e kill switch (etapa 09.5).
-- account_id usa o UUID nulo (00000000-0000-0000-0000-000000000000) para a linha
-- de escopo do canal inteiro; contas específicas sobrescrevem a linha do canal.
CREATE TABLE IF NOT EXISTS editorial.publication_channel_controls (
  channel text NOT NULL,
  account_id uuid NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  reason text,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (channel, account_id)
);

INSERT INTO editorial.publication_channel_controls(channel, account_id, enabled, reason, updated_by)
VALUES
  ('instagram', '00000000-0000-0000-0000-000000000000', false, 'default_off_until_authorized_access', '0059'),
  ('threads', '00000000-0000-0000-0000-000000000000', false, 'default_off_until_authorized_access', '0059')
ON CONFLICT (channel, account_id) DO NOTHING;

-- Agenda de expiração de itens vencidos: desligada até autorização explícita.
INSERT INTO editorial.task_schedules(task_name, destination, cadence, enabled, lane, priority, configuration)
VALUES (
  'editorial.expiry.sweep',
  'local',
  'daily',
  false,
  'default',
  10,
  '{"fallback":"local-one-shot","graceMinutes":15}'
)
ON CONFLICT (task_name) DO NOTHING;

-- Decisão de slot bloqueada pelo gate factual tem estado próprio (não é falha de provedor).
ALTER TABLE editorial.slot_decisions
  DROP CONSTRAINT IF EXISTS slot_decisions_status_check;

ALTER TABLE editorial.slot_decisions
  ADD CONSTRAINT slot_decisions_status_check
  CHECK (status IN ('composed', 'failed', 'blocked'));

GRANT SELECT, INSERT, UPDATE ON editorial.publication_attempts TO prospector_app;
GRANT SELECT ON editorial.publication_attempts TO prospector_reader;
GRANT SELECT, INSERT, UPDATE ON editorial.publication_channel_controls TO prospector_app;
GRANT SELECT ON editorial.publication_channel_controls TO prospector_reader;

COMMIT;
