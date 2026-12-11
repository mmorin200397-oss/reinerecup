# Les Reines de la Récup : plan de construction de la V1, par tranches

Règle : chaque tranche donne une appli **qui marche**, se teste (tests auto + vrais téléphones quand l'écran change), puis se sauvegarde avec Git avant la suivante.

| n° | Contenu | US | Pourquoi à cette place | État |
|---|---|---|---|---|
| 0 | Page « Bonjour » installable (nom, icône, plein écran) en ligne sur GitHub Pages (dev), installée sur le vrai iPhone et le vrai Xiaomi ; tests auto posés | US-1 (installation) | Prouve la chaîne de mise en ligne et l'installation iPhone avant d'écrire du métier | 🔶 code fait et testé sur PC ; reste : mise en ligne et essai sur les deux vrais téléphones |
| 1 | **À risque.** Connexion (comptes de test), tables et règles d'accès (RLS), listes de départ, saisie d'un achat avec ses articles, visible sur l'autre téléphone après Rafraîchir | US-1, US-2, US-6, US-7 (choix dans les listes) | Le choix technique le plus risqué (données partagées, sécurité) et la forme des données. **À risque** : conception relue avant le code | 🔶 code fait, conception relue, code relu, contre-vérifiée (testeur) sur PC ; reste : essai sur les deux vrais téléphones |
| 2 | **À risque.** Stock (liste, filtres, jours en stock) et vente d'un article ; sortie sans vente | US-3, US-4 | Le cœur du quotidien, une fois les articles en base | 🔶 code fini : suite auto au vert (Chromium, WebKit), relecture du code et testeur indépendant faits, volume mesuré (ouverture 5,1 s en 4G lente, écart accepté), jeu `donnees-v2.json` posé ; reste : deux vrais téléphones (prévus le 2026-12-12 au soir, avec les tranches suivantes) |
| 3 | Modifier, supprimer, annuler une vente ; brouillon et « Réessayer » ; base en sommeil | US-5, US-9 | Indispensable avant un usage réel, et touche toutes les saisies déjà faites | 🔶 3a et 3b codées (corriger, supprimer, annuler une vente ; « Réessayer », brouillon retrouvé, base en sommeil ; migrations `005_corrections.sql` et `006_ids_supprimes.sql` sur le dev seulement) : suite auto au vert, 148 tests (Chromium, WebKit), relecture du code, revue de sécurité (DC-50) et testeur indépendant faits (aucun KO ; base en sommeil et « dernière sauvegarde gagne » non joués à la main) ; reste vrais téléphones, et le vrai message 540 lors d'une pause du dev (DC-45) |
| 4 | **À risque.** Écran « Listes » : ajouter, renommer, masquer ; texte libre ajouté aux listes | US-7 | Les listes existent depuis la tranche 1 ; ici on les rend modifiables | ✅ faite, contre-vérifiée (testeur, aucun KO), conception relue (2e lecture non indépendante), code relu ; suite auto au vert (174 tests, Chromium, WebKit) ; reste : deux vrais téléphones (2026-12-12) |
| 5 | **À risque.** Comptes entre nous (50/50) et règlements | US-8 | Ne dépend que des achats et ventes | ⏳ à faire |
| 6 | Page mensuelle et graphiques | US-10, US-11 | Synthèses : besoin de toutes les saisies | ⏳ à faire |
| 7 | Statistiques pour vendre plus | US-12 | Mêmes calculs que la tranche 6, plus fins | ⏳ à faire |
| 8 | Export CSV, script de sauvegarde datée, restauration prouvée ; page « Comment installer » | US-13, US-1 (mode d'emploi) | Avant la mise en service, pour que rien ne soit prisonnier | ⏳ à faire |
| 9 | Recette V1 par un testeur indépendant (skill `recette`), dont contrôle sur les deux vrais téléphones | toutes | Preuve que 100 % des critères de la spec sont tenus | ⏳ à faire |
| 10 | Mise en service (skill `mise-en-service`) : comptes réels de l'administratrice, comptes de Lys et Léa, installation sur leurs téléphones | toutes | La recette prouve la version, pas la bascule sur le réel | ⏳ à faire |

Les choix techniques (décisions `DC-n`) sont dans `CONCEPTION.md`.
