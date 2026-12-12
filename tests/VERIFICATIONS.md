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

### Relecture du code (écran « Listes »)
- Qui : le développeur, fil principal ; quand : 2026-12-11 ; base : `b32e3f3` + écran non commité.
- Trouvé et corrigé, test d'abord : (1) après un refus de renommage, tous les boutons se réactivaient, et changer de liste laissait l'écran bloqué sans « Annuler » ; (2) un rechargement qui finissait pendant la frappe d'un nouveau nom effaçait le texte tapé (cause des échecs intermittents de deux tests d'ajout sous Chromium).
- Suite complète ensuite : 174 tests, 174 au vert (Chromium, WebKit). Essai visuel par captures 390 × 844 (Chromium, WebKit) : écran conforme, aucune erreur dans la console.
- Revue de sécurité de `007_listes.sql` (lecture du développeur, non indépendante, 2026-12-11) : les trois fonctions vérifient `est_membre()` d'abord, `search_path` vide, aides retirées à public, anon et authenticated, fonctions données à authenticated seulement ; noms nettoyés et bornés à 200 caractères en base ; `modifier_article` garde les gardes de la version 005 (membre, article verrouillé, P0002 si supprimé, catégorie obligatoire). Aucun défaut trouvé. Le skill `security-review` sera passé sur le diff complet de la tranche après son commit.

### Contre-vérification indépendante (testeur)
- Qui : agent `testeur`, boîte noire, Chromium et WebKit 390 × 844, instance de dev (port 3222) ; quand : 2026-12-11 ; base : `b32e3f3` + écran non commité (avec les deux corrections de la relecture).
- Verdicts : 19 critères OK (choix 33 à 39, US-7.4, US-7.5, texte piégé, « Rafraîchir » pendant une frappe ou un renommage, double appui sur « Ajouter », EG-6 44 px et 16 px, console sans erreur JS). Aucun KO.
- Observations : OBS-1 les trois boutons de liste sont grisés pendant un renommage, sans explication à l'écran ; OBS-2 après un refus de renommage, « Annuler » est la seule sortie ; OBS-3 des noms de test traînent masqués dans la base de dev (sans effet).
- Non joué : réseau coupé, nom de plus de 200 caractères côté base (couvert par `listes.test.js`), lecteur d'écran, vrais téléphones (prévus le 2026-12-12). Une partie des scénarios (Léa, choix 37, double appui) seulement en Chromium.
- Revue de sécurité outillée (skill `security-review`, diff `1b761b4..c2d653b`, 2026-12-11) : faite dans le fil principal (sous-agents refusés par le quota partagé). Fonctions de `007_listes.sql` (membre d'abord, `search_path` vide, droits), échappement de chaque texte de l'écran « Listes » (noms, ids, messages, options de catégorie) : aucune vulnérabilité trouvée.

## Tranche 5

### Revue de conception (avant tout test et tout code)
- Qui : agent `relecteur-conception` ; quand : 2026-12-11 ; note relue avant le code (section « Tranche 5 » de `CONCEPTION.md`).
- 9 remarques RD-1 à RD-9, aucune faille ; toutes reportées dans DC-61 à DC-71 (commit `a3e0abc`). Écartées : aucune.

### Relecture du code et revue de sécurité
- Qui : le développeur, fil principal (quota partagé : un seul sous-agent à la fois, gardé pour le testeur) ; **non indépendante** ; quand : 2026-12-11 ; diff `01f52a4..55c2151` (`008_comptes.sql`, `calculs.js`, `appli.js`, `style.css`, `index.html`).
- Vérifié : même formule de dette en SQL (`_dette`) et en JS (`dette`), symétrique, donc l'ordre des profils n'y change rien ; table `reglements` en lecture seule pour les membres (RLS), aucune écriture directe, tout passe par `enregistrer_reglement` et `supprimer_reglement` (membre vérifié d'abord, `search_path` vide, même verrou) ; vue `comptes_totaux` aux droits de l'appelant ; aides retirées à public, anon et authenticated ; chaque texte de l'écran passe par `e()`, confirmations comprises.
- Trouvé : aucun défaut. Remarque mineure gardée : « Voir plus » sur les règlements n'est pas remis à 50 lignes quand on change d'onglet (sans effet sur les comptes).
- Achat saisi au même instant qu'un règlement : pas sous le verrou ; le règlement solde la dette lue, l'achat crée ensuite une nouvelle dette, juste. Non rejoué à deux téléphones.

### Contre-vérification indépendante (testeur)
- Qui : agent `testeur`, boîte noire, Chromium et WebKit 390 × 844, instance de dev (port 3222) ; quand : 2026-12-11 ; base : `a3e0abc` + écran non commité.
- Verdicts : 15 critères OK (US-8.1, US-8.2, US-8.3, choix 40 à 45, refus « Les comptes ont changé », double appui, réseau coupé, EG-5, EG-6). Aucun KO. Calcul refait à part depuis les tables dans 14 états.
- Observations : OBS-1 titre « Comptes » au lieu de « Comptes entre nous » (US-8.2) : corrigé, test d'abord ; OBS-2 le message « Les comptes ont changé » reste affiché jusqu'au prochain affichage (accepté).
- Trouvé par le développeur à la vérification visuelle : onglets qui débordent sous 390 px : corrigé, test d'abord (360 px).
- Non joué : deux téléphones qui valident à la même seconde, vrais téléphones (prévus le 2026-12-12).
- Données de dev : plus de 60 règlements de test écrits, dette de test remise à 0.

## Tranche 6

### Preuve (tranche sans risque : lecture seule, rien de neuf en base)
- Qui : le développeur ; quand : 2026-12-11 ; base : `d4a67d1`.
- Tests d'abord, vus rouges puis verts : 6 tests de calcul (`calculs.test.js`), 4 parcours (Chromium, WebKit) dont les attendus sont recalculés depuis la base de dev, plus le test des onglets à 360 px passé à cinq onglets.
- Couverture de `calculs.js` (suite complète) : 99,74 % des lignes, 93,85 % des branches. Le code de l'écran (`appli.js`) n'est pas mesuré : il tourne dans le navigateur.
- Défaut trouvé à la capture d'écran et corrigé, test d'abord : barres réduites à 4 px (la ligne n'était pas en grille).
- Captures 390 × 844 (Chromium, WebKit) : écran conforme, aucune erreur de page.
- Pas de relecture du code ni de testeur indépendant (tranche sans risque ; quota partagé serré) : la recette de fin de version rejoue tout.
- Non joué : vrais téléphones (2026-12-12) ; temps de chargement avec le volume EG-1 (environ 7 lectures de 1 000 lignes ; EG-2 ne vise que le stock).

## Tranche 8
- **Revue de conception** (2026-12-11, commit de départ a762387) : agent `relecteur-conception`, 1 remarque bloquante (RD-1, étiquette du bloc SQL), 6 majeures (RD-2 à RD-7), 6 mineures (RD-8 à RD-13). Toutes reportées dans `CONCEPTION.md` (DC-88, DC-94) ; aucune écartée. Ses deux questions sont tranchées dans DC-94 : une sauvegarde du réel ne va jamais sur le dev (règle absolue) ; la restauration refuse si la base a des saisies plus récentes (option `--ecraser-recent`). 2e lecture non indépendante : la relance de l'agent a été refusée deux fois par le registre partagé du quota (1 sous-agent à la fois, place prise) ; le développeur a vérifié que RD-1 à RD-7 ont chacune leur correction écrite.
- **Suite complète** (2026-12-11, après les corrections de la relecture) : 265 tests, 265 au vert (Chromium et WebKit pour les parcours) ; preuve de restauration rejouée après correction : 8/8.
- Pas de testeur indépendant pour cette tranche (quota partagé serré, 1 sous-agent à la fois) : la recette V1 (tranche 9) rejoue tout.
- **Preuve de restauration** (`outils/preuve-restauration.js`, dev) : 8 vérifications sur 8 au vert (garde des saisies récentes, restauration d'une sauvegarde vide, base relue égale à A, mêmes chiffres relus en base, profils aux identifiants changés, compteur des listes, base finale identique au départ).
- **Volume RD-7** (2026-12-11, `node outils/mesure-volume.js --preuve-restauration`, dev) : 5 112 articles, 3 003 sorties, 754 achats ; sauvegarde 3,5 Mo ; preuve 8/8 au vert en 26 s ; export « Articles » 5 112 lignes, 0,9 Mo, 1,1 s (réseau du PC, sans 4G simulée) ; volume nettoyé (0 achat restant). Non prouvable : la taille acceptée par l'éditeur SQL du réel.
- **Relecture du code** (2026-12-11, agent indépendant, lecture seule) : 0 bloquant, 1 majeur, 4 mineurs, tous corrigés, test d'abord (vu rouge, puis vert) :
  - M1 : le SQL de restauration vérifie la base où il tourne (seul le dev porte `dev_executer_sql`) : une sauvegarde du dev collée sur le réel, ou l'inverse, s'arrête avant tout.
  - m1 : date de la sauvegarde prise à l'heure du serveur (plus l'horloge du PC) ; la garde des saisies récentes voit aussi une catégorie, sous-catégorie ou marque ajoutée depuis.
  - m2 : lecture par pages enchaînées sur l'identifiant (plus par décalage) ; une sauvegarde aux clés en double ou à un lien cassé est refusée avant d'être écrite (`coherence`). La suite complète l'a montré aussitôt (un achat saisi par un autre test pendant la lecture) : la base est alors relue, 3 fois au plus.
  - m3, m4 : écran Export, les boutons ne restent jamais bloqués sur « Préparation… » ; une erreur survenue pendant qu'on regarde « Mois » s'affiche au retour sur « Exporter » (parcours Chromium et WebKit).
  - À voir sur les vrais téléphones (2026-12-12) : téléchargement depuis l'appli installée sur iPhone ; demande d'autorisation de Chrome au deuxième fichier.

## Recette V1 (tranche 9) : relectures de toute la version

### Relecture du code de toute la version
- Qui : agent indépendant (Sonnet, lecture seule, rien exécuté) ; quand : 2026-12-11 ; commit relu : `3ffc8bd`.
- Périmètre : `docs/` (hors `vendor/`), `supabase/001` à `006` et `dev/`, `outils/` de sauvegarde, restauration, migration et mesure. Hors périmètre, déjà relus et inchangés : `007_listes.sql` (tranche 4), `008_comptes.sql` et `outils/comptes.js` (tranche 5). Les tranches à risque 1 et 2 n'avaient pas de relecture du code notée : celle-ci la tient.
- Résultat : 0 bloquant, 0 majeur, 5 mineurs.
  - R-1 : après une vente, la relecture du stock est toujours jetée (`gen` incrémenté par `afficherStock`) ; le message « stock pas rechargé » ne s'affiche jamais.
  - R-2 : ajouter des articles à un achat supprimé ailleurs donne « Achat inconnu » (22023) et « Réessayer » en boucle, au lieu de « supprimé sur l'autre téléphone ».
  - R-3 (à confirmer) : ordre des verrous inversé entre `modifier_sortie` et `supprimer_achat`, interblocage possible si les deux tombent à la même seconde.
  - R-4 : une vente refusée parce qu'annulée ailleurs (P0002) retire à tort l'article du stock affiché jusqu'au rechargement.
  - R-5 (à confirmer) : « œ », « æ », « ß » normalisés en SQL (`unaccent`) mais pas en JS : deux entrées au lieu d'une dans les statistiques et l'autocomplétion.
- Traitement (2026-12-11, tests d'abord, vus rouges puis verts sur Chromium et WebKit) :
  - R-1 corrigé : `gen` relu après `afficherStock`. La correction a révélé un second défaut que R-1 cachait : le stock relu redessinait l'écran et fermait la confirmation « Annuler cette vente » déjà ouverte (le test US-5.4 WebKit a échoué une fois). Corrigé aussi : avec une confirmation ouverte, le stock relu est gardé en mémoire sans redessin. Tests : « Relecture R-1 » (2 cas, le second retarde la relecture de 1,5 s par page).
  - R-2 corrigé : « Achat inconnu » (22023) à l'ajout d'articles est traité comme une saisie supprimée ailleurs (message, retour à la liste, brouillon effacé). Test « Relecture R-2 ».
  - R-5 corrigé : « œ », « æ », « ß » ramenés à « oe », « ae », « ss » dans `calculs.js`, comme `unaccent` en SQL. Test dans `calculs.test.js`.
  - R-3 écarté, non prouvé : si l'interblocage arrivait, PostgreSQL le détecte et refuse une seule des deux demandes (40P01) ; l'appli affiche l'erreur et « Réessayer » renvoie le même identifiant ; aucune donnée perdue. Deux utilisatrices, même seconde, même lot : rarissime.
  - R-4 écarté : cas d'un « Réessayer » de vente dont la première tentative a été annulée sur l'autre téléphone ; l'article disparaît seulement de l'affichage jusqu'au prochain rechargement (Rafraîchir ou changement d'onglet), la base est juste.
- Écart 63 904 / 62 904 sur la copie du test des tests : le test US-8.1 / DC-64 comparait deux lectures des totaux seulement ; une écriture d'un autre test (ou de la suite lancée en même temps sur la même base de dev) pouvait tomber entre les lectures sans changer les totaux. Il compare maintenant une photo complète (totaux, achats, ventes, règlements) prise deux fois.
- Suite complète après ces corrections : 287 tests, 287 au vert.

### Relecture de sécurité de toute la version
- Qui : agent indépendant (Sonnet, lecture seule, rien exécuté) ; quand : 2026-12-11 ; commit relu : `fab1076`.
- Sain : RLS actif sur les 11 tables, lecture seule `est_membre()`, droits par défaut retirés, vues en `security_invoker` ; fonctions `security definer` avec `search_path = ''` et contrôle de membre ; aucun SQL dynamique exploitable ; tout texte affiché passe par `e()` ; brouillons relus par forme stricte et `.value` ; aucun secret suivi par Git ; gardes dev/réel des outils ; CSV protégé contre les formules ; pas de service worker.
- Résultat : 0 bloquant, 0 majeur, 3 mineurs.
  - S-1 : pas de règle CSP dans `index.html` (seconde barrière si un échappement manquait un jour ; le jeton de session est dans le stockage local).
  - S-2 : la garde « bonne base » de la restauration repose sur la présence de `dev_executer_sql` ; si ce fichier de dev était collé sur le réel, la garde s'inverserait.
  - S-3 : le brouillon en cours reste dans le téléphone après « Se déconnecter ».
- Non couvert : réglages réels du tableau de bord Supabase, corps complet de chaque fonction SQL, `installer.html`, bibliothèque `vendor/`.
- Traitement (2026-12-12, réponses recommandées prises pendant la mission de nuit) :
  - S-1 : règle CSP sur `index.html` et `installer.html`, sans exception « unsafe » ; largeur des barres du Bilan posée par le JS. Commits `44d9406` et `d1636e1`. Preuve : test S-1 (règle présente, script injecté bloqué, détecteur de refus vérifié) et zéro refus pendant tous les parcours, Chromium et WebKit.
  - S-2 : marqueur `instance` (DC-96) exigé en tête du SQL de restauration ; posé sur le dev, la pose sur le réel est une étape de la mise en service. Preuve : `sauvegarde.test.js` (garde en tête ; SQL du réel refusé sur le dev par le marqueur) et `securite.test.js` (table illisible et non modifiable par anonyme, intrus et membre).
  - S-3 : choix 65 de la spec, le brouillon survit à « Se déconnecter » (commit `861e83e`). Preuve : test CD-65, vu rouge en effaçant exprès le brouillon à la déconnexion (commit `46eba62`).
