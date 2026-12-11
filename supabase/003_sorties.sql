-- Les Reines de la Récup : tranche 2, ventes et sorties du stock (CONCEPTION.md DC-27 à DC-32).
-- Rejouable. N'altère aucune table existante : achats, envois, articles et listes restent tels quels.
-- À appliquer après 001_schema.sql et 002_listes_depart.sql.

-- Une ligne par article sorti du stock : vendu, donné, perdu ou gardé (DC-27).
create table if not exists public.sorties (
  id uuid primary key,
  article_id uuid not null references public.articles(id),
  motif text not null check (motif in ('vendu', 'donne', 'perdu', 'garde')),
  date_sortie date not null,
  prix_centimes int check (prix_centimes is null or prix_centimes between 0 and 10000000),
  frais_centimes int check (frais_centimes is null or frais_centimes between 0 and 10000000),
  encaisse_par uuid references public.profils(id),
  cree_par uuid not null references public.profils(id),
  cree_le timestamptz not null default now(),
  -- « vendu » : prix, frais et encaissé par tous les trois ; autre motif : aucun des trois.
  constraint sorties_vente check (
    (motif = 'vendu' and prix_centimes is not null and frais_centimes is not null and encaisse_par is not null)
    or (motif <> 'vendu' and prix_centimes is null and frais_centimes is null and encaisse_par is null))
);
-- Un article sort une seule fois, de quelque façon que ce soit (US-3.4).
create unique index if not exists sorties_article on public.sorties (article_id);

-- Une ligne par article : noms, coût calculé (règle de DC-14), en stock ou non (DC-28).
-- n compte tous les articles du lot, vendus et sortis compris (US-2.5).
create or replace view public.articles_etat with (security_invoker = true) as
  select r.id, r.achat_id, a.date_achat, r.rang, r.cree_le,
         r.categorie_id, c.nom as categorie_nom,
         r.sous_categorie_id, sc.nom as sous_categorie_nom,
         r.marque_id, m.nom as marque_nom, r.detail,
         (a.prix_centimes / r.n + case when r.k <= a.prix_centimes % r.n then 1 else 0 end)::int as cout_centimes,
         not exists (select 1 from public.sorties s where s.article_id = r.id) as en_stock
  from (select x.id, x.achat_id, x.rang, x.cree_le, x.categorie_id, x.sous_categorie_id, x.marque_id, x.detail,
               row_number() over (partition by x.achat_id order by x.rang, x.cree_le, x.id) as k,
               count(*) over (partition by x.achat_id) as n
        from public.articles x) r
  join public.achats a on a.id = r.achat_id
  join public.categories c on c.id = r.categorie_id
  left join public.sous_categories sc on sc.id = r.sous_categorie_id
  left join public.marques m on m.id = r.marque_id;

-- Règles d'accès (DC-31) : lecture pour les membres, aucune écriture directe.
alter table public.sorties enable row level security;
drop policy if exists lecture_membres on public.sorties;
create policy lecture_membres on public.sorties for select to authenticated using ((select public.est_membre()));
revoke all on public.sorties from public, anon, authenticated;
grant select on public.sorties to authenticated;
grant all on public.sorties to service_role;
revoke all on public.articles_etat from public, anon, authenticated;
grant select on public.articles_etat to authenticated, service_role;

-- Réponse d'une sortie : la ligne enregistrée plus le coût lu dans la vue.
create or replace function public._reponse_sortie(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object('cout_centimes', e.cout_centimes)
  from public.sorties s join public.articles_etat e on e.id = s.article_id
  where s.id = p_id
$$;

-- Lit un montant en centimes : entier écrit en chiffres, sinon « Montant invalide ».
create or replace function public._lire_centimes(p_texte text, p_quoi text) returns int
language plpgsql immutable set search_path = '' as $$
declare v int;
begin
  if p_texte is null then return null; end if;
  if p_texte !~ '^-?[0-9]{1,9}$' then
    raise exception 'Montant invalide' using errcode = '22023';
  end if;
  v := p_texte::int;
  if v < 0 or v > 10000000 then
    raise exception '% : entre 0 et 100 000 €', p_quoi using errcode = '23514';
  end if;
  return v;
end $$;

-- Seule voie d'écriture dans sorties ; rejeu du même id = la version enregistrée (DC-29, DC-30).
create or replace function public.enregistrer_sortie(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  v_id uuid; v_article uuid; v_enc uuid; v_date date; v_achat date;
  v_motif text := p->>'motif';
  v_prix int; v_frais int;
  v_existant public.sorties;
  v_contrainte text;
begin
  -- 1. Membre et identifiant.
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

  -- 2. Rejeu : même id déjà enregistré.
  select * into v_existant from public.sorties where id = v_id;
  if found then
    if v_existant.article_id = v_article then
      return public._reponse_sortie(v_id);
    end if;
    raise exception 'Identifiant déjà utilisé' using errcode = '22023';
  end if;

  -- 3. Verrou sur l'article : deux ventes simultanées du même article passent l'une après l'autre.
  select a.date_achat into v_achat
  from public.articles r join public.achats a on a.id = r.achat_id
  where r.id = v_article
  for update of r;
  if not found then
    raise exception 'Article inconnu' using errcode = '22023';
  end if;

  -- 4. Déjà sorti : rejeu arrivé pendant l'attente du verrou, ou article plus en stock.
  select * into v_existant from public.sorties where article_id = v_article;
  if found then
    if v_existant.id = v_id then
      return public._reponse_sortie(v_id);
    end if;
    raise exception 'Cet article n''est plus en stock' using errcode = '23505';
  end if;

  -- 5. Contrôles.
  if v_motif is null or v_motif not in ('vendu', 'donne', 'perdu', 'garde') then
    raise exception 'Motif inconnu' using errcode = '22023';
  end if;
  if p->>'date_sortie' is null then
    raise exception 'Indique la date' using errcode = '23502';
  end if;
  begin
    v_date := (p->>'date_sortie')::date;
  exception when data_exception then
    raise exception 'Date invalide' using errcode = '22023';
  end;
  if v_date < v_achat then
    raise exception 'La date ne peut pas être avant l''achat' using errcode = '23514';
  end if;
  if v_date > current_date + 1 then
    raise exception 'La date ne peut pas être dans le futur' using errcode = '23514';
  end if;
  if v_motif = 'vendu' then
    if p->>'prix_centimes' is null then
      raise exception 'Indique le prix de vente' using errcode = '23502';
    end if;
    v_prix := public._lire_centimes(p->>'prix_centimes', 'Le prix');
    v_frais := coalesce(public._lire_centimes(p->>'frais_centimes', 'Les frais'), 0);
    if p->>'encaisse_par' is null then
      raise exception 'Indique qui a encaissé' using errcode = '23502';
    end if;
    begin
      v_enc := (p->>'encaisse_par')::uuid;
    exception when invalid_text_representation then
      raise exception 'Identifiant invalide' using errcode = '22023';
    end;
    if not exists (select 1 from public.profils where id = v_enc) then
      raise exception 'Encaissé par : personne inconnue' using errcode = '23503';
    end if;
  end if;

  -- 6. Insertion ; « qui » et « quand » viennent de la base, jamais de p.
  begin
    insert into public.sorties (id, article_id, motif, date_sortie, prix_centimes, frais_centimes, encaisse_par, cree_par)
    values (v_id, v_article, v_motif, v_date, v_prix, v_frais, v_enc, moi);
  exception when unique_violation then
    -- 6 bis. Départage par la contrainte violée.
    get stacked diagnostics v_contrainte = constraint_name;
    if v_contrainte = 'sorties_article' then
      raise exception 'Cet article n''est plus en stock' using errcode = '23505';
    end if;
    raise exception 'Identifiant déjà utilisé' using errcode = '22023';
  end;

  -- 7. Réponse : ce qui est en base.
  return public._reponse_sortie(v_id);
end $$;

-- Achat : date au plus tard demain, sinon le lot serait invendable (DC-32). Reste identique à 001_schema.sql.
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

-- Droits d'exécution : rien pour public et anon ; enregistrer_sortie et enregistrer_achat pour les comptes connectés.
revoke all on function public._reponse_sortie(uuid), public._lire_centimes(text, text),
  public.enregistrer_sortie(jsonb), public.enregistrer_achat(jsonb)
  from public, anon, authenticated;
grant execute on function public.enregistrer_sortie(jsonb), public.enregistrer_achat(jsonb) to authenticated;
-- La clé d'administration (outils, restauration d'une sauvegarde) doit pouvoir écrire les listes :
-- leur déclencheur appelle cle_nom, que 001_schema.sql ne lui accordait pas.
grant execute on function public.cle_nom(text) to service_role;
