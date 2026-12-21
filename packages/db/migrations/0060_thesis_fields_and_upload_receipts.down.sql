DROP TABLE design.creative_upload_receipts;
ALTER TABLE editorial.theses
  DROP COLUMN allowed_cta, DROP COLUMN recommended_formats, DROP COLUMN vocabulary,
  DROP COLUMN forbidden_words, DROP COLUMN beliefs_to_reinforce,
  DROP COLUMN beliefs_to_combat, DROP COLUMN common_errors, DROP COLUMN tags;
