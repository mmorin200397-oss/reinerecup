-- 013 : supprimer définitivement une catégorie (V1.2, US-7.6, choix 71, DC-105).
-- Aucune table ni colonne ne change : une fonction ajoutée, une aide remplacée. Rejouable.
-- Garde de fond : articles.categorie_id et articles.sous_categorie_id restent sans « on delete cascade » :
-- aucune erreur ici ne peut effacer un article.

-- Aide remplacée (RD-1) : la catégorie trouvée est verrouillée en partage de clé jusqu'à la fin de la transaction.
-- Une suppression simultanée attend donc l'ajout de l'article, puis le voit et refuse. Si la catégorie vient
-- d'être supprimée, on recommence une fois : elle est recréée par son nom (choix 71). Plusieurs achats peuvent
-- tenir ce verrou ensemble : il ne bloque que la suppression (pas d'interblocage entre achats, voir 004).
create or replace function public._trouver_categorie(p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint; essai int;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  for essai in 1..2 loop
    insert into public.categories (nom) values (p_nom) on conflict (cle) do nothing;
    update public.categories set masque = false where cle = public.cle_nom(p_nom) and masque;
    select id into v from public.categories where cle = public.cle_nom(p_nom) for key share;
    if v is not null then return v; end if;
  end loop;
  raise exception 'Catégorie introuvable, réessaie' using errcode = '40001';
end $$;

-- Supprimer : refus (22023, affiché tel quel par l'écran) tant qu'un article l'utilise, par sa catégorie ou par
-- une de ses sous-catégories (RD-4), en stock, vendu ou sorti ; sinon liens, sous-catégories puis catégorie,
-- en une seule transaction. Déjà supprimée : { supprime: false } sans erreur (EG-3).
create or replace function public.supprimer_categorie(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.categories where id = p_id for update;
  if not found then
    return jsonb_build_object('supprime', false);
  end if;
  select count(*) into n from public.articles
    where categorie_id = p_id
       or sous_categorie_id in (select id from public.sous_categories where categorie_id = p_id);
  if n = 1 then
    raise exception '1 article utilise cette catégorie : change d''abord sa catégorie' using errcode = '22023';
  elsif n > 1 then
    raise exception '% articles utilisent cette catégorie : change d''abord leur catégorie', n using errcode = '22023';
  end if;
  delete from public.marques_categories where categorie_id = p_id;
  delete from public.sous_categories where categorie_id = p_id;
  delete from public.categories where id = p_id;
  return jsonb_build_object('supprime', true);
end $$;

-- Droits (patron de 007, RD-3) : le delete passe outre la RLS, est_membre() est la seule barrière.
revoke all on function public._trouver_categorie(text), public.supprimer_categorie(bigint) from public, anon, authenticated;
grant execute on function public.supprimer_categorie(bigint) to authenticated;

notify pgrst, 'reload schema';
