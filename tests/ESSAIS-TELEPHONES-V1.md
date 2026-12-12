# Essais sur les vrais téléphones — V1 (soir du 12/12/2026)

À jouer par toi, avec le Xiaomi Redmi Note 13 Pro (Chrome) et l'iPhone (Safari). Durée estimée : 1 h 15.
Note pour chaque ligne : **OK**, ou **KO + ce que tu vois** (une capture d'écran aide). Je reporte ensuite dans le cahier de tests.

## Avant de commencer (préparé par Claude, avec ton accord)
- [ ] La version du jour est en ligne sur la page de dev (GitHub Pages). Aujourd'hui, la page en ligne date de la tranche 0 : il faut ton accord pour la publier.
- [ ] La base de dev contient le jeu d'essai JR-F (des achats et ventes inventés). Aucune vraie donnée.
- [ ] Le testeur automatique est arrêté (sinon il change la base pendant tes essais).
- [ ] Noter les versions : Chrome sur le Xiaomi (Paramètres > À propos de Chrome) et iOS sur l'iPhone (Réglages > Général > Informations).

## 1. Installer (CT-1, CT-2, CT-5) — 15 min
| # | Téléphone | Faire | Attendu | Résultat |
|---|---|---|---|---|
| 1 | Xiaomi | Chrome, ouvrir l'adresse de dev, menu, « Installer l'application », ouvrir depuis l'icône | Nom « Les Reines de la Récup », vraie icône (pas une lettre), pas de barre d'adresse, aucun store ni compte | |
| 2 | iPhone | Safari, ouvrir l'adresse, « Partager », « Sur l'écran d'accueil », ouvrir depuis l'icône | Pareil, sans compte Apple | |
| 2 bis | Les deux | Lire le nom sous l'icône | Aujourd'hui l'appli y met « Reines Récup » (nom court), car le nom complet serait coupé. La spec demande « Les Reines de la Récup ». Dis-moi lequel tu préfères voir | |
| 3 | Les deux | Ouvrir la page « Comment installer » | Les images ressemblent aux vrais écrans ; les étapes écrites suffisent sans aide | |

## 2. Saisie au pouce (CT-15) — 5 min
| # | Téléphone | Faire | Attendu | Résultat |
|---|---|---|---|---|
| 4 | Les deux | Nouvel achat, toucher le champ du prix | Clavier de chiffres avec virgule ou point | |
| 5 | Les deux | Taper « 12,50 », puis refaire avec « 12.50 » | Les deux sont lus 12,50 € | |

## 3. Parcours complet (CT-98) — 25 min par téléphone
Sur chaque téléphone, dans l'appli installée, avec un compte de test :

| # | Étape | Attendu | Xiaomi | iPhone |
|---|---|---|---|---|
| 6 | Connexion | On arrive sur l'appli | | |
| 7 | Achat de 3 articles | Enregistré, visible dans le stock | | |
| 8 | Vente d'un de ces articles | Il sort du stock | | |
| 9 | Stock, poser un filtre | La liste se réduit | | |
| 10 | Comptes | Une phrase « … doit … € à … » | | |
| 11 | Bilan : barres et courbe | Les barres ont des longueurs différentes (pas toutes vides ou toutes pleines) | | |
| 12 | Statistiques | Les tableaux s'affichent | | |
| 13 | Exporter | Voir la partie 5 | | |
| 14 | Se déconnecter | Retour à l'écran de connexion | | |

Partout : aucun écran blanc, aucun texte coupé ou déformé. (Une nouvelle règle de sécurité, posée cette nuit, bloque tout script venu d'ailleurs : si un écran reste vide, c'est peut-être elle, dis-le-moi.)

## 4. Entre les deux téléphones — 10 min
| # | Faire | Attendu | Résultat |
|---|---|---|---|
| 15 | Lys sur un téléphone, Léa sur l'autre. Lys saisit un achat ; Léa touche « Rafraîchir » | L'achat apparaît chez Léa | |
| 16 | Les deux valident un règlement dans « Comptes » à la même seconde | Un seul règlement compté ; l'autre reçoit un message clair | |
| 17 | Remplir un achat sans l'enregistrer, fermer l'appli, la rouvrir | Le brouillon revient | |
| 18 | Couper le réseau (mode avion), enregistrer un achat | Message clair et bouton « Réessayer » ; après remise du réseau, « Réessayer » enregistre | |

## 5. Export (CT-86) — 10 min
| # | Téléphone | Faire | Attendu | Résultat |
|---|---|---|---|---|
| 19 | Xiaomi | Bilan, « Exporter », toucher chaque bouton | Un fichier par bouton, nom avec la date ; Chrome peut demander une autorisation au 2e fichier : accepte, les 5 passent | |
| 20 | iPhone | Pareil, depuis l'appli installée | Chaque fichier s'enregistre (Fichiers ou Partager) | |
| 21 | Ordinateur | Ouvrir un des fichiers dans Excel | Accents et montants lisibles | |

## 6. Vitesse en 4G (CT-95) — 10 min
Préalable : Claude charge le gros volume d'essai (EG-1) sur la base de dev, puis remet JR-F après.

| # | Faire | Attendu | Résultat |
|---|---|---|---|
| 22 | Xiaomi, wifi coupé, 4G : fermer l'appli, la rouvrir, chronométrer jusqu'à la liste ; 5 fois | Le plus lent des 5 sous 3 s | |
| 23 | Chronométrer 5 enregistrements d'achat | Le plus lent sous 2 s | |

## Ce qui n'est pas joué ici
- Le vrai message de base « en sommeil » (code 540) : il n'apparaît qu'après une semaine sans usage de la base de dev. Il reste couvert par les tests automatiques.
- Les statistiques sur de vraies ventes : elles se verront après la mise en service.
