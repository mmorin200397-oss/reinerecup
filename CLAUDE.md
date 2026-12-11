# Les Reines de la Récup

Appli web installable (PWA) de suivi d'achat-revente d'occasion pour Lys et Léa : achats en lots, stock, ventes, comptes 50/50, statistiques. Deux téléphones : Xiaomi Redmi Note 13 Pro (Chrome) et iPhone (Safari).

**Références** : `SPEC.md` (exigences), `PLAN.md` (tranches), `CONCEPTION.md` (décisions `DC-n`), `QUESTIONS-Lys-Lea.md` (questions en attente de leurs réponses). Toute nouvelle exigence s'écrit d'abord dans la spec.

## Stack
- `docs/` : HTML, CSS, JS simples, sans compilation, publié sur GitHub Pages. Bibliothèque Supabase copiée dans `docs/vendor/` (version figée).
- Données et comptes : Supabase (région Europe). Schéma et règles d'accès dans `supabase/`.
- Logique de calcul en fonctions pures (`docs/js/calculs.js`), testées sans navigateur.

## Commandes
- Tests auto : `node --test tests/auto/`. Doivent rester au vert.
- Serveur local de pages : `node tests/serveur.js` (port **3222**, aperçu « reines-recup-dev ») ; tests auto sur **3223**. Icônes : `node outils/icones.js`.

## Règles absolues
- **Vraies données** : le projet Supabase réel de l'administratrice n'est jamais utilisé pour tester. Tests et dev : projet Supabase de dev uniquement, données inventées.
- **Secrets** : clé d'administration et mots de passe dans `.env` (exclu de Git), jamais dans `docs/` (qui est public sur GitHub).
- **Sécurité** : chaque table a ses règles d'accès (RLS) et un test qui prouve qu'un inconnu lit zéro ligne. Tout texte affiché passe par `echapper()`.
- **Compatibilité** : une évolution du schéma ne perd aucune donnée existante (migration écrite dans `supabase/`).
- Jamais de `git push`, de mise en ligne ni de création de compte sans l'accord de l'utilisateur.

## Façon de travailler
- Par tranches (`PLAN.md`) : tests auto + vrais téléphones quand l'écran change, puis commit ; tranche cochée dans `PLAN.md` dans le même commit.
- Interface en français, tutoiement, dates JJ/MM/AAAA, montants « 12,50 € ».
- Saisie au pouce : gros boutons (44 px mini), peu de champs obligatoires.
- Commits en français sur `main`.
