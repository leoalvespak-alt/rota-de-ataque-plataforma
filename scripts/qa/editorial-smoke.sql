-- Fixtures exclusivos para banco descartável de QA.
DO $$ BEGIN
  IF current_database() NOT LIKE 'editorial_qa_%' AND current_database() <> 'editorial_ci' THEN
    RAISE EXCEPTION 'Use um banco descartável de QA';
  END IF;
END $$;
INSERT INTO public.accounts(id,username,role,status,threads_user_id)
VALUES('00000000-0000-4000-8000-000000000101','qa-smoke','actor','HEALTHY','qa-smoke')
ON CONFLICT(id) DO NOTHING;
INSERT INTO editorial.unified_creatives(id,title,caption,channel,format,status,editorial_state,revision,account_id,scheduled_for,timezone)
VALUES('00000000-0000-4000-8000-000000000102','Calendário QA editorial','Legenda QA editorial','threads','threads_text',
  'scheduled','scheduled',1,'00000000-0000-4000-8000-000000000101',now()+interval '1 hour','America/Sao_Paulo')
ON CONFLICT(id) DO NOTHING;
INSERT INTO editorial.social_inbox_events(id,provider,channel,account_external_id,event_kind,external_event_id,revision_hash,content_type,text_content,provider_event_at)
VALUES('00000000-0000-4000-8000-000000000103','meta','instagram','qa-smoke','direct_message','qa-smoke',
  repeat('a',64),'text','Mensagem QA editorial',now()) ON CONFLICT(id) DO NOTHING;
