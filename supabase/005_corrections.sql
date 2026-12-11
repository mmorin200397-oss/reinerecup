-- Les Reines de la Récup : tranche 3a, corriger et supprimer (CONCEPTION.md DC-40, DC-41, DC-49).
-- Rejouable. Ajoute des colonnes facultatives, n'efface ni ne réécrit aucune donnée existante.
-- À appliquer après 001 à 004, et AVANT de publier la page de la tranche 3.

-- Qui a fait la dernière modification, et quand (US-5.5). Vides = jamais modifié.
alter table public.achats   add column if not exists modifie_par uuid references public.profils(id);
alter table public.achats   add column if not exists modifie_le timestamptz;
alter table public.articles add column if not exists modifie_par uuid references public.profils(id);
alter table public.articles add column if not exists modifie_le timestamptz;
alter table public.sorties  add column if not exists modifie_par uuid references public.profils(id);
alter table public.sorties  add column if not exists modifie_le timestamptz;

-- Vues : colonnes ajoutées à la fin seulement (create or replace view l'exige).
create or replace view public.achats_resume with (security_invoker = true) as
  select a.id, a.date_achat, a.lieu, a.prix_centimes, a.paye_par, a.detail, a.cree_par, a.cree_le,
         p.prenom as paye_par_prenom,
         (select count(*) from public.articles r where r.achat_id = a.id)::int as nb_articles,
         a.modifie_par, a.modifie_le,
         (select count(*) from public.sorties s join public.articles r on r.id = s.article_id where r.achat_id = a.id)::int as nb_sorties
  from public.achats a join public.profils p on p.id = a.paye_par;

create or replace view public.articles_etat with (security_invoker = true) as
  select r.id, r.achat_id, a.date_achat, r.rang, r.cree_le,
         r.categorie_id, c.nom as categorie_nom,
         r.sous_categorie_id, sc.nom as sous_categorie_nom,
         r.marque_id, m.nom as marque_nom, r.detail,
         (a.prix_centimes / r.n + case when r.k <= a.prix_centimes % r.n then 1 else 0 end)::int as cout_centimes,
         not exists (select 1 from public.sorties s where s.article_id = r.id) as en_stock,
         r.cree_par, r.modifie_par, r.modifie_le
  from (select x.id, x.achat_id, x.rang, x.cree_le, x.categorie_id, x.sous_categorie_id, x.marque_id, x.detail,
               x.cree_par, x.modifie_par, x.modifie_le,
               row_number() over (partition by x.achat_id order by x.rang, x.cree_le, x.id) as k,
               count(*) over (partition by x.achat_id) as n
        from public.articles x) r
  join public.achats a on a.id = r.achat_id
  join public.categories c on c.id = r.categorie_id
  left join public.sous_categories sc on sc.id = r.sous_categorie_id
  left join public.marques m on m.id = r.marque_id;

revoke all on public.achats_resume, public.articles_etat from public, anon, authenticated;
grant select on public.achats_resume, public.articles_etat to authenticated, service_role;

-- Contrôles d'une vente ou sortie, écrits une fois (DC-41, RD-7) : rend motif, date, prix, frais, encaissé par.
create or replace function public._valeurs_sortie(p jsonb, p_date_achat date) returns public.sorties
language plpgsql stable security definer set search_path = '' as $$
declare v public.sorties;
begin
  v.motif := p->>'motif';
  if v.motif is null or v.motif not in ('vendu', 'donne', 'perdu', 'garde') then
    raise exception 'Motif inconnu' using errcode = '22023';
  end if;
  if p->>'date_sortie' is null then
    raise exception 'Indique la date' using errcode = '23502';
  end if;
  begin
    v.date_sortie := (p->>'date_sortie')::date;
  exception when data_exception then
    raise exception 'Date invalide' using errcode = '22023';
  end;
  if v.date_sortie < p_date_achat then
    raise exception 'La date ne peut pas être avant l''achat' using errcode = '23514';
  end if;
  if v.date_sortie > current_date + 1 then
    raise exception 'La date ne peut pas être dans le futur' using errcode = '23514';
  end if;
  if v.motif = 'vendu' then
    if p->>'prix_centimes' is null then
      raise exception 'Indique le prix de vente' using errcode = '23502';
    end if;
    v.prix_centimes := public._lire_centimes(p->>'prix_centimes', 'Le prix');
    v.frais_centimes := coalesce(public._lire_centimes(p->>'frais_centimes', 'Les frais'), 0);
    if p->>'encaisse_par' is null then
      raise exception 'Indique qui a encaissé' using errcode = '23502';
    end if;
    begin
      v.encaisse_par := (p->>'encaisse_par')::uuid;
    exception when invalid_text_representation then
      raise exception 'Identifiant invalide' using errcode = '22023';
    end;
    if not exists (select 1 from public.profils where id = v.encaisse_par) then
      raise exception 'Encaissé par : personne inconnue' using errcode = '23503';
    end if;
  end if;
  return v;
end $$;

-- enregistrer_sortie refaite sur _valeurs_sortie : mêmes étapes et messages que 003 (DC-29).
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

-- Identifiant lu avec un message clair.
create or replace function public._lire_id(p_texte text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return p_texte::uuid;
exception when invalid_text_representation then
  raise exception 'Identifiant invalide' using errcode = '22023';
end $$;

-- Corriger un achat ; la dernière sauvegarde gagne (US-5.1, US-5.5).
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

-- Corriger un article : noms tapés trouvés ou créés comme à la saisie.
create or replace function public.modifier_article(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public._lire_id(p->>'id'); cat bigint;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.articles where id = v_id for update;
  if not found then
    raise exception 'Cette saisie a été supprimée sur l''autre téléphone' using errcode = 'P0002';
  end if;
  cat := public._trouver_categorie(p->>'categorie');
  if cat is null then
    raise exception 'Catégorie obligatoire' using errcode = '23502';
  end if;
  update public.articles set
    categorie_id = cat,
    sous_categorie_id = public._trouver_sous_categorie(cat, p->>'sous_categorie'),
    marque_id = public._trouver_marque(cat, p->>'marque'),
    detail = nullif(btrim(p->>'detail'), ''),
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  return (select to_jsonb(x) from public.articles_etat x where x.id = v_id);
end $$;

-- Corriger une vente ou sortie ; changer de motif est permis.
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
  for update of s;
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

-- Annuler une vente ou sortie : l'article revient en stock (US-5.4). Déjà absente = succès (EG-3).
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
  return jsonb_build_object('deja', false);
end $$;

-- Supprimer un article et sa sortie, si la confirmation a vu le bon nombre de sorties (US-2.6, US-5.2).
create or replace function public.supprimer_article(p_id uuid, p_sorties int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  perform 1 from public.articles where id = p_id for update;
  if not found then
    return jsonb_build_object('deja', true);
  end if;
  select count(*) into n from public.sorties where article_id = p_id;
  if n is distinct from p_sorties then
    raise exception 'Ce lot a changé sur l''autre téléphone : relis avant de supprimer' using errcode = 'RR001';
  end if;
  delete from public.sorties where article_id = p_id;
  delete from public.articles where id = p_id;
  return jsonb_build_object('deja', false, 'articles', 1, 'sorties', n);
end $$;

-- Supprimer un achat, ses articles, leurs sorties et ses envois, si la confirmation a vu les bons nombres (US-5.3, RD-1).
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
  return jsonb_build_object('deja', false, 'articles', na, 'sorties', ns);
end $$;

-- Droits d'exécution : rien pour public et anon ; les six fonctions et la vente pour les comptes connectés.
revoke all on function public._valeurs_sortie(jsonb, date), public._lire_id(text), public.enregistrer_sortie(jsonb),
  public.modifier_achat(jsonb), public.modifier_article(jsonb), public.modifier_sortie(jsonb),
  public.annuler_sortie(uuid), public.supprimer_article(uuid, int), public.supprimer_achat(uuid, int, int)
  from public, anon, authenticated;
grant execute on function public.enregistrer_sortie(jsonb),
  public.modifier_achat(jsonb), public.modifier_article(jsonb), public.modifier_sortie(jsonb),
  public.annuler_sortie(uuid), public.supprimer_article(uuid, int), public.supprimer_achat(uuid, int, int)
  to authenticated;
