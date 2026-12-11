# Vérifications par tranche

## Tranche 1

### Revue de conception (avant tout test et tout code)
- Qui : agent `relecteur-conception` ; quand : 2026-12-11 ; commit de départ : `5aed794`.
- 1re lecture : 0 bloquante, 11 majeures (RD-1 à RD-12, sauf RD-8 en partie), 6 mineures (RD-13 à RD-17, RD-8 en partie). Toutes traitées en réécrivant DC-12 à DC-24 ; questions de la relecture devenues choix par défaut 12 à 15 de la spec (« tranche 1, à valider »).
- 2e lecture (une seule, comme prévu) : RD-1 à RD-17 fermées. Deux majeures nouvelles : RD-18 (rejeu de `ajouter_articles` non reconnu) et RD-19 (vue `achats_resume` qui contournerait la RLS ; `revoke … from public`). Corrigées exactement selon la correction proposée par le relecteur (table `envois`, `security_invoker`, `revoke from public, anon`, tests ajoutés à DC-24), non relues une 3e fois ; elles sont contrôlées par `securite.test.js` et par la relecture du code.
- Écartées : aucune.

## Tranche 2

### Revue de conception (avant tout test et tout code)
- Qui : agent `relecteur-conception`, deux lectures indépendantes (l'une lancée avant une passation de session, l'autre après) ; quand : 2026-12-11 ; commit de départ : `4af2177`.
- 1re lecture A : 0 bloquante, 2 majeures (filtres non conservés ; date d'achat future rendant un lot invendable), 7 mineures (rejeu sur un autre article et types, garde de la vue de saisie, tri à trois niveaux, coût en SQL, tolérance J+1, bandeau, preuve du jeu v1).
- 1re lecture B : 0 bloquante, 3 majeures (perte du mois de sortie d'US-4.4 face à US-10 ; date d'achat future ; filtres), 5 mineures (garde de vue, nettoyage des tests et parallélisme, jointure externe, mesure EG-2, tolérance J+1).
- Traitement : DC-28, DC-29, DC-32 à DC-35 et DC-38 complétées ; choix 27 (date d'achat bornée) et 28 (perte affichée à part, tranche 6) ajoutés à la spec, « à valider ». Arbitrages posés à l'utilisateur par QCM le 2026-12-11 : coût en SQL avec test de comparaison (exception à DC-6) accepté ; tolérance d'un jour côté base acceptée ; codage lancé sans attendre Lys et Léa (questions 9 à 13 de `QUESTIONS-Lys-Lea.md`).
- 2e lecture (une seule) : 13 points vérifiés, tous tenus ; verdict « prête à coder ». Deux compléments mineurs intégrés : sous-catégorie remise à « toutes » au changement de catégorie ; uuid mal formés refusés avec un message clair.
- Écartées : aucune.

## Tranche 4

### Revue de conception (avant tout test et tout code)
- Qui : agent `relecteur-conception` ; quand : 2026-12-11 ; commit de départ : `a77870d` (note non commitée relue).
- 1re lecture : 0 bloquante, 2 majeures (RD-1 : la correction d'un article réaffiche un élément masqué ; RD-2 : pas de branche « listes » dans `recharger` et `changerOnglet`, protection du renommage non décrite), 4 mineures (RD-3 forme des réponses et messages ; RD-4 changement inutile de `chargerListes` ; RD-5 cas de test et nettoyage ; RD-6 brouillon après un renommage).
- Traitement : DC-51 et DC-53 à DC-60 complétées (commit `6611d3c`). Trois arbitrages posés à l'utilisateur par QCM le 2026-12-11, réponses recommandées retenues : choix 37 (l'élément masqué reste masqué à la correction), 38 (catégories masquées proposées « (masquée) » dans « Listes »), 39 (message dédié pour un nom masqué).
- Écartées : aucune ; RD-6 acceptée telle quelle en V1 (écrit dans DC-58).
- 2e lecture : faite par le développeur dans le fil principal, **non indépendante** (sous-agent refusé deux fois : la seule place du poste était prise par une autre session ; option recommandée retenue sur consigne de l'utilisateur). RD-1 à RD-6 vérifiées contre `005_corrections.sql:192-215`, `004_achats_sans_interblocage.sql` et `appli.js:298-330` : toutes fermées. Deux précisions ajoutées à DC-55 (sous-catégorie gardée seulement dans la même catégorie ; lien marque-catégorie toujours posé). L'indépendance est reportée sur la relecture du code et le testeur.
