"""Génère supabase/002_listes_depart.sql depuis l'annexe A de SPEC.md (DC-20)."""
import re, pathlib
racine = pathlib.Path(__file__).resolve().parent.parent
spec = (racine / 'SPEC.md').read_text(encoding='utf-8')
annexe = spec[spec.index('## Annexe A'):]
q = lambda s: "'" + s.replace("'", "''") + "'"
import json
donnees = []
for l in annexe.splitlines():
    if not l.startswith('| ') or l.startswith('| Catégorie') or l.startswith('|---'):
        continue
    cat, sous, marques = [c.strip() for c in l.strip('|').split('|')]
    donnees.append({'c': cat, 's': [x.strip() for x in sous.split(',')],
                    'm': [re.sub(r'\*\*', '', x).strip() for x in marques.split(',')]})
sql = f"""-- Listes de départ (annexe A de SPEC.md). Généré par outils/listes_depart.py : ne pas modifier à la main.
-- Rejouable : rien n'est créé en double (on conflict do nothing).
do $$
declare d jsonb := {q(json.dumps(donnees, ensure_ascii=False))}::jsonb; e jsonb; x text; i int; v_cat bigint; v_m bigint;
begin
  for i in 0 .. jsonb_array_length(d) - 1 loop
    e := d->i;
    insert into public.categories (nom, ordre) values (e->>'c', i + 1) on conflict (cle) do nothing;
    select id into v_cat from public.categories where cle = public.cle_nom(e->>'c');
    for x in select value from jsonb_array_elements_text(e->'s') with ordinality as t(value, n) order by n loop
      insert into public.sous_categories (categorie_id, nom, ordre)
        values (v_cat, x, (select count(*) + 1 from public.sous_categories where categorie_id = v_cat and ordre < 1000))
        on conflict (categorie_id, cle) do nothing;
    end loop;
    for x in select value from jsonb_array_elements_text(e->'m') with ordinality as t(value, n) order by n loop
      insert into public.marques (nom) values (x) on conflict (cle) do nothing;
      select id into v_m from public.marques where cle = public.cle_nom(x);
      insert into public.marques_categories (marque_id, categorie_id, ordre)
        values (v_m, v_cat, (select count(*) + 1 from public.marques_categories where categorie_id = v_cat and ordre < 1000))
        on conflict do nothing;
    end loop;
  end loop;
end $$;
"""
(racine / 'supabase' / '002_listes_depart.sql').write_text(sql, encoding='utf-8')
print(len(donnees), 'catégories', len(sql), 'caractères')
