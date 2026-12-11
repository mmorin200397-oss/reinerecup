-- Listes de départ (annexe A de SPEC.md). Généré par outils/listes_depart.py : ne pas modifier à la main.
-- Rejouable : rien n'est créé en double (on conflict do nothing).
do $$
declare d jsonb := '[{"c": "Livres", "s": ["Éveil", "Albums / histoires", "Contes", "Premières lectures", "Romans jeunesse", "BD", "Mangas", "Documentaires", "Livres-jeux / activités", "Livres sonores", "Scolaire"], "m": ["L''École des loisirs", "Disney", "Gallimard Jeunesse", "Hachette Jeunesse", "Nathan", "Bayard Jeunesse", "Milan", "Flammarion Jeunesse / Père Castor", "Usborne", "Larousse", "Fleurus", "Casterman", "Auzou", "Gründ", "Rageot", "Pocket Jeunesse", "Dupuis", "Dargaud", "Glénat"]}, {"c": "Puzzles", "s": ["Encastrement / bois", "Cadre", "Moins de 100 pièces", "100 à 500 pièces", "Plus de 500 pièces", "Puzzle géant / de sol", "Puzzle 3D"], "m": ["Djeco", "Janod", "Nathan", "Ravensburger", "Clementoni", "Educa", "Schmidt", "Trefl", "Haba", "Melissa & Doug", "Hape", "Vilac", "Orchard Toys"]}, {"c": "Jeux éducatifs", "s": ["Lecture", "Calcul", "Langues", "Sciences", "Logique", "Montessori", "Électroniques"], "m": ["Djeco", "Nathan", "Piccolia", "Oxybul", "VTech", "Clementoni", "Lisciani", "Ravensburger", "Haba", "Educa", "Janod", "SmartGames"]}, {"c": "Jeux de cartes et de société", "s": ["Bataille", "7 familles", "Mistigri", "Mémo", "Uno et cartes", "Jeu de société"], "m": ["Djeco", "Nathan", "Oxybul", "Piccolia", "Asmodee", "Haba", "Gigamic", "Ravensburger", "Hasbro", "Mattel", "Blue Orange", "Bioviva", "Dujardin", "France Cartes"]}, {"c": "Jeux de construction", "s": ["Briques", "Bois", "Magnétiques", "Circuits / billes", "Mécanique"], "m": ["Lego", "Lego Duplo", "Playmobil", "Mega Bloks", "Kapla", "Meccano", "Clics", "Geomag", "Magformers", "K''Nex", "Brio", "Plus-Plus"]}, {"c": "Gros jouets", "s": ["Poussette de poupée", "Trotteur", "Porteur", "Tricycle / draisienne", "Cuisine / marchande", "Établi", "Maison / garage", "Toboggan / plein air"], "m": ["Smoby", "Little Tikes", "VTech", "Chicco", "Fisher-Price", "Janod", "Vilac", "Écoiffier", "Hape", "Berchet", "Kinderkraft"]}, {"c": "Éveil bébé", "s": ["Peluches / doudous", "Livres en tissu", "Hochets", "Tapis d''éveil", "Jouets de bain", "Cubes / empilables", "Jouets musicaux"], "m": ["Fisher-Price", "VTech Baby", "Vulli (Sophie la girafe)", "Lilliputiens", "Jellycat", "Doudou et Compagnie", "Kaloo", "Moulin Roty", "Chicco", "Infantino", "Tiny Love", "Djeco", "Haba"]}]'::jsonb; e jsonb; x text; i int; v_cat bigint; v_m bigint;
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
