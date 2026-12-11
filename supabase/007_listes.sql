-- Migration 007, tranche 4 : écran « Listes » (CONCEPTION.md DC-51 à DC-60).
-- Ajoute trois fonctions (ajouter, renommer, masquer un élément d'une liste) et remplace modifier_article, à signature
-- et réponse identiques, pour qu'une correction qui ne retape pas un nom garde l'élément masqué (choix 37).
-- Aucune table ni colonne ni donnée touchée. Rejouable. À appliquer au dev, puis au réel avec la mise en service.

-- Nom nettoyé comme le fait poser_cle, avec les messages de l'écran (DC-54).
create or replace function public._nom_element(p_nom text) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := btrim(regexp_replace(coalesce(p_nom, ''), '\s+', ' ', 'g'));
begin
  if public.cle_nom(v) = '' then
    raise exception 'Indique un nom' using errcode = '23514';
  end if;
  if char_length(v) > 200 then
    raise exception '200 caractères au plus' using errcode = '23514';
  end if;
  return v;
end $$;

create or replace function public._liste_connue(p_liste text) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if p_liste is null or p_liste not in ('categorie', 'sous_categorie', 'marque') then
    raise exception 'Liste inconnue' using errcode = '22023';
  end if;
end $$;

-- Réponse commune : {id, nom, masque, deja}.
create or replace function public._reponse_element(p_liste text, p_id bigint, p_deja boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if p_liste = 'categorie' then
    select jsonb_build_object('id', id, 'nom', nom, 'masque', masque) into r from public.categories where id = p_id;
  elsif p_liste = 'sous_categorie' then
    select jsonb_build_object('id', id, 'nom', nom, 'masque', masque) into r from public.sous_categories where id = p_id;
  else
    select jsonb_build_object('id', id, 'nom', nom, 'masque', masque) into r from public.marques where id = p_id;
  end if;
  if r is null then
    raise exception 'Élément inconnu' using errcode = '22023';
  end if;
  return r || jsonb_build_object('deja', p_deja);
end $$;

-- Ajouter : créé, ou réaffiché s'il était masqué, ou « déjà » s'il était visible (choix 36). Sans course entre
-- deux téléphones : l'insertion qui perd ne fait rien et relit l'élément gagnant.
create or replace function public.ajouter_element(p_liste text, p_nom text, p_categorie bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v text; k text; v_id bigint; v_masque boolean;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform public._liste_connue(p_liste);
  v := public._nom_element(p_nom);
  k := public.cle_nom(v);
  if p_liste = 'categorie' then
    insert into public.categories (nom) values (v) on conflict (cle) do nothing returning id into v_id;
    if v_id is null then
      select id, masque into v_id, v_masque from public.categories where cle = k;
      if v_masque then update public.categories set masque = false where id = v_id; end if;
    end if;
  elsif p_liste = 'sous_categorie' then
    perform 1 from public.categories where id = p_categorie;
    if not found then
      raise exception 'Élément inconnu' using errcode = '22023';
    end if;
    insert into public.sous_categories (categorie_id, nom) values (p_categorie, v)
      on conflict (categorie_id, cle) do nothing returning id into v_id;
    if v_id is null then
      select id, masque into v_id, v_masque from public.sous_categories where categorie_id = p_categorie and cle = k;
      if v_masque then update public.sous_categories set masque = false where id = v_id; end if;
    end if;
  else
    insert into public.marques (nom) values (v) on conflict (cle) do nothing returning id into v_id;
    if v_id is null then
      select id, masque into v_id, v_masque from public.marques where cle = k;
      if v_masque then update public.marques set masque = false where id = v_id; end if;
    end if;
  end if;
  return public._reponse_element(p_liste, v_id, coalesce(not v_masque, false));
end $$;

-- Renommer : la clé suit (poser_cle) ; clé prise par un autre élément de la même liste : refus (choix 34 et 39).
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
  if v_autre_masque then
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

-- Masquer ou réafficher (choix 35 : masquer une catégorie ne touche pas à ses sous-catégories).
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
    update public.sous_categories set masque = coalesce(p_masque, true) where id = p_id;
  else
    update public.marques set masque = coalesce(p_masque, true) where id = p_id;
  end if;
  if not found then
    raise exception 'Élément inconnu' using errcode = '22023';
  end if;
  return public._reponse_element(p_liste, p_id, false);
end $$;

-- Corriger un article : un nom renvoyé tel qu'il est sur l'article garde son élément, même masqué (choix 37) ;
-- un autre nom est trouvé ou créé comme à la saisie (et réaffiché s'il était masqué, choix 14).
create or replace function public.modifier_article(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public._lire_id(p->>'id'); a public.articles; cat bigint; sc bigint; mq bigint;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into a from public.articles where id = v_id for update;
  if not found then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  select id into cat from public.categories where id = a.categorie_id and cle = public.cle_nom(p->>'categorie');
  if cat is null then
    cat := public._trouver_categorie(p->>'categorie');
  end if;
  if cat is null then
    raise exception 'Catégorie obligatoire' using errcode = '23502';
  end if;
  select id into sc from public.sous_categories
    where id = a.sous_categorie_id and categorie_id = cat and cle = public.cle_nom(p->>'sous_categorie');
  if sc is null then
    sc := public._trouver_sous_categorie(cat, p->>'sous_categorie');
  end if;
  select id into mq from public.marques where id = a.marque_id and cle = public.cle_nom(p->>'marque');
  if mq is null then
    mq := public._trouver_marque(cat, p->>'marque');
  else
    insert into public.marques_categories (marque_id, categorie_id) values (mq, cat) on conflict do nothing;
  end if;
  update public.articles set
    categorie_id = cat, sous_categorie_id = sc, marque_id = mq,
    detail = nullif(btrim(p->>'detail'), ''),
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  return (select to_jsonb(x) from public.articles_etat x where x.id = v_id);
end $$;

-- Droits (DC-54) : les aides ne sont appelables par personne ; les trois fonctions par les comptes connectés,
-- qui doivent en plus être membres (est_membre).
revoke all on function public._nom_element(text), public._liste_connue(text), public._reponse_element(text, bigint, boolean),
  public.ajouter_element(text, text, bigint), public.renommer_element(text, bigint, text),
  public.masquer_element(text, bigint, boolean), public.modifier_article(jsonb)
  from public, anon, authenticated;
grant execute on function public.ajouter_element(text, text, bigint), public.renommer_element(text, bigint, text),
  public.masquer_element(text, bigint, boolean), public.modifier_article(jsonb)
  to authenticated;

notify pgrst, 'reload schema';
