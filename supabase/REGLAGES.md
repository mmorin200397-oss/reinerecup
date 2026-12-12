# Réglages Supabase hors SQL (DC-21)

À refaire à la main sur chaque projet Supabase (dev fait le 2026-12-11 ; réel à la tranche 10), puis vérifier.

| Réglage | Où (tableau de bord Supabase) | Valeur | Preuve |
|---|---|---|---|
| Inscription libre | Authentication, Sign In / Providers, « Allow new users to sign up » | coupée | `securite.test.js` : inscription refusée (`signup_disabled`) |
| Connexions anonymes | Authentication, Sign In / Providers, « Allow anonymous sign-ins » | coupées | essai manuel : aucun bouton anonyme dans l'appli, réglage lu à l'écran |
| Durée des sessions | Authentication, Sessions | réglages par défaut (pas de durée maximale, pas de délai d'inactivité) | US-1.4 sur les vrais téléphones (30 jours) |
| Limite de connexions | Authentication, Rate Limits | par défaut ; l'appli affiche « Trop d'essais, attends quelques minutes » | `parcours.test.js` (réponse 429 simulée) |
| Clé publique | Project Settings, API Keys, Publishable key | recopiée dans `docs/js/config.js` avec l'adresse du projet | la page se connecte |
| Clé secrète | Project Settings, API Keys, Secret keys | dans `.env` seulement (jamais dans Git ni dans `docs/`) | `node outils/comptes.js` fonctionne |

Ordre pour un nouveau projet : couper inscription et anonymes, exécuter `001_schema.sql`, `002_listes_depart.sql` puis `003_sorties.sql` dans l'éditeur SQL (vérifier l'empreinte du texte collé), créer les comptes.
**Projet de dev seulement** : `supabase/dev/000_executer_sql_DEV_SEULEMENT.sql` (collé une fois, le 2026-12-11) permet à `node outils/migrer-dev.js <fichier.sql>` d'appliquer les migrations avec la clé secrète. **Ne jamais l'exécuter sur le projet réel** : sur le réel, les fichiers `supabase/0NN_*.sql` se collent dans l'éditeur SQL, dans l'ordre.
Note : les projets récents ne donnent aucun droit par défaut sur les nouvelles tables ; `001_schema.sql` les donne explicitement (DC-25).
**Avant `003_sorties.sql` sur un projet qui a déjà des achats** (DC-32) : lister les achats datés dans le futur, qui deviendraient invendables, et les corriger avec l'administratrice avant la migration :
`select id, date_achat, lieu from public.achats where date_achat > current_date + 1;` (résultat attendu : aucune ligne).

**Marqueur de l'instance (S-2, DC-96)** : `009_instance.sql` crée la table sans valeur. Dev : `supabase/dev/001_marqueur_dev_DEV_SEULEMENT.sql` (appliqué le 2026-12-12). Réel, à la mise en service seulement, après `009_instance.sql` : `insert into public.instance (nature) values ('reel');` puis `select nature from public.instance;` (attendu : une ligne, `reel`). Sans ce marqueur, toute restauration sur le réel est refusée.
