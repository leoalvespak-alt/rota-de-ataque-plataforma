BEGIN;
DO $$
BEGIN
  IF current_database() NOT IN ('editorial_qa_upgrade', 'editorial_ci_upgrade')
    OR NOT EXISTS (SELECT 1 FROM public.schema_migrations WHERE version='0059_publication_attempts')
    OR EXISTS (SELECT 1 FROM public.schema_migrations WHERE version='0060_thesis_fields_and_upload_receipts') THEN
    RAISE EXCEPTION 'Fixture requires a disposable database at migration 0059';
  END IF;
END $$;
INSERT INTO design.editorial_theses_legacy(id,title,slug,core_statement,allowed_cta,tags,version)
VALUES ('00000000-0000-4000-8000-000000000201','Tese QA','qa-upgrade-source','Fonte QA',ARRAY['Ler edital'],ARRAY['qa'],3)
ON CONFLICT (id) DO NOTHING;
INSERT INTO editorial.theses(id,title,slug,design_thesis_id,version,origin,description)
VALUES ('00000000-0000-4000-8000-000000000202','Tese QA','qa-upgrade-target','00000000-0000-4000-8000-000000000201',3,'manual','Descrição QA')
ON CONFLICT (id) DO NOTHING;
COMMIT;
