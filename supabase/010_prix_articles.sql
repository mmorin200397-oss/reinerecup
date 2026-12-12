-- 010 : prix par article (V1.1, US-2.9 à US-2.11, choix 66 et 67, DC-101).
-- Rien n'est perdu : colonne ajoutée, vide pour les articles existants (leur coût reste le partage égal du lot).
-- Règle : coût d'un article = son prix s'il en a un ; les articles sans prix se partagent le reste du lot.
-- Lot dont tous les articles ont un prix : son prix est leur somme, tenu par la base (deux téléphones écrivent).

alter table public.articles add column if not exists prix_centimes int
  check (prix_centimes is null or prix_centimes between 0 and 10000000);

-- Prix que doit porter un lot : la somme si tous ses articles ont un prix ; sinon p_prix, refusé s'il est
-- plus petit que la somme des prix déjà connus.
create or replace function public._prix_lot(p_achat uuid, p_prix int) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; np int; s int;
begin
  select count(*), count(prix_centimes), coalesce(sum(prix_centimes), 0) into n, np, s
    from public.articles where achat_id = p_achat;
  if n > 0 and np = n then
    return s;
  end if;
  if np > 0 and s > p_prix then
    raise exception 'Les prix des articles dépassent le prix payé pour le lot' using errcode = '23514';
  end if;
  return p_prix;
end $$;

-- Correction du prix du lot (modifier_achat, ou recalage ci-dessous) : la règle s'applique à toute écriture.
create or replace function public._achat_prix_lot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.prix_centimes := public._prix_lot(new.id, new.prix_centimes);
  return new;
end $$;
create or replace trigger achats_prix_lot before update of prix_centimes on public.achats
  for each row execute function public._achat_prix_lot();

-- Recale un lot après un changement de ses articles (le déclencheur ci-dessus fait le calcul).
create or replace function public._recaler_lot(p_achat uuid) returns void
language sql security definer set search_path = '' as $$
  update public.achats set prix_centimes = prix_centimes where id = p_achat;
$$;

create or replace function public._article_supprime() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public._recaler_lot(old.achat_id);
  return null;
end $$;
create or replace trigger articles_recaler_lot after delete on public.articles
  for each row execute function public._article_supprime();

-- Prix d'une ligne : absent ou vide = sans prix ; sinon un entier de centimes, jamais négatif.
create or replace function public._prix_article(p_texte text) returns int
language plpgsql immutable set search_path = '' as $$
begin
  if p_texte is null or btrim(p_texte) = '' then
    return null;
  end if;
  if btrim(p_texte) !~ '^[0-9]{1,8}$' then
    raise exception 'Prix d''article illisible' using errcode = '22023';
  end if;
  if btrim(p_texte)::int > 10000000 then
    raise exception 'Le prix ne peut pas dépasser 100 000 €' using errcode = '23514';
  end if;
  return btrim(p_texte)::int;
end $$;

-- Insertion des lignes : comme 001, plus le prix de chaque article, puis recalage du lot.
create or replace function public._inserer_articles(p_achat uuid, p_envoi uuid, p_lignes jsonb, p_moi uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare l jsonb; q int; cat bigint; sc bigint; mq bigint; r int; i int; px int;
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
    for i in 1..q loop
      r := r + 1;
      insert into public.articles (achat_id, envoi_id, categorie_id, sous_categorie_id, marque_id, detail, rang, cree_par, prix_centimes)
      values (p_achat, p_envoi, cat, sc, mq, nullif(btrim(l->>'detail'), ''), r, p_moi, px);
    end loop;
  end loop;
  perform public._recaler_lot(p_achat);
end $$;

-- Modification d'un article : comme 007 ; prix_centimes change seulement s'il est envoyé (ancien téléphone : inchangé).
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
    modifie_par = auth.uid(), modifie_le = now()
  where id = v_id;
  perform public._recaler_lot(a.achat_id);
  return (select to_jsonb(x) from public.articles_etat x where x.id = v_id);
end $$;

-- Coût : le prix de l'article s'il en a un ; sinon part égale du reste du lot entre les articles sans prix
-- (centimes restants aux premiers, comme avant). Colonnes existantes inchangées, prix_centimes ajouté à la fin.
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
         r.prix_centimes
  from (select x.id, x.achat_id, x.rang, x.cree_le, x.categorie_id, x.sous_categorie_id, x.marque_id, x.detail,
               x.cree_par, x.modifie_par, x.modifie_le, x.prix_centimes,
               row_number() over (partition by x.achat_id, x.prix_centimes is null order by x.rang, x.cree_le, x.id) as k,
               count(*) filter (where x.prix_centimes is null) over (partition by x.achat_id) as nu,
               coalesce(sum(x.prix_centimes) over (partition by x.achat_id), 0) as sp
        from public.articles x) r
  join public.achats a on a.id = r.achat_id
  join public.categories c on c.id = r.categorie_id
  left join public.sous_categories sc on sc.id = r.sous_categorie_id
  left join public.marques m on m.id = r.marque_id;

revoke all on public.articles_etat from public, anon, authenticated;
grant select on public.articles_etat to authenticated, service_role;

-- Droits : les aides ne sont appelables par personne ; modifier_article par les comptes connectés (membres).
revoke all on function public._prix_lot(uuid, int), public._achat_prix_lot(), public._recaler_lot(uuid),
  public._article_supprime(), public._prix_article(text), public._inserer_articles(uuid, uuid, jsonb, uuid),
  public.modifier_article(jsonb)
  from public, anon, authenticated;
grant execute on function public.modifier_article(jsonb) to authenticated;

notify pgrst, 'reload schema';
