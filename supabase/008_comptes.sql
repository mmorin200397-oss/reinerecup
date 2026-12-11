-- Migration 008, tranche 5 : comptes entre nous, partage 50/50 (CONCEPTION.md DC-61 à DC-71).
-- Ajoute la table reglements, la vue comptes_totaux, la fonction de calcul _dette et deux fonctions
-- (enregistrer_reglement, supprimer_reglement). Élargit la contrainte de ids_supprimes.quoi à 'reglement'.
-- Aucune donnée existante n'est touchée. Rejouable. À appliquer au dev, puis au réel avec la mise en service.

-- 1. Table des règlements (DC-62). Pas de plafond au montant : il est toujours égal à la dette recalculée (RD-4).
create table if not exists public.reglements (
  id uuid primary key,
  date_reglement date not null,
  montant_centimes bigint not null check (montant_centimes > 0),
  de uuid not null references public.profils(id),
  a uuid not null references public.profils(id),
  cree_par uuid references public.profils(id),
  cree_le timestamptz not null default now(),
  constraint reglements_de_a check (de <> a)
);
create index if not exists reglements_tri on public.reglements (date_reglement desc, cree_le desc);

-- Lecture pour les membres seulement ; aucune écriture directe : tout passe par les deux fonctions (DC-64, RD-5).
alter table public.reglements enable row level security;
drop policy if exists lecture_membres on public.reglements;
create policy lecture_membres on public.reglements for select to authenticated using ((select public.est_membre()));
revoke all on public.reglements from public, anon, authenticated;
grant select on public.reglements to authenticated;
grant all on public.reglements to service_role;

-- 2. Un règlement supprimé ne revient pas par un renvoi tardif (DC-46). Remplacement rejouable (RD-6).
alter table public.ids_supprimes drop constraint if exists ids_supprimes_quoi_check;
alter table public.ids_supprimes add constraint ids_supprimes_quoi_check check (quoi in ('achat', 'sortie', 'reglement'));

-- 3. Totaux : une ligne par profil, quatre sommes, jamais null (RD-2). Droits de l'appelant : RLS des tables appliquée.
create or replace view public.comptes_totaux with (security_invoker = true) as
  select p.id as profil,
    coalesce((select sum(a.prix_centimes) from public.achats a where a.paye_par = p.id), 0)::bigint as paye_centimes,
    coalesce((select sum(s.prix_centimes - coalesce(s.frais_centimes, 0)) from public.sorties s
              where s.encaisse_par = p.id and s.motif = 'vendu'), 0)::bigint as encaisse_centimes,
    coalesce((select sum(g.montant_centimes) from public.reglements g where g.de = p.id), 0)::bigint as verse_centimes,
    coalesce((select sum(g.montant_centimes) from public.reglements g where g.a = p.id), 0)::bigint as recu_centimes
  from public.profils p;
revoke all on public.comptes_totaux from public, anon, authenticated;
grant select on public.comptes_totaux to authenticated, service_role;

-- 4. Même formule que dette() de calculs.js (exception à DC-6, DC-64) : {de, a, centimes} ou null si quittes.
--    Solde = payé − encaissé + versé − reçu ; dette = moitié de l'écart, au centime inférieur (choix 41).
create or replace function public._dette(x jsonb, y jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare sx bigint; sy bigint; e bigint; c bigint;
begin
  sx := (x->>'paye_centimes')::bigint - (x->>'encaisse_centimes')::bigint + (x->>'verse_centimes')::bigint - (x->>'recu_centimes')::bigint;
  sy := (y->>'paye_centimes')::bigint - (y->>'encaisse_centimes')::bigint + (y->>'verse_centimes')::bigint - (y->>'recu_centimes')::bigint;
  e := sx - sy;
  c := abs(e) / 2;
  if c = 0 then
    return null;
  end if;
  if e > 0 then
    return jsonb_build_object('de', y->>'profil', 'a', x->>'profil', 'centimes', c);
  end if;
  return jsonb_build_object('de', x->>'profil', 'a', y->>'profil', 'centimes', c);
end $$;

create or replace function public._reponse_reglement(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'date_reglement', date_reglement, 'montant_centimes', montant_centimes, 'de', de, 'a', a)
  from public.reglements where id = p_id
$$;

-- 5. Enregistrer le règlement de la dette du moment (DC-64, choix 42).
create or replace function public.enregistrer_reglement(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid; v_de uuid; v_a uuid; v_montant bigint;
  v_existant public.reglements;
  v_t jsonb; v_d jsonb;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p->>'id' is null then
    raise exception 'Identifiant manquant' using errcode = '22023';
  end if;
  begin
    v_id := (p->>'id')::uuid;
    v_de := (p->>'de')::uuid;
    v_a := (p->>'a')::uuid;
    v_montant := (p->>'montant_centimes')::bigint;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'Demande invalide' using errcode = '22023';
  end;
  if v_de is null or v_a is null or v_montant is null or v_de = v_a then
    raise exception 'Demande invalide' using errcode = '22023';
  end if;

  -- Deux règlements, ou un règlement et une suppression, passent l'un après l'autre (DC-64, RD-1).
  perform pg_advisory_xact_lock(hashtext('reglements'));

  -- Contrôles de l'id après le verrou (RD-7).
  if exists (select 1 from public.ids_supprimes where id = v_id) then
    raise exception 'Ce règlement a été supprimé sur l''autre téléphone' using errcode = 'P0002';
  end if;
  select * into v_existant from public.reglements where id = v_id;
  if found then
    if v_existant.de = v_de and v_existant.a = v_a and v_existant.montant_centimes = v_montant then
      return public._reponse_reglement(v_id);
    end if;
    raise exception 'Identifiant déjà utilisé' using errcode = '22023';
  end if;

  -- Dette recalculée depuis le début ; le règlement doit la solder exactement.
  select jsonb_agg(to_jsonb(t) order by t.profil) into v_t from public.comptes_totaux t;
  if jsonb_array_length(coalesce(v_t, '[]'::jsonb)) <> 2 then
    raise exception 'Les comptes ont changé, regarde le nouveau montant' using errcode = 'P0001';
  end if;
  v_d := public._dette(v_t->0, v_t->1);
  if v_d is null or (v_d->>'de')::uuid <> v_de or (v_d->>'a')::uuid <> v_a or (v_d->>'centimes')::bigint <> v_montant then
    raise exception 'Les comptes ont changé, regarde le nouveau montant' using errcode = 'P0001';
  end if;

  insert into public.reglements (id, date_reglement, montant_centimes, de, a, cree_par)
  values (v_id, (now() at time zone 'Europe/Paris')::date, v_montant, v_de, v_a, auth.uid());
  return public._reponse_reglement(v_id);
end $$;

-- 6. Supprimer un règlement (choix 44) : même verrou ; un id absent n'est pas une erreur (second appui).
create or replace function public.supprimer_reglement(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'Identifiant manquant' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('reglements'));
  delete from public.reglements where id = p_id;
  get diagnostics v_n = row_count;
  if v_n > 0 then -- seul un vrai règlement est retenu : un id quelconque ne bloque pas un futur achat ou une vente
    insert into public.ids_supprimes (id, quoi) values (p_id, 'reglement') on conflict (id) do nothing;
  end if;
  return jsonb_build_object('id', p_id, 'supprime', v_n > 0);
end $$;

-- 7. Droits d'exécution : les deux fonctions pour les comptes connectés ; _dette pour la clé d'administration (test RD-9).
revoke all on function public._dette(jsonb, jsonb), public._reponse_reglement(uuid),
  public.enregistrer_reglement(jsonb), public.supprimer_reglement(uuid)
  from public, anon, authenticated;
grant execute on function public.enregistrer_reglement(jsonb), public.supprimer_reglement(uuid) to authenticated;
grant execute on function public._dette(jsonb, jsonb) to service_role;

notify pgrst, 'reload schema';
