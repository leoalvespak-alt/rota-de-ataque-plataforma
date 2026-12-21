-- Only for an empty, disposable CI database. Production requires the real transfer.
CREATE TABLE IF NOT EXISTS design.design_data_migrations (
  version text PRIMARY KEY,
  source_database text NOT NULL,
  copied_tables integer NOT NULL,
  row_counts jsonb NOT NULL
);
INSERT INTO design.design_data_migrations(version,source_database,copied_tables,row_counts)
VALUES ('design-data-2026-09-27-v1','empty_qa',0,'{}') ON CONFLICT DO NOTHING;
