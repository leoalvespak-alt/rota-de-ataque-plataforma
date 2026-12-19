BEGIN;

DELETE FROM editorial.task_schedules WHERE task_name = 'editorial.expiry.sweep';

UPDATE editorial.slot_decisions SET status = 'failed' WHERE status = 'blocked';

ALTER TABLE editorial.slot_decisions
  DROP CONSTRAINT IF EXISTS slot_decisions_status_check;

ALTER TABLE editorial.slot_decisions
  ADD CONSTRAINT slot_decisions_status_check
  CHECK (status IN ('composed', 'failed'));

DROP TABLE IF EXISTS editorial.publication_channel_controls;
DROP TABLE IF EXISTS editorial.publication_attempts;

COMMIT;
