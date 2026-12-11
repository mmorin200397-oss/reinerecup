-- Migration 004 : deux achats enregistrés en même temps ne se bloquent plus (erreur 40P01 « deadlock »).
-- Cause : _trouver_* faisait toujours « update … set masque = false », ce qui verrouille la ligne de chaque
-- catégorie, sous-catégorie et marque utilisée jusqu'à la fin de l'achat ; deux achats qui les prennent dans un
-- ordre différent s'attendaient l'un l'autre. Désormais la ligne n'est modifiée (donc verrouillée) que si elle
-- était masquée, et l'id est lu sans verrou. Même résultat qu'avant : la ligne existe et n'est plus masquée.
-- Aucune table ni donnée touchée : seules les trois fonctions sont remplacées (droits conservés par « or replace »).

create or replace function public._trouver_categorie(p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.categories (nom) values (p_nom) on conflict (cle) do nothing;
  update public.categories set masque = false where cle = public.cle_nom(p_nom) and masque;
  select id into v from public.categories where cle = public.cle_nom(p_nom);
  return v;
end $$;

create or replace function public._trouver_sous_categorie(p_cat bigint, p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.sous_categories (categorie_id, nom) values (p_cat, p_nom) on conflict (categorie_id, cle) do nothing;
  update public.sous_categories set masque = false
    where categorie_id = p_cat and cle = public.cle_nom(p_nom) and masque;
  select id into v from public.sous_categories where categorie_id = p_cat and cle = public.cle_nom(p_nom);
  return v;
end $$;

create or replace function public._trouver_marque(p_cat bigint, p_nom text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.cle_nom(p_nom) = '' then return null; end if;
  insert into public.marques (nom) values (p_nom) on conflict (cle) do nothing;
  update public.marques set masque = false where cle = public.cle_nom(p_nom) and masque;
  select id into v from public.marques where cle = public.cle_nom(p_nom);
  insert into public.marques_categories (marque_id, categorie_id) values (v, p_cat) on conflict do nothing;
  return v;
end $$;
