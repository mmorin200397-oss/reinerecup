-- Les Reines de la Récup : schéma V1, tranche 1 (CONCEPTION.md DC-13 à DC-17, DC-19).
-- Rejouable : à coller tel quel dans l'éditeur SQL de Supabase (dev puis réel).

create extension if not exists unaccent with schema extensions;

-- Clé d'un nom : sans espaces en trop, minuscules, sans accents, apostrophes unifiées (DC-13).
create or replace function public.cle_nom(nom text) returns text
language sql stable set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent(
    translate(coalesce(nom, ''), E'’‘ʼ', '''''''')
  )), '\s+', ' ', 'g'))
$$;

-- Comptes membres : seuls les scripts d'administration écrivent ici.
create table if not exists public.profils (
  id uuid primary key references auth.users(id) on delete cascade,
  prenom text not null unique check (prenom in ('Lys', 'Léa'))
);

-- Listes.
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  nom text not null check (char_length(nom) between 1 and 200),
  cle text not null unique,
  masque boolean not null default false,
  ordre int not null default 1000
);
create table if not exists public.sous_categories (
  id bigint generated always as identity primary key,
  categorie_id bigint not null references public.categories(id),
  nom text not null check (char_length(nom) between 1 and 200),
  cle text not null,
  masque boolean not null default false,
  ordre int not null default 1000,
  unique (categorie_id, cle)
);
create table if not exists public.marques (
  id bigint generated always as identity primary key,
  nom text not null check (char_length(nom) between 1 and 200),
  cle text not null unique,
  masque boolean not null default false
);
create table if not exists public.marques_categories (
  marque_id bigint not null references public.marques(id),
  categorie_id bigint not null references public.categories(id),
  ordre int not null default 1000,
  primary key (marque_id, categorie_id)
);

-- Pose nom propre et clé ; refuse un nom vide (DC-13).
create or replace function public.poser_cle() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.nom := btrim(regexp_replace(coalesce(new.nom, ''), '\s+', ' ', 'g'));
  new.cle := public.cle_nom(new.nom);
  if new.cle = '' then
    raise exception 'Nom vide' using errcode = '23514';
  end if;
  return new;
end $$;
create or replace trigger categories_cle before insert or update of nom on public.categories
  for each row execute function public.poser_cle();
create or replace trigger sous_categories_cle before insert or update of nom on public.sous_categories
  for each row execute function public.poser_cle();
create or replace trigger marques_cle before insert or update of nom on public.marques
  for each row execute function public.poser_cle();

-- Achats, envois (rejeu sans doublon, DC-16), articles.
create table if not exists public.achats (
  id uuid primary key,
  date_achat date not null,
  lieu text check (lieu is null or char_length(lieu) between 1 and 200),
  prix_centimes int not null check (prix_centimes between 0 and 10000000),
  paye_par uuid not null references public.profils(id),
  detail text check (detail is null or char_length(detail) <= 1000),
  cree_par uuid not null references public.profils(id),
  cree_le timestamptz not null default now()
);
create index if not exists achats_recents on public.achats (date_achat desc, cree_le desc);

create table if not exists public.envois (
  id uuid primary key,
  achat_id uuid not null references public.achats(id),
  cree_par uuid not null references public.profils(id),
  cree_le timestamptz not null default now()
);

create table if not exists public.articles (
  id uuid primary key default gen_random_uuid(),
  achat_id uuid not null references public.achats(id),
  envoi_id uuid not null references public.envois(id),
  categorie_id bigint not null references public.categories(id),
  sous_categorie_id bigint references public.sous_categories(id),
  marque_id bigint references public.marques(id),
  detail text check (detail is null or char_length(detail) <= 200),
  rang int not null,
  cree_par uuid not null references public.profils(id),
  cree_le timestamptz not null default now()
);
create index if not exists articles_achat on public.articles (achat_id);

-- Membre = compte qui a un profil (DC-17). Lit profils sans passer par sa RLS.
create or replace function public.est_membre() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profils where id = (select auth.uid()))
$$;

-- Vues : droits de l'appelant, donc RLS des tables appliquée (RD-19).
create or replace view public.achats_resume with (security_invoker = true) as
  select a.id, a.date_achat, a.lieu, a.prix_centimes, a.paye_par, a.detail, a.cree_par, a.cree_le,
         p.prenom as paye_par_prenom,
         (select count(*) from public.articles r where r.achat_id = a.id)::int as nb_articles
  from public.achats a join public.profils p on p.id = a.paye_par;

create or replace view public.lieux with (security_invoker = true) as
  select distinct on (public.cle_nom(lieu)) lieu
  from public.achats where lieu is not null
  order by public.cle_nom(lieu), cree_le;

-- Règles d'accès : lecture pour les membres, aucune écriture directe (DC-15, DC-17).
do $$
declare t text;
begin
  foreach t in array array['profils','categories','sous_categories','marques','marques_categories','achats','envois','articles'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists lecture_membres on public.%I', t);
    execute format('create policy lecture_membres on public.%I for select to authenticated using ((select public.est_membre()))', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    -- Les projets Supabase récents ne donnent plus de droits par défaut : la clé
    -- d'administration (outils et tests, jamais dans docs/) les reçoit explicitement.
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
revoke all on public.achats_resume, public.lieux from public, anon, authenticated;
grant select on public.achats_resume, public.lieux to authenticated;
grant select on public.achats_resume, public.lieux to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Trouve ou crée un nom de liste ; un nom masqué retapé redevient visible (DC-15).
create or replace function public._trouver_categorie(p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.categories (nom) values (p_nom) on conflict (cle) do nothing;
  update public.categories set masque = false where cle = public.cle_nom(p_nom) returning id into v;
  return v;
end $$;

create or replace function public._trouver_sous_categorie(p_cat bigint, p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.sous_categories (categorie_id, nom) values (p_cat, p_nom) on conflict (categorie_id, cle) do nothing;
  update public.sous_categories set masque = false
    where categorie_id = p_cat and cle = public.cle_nom(p_nom) returning id into v;
  return v;
end $$;

create or replace function public._trouver_marque(p_cat bigint, p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.marques (nom) values (p_nom) on conflict (cle) do nothing;
  update public.marques set masque = false where cle = public.cle_nom(p_nom) returning id into v;
  insert into public.marques_categories (marque_id, categorie_id) values (v, p_cat) on conflict do nothing;
  return v;
end $$;

-- Crée les articles d'un envoi (quantité = autant de lignes), rangs à la suite.
create or replace function public._inserer_articles(p_achat uuid, p_envoi uuid, p_lignes jsonb, p_moi uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l jsonb; q int; cat bigint; sc bigint; mq bigint; r int; i int;
begin
  if jsonb_typeof(p_lignes) is distinct from 'array' then
    raise exception 'Articles illisibles' using errcode = '22023';
  end if;
  select coalesce(max(rang), 0) into r from public.articles where achat_id = p_achat;
  for l in select * from jsonb_array_elements(p_lignes) loop
    q := coalesce((l->>'quantite')::int, 1);
    if q < 1 or q > 100 then
      raise exception 'Quantité entre 1 et 100' using errcode = '23514';
    end if;
    cat := public._trouver_categorie(l->>'categorie');
    if cat is null then
      raise exception 'Catégorie obligatoire' using errcode = '23502';
    end if;
    sc := public._trouver_sous_categorie(cat, l->>'sous_categorie');
    mq := public._trouver_marque(cat, l->>'marque');
    for i in 1..q loop
      r := r + 1;
      insert into public.articles (achat_id, envoi_id, categorie_id, sous_categorie_id, marque_id, detail, rang, cree_par)
      values (p_achat, p_envoi, cat, sc, mq, nullif(btrim(l->>'detail'), ''), r, p_moi);
    end loop;
  end loop;
end $$;

-- Enregistre un achat et ses articles en une transaction ; rejeu du même id = succès sans écriture (DC-15, DC-16).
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

-- Ajoute des articles à un achat existant ; rejeu du même id_envoi = succès sans écriture (RD-18).
create or replace function public.ajouter_articles(p_achat uuid, p_envoi uuid, p_lignes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare moi uuid := auth.uid();
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_envoi is null or not exists (select 1 from public.achats where id = p_achat) then
    raise exception 'Achat inconnu' using errcode = '22023';
  end if;
  insert into public.envois (id, achat_id, cree_par) values (p_envoi, p_achat, moi) on conflict (id) do nothing;
  if not found then
    return;
  end if;
  perform public._inserer_articles(p_achat, p_envoi, p_lignes, moi);
end $$;

-- Droits d'exécution (RD-19) : rien pour public et anon ; les deux fonctions d'écriture pour les comptes connectés.
revoke all on function public.cle_nom(text), public.poser_cle(), public.est_membre(),
  public._trouver_categorie(text), public._trouver_sous_categorie(bigint, text), public._trouver_marque(bigint, text),
  public._inserer_articles(uuid, uuid, jsonb, uuid), public.enregistrer_achat(jsonb), public.ajouter_articles(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.cle_nom(text), public.est_membre(),
  public.enregistrer_achat(jsonb), public.ajouter_articles(uuid, uuid, jsonb) to authenticated;
