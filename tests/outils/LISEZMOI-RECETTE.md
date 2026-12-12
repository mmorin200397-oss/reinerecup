# Outillage de recette (campagne 1)

- Pages : `node tests/serveur.js 3225` (déjà lancé par l'orchestrateur ; ne pas l'arrêter). Base : dev seulement (`tests/supabase-dev.js` refuse toute autre adresse).
- `recette.js` : `ouvrir({navigateur:'chromium'|'webkit', compte:'lys'|'lea'|null, viewport, dateSimulee})` ouvre l'appli sur 3225, connectée (identifiants lus dans `.env`, jamais écrits) ; `preuve(page, nom)` écrit `<nom>.txt` (texte de page) et `<nom>.png` dans `tests/preuves-V1/campagne-1/` ; `ecrire(nom, contenu)` écrit une preuve brute.
- `monter-b0.js` : compare le dev à l'annexe A de la spec (sans option) ; `--appliquer` vide les saisies (achats, articles, sorties, règlements, lieux) et retire les entrées hors annexe. Monte l'état B0.
- Sauvegardes (dossier `sauvegardes/`, hors Git) : `S-B0.json` = état B0 (7 catégories, 51 sous-catégories, 72 marques, 0 saisie) ; `S-avant-B0.json` = dev avant le montage (résidus de tests, 403 achats).
- Restaurer B0 (vérifié le 12/12/2026) : `node outils/restauration.js sauvegardes/S-B0.json --ecraser-recent --appliquer-dev`.
- `lot1-us1.js` : modèle d'un lot (CT-3, 4, 6, 7, 8, 9, 10, 11 et bords de US-1, Chromium puis WebKit) ; sortie brute dans `tests/preuves-V1/campagne-1/lot1-sortie.txt`.
- `cahier.js` : comptage des verdicts (`node tests/outils/cahier.js`).
- Pièges : la page de connexion a des champs `required` mais envoie quand même la requête (voir OBS-2) ; la console WebKit affiche un refus de feuille de style (CSP) seulement après une capture Playwright : artefact de l'outil, pas un défaut ; ne jamais saisir de date postérieure à aujourd'hui en base.
