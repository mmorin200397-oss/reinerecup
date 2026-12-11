-- 006 : suites de la revue de sécurité de la tranche 3 (DC-46).
-- 1. Un renvoi tardif (brouillon, « Réessayer ») ne recrée pas un achat supprimé ni une vente annulée :
--    leurs identifiants sont retenus dans ids_supprimes, et l'enregistrement les refuse (P0002).
-- 2. modifier_sortie verrouille aussi l'article : une correction de date d'achat simultanée passe avant ou après, jamais en même temps.
-- 3. modifier_achat : date ou prix absents donnent un message clair.
-- Rejouable. N'ajoute qu'une table : aucune donnée existante n'est touchée.

create table if not exists public.ids_supprimes (
  id uuid primary key,
  quoi text not null check (quoi in ('achat', 'sortie')),
  supprime_le timestamptz not null default now()
);
alter table public.ids_supprimes enable row level security; -- aucune règle : personne ne lit ni n'écrit en direct
revoke all on public.ids_supprimes from public, anon, authenticated;
grant all on public.ids_supprimes to service_role;

-- Achat : identique à 003, plus le refus d'un identifiant supprimé.
create or replace function public.enregistrer_achat(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare moi uuid := auth.uid(); v_id uuid := (p->>'id')::uuid;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_id is null then
    raise exception 'Identifiant manquant' using errcode = '22023';
  end if;
  if exists (select 1 from public.ids_supprimes where id = v_id) then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  if (p->>'date_achat')::date > current_date + 1 then
    raise exception 'La date d''achat ne peut pas être dans le futur' using errcode = '23514';
  end if;
  insert into public.achats (id, date_achat, lieu, prix_centimes, paye_par, detail, cree_par)
  values (v_id, (p->>'date_achat')::date, nullif(btrim(p->>'lieu'), ''), (p->>'prix_centimes')::int,
          (p->>'paye_par')::uuid, nullif(btrim(p->>'detail'), ''), moi)
  on conflict (id) do nothing;
  if not found then
    return v_id;
  end if;
  insert into public.envois (id, achat_id, cree_par) values (v_id, v_id, moi);
  perform public._inserer_articles(v_id, v_id, coalesce(p->'articles', '[]'::jsonb), moi);
  return v_id;
end $$;

-- Vente ou sortie : identique à 005, plus le refus d'un identifiant annulé.
create or replace function public.enregistrer_sortie(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  v_id uuid; v_article uuid; v_achat date;
  v public.sorties;
  v_existant public.sorties;
  v_contrainte text;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p->>'id' is null then
    raise exception 'Identifiant manquant' using errcode = '22023';
  end if;
  begin
    v_id := (p->>'id')::uuid;
    v_article := (p->>'article_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'Identifiant invalide' using errcode = '22023';
  end;
  if exists (select 1 from public.ids_supprimes where id = v_id) then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  select * into v_existant from public.sorties where id = v_id;
  if found then
    if v_existant.article_id = v_article then
      return public._reponse_sortie(v_id);
    end if;
    raise exception 'Identifiant déjà utilisé' using errcode = '22023';
  end if;
  select a.date_achat into v_achat
  from public.articles r join public.achats a on a.id = r.achat_id
  where r.id = v_article
  for update of r;
  if not found then
    raise exception 'Article inconnu' using errcode = '22023';
  end if;
  select * into v_existant from public.sorties where article_id = v_article;
  if found then
    if v_existant.id = v_id then
      return public._reponse_sortie(v_id);
    end if;
    raise exception 'Cet article n''est plus en stock' using errcode = '23505';
  end if;
  v := public._valeurs_sortie(p, v_achat);
  begin
    insert into public.sorties (id, article_id, motif, date_sortie, prix_centimes, frais_centimes, encaisse_par, cree_par)
    values (v_id, v_article, v.motif, v.date_sortie, v.prix_centimes, v.frais_centimes, v.encaisse_par, moi);
  exception when unique_violation then
    get stacked diagnostics v_contrainte = constraint_name;
    if v_contrainte = 'sorties_article' then
      raise exception 'Cet article n''est plus en stock' using errcode = '23505';
    end if;
    raise exception 'Identifiant déjà utilisé' using errcode = '22023';
  end;
  return public._reponse_sortie(v_id);
end $$;

-- Corriger un achat : identique à 005, plus les messages clairs pour une date ou un prix absents.
create or replace function public.modifier_achat(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public._lire_id(p->>'id'); v_date date; v_premiere date;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.achats where id = v_id for update;
  if not found then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  if nullif(btrim(p->>'date_achat'), '') is null then
    raise exception 'Indique la date d''achat' using errcode = '23502';
  end if;
  if nullif(btrim(p->>'prix_centimes'), '') is null then
    raise exception 'Indique le prix payé' using errcode = '23502';
  end if;
  begin
    v_date := (p->>'date_achat')::date;
  exception when data_exception then
    raise exception 'Date invalide' using errcode = '22023';
  end;
  if v_date > current_date + 1 then
    raise exception 'La date d''achat ne peut pas être dans le futur' using errcode = '23514';
  end if;
  -- Articles du lot verrouillés : une vente simultanée attend la fin de la correction (RD-7).
  perform 1 from public.articles where achat_id = v_id order by id for update;
  select min(s.date_sortie) into v_premiere
  from public.sorties s join public.articles r on r.id = s.article_id where r.achat_id = v_id;
  if v_premiere is not null and v_date > v_premiere then
    raise exception 'La date d''achat ne peut pas être après une vente ou sortie de ce lot' using errcode = '23514';
  end if;
  update public.achats set
    date_achat = v_date,
    lieu = nullif(btrim(p->>'lieu'), ''),
    prix_centimes = public._lire_centimes(p->>'prix_centimes', 'Le prix'),
    paye_par = public._lire_id(p->>'paye_par'),
    detail = nullif(btrim(p->>'detail'), ''),
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  return (select to_jsonb(x) from public.achats_resume x where x.id = v_id);
end $$;

-- Corriger une vente : l'article est verrouillé aussi, comme dans modifier_achat (course de dates, revue tranche 3).
create or replace function public.modifier_sortie(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public._lire_id(p->>'id'); v_achat date; v public.sorties;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select a.date_achat into v_achat
  from public.sorties s join public.articles r on r.id = s.article_id join public.achats a on a.id = r.achat_id
  where s.id = v_id
  for update of s, r;
  if not found then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  v := public._valeurs_sortie(p, v_achat);
  update public.sorties set
    motif = v.motif, date_sortie = v.date_sortie, prix_centimes = v.prix_centimes,
    frais_centimes = v.frais_centimes, encaisse_par = v.encaisse_par,
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  return public._reponse_sortie(v_id);
end $$;

-- Annuler une vente : identique à 005, et l'identifiant est retenu.
create or replace function public.annuler_sortie(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  delete from public.sorties where id = p_id;
  if not found then
    return jsonb_build_object('deja', true);
  end if;
  insert into public.ids_supprimes (id, quoi) values (p_id, 'sortie') on conflict (id) do nothing;
  return jsonb_build_object('deja', false);
end $$;

-- Supprimer un achat : identique à 005, et l'identifiant est retenu.
create or replace function public.supprimer_achat(p_id uuid, p_articles int, p_sorties int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare na int; ns int;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.achats where id = p_id for update;
  if not found then
    return jsonb_build_object('deja', true);
  end if;
  -- Articles verrouillés avant de compter : une vente simultanée attend, puis trouve l'article supprimé.
  perform 1 from public.articles where achat_id = p_id order by id for update;
  select count(*) into na from public.articles where achat_id = p_id;
  select count(*) into ns from public.sorties s join public.articles r on r.id = s.article_id where r.achat_id = p_id;
  if na is distinct from p_articles or ns is distinct from p_sorties then
    raise exception 'Ce lot a changé sur l''autre téléphone : relis avant de supprimer' using errcode = 'RR001';
  end if;
  delete from public.sorties s using public.articles r where r.id = s.article_id and r.achat_id = p_id;
  delete from public.articles where achat_id = p_id;
  delete from public.envois where achat_id = p_id;
  delete from public.achats where id = p_id;
  insert into public.ids_supprimes (id, quoi) values (p_id, 'achat') on conflict (id) do nothing;
  return jsonb_build_object('deja', false, 'articles', na, 'sorties', ns);
end $$;

-- Droits inchangés (create or replace les garde) ; réaffirmés pour une base neuve.
revoke all on function public.enregistrer_achat(jsonb), public.enregistrer_sortie(jsonb), public.modifier_achat(jsonb),
  public.modifier_sortie(jsonb), public.annuler_sortie(uuid), public.supprimer_achat(uuid, int, int)
  from public, anon, authenticated;
grant execute on function public.enregistrer_achat(jsonb), public.enregistrer_sortie(jsonb), public.modifier_achat(jsonb),
  public.modifier_sortie(jsonb), public.annuler_sortie(uuid), public.supprimer_achat(uuid, int, int)
  to authenticated;

notify pgrst, 'reload schema';
