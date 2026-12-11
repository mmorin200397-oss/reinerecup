-- PROJET DE DEV SEULEMENT. NE JAMAIS EXÉCUTER SUR LE PROJET RÉEL (voir supabase/REGLAGES.md).
-- Permet à outils/migrer-dev.js d'appliquer les fichiers supabase/*.sql avec la clé secrète du dev,
-- sans passer par l'éditeur SQL. Seule la clé secrète (rôle service_role) peut l'appeler.
create or replace function public.dev_executer_sql(requete text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  execute requete;
  notify pgrst, 'reload schema';
end
$$;

revoke all on function public.dev_executer_sql(text) from public, anon, authenticated;
grant execute on function public.dev_executer_sql(text) to service_role;
