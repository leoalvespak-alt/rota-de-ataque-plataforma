DO $$
BEGIN
  IF current_database() NOT IN ('editorial_qa_upgrade', 'editorial_ci_upgrade') THEN
    RAISE EXCEPTION 'Assertion requires a disposable upgrade database';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM editorial.theses t JOIN design.editorial_theses_legacy d ON d.id=t.design_thesis_id
    WHERE t.id='00000000-0000-4000-8000-000000000202' AND t.version=3
      AND t.allowed_cta=ARRAY['Ler edital'] AND t.tags=ARRAY['qa']
  ) THEN RAISE EXCEPTION 'Thesis identity or fields were not preserved'; END IF;
END $$;
