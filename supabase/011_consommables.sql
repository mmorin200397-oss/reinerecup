-- 011 : achats de consommables (V1.1, US-14, choix 69, DC-102).
-- Rien n'est perdu : colonne ajoutée, fausse pour tous les achats existants (ils restent des lots).
-- Un consommable est un achat comme un autre (comptes 50/50, Bilan, sauvegarde), mais sans article, jamais.

alter table public.achats add column if not exists consommable boolean not null default false;

-- Refus de tout article d'un achat consommable : couvre enregistrer_achat, ajouter_articles et un ancien téléphone.
create or replace function public._article_consommable() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.achats where id = new.achat_id and consommable) then
    raise exception 'Un achat de consommables n''a pas d''articles' using errcode = '23514';
  end if;
  return new;
end $$;
create or replace trigger articles_pas_de_consommable before insert or update of achat_id on public.articles
  for each row execute function public._article_consommable();

-- Achat : identique à 006, plus le marqueur consommable (absent = faux : un ancien téléphone enregistre un lot).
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
  insert into public.achats (id, date_achat, lieu, prix_centimes, paye_par, detail, cree_par, consommable)
  values (v_id, (p->>'date_achat')::date, nullif(btrim(p->>'lieu'), ''), (p->>'prix_centimes')::int,
          (p->>'paye_par')::uuid, nullif(btrim(p->>'detail'), ''), moi,
          coalesce((p->>'consommable')::boolean, false))
  on conflict (id) do nothing;
  if not found then
    return v_id;
  end if;
  insert into public.envois (id, achat_id, cree_par) values (v_id, v_id, moi);
  perform public._inserer_articles(v_id, v_id, coalesce(p->'articles', '[]'::jsonb), moi);
  return v_id;
end $$;

-- Vue : identique à 005, consommable ajouté à la fin (create or replace view l'exige).
create or replace view public.achats_resume with (security_invoker = true) as
  select a.id, a.date_achat, a.lieu, a.prix_centimes, a.paye_par, a.detail, a.cree_par, a.cree_le,
         p.prenom as paye_par_prenom,
         (select count(*) from public.articles r where r.achat_id = a.id)::int as nb_articles,
         a.modifie_par, a.modifie_le,
         (select count(*) from public.sorties s join public.articles r on r.id = s.article_id where r.achat_id = a.id)::int as nb_sorties,
         a.consommable
  from public.achats a join public.profils p on p.id = a.paye_par;

revoke all on public.achats_resume from public, anon, authenticated;
grant select on public.achats_resume to authenticated, service_role;

-- Droits : l'aide n'est appelable par personne ; enregistrer_achat garde ses droits (006).
revoke all on function public._article_consommable() from public, anon, authenticated;
revoke all on function public.enregistrer_achat(jsonb) from public, anon, authenticated;
grant execute on function public.enregistrer_achat(jsonb) to authenticated;

notify pgrst, 'reload schema';
