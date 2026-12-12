-- PROJET DE DEV SEULEMENT (S-2, DC-96) : pose le marqueur « dev ». Jamais sur le réel.
-- Après supabase/009_instance.sql. Rejouable.
insert into public.instance (nature) values ('dev') on conflict (une_seule) do nothing;
