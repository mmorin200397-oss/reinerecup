-- 015 : supprimer définitivement une sous-catégorie (V1.2, US-7.7, choix 74, DC-107).
-- Rejouable. Aucune colonne ne change ; seules des sous-catégories masquées et inutilisées sont effacées (point 4).
-- Garde de fond : articles.sous_categorie_id reste sans « on delete cascade » : aucune erreur ici ne peut effacer un article.

-- 1. Aide remplacée (RD-1 de DC-105) : la sous-catégorie trouvée est verrouillée en partage de clé jusqu'à la fin de la
-- transaction ; si elle vient d'être supprimée sur l'autre téléphone, on recommence une fois : elle est recréée par son nom.
create or replace function public._trouver_sous_categorie(p_cat bigint, p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint; essai int;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  for essai in 1..2 loop
    insert into public.sous_categories (categorie_id, nom) values (p_cat, p_nom) on conflict (categorie_id, cle) do nothing;
    update public.sous_categories set masque = false
      where categorie_id = p_cat and cle = public.cle_nom(p_nom) and masque;
    select id into v from public.sous_categories where categorie_id = p_cat and cle = public.cle_nom(p_nom) for key share;
    if v is not null then return v; end if;
  end loop;
  raise exception 'Sous-catégorie introuvable, réessaie' using errcode = '40001';
end $$;

-- 2. Supprimer : refus (22023, affiché tel quel par l'écran) tant qu'un article l'utilise, en stock, vendu ou sorti.
-- Déjà supprimée : { supprime: false } sans erreur (EG-3).
create or replace function public.supprimer_sous_categorie(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.sous_categories where id = p_id for update;
  if not found then
    return jsonb_build_object('supprime', false);
  end if;
  select count(*) into n from public.articles where sous_categorie_id = p_id;
  if n = 1 then
    raise exception '1 article utilise cette sous-catégorie : change d''abord sa sous-catégorie' using errcode = '22023';
  elsif n > 1 then
    raise exception '% articles utilisent cette sous-catégorie : change d''abord leur sous-catégorie', n using errcode = '22023';
  end if;
  delete from public.sous_categories where id = p_id;
  return jsonb_build_object('supprime', true);
end $$;

-- 3. Masquer : une sous-catégorie ne se masque plus (téléphone resté sur l'ancien site) ; réafficher reste possible.
-- Même signature qu'en 007 : l'ancien site continue de marcher sur cette base.
create or replace function public.masquer_element(p_liste text, p_id bigint, p_masque boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform public._liste_connue(p_liste);
  if p_liste = 'categorie' then
    update public.categories set masque = coalesce(p_masque, true) where id = p_id;
  elsif p_liste = 'sous_categorie' then
    if coalesce(p_masque, true) then
      raise exception 'Les sous-catégories se suppriment maintenant : rafraîchis l''appli' using errcode = '22023';
    end if;
    update public.sous_categories set masque = false where id = p_id;
  else
    update public.marques set masque = coalesce(p_masque, true) where id = p_id;
  end if;
  if not found then
    raise exception 'Élément inconnu' using errcode = '22023';
  end if;
  return public._reponse_element(p_liste, p_id, false);
end $$;

-- 3 bis. Renommer : identique à 007, sauf qu'une sous-catégorie masquée (revenue par une restauration) est traitée
-- comme visible (« Ce nom existe déjà dans la liste ») : il n'y a plus de bouton « Réafficher » pour elle (RD-3).
create or replace function public.renommer_element(p_liste text, p_id bigint, p_nom text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text; k text; v_cat bigint; v_autre_masque boolean;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform public._liste_connue(p_liste);
  v := public._nom_element(p_nom);
  k := public.cle_nom(v);
  if p_liste = 'categorie' then
    perform 1 from public.categories where id = p_id for update;
    if not found then raise exception 'Élément inconnu' using errcode = '22023'; end if;
    select masque into v_autre_masque from public.categories where cle = k and id <> p_id;
  elsif p_liste = 'sous_categorie' then
    select categorie_id into v_cat from public.sous_categories where id = p_id for update;
    if not found then raise exception 'Élément inconnu' using errcode = '22023'; end if;
    select masque into v_autre_masque from public.sous_categories where categorie_id = v_cat and cle = k and id <> p_id;
  else
    perform 1 from public.marques where id = p_id for update;
    if not found then raise exception 'Élément inconnu' using errcode = '22023'; end if;
    select masque into v_autre_masque from public.marques where cle = k and id <> p_id;
  end if;
  if v_autre_masque and p_liste <> 'sous_categorie' then
    raise exception 'Ce nom existe déjà parmi les masqués : réaffiche-le plutôt' using errcode = '23505';
  elsif v_autre_masque is not null then
    raise exception 'Ce nom existe déjà dans la liste' using errcode = '23505';
  end if;
  begin
    if p_liste = 'categorie' then
      update public.categories set nom = v where id = p_id;
    elsif p_liste = 'sous_categorie' then
      update public.sous_categories set nom = v where id = p_id;
    else
      update public.marques set nom = v where id = p_id;
    end if;
  exception when unique_violation then -- l'autre téléphone vient de prendre ce nom
    raise exception 'Ce nom existe déjà dans la liste' using errcode = '23505';
  end;
  return public._reponse_element(p_liste, p_id, false);
end $$;

-- 4. Reprise : plus de sous-catégories masquées. Inutilisées : supprimées ; utilisées : réaffichées.
-- Le delete est une seule instruction : un achat arrivé en même temps ne peut pas la faire échouer sur la clé étrangère.
delete from public.sous_categories s
  where s.masque and not exists (select 1 from public.articles a where a.sous_categorie_id = s.id);
update public.sous_categories set masque = false where masque;

revoke all on function public._trouver_sous_categorie(bigint, text), public.supprimer_sous_categorie(bigint),
  public.masquer_element(text, bigint, boolean), public.renommer_element(text, bigint, text) from public, anon, authenticated;
grant execute on function public.supprimer_sous_categorie(bigint), public.masquer_element(text, bigint, boolean),
  public.renommer_element(text, bigint, text) to authenticated;

notify pgrst, 'reload schema';
