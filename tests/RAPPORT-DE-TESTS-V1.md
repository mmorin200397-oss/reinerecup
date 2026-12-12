# Les Reines de la Récup : rapport de tests V1

## 1. En-tête
- **Commit testé** : `0ae50ec` au lot 1 (bloc US-1), `9203b21` au lot 2 (bloc US-2 et CC-1) ; branche `recette`, campagne 1. **Date** : 12/12/2026.
- **Système** : Windows 11 Enterprise LTSC 2024 (10.0.26100) ; **Node** v26.15.0.
- **Navigateurs** (Playwright, mobile 390 x 844, puis 360 x 780) : Chromium 160.0.8195.19 ; WebKit 27.2.
- **Ports** : pages de recette 3225 ; base = instance Supabase de dev (données inventées, état B0, sauvegarde `S-B0`). Jamais le réel.
- **Testé par** une session d'IA séparée du développement (boîte noire : ni code lu, ni spec modifiée).

## 2. Synthèse
Commande : `node tests/outils/cahier.js` (après le lot 1) : **Verdicts : OK 7 ; KO 0 ; non joué 4 ; à jouer 96** (107 cas).
- Bloc US-1 (CT-1 à CT-11) : **OK** CT-3, 4, 6, 7, 8, 10, 11 ; **non joués** CT-1, 2, 5 (vrai téléphone, joués par l'utilisateur) et CT-9 (étape 6 illisible par le testeur, voir §5). Aucun KO.
- Bords joués (Chromium et WebKit) : mail et mot de passe vides ; mail de 300 caractères et mot de passe de 5 000 ; `<script>`, guillemets, accents et émoji dans les champs (aucune alerte, message normal) ; double clic sur « Se connecter » (une seule requête) ; rechargement après connexion et sur `installer.html` ; inscription directe, lectures et écritures forgées sans jeton et avec le compte sans profil (refusées ; aucun compte ni ligne créés, profil de Lys intact). Aucun bord n'a cassé.
- Console : aucune erreur propre à l'appli ; seulement les 400 attendus des connexions refusées. Le refus de feuille de style (CSP) vu sous WebKit dans `lot1-sortie.txt` n'apparaît qu'après une capture d'écran Playwright, jamais avant (preuve : `CT-4-webkit-sondage-csp.json`) : artefact de l'outil, pas un défaut de l'appli.
- Captures CT-7 L1 et L4 retirées (elles montraient le mail du compte de test) ; les fichiers `.json` du cas font preuve.

### Lot 2 (bloc US-2 : CT-12 à CT-22, et CC-1)
Chromium 160 seulement (mobile 390 x 844), Lys et Léa, base de dev remise à B0 avant et après le lot. Après le lot 2 : `node tests/outils/cahier.js` donne **OK 14 ; KO 3 ; non joué 5** (CC-1, KO, est dans un autre fichier, non compté par le script).
- **OK** : CT-13, 14, 16, 18, 19, 20, 22. **KO** : CT-12, CT-17, CT-21, CC-1. **Non joué** : CT-15 (vrai téléphone).
- Formes de prix jouées en plus : « 1 000,50 », « 12 500 », espace insécable, « 12.50 », « 0,00 », « 99999,99 » acceptés ; « 12,505 », « -1 », « 12,50 € », « 1e3 », « , », « 12, » refusés avec message. Aucune ne casse.
- Autres bords : double clic sur Enregistrer = 1 seul achat ; 5 000 caractères collés = coupés à 200 / 1 000 sans message (ANO-2) ; `<script>` et guillemets affichés tels quels, aucune balise interprétée ; rechargement en cours de saisie : « Brouillon retrouvé : vérifie puis enregistre » et le champ est restitué ; écritures directes dans les tables par un compte connecté : 403 (seule la fonction `enregistrer_achat` écrit) ; sans jeton : 401 ; la fonction forgée refuse date J+2, lieu 201, détail 1 001, article 201, quantité 0 et 101, prix négatif et > 100 000 €, article sans catégorie.
- Console : aucune erreur de l'appli. Limite : CT-19, étape 4 (coûts du Stock à chaque étape) est prouvée par l'effectif du Stock et les écrans article, pas ligne à ligne.

## 3. Anomalies
- **ANO-1 (mineure) : l'heure de saisie n'est pas affichée** (CT-12, CT-21 ; US-2.8). Étapes : Léa saisit un achat avec 1 article ; Lys ouvre l'achat puis l'article. Attendu : « saisi par Léa » avec la date **et l'heure** (heure de Paris). Obtenu : « Saisi par Léa le 12/12/2026 », sans heure, sur l'achat et sur l'article. La base garde l'heure (`cree_le` 09:18 UTC), donc seul l'affichage manque. Preuves : `CT-21-resultats.json`, `CT-12-ecran-achat.txt`. État : ouverte.
- **ANO-2 (mineure) : un texte trop long est coupé en silence au lieu d'être refusé** (CT-17 L2, L4, L6 ; bord « très long »). Étapes : taper ou coller 201 caractères dans le lieu ou le détail d'un article, ou 1 001 dans le détail de l'achat, puis Enregistrer. Attendu : refus avec un message compréhensible (CD-13, H-3). Obtenu : les champs sont limités (maxlength 200 / 1 000), le texte est coupé sans message, l'achat est enregistré avec le texte raccourci (200 et 1 000 caractères en base ; 5 000 collés idem). La base, elle, refuse bien 201 et 1 001 (appel forgé : 400). Preuves : `CT-17-frappe-201.json`, `CT-17-resultats.json`, `CT-16-CC-1-CT-17-forge-ids-neufs.json`. État : ouverte.
- **ANO-3 (mineure, probable défaut du cahier) : CC-1 attend J+2 accepté par la base** (CC-1 L9, « tolérance de deux jours »). Étapes : appel direct de `enregistrer_achat` avec une date J+1 puis J+2. Attendu CC-1 : les deux acceptés. Obtenu : J+1 accepté, J+2 refusé (« La date d'achat ne peut pas être dans le futur »), ce qu'attend CT-16 L9 et ce que dit la spec (§ décision 27 : « même tolérance d'un jour côté base »). L'appli suit la spec ; c'est CC-1 qui la contredit. À trancher : corriger CC-1 (verdict alors OK). Preuve : `CT-16-CC-1-CT-17-forge-ids-neufs.json`. État : ouverte.

## 4. Observations
- (Lot 2, pas de numéro : les 5 OBS sont prises.) 1) Le lieu est gardé tel que saisi dans l'achat (« VIDE-GRENIERS  LYON », deux espaces) alors que la table des lieux n'a qu'une entrée : à surveiller pour le regroupement des lieux du Bilan (CD-55). 2) Messages de refus de la base peu lisibles (« violates check constraint ») : visibles seulement par appel forgé. 3) Avec prix vide et ligne sans catégorie, un seul message à la fois (« Chaque ligne a besoin d'une catégorie ») : pas de liste des erreurs. 4) Le choix d'une suggestion de lieu est simulé en tapant le texte complet (liste native du navigateur). 5) Premier essai forgé du lot rejoué avec le même identifiant d'achat : renvoyé « accepté » sans rien créer (rejeu idempotent), d'où des essais refaits avec des identifiants neufs.
- **OBS-1** : nom court du manifeste et titre iPhone = « Reines Récup », alors que CT-1 (a) et CT-2 (a) attendent « Les Reines de la Récup » sous l'icône (le nom long n'est que dans `name`). Risque de KO sur CT-1 et CT-2 ; à trancher avant le test téléphone.
- **OBS-2** : mail ou mot de passe vide : les champs sont `required` mais la requête part quand même, avec le message « Mail ou mot de passe incorrect » (conforme à CT-7, pas de « champ obligatoire »). À garder ou à préciser.
- **OBS-3** : « Comment installer » montre 3 schémas SVG en ligne, pas des captures (admis par H-17 jusqu'au 12/12, qui est aujourd'hui) ; CT-5 reste à jouer sur téléphone.
- **OBS-4** : les lectures forgées sans droit sont prouvées sur B0, où les saisies sont vides (0 ligne partout) : preuve faible pour achats et articles ; à rejouer sur JR-F (lot suivant). Sans jeton : refus 401 sur toutes les tables.
- **OBS-5** : le compte sans profil lit 0 ligne même des listes (Lys en lit 7 catégories) : cohérent avec la règle du projet (un inconnu lit zéro ligne), noté pour le lot B.

## 5. Non joué et pourquoi
- CT-1, CT-2, CT-5 : vrai téléphone, joués par l'utilisateur.
- CT-9 : le verdict ne dépend que de l'étape 6 (réglage de durée de session du projet de dev, visible dans la console Supabase, lue par l'administratrice). Observation seule : connectée sans saisie à +29, +30 et +31 jours (date simulée).
- Lot 2 : CT-15 (clavier numérique : vrai téléphone, joué par l'utilisateur). WebKit non rejoué à ce lot (budget) ; seul Chromium a joué CT-12 à CT-22 et CC-1.
- CT-8 étape 4 : « fermer le navigateur » est simulé par un nouveau navigateur reprenant le stockage sauvegardé ; pas de vrai redémarrage de téléphone.

## 6. Vérifications transverses
