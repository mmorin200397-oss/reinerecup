-- 014 : photo d'un article (V1.2, US-15, choix 72 et 73, DC-106). Rejouable ; aucune donnée existante touchée.
-- Fichiers dans le stockage Supabase (bucket privé « photos ») ; la base ne garde que le chemin, sans extension :
-- « <id de l'article>/<uuid> », dont les fichiers sont « <chemin>.jpg » (grande) et « <chemin>-v.jpg » (vignette).

-- 1. Bucket privé : JPEG seulement, 1 Mo au plus par fichier (la grande photo réduite en pèse environ 150 ko).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

-- 2. Règles d'accès aux fichiers (US-15.4, EG-8) : membres seulement ; rien pour un visiteur ; pas de réécriture.
drop policy if exists photos_lecture on storage.objects;
drop policy if exists photos_ajout on storage.objects;
drop policy if exists photos_effacement on storage.objects;
create policy photos_lecture on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select public.est_membre()));
create policy photos_ajout on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.est_membre()));
create policy photos_effacement on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select public.est_membre()));

-- 3. Colonne : vide par défaut (ancien téléphone, articles existants) ; forme « <id de l'article>/<uuid> ».
alter table public.articles add column if not exists photo text;
alter table public.articles drop constraint if exists articles_photo_forme;
alter table public.articles add constraint articles_photo_forme check (
  photo is null or photo ~ ('^' || id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'));

-- 4. poser_photo : pose, change ou retire (p_photo null ou vide) ; rend l'ancienne pour que l'écran efface ses fichiers.
create or replace function public.poser_photo(p_article uuid, p_photo text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ancienne text;
begin
  if not public.est_membre() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  p_photo := nullif(btrim(p_photo), '');
  if p_photo is not null and p_photo !~ ('^' || p_article::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'Photo illisible' using errcode = '22023';
  end if;
  select photo into v_ancienne from public.articles where id = p_article for update;
  if not found then
    raise exception 'Article inconnu' using errcode = '22023';
  end if;
  -- Rejouer la même valeur ne change rien et ne désigne aucun fichier à effacer (RD-6).
  if p_photo is not distinct from v_ancienne then
    return jsonb_build_object('ancienne', null);
  end if;
  update public.articles set photo = p_photo where id = p_article;
  return jsonb_build_object('ancienne', v_ancienne);
end $$;

revoke all on function public.poser_photo(uuid, text) from public, anon, authenticated;
grant execute on function public.poser_photo(uuid, text) to authenticated;

-- 5. Vue : identique à 012, photo ajoutée à la fin (create or replace view l'exige).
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
         r.emplacement,
         r.photo
  from (select x.id, x.achat_id, x.rang, x.cree_le, x.categorie_id, x.sous_categorie_id, x.marque_id, x.detail,
               x.cree_par, x.modifie_par, x.modifie_le, x.prix_centimes, x.emplacement, x.photo,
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

notify pgrst, 'reload schema';
