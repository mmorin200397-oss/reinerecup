# Les Reines de la Récup : spécification V1

## Contexte
- Lys et Léa font de l'achat-revente d'occasion pour enfants : jouets, livres, puzzles, jeux. Elles achètent en lots (vide-greniers, brocantes) et revendent article par article.
- Elles veulent suivre leurs comptes, savoir qui doit combien à l'autre et savoir ce qui se vend le mieux pour vendre plus.
- Deux utilisatrices, deux téléphones : un **Xiaomi Redmi Note 13 Pro** (Android, Chrome) et un **iPhone** (Safari). Mêmes données pour les deux.
- Les données vivent en ligne (Supabase, région Europe). Les pages de l'appli sont hébergées sur GitHub Pages. Aucune donnée ni aucun secret dans le code.
- Les comptes réels (Supabase, GitHub) appartiennent à l'une d'elles. Le développement se fait sur un compte de dev séparé, avec des données inventées.

## Hors périmètre V1
- ~~Photos des articles~~ : demandées le 12/12/2026, entrées dans la spec (US-15).
- Mode hors ligne complet (seul un brouillon protège une saisie en cours, voir US-9).
- Notifications, temps réel (on recharge, on ne pousse pas).
- Version ordinateur (l'appli marche dans un navigateur de PC, mais n'est pas recettée en format PC).
- Déclaration fiscale.

---

## US-1 : Installer l'appli et se connecter
**En tant que** Lys ou Léa, **je veux** installer l'appli sur l'écran d'accueil de mon téléphone et m'y connecter, **afin de** l'ouvrir comme une vraie appli.

- [ ] Sur le Xiaomi (Chrome) et sur l'iPhone (Safari, « Partager » puis « Sur l'écran d'accueil »), l'appli s'installe avec son nom « Les Reines de la Récup » et son icône, et s'ouvre en plein écran sans barre d'adresse.
- [ ] Une page « Comment installer » explique en une page les deux façons (Android, iPhone), avec captures.
- [ ] La connexion se fait par mail + mot de passe. Un mauvais mot de passe affiche « Mail ou mot de passe incorrect ».
- [ ] Après connexion, l'appli reste connectée à chaque réouverture (au moins 30 jours sans se reconnecter), jusqu'à « Se déconnecter ».
- [ ] Il est impossible de créer un compte depuis l'appli : seuls les deux comptes créés par l'administratrice existent.
- [ ] Chaque compte est rattaché à un prénom (Lys ou Léa), affiché en haut de l'écran.

## US-2 : Saisir un achat (un lot) et ses articles
**En tant que** Lys ou Léa, **je veux** saisir un achat et les articles qu'il contient, **afin de** connaître mon stock et le coût de chaque article.

- [ ] Un achat a : date (aujourd'hui par défaut), lieu (liste des lieux déjà saisis + texte libre), prix payé en euros, payé par (Lys ou Léa, la personne connectée par défaut), détail facultatif.
- [ ] Champs obligatoires : date, prix payé, payé par. Le lieu et le détail sont facultatifs.
- [ ] Le prix accepte la virgule ou le point (« 12,50 » et « 12.50 » donnent 12,50 €), ouvre le clavier numérique, refuse un nombre négatif ou plus de deux décimales.
- [ ] On ajoute à l'achat un ou plusieurs articles : catégorie (obligatoire), sous-catégorie, marque, détail (facultatifs), et une **quantité** (1 par défaut) qui crée autant d'articles identiques.
- [ ] Le coût d'un article = prix du lot ÷ nombre d'articles du lot, arrondi au centime ; les centimes restants vont aux premiers articles pour que la somme des coûts égale le prix du lot.
- [ ] Ajouter ou retirer un article d'un lot recalcule le coût de tous les articles du lot.
- [ ] Un achat sans aucun article est permis (lot pas encore trié) ; il est signalé « à trier » dans la liste des achats.
- [ ] Chaque achat et chaque article garde qui l'a saisi et quand.
- [ ] **Prix par article** (V1.1, demande du 12/12/2026) : chaque ligne d'article a un champ « Prix » facultatif, prix d'un article (une quantité de 3 à 2,00 € fait trois articles à 2,00 €). Le coût d'un article qui a un prix est ce prix ; les articles sans prix se partagent, comme ci-dessus, le reste du prix du lot (prix du lot − prix des articles qui en ont un, jamais moins de 0).
- [ ] Quand toutes les lignes d'un nouvel achat ont un prix, le prix payé se calcule seul (somme des articles) et ne se tape pas ; si une ligne sans prix s'ajoute ensuite, le prix payé redevient à taper et reprend la valeur tapée avant le calcul (vide si rien n'avait été tapé), jamais la somme calculée. Dès qu'un lot a au moins un article et que tous ses articles ont un prix, son prix est la somme de leurs prix, tenue par la base à chaque ajout, modification ou suppression d'article.
- [ ] Dans un lot où certains articles n'ont pas de prix, la somme des prix des articles ne peut pas dépasser le prix du lot : message « Les prix des articles dépassent le prix payé pour le lot ».
- [ ] **Emplacement** (V1.2, demande du 12/12/2026) : chaque ligne d'article a un champ « Emplacement » facultatif, en texte libre (ex. « carton 3, garage »), qui propose les emplacements déjà saisis. Une quantité de 3 donne le même emplacement aux trois articles. L'emplacement se voit dans le stock, se cherche par le filtre texte, se corrige avec l'article (US-5), sort dans l'export « Articles » et passe dans la sauvegarde. Un ancien téléphone qui n'envoie pas d'emplacement enregistre l'article sans emplacement (choix 70).

## US-3 : Saisir une vente
**En tant que** Lys ou Léa, **je veux** saisir la vente d'un article du stock, **afin de** suivre ce que je gagne.

- [ ] On choisit l'article dans le stock en filtrant par catégorie, sous-catégorie, marque ou mot du détail.
- [ ] Une vente a : date (aujourd'hui par défaut), prix de vente, frais facultatifs (plateforme, envoi ; 0 par défaut), encaissé par (Lys ou Léa, la personne connectée par défaut).
- [ ] Bénéfice de l'article = prix de vente − frais − coût de l'article, affiché après l'enregistrement.
- [ ] Un article vendu sort du stock ; il ne peut pas être vendu deux fois.

## US-4 : Voir le stock (inventaire)
**En tant que** Lys ou Léa, **je veux** voir ce qui a été acheté et pas encore vendu, **afin de** savoir quoi mettre en vente.

- [ ] La liste du stock montre chaque article : catégorie, sous-catégorie, marque, détail, coût, date d'achat, nombre de jours en stock.
- [ ] Filtres : catégorie, sous-catégorie, marque, texte libre. Tri : plus ancien d'abord (par défaut) ou par catégorie.
- [ ] En haut : nombre d'articles en stock et valeur totale (somme des coûts).
- [ ] Un article peut être **sorti du stock sans vente** (motif : donné, perdu, gardé) ; son coût compte alors comme une perte du mois de sortie.

## US-5 : Corriger une erreur
**En tant que** Lys ou Léa, **je veux** modifier ou supprimer un achat, un article ou une vente, **afin de** corriger une faute de saisie.

- [ ] Chacune peut modifier et supprimer toutes les saisies, les siennes comme celles de l'autre.
- [ ] Toute suppression demande une confirmation qui dit ce qui sera supprimé.
- [ ] Supprimer un achat supprime ses articles et leurs ventes ; la confirmation donne le nombre d'articles et de ventes concernés.
- [ ] Annuler une vente remet l'article en stock.
- [ ] Une modification garde qui l'a faite et quand. Si les deux modifient la même fiche, la dernière sauvegarde gagne.

## US-6 : Partager les mêmes données
**En tant que** Lys ou Léa, **je veux** voir ce que l'autre a saisi, **afin de** travailler sur les mêmes comptes.

- [ ] Une saisie faite sur un téléphone apparaît sur l'autre à l'ouverture de l'appli, au retour dans l'appli (après être passée sur une autre) et par le bouton « Rafraîchir ».
- [ ] Un visiteur non connecté, ou un troisième compte, ne lit et n'écrit aucune donnée (zéro ligne).

## US-7 : Listes de catégories, sous-catégories et marques
**En tant que** Lys ou Léa, **je veux** choisir catégorie, sous-catégorie et marque dans des listes que je peux compléter, **afin de** saisir vite et avoir des statistiques propres.

- [ ] Au départ, les listes contiennent les catégories, sous-catégories et marques de l'annexe A.
- [ ] À la saisie, on choisit dans la liste en tapant les premières lettres ; si le nom n'existe pas, on peut l'écrire et il est ajouté à la liste.
- [ ] La liste des marques proposées dépend de la catégorie choisie (les marques de l'annexe pour cette catégorie d'abord, puis toutes les autres).
- [ ] Un écran « Listes » permet d'ajouter, renommer et masquer un élément. Renommer met à jour tous les articles qui l'utilisent ; masquer le retire des choix sans toucher les articles existants.
- [ ] Deux noms qui ne diffèrent que par les majuscules ou les accents ne peuvent pas coexister dans une même liste.
- [ ] **Supprimer une catégorie** (V1.2, demande du 12/12/2026) : dans « Listes », une catégorie n'a plus « Masquer » mais « Supprimer ». Après confirmation (« Supprimer la catégorie X ? »), elle disparaît pour de bon, avec ses sous-catégories et ses liens aux marques. Si au moins un article l'utilise (en stock, vendu ou sorti), rien n'est supprimé et le message dit « N articles utilisent cette catégorie : change d'abord leur catégorie » (au singulier pour un seul article). Une catégorie déjà masquée se supprime pareil. Les marques gardent « Masquer » ; les sous-catégories se suppriment aussi (US-7.7) (choix 71).
- [ ] **Supprimer une sous-catégorie** (V1.2, demande du 13/12/2026) : dans « Listes », une sous-catégorie n'a plus « Masquer » mais « Supprimer », et il n'y a plus de liste « Masqués » pour les sous-catégories. Après confirmation (« Supprimer la sous-catégorie X ? »), elle disparaît pour de bon de l'appli. Si au moins un article l'utilise (en stock, vendu ou sorti), rien n'est supprimé et le message dit « N articles utilisent cette sous-catégorie : change d'abord leur sous-catégorie » (au singulier pour un seul article) (choix 74).

## US-8 : Compter qui doit combien (partage 50/50)
**En tant que** Lys ou Léa, **je veux** savoir qui doit de l'argent à l'autre, **afin de** partager moitié-moitié sans calcul.

- [ ] Solde d'une personne = ce qu'elle a payé (achats, consommables compris, US-14) − ce qu'elle a encaissé net (ventes − frais) + ce qu'elle a versé à l'autre en règlement − ce qu'elle a reçu de l'autre.
- [ ] L'écran « Comptes entre nous » affiche une seule phrase : « Léa doit X € à Lys » (ou l'inverse), avec X = différence des deux soldes ÷ 2, ou « Vous êtes quittes » si X = 0.
- [ ] Le bouton « On a fait les comptes » enregistre un règlement (date, montant, de qui à qui) qui remet la dette à 0 ; l'historique des règlements reste visible.

## US-9 : Ne jamais perdre une saisie
**En tant que** Lys ou Léa en vide-greniers, **je veux** qu'une saisie ne se perde pas si le réseau coupe, **afin de** ne pas tout retaper.

- [ ] Si l'enregistrement échoue (pas de réseau, serveur en pause), un message clair le dit et la saisie reste à l'écran avec un bouton « Réessayer ».
- [ ] Si l'appli est fermée avant que l'enregistrement réussisse, la saisie est retrouvée comme brouillon à la réouverture sur ce téléphone.
- [ ] Une saisie n'est jamais enregistrée deux fois, même après plusieurs « Réessayer ».
- [ ] Si la base en ligne est en pause (inactivité), l'appli affiche « La base est en sommeil : demande à [administratrice] de la réveiller » au lieu d'une erreur technique.

## US-10 : Page mensuelle
**En tant que** Lys ou Léa, **je veux** voir par mois ce qu'on a dépensé, gagné et le bénéfice, **afin de** suivre nos comptes.

- [ ] Pour chaque mois : dépensé (somme des achats du mois, consommables compris, US-14), encaissé net (ventes du mois − frais), bénéfice du mois = encaissé net − dépensé.
- [ ] Un sélecteur d'année ; les mois sans mouvement affichent 0 €.
- [ ] Le total de l'année est affiché sous les mois.

## US-11 : Graphiques
**En tant que** Lys ou Léa, **je veux** des graphiques simples, **afin de** voir d'un coup d'œil ce qui marche.

- [ ] « Ce qu'on vend le plus » : barres par catégorie, en nombre d'articles vendus, sur une période choisie (mois, année, tout) ; chaque barre affiche sa valeur.
- [ ] « Bénéfice sur l'année » : courbe du bénéfice cumulé mois par mois pour l'année choisie, avec la valeur de chaque mois au toucher.
- [ ] Les valeurs des graphiques sont égales à celles de la page mensuelle (même calcul).

## US-12 : Statistiques pour vendre plus
**En tant que** Lys ou Léa, **je veux** savoir ce qui rapporte le plus, **afin de** mieux acheter et mieux vendre.

Toutes les statistiques portent sur une période choisie (mois, année, tout) et peuvent être filtrées par catégorie.
- [ ] **Catégories, sous-catégories et marques rentables** : classées par bénéfice total, avec nombre vendu et marge moyenne (bénéfice moyen par article vendu, en €).
- [ ] **Délai de vente** : nombre moyen de jours entre date d'achat et date de vente, par catégorie.
- [ ] **Stock qui dort** : articles en stock depuis plus de N jours (N = 90 par défaut, réglable).
- [ ] **Meilleurs lieux d'achat** : lieux classés par bénéfice total des articles vendus qui en viennent, avec nombre d'articles achetés et vendus.
- [ ] **Prix de vente moyen** par catégorie.
- [ ] **Saisonnalité** : nombre de ventes et bénéfice par mois de l'année (janvier à décembre, toutes années confondues).
- [ ] Une statistique sans assez de données (moins de 3 ventes) affiche « Pas encore assez de ventes ».

## US-13 : Exporter et sauvegarder
**En tant que** Lys, Léa ou leur administratrice, **je veux** exporter et sauvegarder toutes les données, **afin qu'**elles ne soient jamais perdues ni prisonnières de l'appli.

- [ ] Un bouton « Exporter » produit des fichiers CSV (achats, articles, ventes, règlements, listes) lisibles par Excel en français (séparateur point-virgule, accents corrects, montants avec virgule).
- [ ] Un script lancé sur un PC fait une sauvegarde datée de toutes les données ; une restauration depuis cette sauvegarde est prouvée sur l'instance de dev (mêmes chiffres avant et après).

## US-14 : Acheter des consommables (V1.1, demande du 12/12/2026)
**En tant que** Lys ou Léa, **je veux** noter les achats de fournitures pour les colis (scotch, cartons, stylos), qui ne se revendent pas, **afin qu'**ils comptent dans nos dépenses et nos comptes 50/50.

- [ ] Dans « Nouvel achat », une case « Consommables (scotch, cartons, stylos…) », décochée au départ. Cochée, les lignes d'articles et « Ajouter une ligne » disparaissent : l'achat n'a que date, lieu, prix payé, payé par et détail, avec les mêmes règles qu'un achat (US-2).
- [ ] Un achat de consommables n'a jamais d'article : la base refuse d'en ajouter, avec le message « Un achat de consommables n'a pas d'articles ». Il n'entre donc ni dans le stock, ni dans les ventes, ni dans les statistiques.
- [ ] Dans la liste des achats, il est marqué « consommables », jamais « à trier » ; son écran ne propose pas « Ajouter des articles ».
- [ ] Il compte comme tout achat dans ce qu'a payé la personne (comptes 50/50, US-8) et dans le « dépensé » du mois (US-10).
- [ ] Il se corrige et se supprime comme un achat (US-5), garde son brouillon et n'est jamais enregistré deux fois (US-9), et l'export des achats dit « oui » dans la colonne « Consommables » (choix 61). Une sauvegarde puis une restauration le gardent consommable.

## US-15 : Photo d'un article (V1.2, demande du 12/12/2026)
**En tant que** Lys ou Léa, **je veux** prendre une photo de chaque article, **afin de** le reconnaître d'un coup d'œil dans le stock.

- [ ] Dans la fiche d'un article, un bouton « Ajouter une photo » ouvre l'appareil photo ou la galerie du téléphone. La photo s'enregistre tout de suite ; « Changer la photo » la remplace, « Retirer la photo » l'enlève (après confirmation).
- [ ] Dans le stock, chaque article qui a une photo la montre en vignette à gauche de sa ligne ; la fiche la montre en grand.
- [ ] La photo est réduite sur le téléphone avant l'envoi (grand côté 1 200 px au plus, plus une vignette de 200 px), pour tenir dans l'offre gratuite (EG-9) et garder le stock rapide (EG-2) : les vignettes se chargent au fil du défilement.
- [ ] Seules Lys et Léa voient les photos : un inconnu, même avec l'adresse d'une photo, n'obtient rien (EG-8).
- [ ] Supprimer un article, ou l'achat qui le contient, supprime sa photo.
- [ ] Un envoi raté affiche « Photo non enregistrée, réessaie » et l'article reste tel qu'avant ; rien n'est gardé en brouillon (choix 72).
- [ ] Les photos ne sont pas dans l'export CSV ni dans la sauvegarde JSON (choix 73).

## US-16 : Quitter une saisie sans la perdre (V1.2, demande du 13/12/2026)
**En tant que** Lys ou Léa, **je veux** trouver « Annuler » là où les autres applis le mettent et pouvoir changer d'onglet en pleine saisie, **afin de** ne pas chercher le bouton et ne pas perdre un gros achat.

- [ ] Sur chaque écran de saisie (nouvel achat, ajout d'articles à un lot, vente, correction d'un achat, d'un article ou d'une vente), « Annuler » est en haut de l'écran, à gauche, à côté du titre ; il n'est plus en bas. « Enregistrer » reste en bas (choix 75).
- [ ] « Annuler » sur une saisie où rien n'a été tapé ferme l'écran tout de suite. Si quelque chose a été tapé ou changé, la question « Abandonner la saisie ? » s'affiche : « Abandonner » efface la saisie et son brouillon, « Non » laisse la saisie telle quelle.
- [ ] Pendant un nouvel achat, un ajout d'articles ou une vente, toucher un autre onglet ouvre cet onglet sans rien perdre : la saisie reste en brouillon sur ce téléphone. Un bandeau « Saisie en cours » avec le bouton « Reprendre » s'affiche alors sous les onglets, sur tous les onglets, jusqu'à ce que la saisie soit enregistrée ou abandonnée.
- [ ] « Reprendre » rouvre la saisie exactement comme elle était (mêmes champs, mêmes lignes, même identifiant : jamais enregistrée deux fois, US-9).
- [ ] Pendant une correction (pas de brouillon, choix 31), toucher un autre onglet demande « Abandonner la correction ? » : « Abandonner » ouvre l'onglet sans rien enregistrer, « Non » reste sur la correction. Sans changement tapé, l'onglet s'ouvre directement.
- [ ] Une seule saisie en cours à la fois : tant qu'un bandeau « Saisie en cours » est affiché, « Nouvel achat », « Ajouter des articles » et « Vendre » commencent par la question « Une saisie est déjà en cours : la reprendre ? » avec « Reprendre » et « Abandonner et commencer ».

## US-17 : Essai d'un look « verre » (essai, demande du 14/12/2026)
**En tant que** l'administratrice, **je veux** essayer un style « verre » proche du Liquid Glass d'iOS 26 sans changer l'appli de Lys et Léa, **afin de** comparer avant de décider.

- [ ] Sans rien dans l'adresse, l'appli garde exactement son look actuel.
- [ ] Avec `?verre` dans l'adresse (ex. `…/?v=15&verre`), le bandeau du haut et les onglets restent collés en haut, translucides, et le contenu qui défile passe dessous, flouté. Les boutons d'onglet ont des coins arrondis en pilule.
- [ ] Les textes posés sur le verre restent lisibles : le verre reste blanc à 70 % au moins, et un navigateur qui ne sait pas flouter affiche un fond blanc plein.
- [ ] Les listes, les montants et les formulaires ne passent jamais en verre (lisibilité en plein soleil).
- [ ] Rien ne change dans les données ni dans la base.

---

## Exigences générales
Ce qui n'est pas fixé ici ne sera pas testé. Le numéro `EG-n` d'un sujet ne change jamais.
- [ ] **EG-1 Volume** : l'appli reste utilisable avec 5 000 articles, 3 000 ventes et 500 achats (environ 3 ans d'activité) : les critères des US tiennent toujours.
- [ ] **EG-2 Temps de réponse** : avec ce volume, en 4G, l'écran du stock s'affiche en moins de 3 s après l'ouverture de l'appli (pire de 5 mesures) ; un enregistrement répond en moins de 2 s.
- [ ] **EG-3 Fiabilité** : voir US-9 ; aucune saisie confirmée n'est perdue, aucune n'est en double.
- [ ] **EG-4 Appareils** : Chrome sur Redmi Note 13 Pro et Safari sur l'iPhone, dans leur version du jour de la recette ; tests automatiques sur les moteurs Chromium et WebKit.
- [ ] **EG-5 Ergonomie au pouce** : zones touchables d'au moins 44 × 44 px ; une vente se saisit en 5 touchers au plus après le choix de l'article.
- **EG-6 Accessibilité** : pas d'exigence au-delà d'EG-5 et de textes lisibles (taille minimale 16 px).
- [ ] **EG-7 Échanges** : export CSV (US-13). Pas d'import en V1.
- [ ] **EG-8 Sécurité** : règles d'accès par ligne sur toutes les tables ; seuls les deux comptes lisent et écrivent ; la clé d'administration n'est jamais dans le code ni dans Git.
- [ ] **EG-10 Bandeau du haut** (V1.1) : une seule ligne, discrète : nom de l'appli et prénom à gauche, « Rafraîchir » et « Se déconnecter » en boutons-icônes à droite (zone touchable 44 px, nom lisible par l'accessibilité et en bulle d'aide).
- [ ] **EG-9 Coût** : 0 € par mois (offres gratuites de Supabase et GitHub Pages).

---

## Choix par défaut (à contester !)
1. **Appli web installable (PWA)** : un seul code pour Android et iPhone, sans store ni compte Apple, installée depuis le navigateur.
2. **Supabase** (offre gratuite, région Europe) pour les données et les comptes ; **GitHub Pages** pour les pages (code public, sans secret ni donnée).
3. **Bibliothèque Supabase** copiée une fois dans le projet, version figée ; graphiques dessinés sans bibliothèque ; tests avec l'outil intégré à Node.
4. **Deux instances** : dev (compte de l'utilisateur, données inventées) et réelle (compte de l'administratrice, Lys ou Léa).
5. **Montants stockés en centimes**, dates sans heure, affichage JJ/MM/AAAA.
6. **Article sorti sans vente** (donné, perdu, gardé) : son coût est une perte du mois de sortie.
7. **Frais** d'une vente à la charge de celle qui encaisse (déduits de son encaissement dans le calcul 50/50).
8. **Brouillon** gardé sur le téléphone tant qu'une saisie n'est pas enregistrée ; pas d'autre stockage local.
9. **Chacune peut tout modifier** ; la dernière sauvegarde gagne.
10. **Stock qui dort** : seuil de 90 jours par défaut.
11. **Mot de passe** : connexion par mail + mot de passe (pas de lien magique, qui s'ouvrirait dans Safari au lieu de l'appli sur iPhone).
12. **Quantité** : 1 à 100 articles identiques par ligne d'article ; au-delà, plusieurs lignes (tranche 1, à valider).
13. **Longueur des textes** : 200 caractères pour un nom de liste, un lieu, un détail d'article ; 1 000 pour le détail d'un achat ; prix plafonné à 100 000 € (tranche 1, à valider).
14. **Noms de liste et lieux** : espaces en trop et apostrophe typographique (’ ou ') ne comptent pas, comme les majuscules et les accents : « L’École » = « l'ecole » ; un nom masqué retapé redevient visible (tranche 1, à valider).
15. **Liste des achats** : les 50 plus récents, puis « Voir plus » (tranche 1, à valider).
16. **Prix tapé** : un prix de 0 € est accepté (objet donné) ; l'espace qui sépare les milliers est acceptée (« 1 000 » = 1 000,00 €), mais pas une espace ailleurs (« 12 50 » refusé, trop ambigu) (décidé le 11/12/2026).
17. **Détail d'un achat** : affiché dans l'écran de l'achat, pas dans la liste (décidé le 11/12/2026).
18. **Écran d'ouverture** : l'appli s'ouvre sur le stock ; deux onglets en haut, « Stock » et « Achats ». EG-2 se mesure donc de l'ouverture de l'appli à l'affichage de la liste du stock (tranche 2, à valider).
19. **Jours en stock** : jours de calendrier entre la date d'achat du lot et la date du jour du téléphone ; le jour de l'achat compte 0 (tranche 2, à valider).
20. **En haut du stock** : nombre et valeur de tout le stock ; quand un filtre est actif, une seconde ligne donne le nombre et la valeur des articles affichés (tranche 2, à valider).
21. **Filtres du stock** : on ne choisit que parmi les catégories, sous-catégories et marques présentes dans le stock ; la sous-catégorie se choisit après la catégorie ; le texte libre est cherché dans le détail, la catégorie, la sous-catégorie et la marque, sans tenir compte des majuscules ni des accents, et chaque mot tapé doit s'y trouver. Filtres et tri restent tant que l'appli est ouverte ; ils ne sont pas enregistrés sur le téléphone (tranche 2, à valider).
22. **Tris du stock** : « plus ancien d'abord » = date d'achat, puis ordre des articles dans le lot ; « par catégorie » = ordre alphabétique de la catégorie, puis de la sous-catégorie, puis de la marque, puis plus ancien d'abord. Liste par pages de 50 avec « Voir plus » (tranche 2, à valider).
23. **Vente** : un seul champ « Frais » (plateforme et envoi additionnés), laissé vide = 0 € ; prix de vente obligatoire, 0 € accepté ; des frais plus grands que le prix sont acceptés (bénéfice négatif) ; prix et frais plafonnés à 100 000 € ; la date ne peut être ni avant la date d'achat du lot ni après aujourd'hui ; la base tolère un jour de plus (« demain », décidé le 11/12/2026), car la date du téléphone en France peut avoir un jour d'avance sur celle du serveur (le reste : tranche 2, à valider).
27. **Date d'achat** : elle ne peut pas être après aujourd'hui (même tolérance d'un jour côté base) ; sinon le lot ne pourrait jamais être vendu, puisqu'une vente ne peut pas précéder l'achat (tranche 2, à valider).
28. **Perte d'un article sorti sans vente** (perdu, donné ou gardé) : son coût est déjà dans « dépensé » du mois d'achat ; la page mensuelle ne le retire pas une seconde fois du bénéfice, elle l'affiche à part : « dont sorti sans vente : 3,75 € » au mois de sortie (tranche 6, à valider).
29. **Corrections** : on corrige depuis l'écran d'un achat (achat, ou fiche d'un article : article, vente ou sortie) ; juste après une vente, le bandeau propose aussi « Annuler cette vente ». La confirmation de suppression se fait dans la page ; si l'autre téléphone a changé le lot entre-temps (une vente de plus), la suppression est refusée et il faut relire (tranche 3, à valider).
30. **Qui et quand** : on garde qui a saisi et quand, et la **dernière** modification (qui, quand), pas l'historique complet (tranche 3, à valider).
31. **Brouillon** : un seul par personne et par téléphone, pour un nouvel achat, un ajout d'articles ou une vente ; il rouvre l'écran tout seul à la réouverture de l'appli ; pas de brouillon pour les petits formulaires de correction (tranche 3, à valider).
32. **Administratrice** nommée dans le message de base en sommeil : son prénom est réglé à la mise en service : **Lys** (choix du 2026-12-12, la vraie base est sur son compte).
24. **Bénéfice affiché** après l'enregistrement, dans un bandeau en haut du stock : « Vendu 12,50 € − 2,00 € de frais − 1,25 € de coût = 9,25 € de bénéfice ». Il n'est pas figé : si un article est ajouté plus tard au même lot, le coût, donc le bénéfice, est recalculé (US-2.6) (tranche 2, à valider).
25. **Sortie sans vente** : même écran que la vente ; on choisit Vendu (par défaut), Donné, Perdu ou Gardé ; pour une sortie, seule la date est demandée (aujourd'hui par défaut) ; pas de confirmation, l'annulation viendra avec la tranche 3 (tranche 2, à valider).
33. **Écran « Listes »** : troisième onglet « Listes », à côté de « Stock » et « Achats ». On choisit la liste (Catégories, Sous-catégories d'une catégorie, Marques) ; chaque nom a « Renommer » et « Masquer » ; les noms masqués sont regroupés en bas, avec « Réafficher » (tranche 4, à valider).
34. **Renommer vers un nom qui existe déjà** dans la même liste (même aux majuscules ou accents près) : refusé, avec le message « Ce nom existe déjà dans la liste » ; pas de fusion de deux éléments en V1 (tranche 4, à valider).
35. **Masquer une catégorie** retire aussi ses sous-catégories des choix de saisie, sans les masquer elles-mêmes : réafficher la catégorie les rend de nouveau proposées. Les articles, le stock, ses filtres et les statistiques gardent les noms masqués (tranche 4, à valider).
36. **Ajouter depuis « Listes »** un nom qui existe déjà : s'il est masqué il est réaffiché, sinon le message « Déjà dans la liste » ; une marque ajoutée là n'est liée à aucune catégorie (elle vient après les marques de la catégorie, choix d'US-7.3) (tranche 4, à valider).
37. **Corriger un article dont la catégorie, la sous-catégorie ou la marque est masquée** : si le nom n'a pas été changé, l'élément reste masqué (on ne l'a pas retapé) ; un autre nom masqué tapé dans la correction est réaffiché, comme à la saisie (choix 14) (tranche 4, à valider).
38. **Écran « Listes », sous-catégories** : le choix de la catégorie montre aussi les catégories masquées, suivies de « (masquée) », pour pouvoir gérer leurs sous-catégories (tranche 4, à valider).
39. **Renommer vers le nom d'un élément masqué** : refusé, avec le message « Ce nom existe déjà parmi les masqués : réaffiche-le plutôt » (tranche 4, à valider).
40. **Calcul de la dette (US-8)** : seules les ventes comptent comme encaissement (prix − frais, pour celle qui a encaissé) ; une sortie sans vente (donné, perdu, gardé) ne bouge pas l'argent. Toute correction d'un achat ou d'une vente, même plus ancienne que le dernier règlement, change la dette : c'est voulu, la dette se recalcule toujours depuis le début (tranche 5, à valider).
41. **Demi-centime** : la dette est arrondie au centime inférieur ; on est « quittes » quand l'écart des soldes est de moins de 2 centimes (tranche 5, à valider).
42. **« On a fait les comptes »** : demande une confirmation qui redit la phrase (« Léa a donné 12,50 € à Lys ? ») ; le règlement porte toujours le montant exact de la dette affichée, sans paiement partiel ; sa date est celle du jour (heure de Paris). Si la dette a changé entre l'affichage et l'appui (l'autre téléphone a saisi quelque chose), le règlement est refusé avec « Les comptes ont changé, regarde le nouveau montant » et le nouveau montant s'affiche (tranche 5, à valider).
43. **Historique des règlements** : sous la phrase, du plus récent au plus ancien : date, montant, « de Léa à Lys » ; 50 lignes, puis « Voir plus » (tranche 5, à valider).
44. **Supprimer un règlement** fait par erreur : possible depuis l'historique, après confirmation ; la dette revient d'elle-même. Pas de modification d'un règlement (on supprime et on refait) (tranche 5, à valider).
45. **Onglet « Comptes »**, quatrième bouton des onglets, après « Listes » (tranche 5, à valider).
46. **Onglet « Bilan »**, cinquième bouton, après « Comptes » : la page mensuelle, puis les deux graphiques en dessous. Les onglets prennent la largeur de leur nom pour tenir à cinq sur un écran de 360 px (tranche 6, à valider).
47. **Mois d'un mouvement** : un achat compte au mois de sa date d'achat, une vente au mois de sa date de sortie. L'année proposée à l'ouverture est l'année en cours ; le sélecteur offre les années qui ont un achat ou une sortie, plus l'année en cours (tranche 6, à valider).
48. **Période de « Ce qu'on vend le plus »** : un choix « Tout », « Année » (l'année du sélecteur) ou un mois de cette année ; « Année » à l'ouverture. Barres de la plus vendue à la moins vendue, à égalité par nom ; seules les catégories avec au moins une vente apparaissent ; une catégorie masquée garde son nom (tranche 6, à valider).
49. **Courbe du bénéfice cumulé** : de janvier à décembre pour une année passée, de janvier au mois en cours pour l'année en cours. Toucher un point affiche sous la courbe « mars : 123,45 € » (cumul à fin mars) ; le point du dernier mois est montré à l'ouverture (tranche 6, à valider).
50. **Où sont les statistiques** : dans l'onglet « Bilan », qui a deux boutons en haut, « Mois » (page mensuelle et graphiques) et « Statistiques ». Les onglets restent cinq, pour tenir sur 360 px. Le choix reste tant que l'appli est ouverte (tranche 7, à valider).
51. **Période et catégorie des statistiques** : « Période » vaut « Tout » à l'ouverture, ou « Année AAAA », ou un mois de cette année (l'année se choisit au-dessus, comme dans « Mois ») ; « Catégorie » vaut « Toutes » à l'ouverture, ou une catégorie qui a au moins un article (masquées comprises, choix 35). Une vente compte à sa date de vente (tranche 7, à valider).
52. **Bénéfice d'une vente** = prix − frais − coût de l'article (comme le bandeau, choix 24). **Marge moyenne** = bénéfice total ÷ nombre vendu, arrondie au centime le plus proche. « Rentables » : trois listes (catégories, sous-catégories, marques), du plus gros bénéfice total au plus petit, puis par nom ; toutes les lignes sont montrées ; un article sans sous-catégorie ou sans marque compte sous « Sans sous-catégorie » ou « Sans marque » (tranche 7, à valider).
53. **Délai de vente** : jours de calendrier entre la date d'achat du lot et la date de vente (même calcul que « jours en stock », choix 19), moyenne par catégorie arrondie au jour, de la plus rapide à la plus lente, puis par nom, avec le nombre de ventes (tranche 7, à valider).
54. **Stock qui dort** : articles en stock depuis strictement plus de N jours (choix 19 pour les jours) ; N se règle dans un champ, de 1 à 3 650, 90 à l'ouverture, gardé tant que l'appli est ouverte. Il ne dépend pas de la période (c'est le stock d'aujourd'hui) mais suit le filtre de catégorie. On voit le nombre et la valeur de ces articles, puis les 50 plus anciens et « … et 12 autres ». Il n'est pas soumis au seuil de 3 ventes (tranche 7, à valider).
55. **Meilleurs lieux d'achat** : les lieux sont regroupés comme les noms de liste (majuscules, accents et espaces ne comptent pas, choix 14) ; un achat sans lieu compte sous « Lieu non noté ». Achetés = articles des achats du lieu datés dans la période ; vendus et bénéfice = ventes de la période. Du plus gros bénéfice au plus petit, puis par nom ; un lieu avec des achats mais sans vente sur la période apparaît à 0,00 € (tranche 7, à valider).
56. **Prix de vente moyen** : prix payé par l'acheteur, frais non déduits, arrondi au centime ; par catégorie, du plus cher au moins cher, puis par nom, avec le nombre de ventes (tranche 7, à valider).
57. **Saisonnalité** : toujours toutes années confondues (la période est ignorée : sur un mois, elle n'aurait qu'une ligne), le filtre de catégorie s'applique ; douze lignes de janvier à décembre, un mois sans vente à 0 (tranche 7, à valider).
58. **Pas assez de ventes** : chaque statistique compte les ventes de sa période et de sa catégorie ; moins de 3, elle n'affiche que « Pas encore assez de ventes ». Le stock qui dort n'est pas concerné (tranche 7, à valider).
59. **Où est « Exporter »** : troisième bouton en haut de l'onglet « Bilan », après « Mois » et « Statistiques ». Il montre cinq boutons, un par fichier : « Achats », « Articles », « Ventes », « Règlements », « Listes ». Un fichier par bouton, car un téléphone bloque souvent plusieurs téléchargements d'un coup. Nom du fichier : `reines-recup-achats-AAAA-MM-JJ.csv` (date du jour) (tranche 8, à valider).
60. **Format des CSV** : UTF-8 avec la marque d'ordre (BOM) pour qu'Excel lise les accents, séparateur point-virgule, fins de ligne Windows, une ligne de titres ; montants « 12,50 » sans « € » (Excel les lit comme des nombres) ; dates JJ/MM/AAAA ; « oui » ou « non ». Un texte saisi qui commence par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est précédé d'une apostrophe, pour qu'Excel ne le prenne jamais pour une formule (tranche 8, à valider).
61. **Contenu des fichiers** : achats (date, lieu, prix payé, payé par, nombre d'articles, consommables oui ou non (V1.1), détail, saisi par, saisi le) ; articles, tous, stock compris (date d'achat, lieu, catégorie, sous-catégorie, marque, détail, coût, état : en stock, vendu, donné, perdu ou gardé, date de sortie) ; ventes (date de vente, catégorie, sous-catégorie, marque, détail, prix, frais, coût, bénéfice, encaissé par, date d'achat, lieu d'achat) ; règlements (date, montant, de, à) ; listes (liste, nom, catégorie pour une sous-catégorie, masqué). Chaque ligne d'achat, d'article, de vente et de règlement finit par son identifiant, pour recouper les fichiers (tranche 8, à valider).
62. **Sauvegarde** : `node outils/sauvegarde.js` sauvegarde le dev ; `node outils/sauvegarde.js --reel` sauvegarde l'instance réelle (adresse et clé secrète du réel dans `.env`, lignes `REEL_URL` et `REEL_CLE_SECRETE`). Un fichier JSON daté dans `sauvegardes/` (exclu de Git) avec toutes les tables, puis les chiffres clés à l'écran. Lecture seule : la sauvegarde n'écrit rien en base (tranche 8, à valider).
63. **Restauration** : `node outils/restauration.js <sauvegarde.json>` écrit un fichier SQL qui **remplace** toutes les données (achats, articles, ventes, règlements, listes) par celles de la sauvegarde, en une seule fois : tout ou rien ; elle refuse si la base a des saisies plus récentes que la sauvegarde (option `--ecraser-recent` pour forcer, après une sauvegarde du moment). Une sauvegarde du réel ne se restaure jamais sur le dev. Les comptes ne sont pas restaurés : Lys et Léa sont retrouvées par leur prénom ; s'il manque un prénom, rien n'est touché. Sur le dev, `--appliquer-dev` l'applique ; sur le réel, le fichier se colle dans l'éditeur SQL de Supabase, avec l'administratrice (tranche 8, à valider).
64. **Page « Comment installer »** : page à part (`installer.html`), ouverte par un lien sous le formulaire de connexion. En attendant les captures des vrais téléphones (le 2026-12-12), les images sont des schémas dessinés des boutons à toucher (tranche 8, à valider).
65. **Brouillon et déconnexion** : « Se déconnecter » n'efface pas le brouillon en cours ; il reste rangé pour ce compte sur ce téléphone et revient à la prochaine connexion du même compte, jamais pour l'autre. Raison : chaque téléphone est personnel, et l'effacer ferait perdre une saisie non enregistrée (relecture de sécurité V1, S-3, à valider).
66. **Prix par article** : facultatif, pour garder la saisie au pouce et les anciens articles (sans prix) ; le prix du lot reste la base des comptes 50/50 et du « dépensé » du Bilan, il devient la somme des articles dès qu'ils ont tous un prix (V1.1, à valider).
67. **Prix du lot déjà saisi** : sur un lot « à trier » payé 30,00 €, ajouter des articles qui ont tous un prix (total 25,00 €) remplace le prix du lot par 25,00 € ; les comptes 50/50 suivent (V1.1, à valider).
68. **Bandeau** : icônes Rafraîchir (flèche en cercle) et Se déconnecter (porte avec une flèche qui sort), sans texte, pour tenir sur une ligne à 360 px. Depuis la V1.2, elles sont **dessinées dans la page** (SVG) au lieu d'être des caractères ⟳ et ⏻ : le caractère ⏻ manque dans certaines polices de téléphone et s'affiche en carré vide ou en signe peu clair (retour du 12/12/2026 « icône déconnexion à revoir », cause supposée, à valider).
69. **Consommables** : une case dans « Nouvel achat » plutôt qu'un écran à part, car un consommable est un achat comme un autre (date, prix, payé par) : il entre ainsi tout seul dans les comptes, le Bilan, l'export et la sauvegarde. La case ne se change pas après l'enregistrement : un achat coché par erreur se supprime et se ressaisit (V1.1, à valider).
70. **Emplacement** : texte libre sur l'article (pas sur l'achat), car les articles d'un même lot peuvent être rangés à des endroits différents ; il ne compte pour rien dans les calculs (V1.2, à valider).
71. **Suppression d'une catégorie** : refusée tant qu'un article l'utilise, car un article a toujours une catégorie et aucune donnée ne doit se perdre ; pour vider une catégorie, on corrige la catégorie de ses articles (US-5). « Masquer » reste pour les marques ; les sous-catégories suivent la même règle (choix 74). Si un ancien brouillon renvoie plus tard le nom d'une catégorie supprimée, elle est recréée comme un texte libre (US-7.2) (V1.2, à valider).
72. **Photo ajoutée depuis la fiche** : une photo par article, ajoutée depuis la fiche de l'article déjà enregistré, et pas pendant la saisie de l'achat : la saisie reste rapide, et une photo (trop lourde pour le brouillon) ne bloque jamais l'enregistrement d'un achat (V1.2, à valider).
73. **Photos hors sauvegarde** : la sauvegarde JSON et l'export restent des fichiers texte légers ; une restauration remet les articles sans leur photo si les fichiers ont disparu. Les photos restent dans Supabase tant que l'article existe (V1.2, à valider).
74. **Suppression d'une sous-catégorie** : même règle que pour une catégorie (choix 71) : refusée tant qu'un article l'utilise, car aucune donnée ne doit se perdre ; on change d'abord la sous-catégorie de ses articles (US-5). À la mise en service, les sous-catégories déjà masquées sont supprimées si aucun article ne les utilise, et réaffichées sinon, pour qu'il ne reste aucune liste « Masqués » ; une sous-catégorie supprimée que renvoie un ancien brouillon est recréée par son nom, comme une catégorie (choix 71). Un téléphone resté sur l'ancienne version ne peut plus masquer une sous-catégorie : la base refuse avec « Les sous-catégories se suppriment maintenant : rafraîchis l'appli » ; réafficher reste possible. Une sous-catégorie masquée revenue par une restauration de sauvegarde apparaît dans la liste avec « Supprimer » (V1.2, à valider).
75. **Place d'« Annuler »** : en haut à gauche de l'écran de saisie, comme dans les applis courantes (Notes, Gmail : « Annuler » ou une croix en haut à gauche) ; la confirmation n'apparaît que si quelque chose a été tapé, pour ne pas ralentir une sortie sans risque ; un onglet touché en pleine saisie garde le brouillon (déjà utilisé à la fermeture de l'appli, US-9) plutôt que d'annuler, pour qu'un geste malheureux ne perde jamais un gros achat (V1.2, à valider).
26. **Compte des touchers (EG-5)** : un toucher = toucher un champ, un bouton ou un choix ; taper le prix au clavier compte pour un. Vente courante : toucher le champ prix, taper le prix, toucher « Enregistrer la vente », soit 3 touchers (tranche 2, à valider).

---

## Annexe A : listes de départ
Les sous-catégories décrivent le type d'objet ; les marques (ou éditeurs) sont une liste à part. Les marques citées par Lys et Léa sont en gras.

| Catégorie | Sous-catégories | Marques / éditeurs |
|---|---|---|
| Livres | Éveil, Albums / histoires, Contes, Premières lectures, Romans jeunesse, BD, Mangas, Documentaires, Livres-jeux / activités, Livres sonores, Scolaire | **L'École des loisirs**, **Disney**, Gallimard Jeunesse, Hachette Jeunesse, Nathan, Bayard Jeunesse, Milan, Flammarion Jeunesse / Père Castor, Usborne, Larousse, Fleurus, Casterman, Auzou, Gründ, Rageot, Pocket Jeunesse, Dupuis, Dargaud, Glénat |
| Puzzles | Encastrement / bois, Cadre, Moins de 100 pièces, 100 à 500 pièces, Plus de 500 pièces, Puzzle géant / de sol, Puzzle 3D | **Djeco**, **Janod**, **Nathan**, **Ravensburger**, Clementoni, Educa, Schmidt, Trefl, Haba, Melissa & Doug, Hape, Vilac, Orchard Toys |
| Jeux éducatifs | Lecture, Calcul, Langues, Sciences, Logique, Montessori, Électroniques | **Djeco**, **Nathan**, **Piccolia**, **Oxybul**, VTech, Clementoni, Lisciani, Ravensburger, Haba, Educa, Janod, SmartGames |
| Jeux de cartes et de société | Bataille, 7 familles, Mistigri, Mémo, Uno et cartes, Jeu de société | **Djeco**, **Nathan**, **Oxybul**, **Piccolia**, Asmodee, Haba, Gigamic, Ravensburger, Hasbro, Mattel, Blue Orange, Bioviva, Dujardin, France Cartes |
| Jeux de construction | Briques, Bois, Magnétiques, Circuits / billes, Mécanique | Lego, Lego Duplo, Playmobil, Mega Bloks, Kapla, Meccano, Clics, Geomag, Magformers, K'Nex, Brio, Plus-Plus |
| Gros jouets | Poussette de poupée, Trotteur, Porteur, Tricycle / draisienne, Cuisine / marchande, Établi, Maison / garage, Toboggan / plein air | Smoby, Little Tikes, VTech, Chicco, Fisher-Price, Janod, Vilac, Écoiffier, Hape, Berchet, Kinderkraft |
| Éveil bébé | Peluches / doudous, Livres en tissu, Hochets, Tapis d'éveil, Jouets de bain, Cubes / empilables, Jouets musicaux | Fisher-Price, VTech Baby, Vulli (Sophie la girafe), Lilliputiens, Jellycat, Doudou et Compagnie, Kaloo, Moulin Roty, Chicco, Infantino, Tiny Love, Djeco, Haba |
