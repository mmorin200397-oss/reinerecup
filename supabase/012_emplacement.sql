-- 012 : emplacement d'un article (V1.2, US-2.12, choix 70, DC-104).
-- Rien n'est perdu : colonne ajoutée, vide pour tous les articles existants.
-- Un ancien téléphone qui n'envoie pas d'emplacement : article sans emplacement à la saisie, inchangé à la correction.

alter table public.articles add column if not exists emplacement text
  check (emplacement is null or char_length(emplacement) <= 200);

-- Insertion des lignes : comme 010, plus l'emplacement de chaque ligne (le même pour toute la quantité).
create or replace function public._inserer_articles(p_achat uuid, p_envoi uuid, p_lignes jsonb, p_moi uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l jsonb; q int; cat bigint; sc bigint; mq bigint; r int; i int; px int; em text;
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
    px := public._prix_article(l->>'prix_centimes');
    em := nullif(btrim(l->>'emplacement'), '');
    for i in 1..q loop
      r := r + 1;
      insert into public.articles (achat_id, envoi_id, categorie_id, sous_categorie_id, marque_id, detail, rang, cree_par, prix_centimes, emplacement)
      values (p_achat, p_envoi, cat, sc, mq, nullif(btrim(l->>'detail'), ''), r, p_moi, px, em);
    end loop;
  end loop;
  perform public._recaler_lot(p_achat);
end $$;

-- Modification d'un article : comme 010 ; emplacement changé seulement s'il est envoyé (vide = effacé).
create or replace function public.modifier_article(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := public._lire_id(p->>'id'); a public.articles; cat bigint; sc bigint; mq bigint; px int;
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
  px := case when p ? 'prix_centimes' then public._prix_article(p->>'prix_centimes') else a.prix_centimes end;
  update public.articles set
    categorie_id = cat, sous_categorie_id = sc, marque_id = mq,
    detail = nullif(btrim(p->>'detail'), ''), prix_centimes = px,
    emplacement = case when p ? 'emplacement' then nullif(btrim(p->>'emplacement'), '') else a.emplacement end,
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  perform public._recaler_lot(a.achat_id);
  return (select to_jsonb(x) from public.articles_etat x where x.id = v_id);
end $$;

-- Vue : identique à 010, emplacement ajouté à la fin (create or replace view l'exige).
create or replace view public.articles_etat with (security_invoker = true) as
  select r.id, r.achat_id, a.date_achat, r.rang, r.cree_le,
         r.categorie_id, c.nom as categorie_nom,
         r.sous_categorie_id, sc.nom as sous_categorie_nom,
         r.marque_id, m.nom as marque_nom, r.detail,
         (case when r.prix_centimes is not null then r.prix_centimes
               else greatest(a.prix_centimes - r.sp, 0) / r.nu
                    + case when r.k <= greatest(a.prix_centimes - r.sp, 0) % r.nu then 1 else 0 end
          end)::int as cout_centimes,
         not exists (select 1 from public.sorties s where s.article_id = r.id) as en_stock,
         r.cree_par, r.modifie_par, r.modifie_le,
         r.prix_centimes,
         r.emplacement
  from (select x.id, x.achat_id, x.rang, x.cree_le, x.categorie_id, x.sous_categorie_id, x.marque_id, x.detail,
               x.cree_par, x.modifie_par, x.modifie_le, x.prix_centimes, x.emplacement,
               row_number() over (partition by x.achat_id, x.prix_centimes is null order by x.rang, x.cree_le, x.id) as k,
               count(*) filter (where x.prix_centimes is null) over (partition by x.achat_id) as nu,
               coalesce(sum(x.prix_centimes) over (partition by x.achat_id), 0) as sp
        from public.articles x) r
  join public.achats a on a.id = r.achat_id
  join public.categories c on c.id = r.categorie_id
  left join public.sous_categories sc on sc.id = r.sous_categorie_id
  left join public.marques m on m.id = r.marque_id;

-- Emplacements déjà saisis, proposés à la saisie (comme la vue des lieux, 001).
create or replace view public.emplacements with (security_invoker = true) as
  select distinct on (public.cle_nom(emplacement)) emplacement
  from public.articles where emplacement is not null
  order by public.cle_nom(emplacement), cree_le;

revoke all on public.articles_etat, public.emplacements from public, anon, authenticated;
grant select on public.articles_etat, public.emplacements to authenticated, service_role;

revoke all on function public._inserer_articles(uuid, uuid, jsonb, uuid), public.modifier_article(jsonb)
  from public, anon, authenticated;
grant execute on function public.modifier_article(jsonb) to authenticated;

notify pgrst, 'reload schema';
