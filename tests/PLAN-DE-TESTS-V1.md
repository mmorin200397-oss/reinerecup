# Les Reines de la Récup : cahier de tests V1

## 1. En-tête

- **Objet** : prouver, en boîte noire, que la version V1 respecte chaque exigence de `SPEC.md` (critères d'US, exigences générales, choix par défaut). Les attendus viennent de la spec seule, jamais du comportement de l'appli. La spec n'est pas modifiée par ce cahier.
- **Version de la spec** : `SPEC.md` au commit `6cdc713` (tranche 8), relue le 2026-12-11. **Date du cahier** : 2026-12-11.
- **Fichiers** : ce fichier (en-tête, matrice, questions, historique) et trois lots de cas : `PLAN-DE-TESTS-V1-A-saisie-stock.md` (US-1 à US-5, CT-1 à CT-42 et CT-106), `PLAN-DE-TESTS-V1-B-partage-listes-comptes.md` (US-6 à US-9, CT-43 à CT-63 et CT-107), `PLAN-DE-TESTS-V1-C-bilan-export-generales.md` (US-10 à US-13, robustesse, EG, CT-64 à CT-105). Le script `node tests/outils/cahier.js` lit les quatre fichiers ; tous les chiffres viennent de lui.
- **Environnement de la recette** : instance Supabase de **dev uniquement**, données jetables inventées ; jamais le projet réel de l'administratrice. Pages servies par `node tests/serveur.js 3225` (port de recette ; 3222 est celui du développeur, 3223 celui des tests automatiques, 3224 celui de la mesure de volume). Comptes de test Lys et Léa du dev : « comptes de test du .env » (identifiants jamais recopiés ici), plus un troisième compte de test sans profil pour US-6.2. Navigateurs de l'agent : Chromium et WebKit (Playwright), version notée dans chaque preuve. Vrais téléphones (Xiaomi Redmi Note 13 Pro en Chrome, iPhone en Safari) : le 2026-12-12 au soir, joués par l'utilisateur ; les cas qui ne se jugent que sur téléphone sont marqués « joué par l'utilisateur sur téléphone » dans leur titre.
- **Identifiants** : `US-n.k` = k-ième case de l'US n, dans l'ordre de la spec ; `EG-n` = exigence générale ; `CD-n` = choix par défaut numéroté de la spec (le numéro de la spec est gardé, leur ordre dans le fichier n'est pas croissant). `CT-n` = cas de test ; un cas supprimé garde son numéro. **Une case = une exigence** : une case de la spec a souvent plusieurs attentes, le cas les énumère (a, b, c) et passe KO si l'une manque. Les `CD` sont des exigences à part entière : chacun est dans la matrice, couvert par les cas de l'US qu'il précise. Aucune exigence `NR` : V1 est la première version.
- **Cas à lignes** : un cas qui contient L1, L2… se joue ligne par ligne ; il est OK si toutes ses lignes le sont ; la preuve nomme la ligne en échec. Une table de décision ou de limites tient dans un seul cas, une ligne par combinaison.
- **Hypothèses** : `H-n` dans un cas renvoie à la question `Q-n` du paragraphe 7. La couverture est « partielle » tant que la question n'a pas de réponse. La phrase d'introduction d'US-12 (période et catégorie) n'est pas une case : elle est couverte par CD-50 et CD-51.
- **Relecture indépendante du cahier** : faite le 2026-12-11 par l'agent `relecteur-cahier` (modèle Sonnet, spec et cahier seuls, ni code ni avis du développeur). 22 remarques reçues (2 bloquantes, 6 majeures, 14 mineures) et 8 questions à la spec. **Traitées (17)** : RC-1 à RC-16 (corrections ou hypothèses H-29 à H-35, nouveau CT-106), RC-17 (H-37). **Écartées (5), avec leur raison** : RC-18 (formes de prix « 1 000,50 », « 12 500 », espace insécable) et RC-20 (Léa connectée pour les « payé par » et « encaissé par » par défaut, suppression d'une saisie de l'autre, « Perdu » et « Gardé » au Bilan) sont joués comme bords de la campagne 1, et deviennent des cas s'ils cassent ; RC-19 (règlement entre 0 h et 2 h, heure de Paris) n'est pas jouable en boîte noire, car il faudrait régler l'horloge du serveur Supabase : risque laissé, dit au rapport ; RC-21 : les statistiques restent en criticité moyenne, car une statistique fausse ne fausse ni les comptes entre Lys et Léa ni les données, contrairement au Bilan ; RC-22 : les noms courts (« Lyon », « Annecy ») se comprennent par JR-F, et les attendus d'affichage non écrits dans la spec (CT-31 L6, CT-38, CT-85 L2) donnent une observation `OBS`, jamais un KO, si l'appli fait autrement. Questions à la spec : Q-29 à Q-40. Niveau de recette : interne, pas d'accord client.
- **2e relecture indépendante** : faite le 2026-12-14 par l'agent `relecteur-cahier` (spec et cahier seuls) sur les cas ajoutés ou changés depuis le 2026-12-11 (V1.1 et V1.2). 23 remarques reçues, RC-23 à RC-45 (5 bloquantes, 14 majeures, 4 mineures), et 10 questions à la spec, reprises en Q-41 à Q-51. **Traitées (23)** : corrections des cas des fichiers A, B et C, hypothèses H-41 à H-51. **Écartées** : aucune.
- **Tests automatiques et campagne** : la colonne Auto de la matrice est relevée par le script dans les noms des tests de `tests/auto/` (un test qui cite « US-2.5 » ou « choix 42 » protège cette exigence). Les tests qui demandent la config du dev sont ignorés sans elle : ignorés = non protégés (H-16). Une exigence de criticité haute sans test automatique est signalée par le script en « alerte » : c'est un trou à combler par le développeur, pas un défaut du cahier.

## 2. Critère de sortie (le seul)

La recette est close quand : tous les cas ont été joués, ou sont marqués « non joué » avec leur raison ; **0 anomalie bloquante ou majeure ouverte** ; les anomalies mineures ouvertes sont acceptées par écrit par l'utilisateur.

## 3. Gravités d'anomalie

- **Bloquante** : fonction inutilisable ou perte de données, sans contournement.
- **Majeure** : fonction dégradée ou résultat faux, contournement pénible.
- **Mineure** : gêne ou défaut d'aspect, contournement simple.

Les anomalies vivent dans le rapport de tests, pas ici.

## 4. Jeux de données

### 4.1 États de référence
- **B0** : base de dev sans aucune saisie, avec les listes de départ de l'annexe A. Sauvegardée une fois en `S-B0` (`node outils/sauvegarde.js`).
- **JR-F** : jeu financier de référence (tableau 4.2), sauvegardé une fois en `S-JRF`. Chaque bloc part d'un état restauré : `node outils/restauration.js <sauvegarde> --ecraser-recent --appliquer-dev` (sur le dev seulement). Le jeu est monté une première fois par la saisie ou par un script du testeur, sur le dev (H-15).
- **Volume EG-1** : 500 achats, 5 000 articles, 3 000 ventes, dates étalées sur 3 ans, textes variés, graine fixe (`node outils/mesure-volume.js` du développeur, ou script jetable du testeur : H-25). Jamais sur le réel. Nettoyé après le cas.

### 4.2 JR-F (dates absolues, toutes dans le passé de la recette ; montants en euros ; jamais de vraies données)

| Achat | Date | Payé par | Prix | Lieu | Articles (catégorie / sous-catégorie / marque, coût) |
|---|---|---|---|---|---|
| P1 | 10/11/2025 | Lys | 30,00 | Vide-greniers Lyon | P1a Livres / Albums / histoires / Disney, 10,00 ; P1b Livres / BD / Dupuis, 10,00 ; P1c Puzzles / 100 à 500 pièces / Ravensburger, 10,00 |
| P2 | 12/01/2026 | Léa | 20,01 | vide-greniers lyon | P2a Puzzles / Cadre / Djeco, 10,01 ; P2b Livres / sans sous-catégorie / sans marque, 10,00 |
| P3 | 05/03/2026 | Lys | 15,00 | (aucun) | P3a Jeux de construction / Briques / Lego, 15,00 |
| P4 | 20/03/2026 | Léa | 40,00 | Brocante Annecy | P4a Livres / Albums / histoires / Disney, 10,00 ; P4b Livres / BD / Dupuis, 10,00, détail « Lucky Luke n° 3 » ; P4c Puzzles / 100 à 500 pièces / Ravensburger, 10,00 ; P4d Éveil bébé / Hochets / Haba, 10,00 |
| P5 | 15/06/2026 | Lys | 9,98 | Brocante Annecy | P5a Livres / Albums / histoires / Nathan, 3,33, détail « Le petit ours brun » ; P5b Livres / BD / Dupuis, 3,33 ; P5c Puzzles / Cadre / Djeco, 3,32 |

| Vente | Article | Date | Prix | Frais | Encaissé par | Bénéfice |
|---|---|---|---|---|---|---|
| V1 | P1a | 20/01/2026 | 12,00 | 2,00 | Lys | 0,00 |
| V2 | P1b | 10/03/2026 | 25,00 | 0,00 | Léa | 15,00 |
| V3 | P1c | 25/03/2026 | 18,00 | 1,50 | Lys | 6,50 |
| V4 | P2a | 28/03/2026 | 14,00 | 0,00 | Léa | 3,99 |
| V5 | P4a | 05/04/2026 | 9,00 | 0,00 | Léa | −1,00 |
| V6 | P4c | 10/04/2026 | 20,00 | 3,00 | Lys | 7,00 |
| V7 | P2b | 05/05/2026 | 11,00 | 0,00 | Lys | 1,00 |

Sortie sans vente : P3a « Donné » le 02/05/2026. Aucun règlement. Stock restant : P4b, P4d, P5a, P5b, P5c (5 articles, 29,98 €). Total : 13 articles = 7 vendus + 1 donné + 5 en stock. Dette : « Lys doit 5,76 € à Léa ».

### 4.3 Exigences liées au temps : comment les jouer
- **Jours en stock, stock qui dort, année en cours, mois courant de la courbe (US-4.1, US-12.3, US-10.2, CD-19, CD-47, CD-49, CD-54)** : jeu de données daté dans le passé (JR-F, dates absolues) et **date du navigateur simulée** (D_sim : `page.clock.setFixedTime` de Playwright, ou réglage de la date du téléphone). Les dates de référence : D_sim = 30/06/2026 (P4 : 102 jours, P5 : 15 jours), 15/06/2026 et 16/06/2026 (0 et 1 jour), 31/10/2026 (traverse le changement d'heure du 25/10), 31/12/2026 et 01/01/2027 (changement d'année). La base garde sa vraie date : on ne saisit rien de plus tard qu'aujourd'hui.
- **Connectée 30 jours (US-1.4)** : date du navigateur à + 29, + 30, + 31 jours, et lecture du réglage de durée de session du projet de dev (CT-9). Les 30 jours réels ne se prouvent qu'à la mise en service (H-2).
- **Date d'un règlement (CD-42)** : date du jour de Paris, comparée à celle de la machine de recette réglée en heure de Paris.
- **Tolérance « demain » de la base (CD-23, CD-27)** : jouée par appel direct à la base, J+1 accepté, J+2 refusé.

### 4.4 Matériel de recette
Playwright (Chromium, WebKit) pour les cas navigateur ; Node pour les scripts de `outils/` et les relevés de fichiers ; un script jetable du testeur (hors du projet) pour fabriquer des volumes, des coupures de réseau et des appels directs à la base.

## 5. Matrice de traçabilité

Colonnes Début du critère, Cas et Auto : écrites par `node tests/outils/cahier.js --maj`, jamais à la main. Criticité (section 1 du skill : haute = perte ou altération de données enregistrées, faille de sécurité, résultat faux invisible ; moyenne = fonction dégradée ou résultat faux mais visible ; basse = confort) et Couverture sont de l'auteur du cahier et contestables. Couverture : complète, partielle (hypothèse H-n, ou limite non jouable) ou « aucune : raison ». Auto « manuel : raison » = hors de portée de la suite automatique ; vide = aucune protection automatique.

| Exigence | Début du critère | Criticité | Cas | Auto | Couverture |
|---|---|---|---|---|---|
| US-1.1 | Sur le Xiaomi (Chrome) et sur l'iPhone (Safari, «… | moyenne | CT-1, CT-2, CT-3 | 3 : pwa | partielle |
| US-1.2 | Une page « Comment installer » explique en une pag… | basse | CT-4, CT-5 | 1 : parcours | partielle |
| US-1.3 | La connexion se fait par mail + mot de passe. Un m… | moyenne | CT-6, CT-7 | 2 : parcours | partielle |
| US-1.4 | Après connexion, l'appli reste connectée à chaque… | moyenne | CT-8, CT-9, CT-90, CT-92 | manuel : 30 jours réels non automatisables (date simulée, réglage de session) | partielle |
| US-1.5 | Il est impossible de créer un compte depuis l'appl… | haute | CT-10 | 1 : securite | complète |
| US-1.6 | Chaque compte est rattaché à un prénom (Lys ou Léa… | moyenne | CT-6 | 2 : parcours, securite | complète |
| US-2.1 | Un achat a : date (aujourd'hui par défaut), lieu (… | moyenne | CT-12, CT-13, CT-16, CT-22 | 1 : calculs | complète |
| US-2.2 | Champs obligatoires : date, prix payé, payé par. L… | moyenne | CT-12, CT-16 | 1 : securite | complète |
| US-2.3 | Le prix accepte la virgule ou le point (« 12,50 »… | haute | CT-14, CT-15 | 2 : calculs, securite | complète |
| US-2.4 | On ajoute à l'achat un ou plusieurs articles : cat… | haute | CT-12, CT-16, CT-17 | 1 : securite | complète |
| US-2.5 | Le coût d'un article = prix du lot ÷ nombre d'arti… | haute | CT-12, CT-18 | 3 : calculs, securite | complète |
| US-2.6 | Ajouter ou retirer un article d'un lot recalcule l… | haute | CT-19, CT-36 | 6 : calculs, parcours, securite | complète |
| US-2.7 | Un achat sans aucun article est permis (lot pas en… | moyenne | CT-20 | 2 : parcours, securite | complète |
| US-2.8 | Chaque achat et chaque article garde qui l'a saisi… | moyenne | CT-12, CT-21 | 2 : calculs, securite | partielle |
| US-2.9 | Prix par article (V1.1, demande du 12/12/2026) : c… | haute | CT-108, CT-109 | 6 : calculs, parcours, prix-articles | complète |
| US-2.10 | Quand toutes les lignes d'un nouvel achat ont un p… | haute | CT-108, CT-109 | 4 : calculs, parcours, prix-articles | complète |
| US-2.11 | Dans un lot où certains articles n'ont pas de prix… | moyenne | CT-109 | 2 : parcours, prix-articles | complète |
| US-2.12 | Emplacement (V1.2, demande du 12/12/2026) : chaque… | moyenne | CT-115 | 7 : calculs, emplacement, parcours | complète |
| US-3.1 | On choisit l'article dans le stock en filtrant par… | moyenne | CT-23 | 1 : parcours | complète |
| US-3.2 | Une vente a : date (aujourd'hui par défaut), prix… | haute | CT-23, CT-24, CT-25 | 6 : calculs, parcours, securite | partielle |
| US-3.3 | Bénéfice de l'article = prix de vente − frais − co… | haute | CT-23, CT-24 | 4 : calculs, parcours, securite | partielle |
| US-3.4 | Un article vendu sort du stock ; il ne peut pas êt… | haute | CT-23, CT-26 | 3 : parcours, securite | complète |
| US-4.1 | La liste du stock montre chaque article : catégori… | moyenne | CT-28, CT-29 | 2 : calculs, parcours | complète |
| US-4.2 | Filtres : catégorie, sous-catégorie, marque, texte… | moyenne | CT-30, CT-31, CT-33, CT-91 | 6 : calculs, parcours | complète |
| US-4.3 | En haut : nombre d'articles en stock et valeur tot… | haute | CT-28, CT-35 | 2 : calculs, parcours | complète |
| US-4.4 | Un article peut être sorti du stock sans vente (mo… | haute | CT-26, CT-27 | 3 : calculs, parcours, securite | complète |
| US-5.1 | Chacune peut modifier et supprimer toutes les sais… | haute | CT-36, CT-37, CT-106 | 7 : parcours, securite | complète |
| US-5.2 | Toute suppression demande une confirmation qui dit… | haute | CT-39, CT-40, CT-42 | 3 : calculs, parcours, securite | partielle |
| US-5.3 | Supprimer un achat supprime ses articles et leurs… | haute | CT-40 | 3 : calculs, parcours, securite | complète |
| US-5.4 | Annuler une vente remet l'article en stock. | haute | CT-38 | 3 : parcours, securite | complète |
| US-5.5 | Une modification garde qui l'a faite et quand. Si… | haute | CT-36, CT-37, CT-41 | 4 : calculs, parcours, securite | complète |
| US-6.1 | Une saisie faite sur un téléphone apparaît sur l'a… | moyenne | CT-43, CT-90 | 4 : parcours, securite | complète |
| US-6.2 | Un visiteur non connecté, ou un troisième compte,… | haute | CT-44 | 6 : comptes, listes, parcours, securite | complète |
| US-7.1 | Au départ, les listes contiennent les catégories,… | moyenne | CT-45 | 1 : securite | complète |
| US-7.2 | À la saisie, on choisit dans la liste en tapant le… | moyenne | CT-46 | 1 : securite | complète |
| US-7.3 | La liste des marques proposées dépend de la catégo… | basse | CT-47 | 1 : securite | complète |
| US-7.4 | Un écran « Listes » permet d'ajouter, renommer et… | haute | CT-48, CT-51 | 7 : listes, parcours | complète |
| US-7.5 | Deux noms qui ne diffèrent que par les majuscules… | moyenne | CT-49, CT-50 | 5 : calculs, listes, securite | complète |
| US-7.6 | Supprimer une catégorie (V1.2, demande du 12/12/20… | haute | CT-116 | 9 : parcours, supprimer-categorie | complète |
| US-7.7 | Supprimer une sous-catégorie (V1.2, demande du 13/… | haute | CT-120 | 7 : parcours, supprimer-sous-categorie | complète |
| US-8.1 | Solde d'une personne = ce qu'elle a payé (achats,… | haute | CT-54, CT-55, CT-114 | 4 : calculs, comptes, parcours | complète |
| US-8.2 | L'écran « Comptes entre nous » affiche une seule p… | haute | CT-54, CT-57 | 3 : calculs, parcours | complète |
| US-8.3 | Le bouton « On a fait les comptes » enregistre un… | haute | CT-56, CT-59 | 3 : calculs, comptes, parcours | complète |
| US-9.1 | Si l'enregistrement échoue (pas de réseau, serveur… | haute | CT-60, CT-92 | 1 : parcours | partielle |
| US-9.2 | Si l'appli est fermée avant que l'enregistrement r… | haute | CT-62 | 5 : calculs, parcours | complète |
| US-9.3 | Une saisie n'est jamais enregistrée deux fois, mêm… | haute | CT-60, CT-61 | 3 : parcours | complète |
| US-9.4 | Si la base en ligne est en pause (inactivité), l'a… | moyenne | CT-63 | 2 : calculs, parcours | partielle |
| US-10.1 | Pour chaque mois : dépensé (somme des achats du mo… | haute | CT-64, CT-67, CT-114 | 3 : calculs, parcours | complète |
| US-10.2 | Un sélecteur d'année ; les mois sans mouvement aff… | moyenne | CT-64, CT-65, CT-66, CT-68 | 2 : calculs, parcours | complète |
| US-10.3 | Le total de l'année est affiché sous les mois. | haute | CT-64, CT-67, CT-68 | 2 : calculs, parcours | complète |
| US-11.1 | « Ce qu'on vend le plus » : barres par catégorie,… | moyenne | CT-69 | 2 : calculs, parcours | complète |
| US-11.2 | « Bénéfice sur l'année » : courbe du bénéfice cumu… | moyenne | CT-70 | 2 : calculs, parcours | partielle |
| US-11.3 | Les valeurs des graphiques sont égales à celles de… | moyenne | CT-71 | 2 : calculs, parcours | complète |
| US-12.1 | Catégories, sous-catégories et marques rentables :… | moyenne | CT-73 | 2 : calculs, parcours | complète |
| US-12.2 | Délai de vente : nombre moyen de jours entre date… | moyenne | CT-74 | 2 : calculs, parcours | complète |
| US-12.3 | Stock qui dort : articles en stock depuis plus de… | moyenne | CT-75, CT-76 | 2 : calculs, parcours | complète |
| US-12.4 | Meilleurs lieux d'achat : lieux classés par bénéfi… | moyenne | CT-77 | 2 : calculs, parcours | partielle |
| US-12.5 | Prix de vente moyen par catégorie. | moyenne | CT-78 | 2 : calculs, parcours | complète |
| US-12.6 | Saisonnalité : nombre de ventes et bénéfice par mo… | moyenne | CT-79 | 2 : calculs, parcours | complète |
| US-12.7 | Une statistique sans assez de données (moins de 3… | moyenne | CT-80 | 2 : calculs, parcours | complète |
| US-13.1 | Un bouton « Exporter » produit des fichiers CSV (a… | moyenne | CT-81, CT-82, CT-84, CT-85, CT-86 | 13 : calculs, parcours | complète |
| US-13.2 | Un script lancé sur un PC fait une sauvegarde daté… | haute | CT-87, CT-88, CT-89 | 17 : sauvegarde | complète |
| US-14.1 | Dans « Nouvel achat », une case « Consommables (sc… | moyenne | CT-112 | 3 : consommables, parcours | complète |
| US-14.2 | Un achat de consommables n'a jamais d'article : la… | haute | CT-113 | 2 : consommables | complète |
| US-14.3 | Dans la liste des achats, il est marqué « consomma… | basse | CT-112 | 2 : consommables, parcours | complète |
| US-14.4 | Il compte comme tout achat dans ce qu'a payé la pe… | haute | CT-114 | 2 : calculs, consommables | complète |
| US-14.5 | Il se corrige et se supprime comme un achat (US-5)… | haute | CT-114 | 3 : calculs, consommables, parcours | complète |
| US-15.1 | Dans la fiche d'un article, un bouton « Ajouter un… | moyenne | CT-117 | 4 : parcours, photos | complète |
| US-15.2 | Dans le stock, chaque article qui a une photo la m… | moyenne | CT-117 | 1 : parcours | complète |
| US-15.3 | La photo est réduite sur le téléphone avant l'envo… | basse | CT-117 | 3 : calculs, parcours, photos | complète |
| US-15.4 | Seules Lys et Léa voient les photos : un inconnu,… | haute | CT-118 | 1 : photos | complète |
| US-15.5 | Supprimer un article, ou l'achat qui le contient,… | moyenne | CT-119 | 2 : parcours, photos | complète |
| US-15.6 | Un envoi raté affiche « Photo non enregistrée, rée… | moyenne | CT-119 | 2 : parcours | complète |
| US-15.7 | Les photos ne sont pas dans l'export CSV ni dans l… | basse | CT-119 |  | complète |
| US-16.1 | Sur chaque écran de saisie (nouvel achat, ajout d'… | moyenne | CT-121 | 2 : parcours | complète |
| US-16.2 | « Annuler » sur une saisie où rien n'a été tapé fe… | haute | CT-107, CT-121 | 1 : parcours | complète |
| US-16.3 | Pendant un nouvel achat, un ajout d'articles ou un… | haute | CT-122 | 1 : parcours | complète |
| US-16.4 | « Reprendre » rouvre la saisie exactement comme el… | haute | CT-122 | 1 : parcours | complète |
| US-16.5 | Pendant une correction (pas de brouillon, choix 31… | moyenne | CT-122 | 1 : parcours | complète |
| US-16.6 | Une seule saisie en cours à la fois : tant qu'un b… | moyenne | CT-122 | 1 : parcours | complète |
| US-17.1 | Sans rien dans l'adresse, l'appli garde exactement… | haute | CT-123 | 1 : verre | complète |
| US-17.2 | Avec ?verre dans l'adresse (ex. …/?v=15&verre), le… | basse | CT-123 | 3 : verre | complète |
| US-17.3 | Les textes posés sur le verre restent lisibles : l… | moyenne | CT-123 | 1 : verre | complète |
| US-17.4 | Les listes, les montants et les formulaires ne pas… | moyenne | CT-123 | 1 : verre | complète |
| US-17.5 | Rien ne change dans les données ni dans la base. | haute | CT-123 | 1 : verre | complète |
| EG-1 | Volume : l'appli reste utilisable avec 5 000 artic… | moyenne | CT-93 | manuel : mesure au volume par script de recette, hors suite | partielle |
| EG-2 | Temps de réponse : avec ce volume, en 4G, l'écran… | moyenne | CT-94, CT-95 | manuel : mesure de temps réseau émulé et téléphone, hors suite | partielle |
| EG-3 | Fiabilité : voir US-9 ; aucune saisie confirmée n'… | haute | CT-60, CT-61, CT-96 | 15 : calculs, comptes, listes, parcours, securite, supprimer-categorie, supprimer-sous-categorie | complète |
| EG-4 | Appareils : Chrome sur Redmi Note 13 Pro et Safari… | moyenne | CT-97, CT-98 | manuel : téléphones réels (Chrome Android, Safari iPhone) | partielle |
| EG-5 | Ergonomie au pouce : zones touchables d'au moins 4… | moyenne | CT-99, CT-100 | 7 : parcours | partielle |
| EG-6 | Accessibilité : pas d'exigence au-delà d'EG-5 et d… | basse | CT-101 | 5 : parcours | complète |
| EG-7 | Échanges : export CSV (US-13). Pas d'import en V1. | basse | CT-82, CT-84, CT-102 | manuel : ouverture réelle dans Excel | complète |
| EG-8 | Sécurité : règles d'accès par ligne sur toutes les… | haute | CT-44, CT-103, CT-118 | 13 : comptes, listes, photos, securite, supprimer-categorie, supprimer-sous-categorie | partielle |
| EG-9 | Coût : 0 € par mois (offres gratuites de Supabase… | basse | CT-104 | 1 : photos | partielle |
| EG-10 | Bandeau du haut (V1.1) : une seule ligne, discrète… | basse | CT-111 | 1 : parcours | complète |
| CD-1 | Appli web installable (PWA) : un seul code pour An… | moyenne | CT-1, CT-2 | manuel : installation sur téléphones réels | complète |
| CD-2 | Supabase (offre gratuite, région Europe) pour les… | basse | CT-105 | manuel : région et hébergement lus dans les consoles | partielle |
| CD-3 | Bibliothèque Supabase copiée une fois dans le proj… | basse | CT-105 | manuel : choix d'architecture, relecture du dépôt | complète |
| CD-4 | Deux instances : dev (compte de l'utilisateur, don… | haute | CT-105 | manuel : choix d'architecture, deux instances, relecture du dépôt et des réglages | partielle |
| CD-5 | Montants stockés en centimes, dates sans heure, af… | moyenne | CT-12 | manuel : stockage en centimes non visible en boîte noire | partielle |
| CD-6 | Article sorti sans vente (donné, perdu, gardé) : s… | moyenne | CT-27 |  | complète |
| CD-7 | Frais d'une vente à la charge de celle qui encaiss… | haute | CT-55 | 1 : calculs | complète |
| CD-8 | Brouillon gardé sur le téléphone tant qu'une saisi… | moyenne | CT-62 |  | complète |
| CD-9 | Chacune peut tout modifier ; la dernière sauvegard… | haute | CT-41 |  | complète |
| CD-10 | Stock qui dort : seuil de 90 jours par défaut. | basse | CT-75 |  | complète |
| CD-11 | Mot de passe : connexion par mail + mot de passe (… | moyenne | CT-6 |  | complète |
| CD-12 | Quantité : 1 à 100 articles identiques par ligne d… | moyenne | CT-17 |  | complète |
| CD-13 | Longueur des textes : 200 caractères pour un nom d… | moyenne | CT-14, CT-17, CT-53 | 3 : calculs, listes, parcours | complète |
| CD-14 | Noms de liste et lieux : espaces en trop et apostr… | moyenne | CT-13, CT-22, CT-49, CT-52, CT-91 | 1 : listes | complète |
| CD-15 | Liste des achats : les 50 plus récents, puis « Voi… | basse | CT-34 |  | complète |
| CD-16 | Prix tapé : un prix de 0 € est accepté (objet donn… | haute | CT-14 |  | complète |
| CD-17 | Détail d'un achat : affiché dans l'écran de l'acha… | basse | CT-12 |  | complète |
| CD-18 | Écran d'ouverture : l'appli s'ouvre sur le stock ;… | basse | CT-11, CT-28 |  | complète |
| CD-19 | Jours en stock : jours de calendrier entre la date… | moyenne | CT-28, CT-29 |  | complète |
| CD-20 | En haut du stock : nombre et valeur de tout le sto… | basse | CT-28, CT-30 |  | complète |
| CD-21 | Filtres du stock : on ne choisit que parmi les cat… | basse | CT-30, CT-31, CT-32 | 2 : calculs, parcours | complète |
| CD-22 | Tris du stock : « plus ancien d'abord » = date d'a… | basse | CT-33, CT-34 |  | complète |
| CD-23 | Vente : un seul champ « Frais » (plateforme et env… | haute | CT-23, CT-24, CT-25, CT-106 |  | complète |
| CD-24 | Bénéfice affiché après l'enregistrement, dans un b… | moyenne | CT-23, CT-24 |  | complète |
| CD-25 | Sortie sans vente : même écran que la vente ; on c… | moyenne | CT-27 |  | complète |
| CD-26 | Compte des touchers (EG-5) : un toucher = toucher… | basse | CT-23 |  | complète |
| CD-27 | Date d'achat : elle ne peut pas être après aujourd… | moyenne | CT-16, CT-106 |  | complète |
| CD-28 | Perte d'un article sorti sans vente (perdu, donné… | haute | CT-64 | 2 : calculs, parcours | complète |
| CD-29 | Corrections : on corrige depuis l'écran d'un achat… | haute | CT-37, CT-38, CT-42 |  | complète |
| CD-30 | Qui et quand : on garde qui a saisi et quand, et l… | moyenne | CT-36, CT-41 |  | complète |
| CD-31 | Brouillon : un seul par personne et par téléphone,… | haute | CT-62 |  | partielle |
| CD-32 | Administratrice nommée dans le message de base en… | moyenne | CT-63 |  | partielle |
| CD-33 | Écran « Listes » : troisième onglet « Listes », à… | basse | CT-11, CT-48 | 1 : parcours | complète |
| CD-34 | Renommer vers un nom qui existe déjà dans la même… | moyenne | CT-50 | 2 : listes, parcours | complète |
| CD-35 | Masquer une catégorie retire aussi ses sous-catégo… | moyenne | CT-51 | 2 : listes, parcours | complète |
| CD-36 | Ajouter depuis « Listes » un nom qui existe déjà :… | basse | CT-47, CT-49 | 2 : listes, parcours | complète |
| CD-37 | Corriger un article dont la catégorie, la sous-cat… | moyenne | CT-52 | 2 : listes | complète |
| CD-38 | Écran « Listes », sous-catégories : le choix de la… | basse | CT-51 | 1 : parcours | complète |
| CD-39 | Renommer vers le nom d'un élément masqué : refusé,… | basse | CT-50 | 2 : listes, parcours | complète |
| CD-40 | Calcul de la dette (US-8) : seules les ventes comp… | haute | CT-54, CT-55, CT-56 |  | complète |
| CD-41 | Demi-centime : la dette est arrondie au centime in… | haute | CT-54, CT-57 | 1 : calculs | complète |
| CD-42 | « On a fait les comptes » : demande une confirmati… | haute | CT-56, CT-58 | 4 : comptes, parcours | complète |
| CD-43 | Historique des règlements : sous la phrase, du plu… | basse | CT-56, CT-59 | 2 : parcours | complète |
| CD-44 | Supprimer un règlement fait par erreur : possible… | haute | CT-59 | 2 : comptes, parcours | complète |
| CD-45 | Onglet « Comptes », quatrième bouton des onglets,… | basse | CT-11, CT-54 |  | complète |
| CD-46 | Onglet « Bilan », cinquième bouton, après « Compte… | basse | CT-11, CT-64 | 1 : parcours | complète |
| CD-47 | Mois d'un mouvement : un achat compte au mois de s… | haute | CT-64, CT-65, CT-66, CT-67 | 3 : calculs, parcours | complète |
| CD-48 | Période de « Ce qu'on vend le plus » : un choix «… | moyenne | CT-69 | 2 : calculs, parcours | complète |
| CD-49 | Courbe du bénéfice cumulé : de janvier à décembre… | moyenne | CT-70 | 2 : calculs, parcours | partielle |
| CD-50 | Où sont les statistiques : dans l'onglet « Bilan »… | basse | CT-72 | 1 : parcours | complète |
| CD-51 | Période et catégorie des statistiques : « Période… | moyenne | CT-72 | 2 : calculs, parcours | complète |
| CD-52 | Bénéfice d'une vente = prix − frais − coût de l'ar… | moyenne | CT-73 | 3 : calculs, parcours | complète |
| CD-53 | Délai de vente : jours de calendrier entre la date… | moyenne | CT-74 | 2 : calculs, parcours | complète |
| CD-54 | Stock qui dort : articles en stock depuis strictem… | moyenne | CT-75, CT-76 | 3 : calculs, parcours | complète |
| CD-55 | Meilleurs lieux d'achat : les lieux sont regroupés… | moyenne | CT-77 | 2 : calculs, parcours | partielle |
| CD-56 | Prix de vente moyen : prix payé par l'acheteur, fr… | moyenne | CT-78 | 2 : calculs, parcours | complète |
| CD-57 | Saisonnalité : toujours toutes années confondues (… | moyenne | CT-79 | 2 : calculs, parcours | complète |
| CD-58 | Pas assez de ventes : chaque statistique compte le… | moyenne | CT-80 | 2 : calculs, parcours | complète |
| CD-59 | Où est « Exporter » : troisième bouton en haut de… | basse | CT-72, CT-81, CT-86 | 2 : calculs, parcours | partielle |
| CD-60 | Format des CSV : UTF-8 avec la marque d'ordre (BOM… | haute | CT-82, CT-83, CT-84, CT-91, CT-115 | 4 : calculs, parcours | complète |
| CD-61 | Contenu des fichiers : achats (date, lieu, prix pa… | moyenne | CT-81, CT-114 | 6 : calculs, parcours | complète |
| CD-62 | Sauvegarde : node outils/sauvegarde.js sauvegarde… | haute | CT-87 |  | partielle |
| CD-63 | Restauration : node outils/restauration.js <sauveg… | haute | CT-88, CT-89 |  | complète |
| CD-64 | Page « Comment installer » : page à part (installe… | basse | CT-4 | 1 : parcours | complète |
| CD-65 | Brouillon et déconnexion : « Se déconnecter » n'ef… | moyenne | CT-107 | 1 : parcours | complète |
| CD-66 | Prix par article : facultatif, pour garder la sais… | moyenne | CT-108 | 3 : calculs, parcours, prix-articles | complète |
| CD-67 | Prix du lot déjà saisi : sur un lot « à trier » pa… | haute | CT-110 | 1 : prix-articles | complète |
| CD-68 | Bandeau : icônes Rafraîchir (flèche en cercle) et… | basse | CT-111 | 1 : parcours | complète |
| CD-69 | Consommables : une case dans « Nouvel achat » plut… | moyenne | CT-112 | 2 : consommables, parcours | complète |
| CD-70 | Emplacement : texte libre sur l'article (pas sur l… | moyenne | CT-115 | 2 : emplacement, parcours | complète |
| CD-71 | Suppression d'une catégorie : refusée tant qu'un a… | haute | CT-116 | 4 : parcours, supprimer-categorie | complète |
| CD-72 | Photo ajoutée depuis la fiche : une photo par arti… | moyenne | CT-119 |  | complète |
| CD-73 | Photos hors sauvegarde : la sauvegarde JSON et l'e… | basse | CT-119 |  | complète |
| CD-74 | Suppression d'une sous-catégorie : même règle que… | haute | CT-120 | 5 : parcours, supprimer-sous-categorie | complète |
| CD-75 | Place d'« Annuler » : en haut à gauche de l'écran… | moyenne | CT-121, CT-122 |  | complète |

## 6. Cas de test

Les cas sont dans les trois lots (en-tête, section 1). Types : nominal, limite, erreur, robustesse, général, non-régression (aucun en V1). Les décomptes viennent du script.

## 7. Questions à la spec

Chaque question renvoie à l'hypothèse `H-n` du même numéro, citée dans un cas.

- **Q-1** (H-1) US-1.1 : « plein écran sans barre d'adresse » : le mode « standalone » (barre d'état du téléphone visible, aucune barre d'adresse) suffit-il ?
- **Q-2** (H-2) US-1.4 : comment prouver « au moins 30 jours » sans attendre ? Hypothèse : date du navigateur simulée à + 29, + 30, + 31 jours et lecture du réglage de session du dev ; la preuve réelle se fait à la mise en service.
- **Q-3** (H-3) Messages de refus (prix négatif, trop de décimales, quantité, longueurs, dates, noms) : la spec ne fixe pas les textes. Hypothèse : refus, rien d'enregistré, message compréhensible en français ; le texte exact n'est pas vérifié. Faut-il fixer les textes ?
- **Q-4** (H-4) US-3.2 / CD-23 : un frais négatif est-il refusé comme un prix négatif ? Hypothèse : oui.
- **Q-5** (H-5) CD-24 : avec des frais vides, le bandeau dit-il « 0,00 € de frais » ? Hypothèse : oui.
- **Q-6** (H-6) CD-25 / CD-29 : peut-on annuler une sortie sans vente (donné, perdu, gardé) pour remettre l'article en stock ? Hypothèse : oui, depuis la fiche de l'article.
- **Q-7** (H-7) US-5.2 / US-5.4 : supprimer une vente et l'annuler sont-ils la même chose (l'article revient en stock) ? Hypothèse : oui.
- **Q-8** (H-8) US-11.2 / CD-49 : le bénéfice cumulé d'une année part-il de 0 en janvier (sans reprendre les années précédentes) ? Hypothèse : oui.
- **Q-9** (H-9) EG-2 : « en 4G » n'a pas de profil réseau, et la spec ne dit pas sur quel appareil mesurer. Hypothèse : 9 Mbit/s descendant, 170 ms d'aller-retour, émulé sur PC = verdict ; la 4G « lente » de 1,6 Mbit/s en observation ; le Redmi en 4G réelle = confirmation.
- **Q-10** (H-10) CD-55 : quelle orthographe affiche une ligne qui regroupe « Vide-greniers Lyon » et « vide-greniers lyon » ? Hypothèse : une seule ligne, l'une ou l'autre écriture.
- **Q-11** (H-11) CD-32 : quel prénom d'administratrice sur l'instance de dev ? Hypothèse : un prénom est réglé ; on vérifie qu'il remplace « [administratrice] ».
- **Q-12** (H-12) Affichages non fixés : stock vide, filtre sans résultat, graphique sans vente, période sans donnée, négatif (signe moins). Hypothèse : liste vide ou message court, jamais d'erreur ni d'écran cassé.
- **Q-13** (H-13) US-9.1 : « un message clair » : hypothèse : sans jargon technique (code, trace), il dit que l'enregistrement a échoué et que la saisie est gardée.
- **Q-14** (H-14) CD-31 : quand deux saisies différentes sont en cours (achat puis vente), laquelle garde le brouillon ? Hypothèse : la plus récente.
- **Q-15** (H-15) Qui monte B0 et JR-F sur le dev, et comment (saisie à la main ou script du testeur) ? Hypothèse : le testeur, une fois, puis restauration par sauvegarde avant chaque bloc.
- **Q-16** (H-16) Les tests automatiques qui demandent la config du dev sont ignorés sans elle. La campagne dispose-t-elle de cette config ? Hypothèse : oui sur le poste de recette ; un test ignoré compte « non joué ».
- **Q-17** (H-17) US-1.2 : « avec captures » alors que CD-64 prévoit des schémas jusqu'au 2026-12-12 : la page est-elle « OK avec réserve » avant les captures réelles ? Hypothèse : oui.
- **Q-18** (H-18) US-1.3 : le message « Mail ou mot de passe incorrect » est-il aussi celui d'un mail inconnu ? Hypothèse : oui.
- **Q-19** (H-19) US-2.8 : l'heure de « saisi le » est-elle en heure de Paris ? Hypothèse : oui.
- **Q-20** (H-20) US-7.5 : renommer un élément en ne changeant que la casse (« Livres » en « LIVRES ») est-il permis ? Hypothèse : oui (ce n'est pas un doublon).
- **Q-21** (H-21) EG-5 : la spec ne fixe que 360 px de large (CD-46). Hypothèse : relevés à 390 x 844 et 360 x 780.
- **Q-22** (H-22) CD-55 : avec un filtre de catégorie, « achetés » compte-t-il seulement les articles de cette catégorie ? Hypothèse : oui.
- **Q-23** (H-23) CD-59 : nom des quatre autres fichiers d'export. Hypothèse : même forme que celui des achats, avec le nom du bouton sans accent (`reglements`).
- **Q-24** (H-24) CD-62 : que montrent « les chiffres clés » de la sauvegarde ? Hypothèse : au moins le nombre de lignes par table.
- **Q-25** (H-25) EG-1 : le script de mesure du développeur nettoie tout à la fin ; pour jouer les écrans à ce volume, faut-il une option qui garde les données (ajout à demander au développeur) ou un script jetable du testeur ? Hypothèse : script jetable du testeur.
- **Q-26** (H-26) EG-5 : « une vente se saisit en 5 touchers » vise-t-elle la vente courante (prix, éventuellement frais) ? Hypothèse : oui ; avec une autre encaisseuse, le nombre est noté en observation.
- **Q-27** (H-27) EG-8 : la clé publique « anon » de Supabase dans `docs/` est-elle tolérée (publique par conception) ? Hypothèse : oui, seule la clé d'administration est interdite.
- **Q-28** (H-28) CD-14 : « œ » et « oe » sont-ils le même nom de lieu ? Hypothèse : la spec ne le dit pas ; on vérifie seulement l'absence d'erreur.

- **Q-29** (H-29) CD-25 : une sortie sans vente a-t-elle la même borne de date que la vente (pas avant la date d'achat) ? Hypothèse : oui.
- **Q-30** (H-30) US-6.2 : que montre un compte connecté qui n'est ni Lys ni Léa, ou un compte sans prénom ? Hypothèse : aucune donnée ; la forme de l'écran n'est pas vérifiée.
- **Q-31** (H-31) CD-43 : dans quel ordre s'affichent des règlements du même jour ? Hypothèse : le dernier saisi d'abord.
- **Q-32** (H-32) US-5.1 / CD-23 / CD-27 : une correction de date qui mettrait la vente avant l'achat, ou une date après aujourd'hui, est-elle refusée comme à la création ? Hypothèse : oui, et les plafonds aussi.
- **Q-33** (H-33) CD-31 / US-9.2 : un bouton « Annuler » permet-il d'abandonner un brouillon ? Hypothèse : oui.
- **Q-34** (H-34) CD-62 : une sauvegarde abîmée (JSON coupé, table absente, clé en double) est-elle refusée sans rien toucher ? Hypothèse : oui.
- **Q-35** (H-35) US-1.1 : « son icône » : faut-il les tailles 192 et 512 px ? Hypothèse : oui (tailles usuelles d'une appli installable).
- **Q-36** (H-36) CD-47 : le sélecteur d'année offre « les années qui ont un achat ou une sortie » : une vente compte-t-elle comme une sortie ? Hypothèse : oui.
- **Q-37** (H-37) CD-57 / CD-58 : le seuil de 3 ventes de la saisonnalité compte-t-il la période choisie ou toutes les années ? Hypothèse : la période choisie.
- **Q-38** (H-38) US-4.4 / CD-6 contre CD-28 : la perte d'un article sorti sans vente compte-t-elle une seule fois ? Hypothèse : oui, le cahier suit CD-28 ; le texte de US-4.4 et CD-6 est à aligner.
- **Q-39** (H-39) US-5.2 : la confirmation de suppression d'un achat sans lieu cite-t-elle sa date ? Hypothèse : oui.
- **Q-40** (H-40) CD-36 / US-7.3 : une marque tapée à la saisie est-elle liée à la catégorie de l'article ? Hypothèse : oui.
- **Q-41** (H-41) US-2.10 : corriger le prix d'un lot dont tous les articles ont un prix : refusé, champ verrouillé ou ignoré ? Hypothèse : le lot garde la somme de ses articles, quel que soit le moyen.
- **Q-42** (H-42) US-2.9 : un prix de ligne « 0 » vaut-il 0 € (CD-16) ou « sans prix » ? Règles du prix d'article et longueur de l'emplacement (CD-13) non dites. Hypothèse : mêmes règles que le prix du lot ; emplacement limité comme le lieu.
- **Q-43** (H-43) CD-71 : la base accepte-t-elle encore de masquer une catégorie (ancien téléphone) ? US-2.12 renvoie au choix 70 pour l'ancien téléphone, qui n'en parle pas. Hypothèses : la base accepte encore de masquer une catégorie (CD-74 ne le refuse que pour une sous-catégorie ; si elle refuse, CT-51 et CT-116 L6 ne sont pas jouables, pas KO) ; un article sans emplacement est accepté sans erreur.
- **Q-44** (H-44) US-14.2 : un achat de consommables (ou « à trier ») apparaît-il dans « Meilleurs lieux d'achat » (CD-55) ? Hypothèse : non, il n'entre pas dans les statistiques.
- **Q-45** (H-45) US-14.1 : cocher « Consommables » après avoir rempli des lignes efface-t-il les lignes ? Le nombre d'articles d'un consommable dans l'export vaut-il 0 ? Hypothèse : oui aux deux.
- **Q-46** (H-46) CD-73 : après restauration, fichiers présents, l'article retrouve-t-il sa photo ? « Changer la photo » supprime-t-il l'ancien fichier ? Hypothèse : oui à la première ; la seconde est relevée, pas exigée.
- **Q-47** (H-47) US-16.2 : une saisie tapée puis effacée, ou une correction remise à sa valeur d'origine, ferme-t-elle sans question ? Hypothèse : non tranché, relevé en observation.
- **Q-48** (H-48) US-16.3 et CD-31 : à la réouverture avec une saisie en cours, l'écran se rouvre-t-il seul, ou seul le bandeau « Reprendre » s'affiche ? Hypothèse : les deux sont admis si la saisie revient intacte.
- **Q-49** (H-49) US-17.3 : « blanc à 70 % au moins » = opacité du fond ≥ 0,70 ? Un `?verre` doit-il ne pas être mémorisé ? Hypothèse : oui aux deux.
- **Q-50** (H-50) CD-61 et US-2.12 : la liste des colonnes d'« Articles » ne cite pas l'emplacement, que US-2.12 fait sortir dans cet export. Hypothèse : une colonne « Emplacement », à n'importe quelle place avant l'identifiant.
- **Q-51** (H-51) US-15.1 et US-15.6 : textes de la confirmation de retrait non donnés ; « réessaie » : bouton ou nouveau choix de la photo ? Hypothèse : toute confirmation explicite ; rechoisir la photo suffit.

## 8. Historique

| Date | Version de la spec | Changement |
|---|---|---|
| 2026-12-11 | commit `6cdc713` | Création du cahier V1 : tous les cas (CT-1 et suivants) sont nouveaux ; matrice des critères d'US, des EG et des CD ; premier relevé de la colonne Auto. |
| 2026-12-11 | commit `6cdc713` | Relecture indépendante : RC-1 à RC-8 corrigées (CT-19, CT-25, CT-37, CT-39, CT-48, CT-59, CT-81, nouveau CT-106) ; RC-9 à RC-16 traitées par hypothèses H-29 à H-35 ou corrections ; questions Q-29 à Q-40 ajoutées. Restent ouvertes : RC-17 à RC-22 (seuil de saisonnalité en CT-80, limites de saisie du prix, règlement entre 0 h et 2 h, cas de Léa connectée, criticité des statistiques, clarté de noms). |
| 2026-12-12 | V1.1 | Prix par article (US-2.9 à US-2.11, choix 66 et 67 : CT-108 à CT-110) et bandeau du haut (EG-10, choix 68 : CT-111). Les critères V1.1 sont placés après US-2.8 pour ne pas renuméroter. |
| 2026-12-12 | V1.1 | Achats de consommables (US-14, choix 69 : CT-112 à CT-114) ; US-8.1, US-10.1 et choix 61 précisés (consommables compris). |
| 2026-12-12 | V1.2 | Emplacement (US-2.12, choix 70 : CT-115). Suppression d'une catégorie (US-7.6, choix 71) et photo (US-15, choix 72 et 73) : lignes ajoutées sans cas, en attendant leur code. Dans la spec, la suppression est placée après la règle des doublons pour garder US-7.5. Choix 68 : icônes dessinées. |
| 2026-12-12 | V1.2 | Suppression d'une catégorie (US-7.6, choix 71 : CT-116) ; CT-51 masque la catégorie par la base (l'écran ne le fait plus). |
| 2026-12-12 | V1.2 | Photo d'un article (US-15, choix 72 et 73 : CT-117 à CT-119). |
| 2026-12-13 | V1.2 | Suppression d'une sous-catégorie (US-7.7, choix 74 : CT-120) ; plus de liste « Masqués » pour les sous-catégories. |
| 2026-12-13 | V1.2 | Quitter une saisie sans la perdre (US-16, choix 75 : CT-121, CT-122). |
| 2026-12-14 | V1.2 | Essai du look « verre » (US-17 : CT-123). |
| 2026-12-14 | V1.2 | 2e relecture indépendante : RC-23 à RC-45 traitées (fichiers A, B et C ; CT-51, CT-107, CT-116 et CT-120 réécrits), questions Q-41 à Q-51. |
