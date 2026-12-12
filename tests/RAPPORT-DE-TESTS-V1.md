# Les Reines de la Récup : rapport de tests V1

## 1. En-tête
- **Commit testé** : `0ae50ec` (branche `recette`), campagne 1, lot 1 (bloc US-1). **Date** : 12/12/2026.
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

## 3. Anomalies
Aucune ANO ouverte à ce lot.

## 4. Observations
- **OBS-1** : nom court du manifeste et titre iPhone = « Reines Récup », alors que CT-1 (a) et CT-2 (a) attendent « Les Reines de la Récup » sous l'icône (le nom long n'est que dans `name`). Risque de KO sur CT-1 et CT-2 ; à trancher avant le test téléphone.
- **OBS-2** : mail ou mot de passe vide : les champs sont `required` mais la requête part quand même, avec le message « Mail ou mot de passe incorrect » (conforme à CT-7, pas de « champ obligatoire »). À garder ou à préciser.
- **OBS-3** : « Comment installer » montre 3 schémas SVG en ligne, pas des captures (admis par H-17 jusqu'au 12/12, qui est aujourd'hui) ; CT-5 reste à jouer sur téléphone.
- **OBS-4** : les lectures forgées sans droit sont prouvées sur B0, où les saisies sont vides (0 ligne partout) : preuve faible pour achats et articles ; à rejouer sur JR-F (lot suivant). Sans jeton : refus 401 sur toutes les tables.
- **OBS-5** : le compte sans profil lit 0 ligne même des listes (Lys en lit 7 catégories) : cohérent avec la règle du projet (un inconnu lit zéro ligne), noté pour le lot B.

## 5. Non joué et pourquoi
- CT-1, CT-2, CT-5 : vrai téléphone, joués par l'utilisateur.
- CT-9 : le verdict ne dépend que de l'étape 6 (réglage de durée de session du projet de dev, visible dans la console Supabase, lue par l'administratrice). Observation seule : connectée sans saisie à +29, +30 et +31 jours (date simulée).
- CT-8 étape 4 : « fermer le navigateur » est simulé par un nouveau navigateur reprenant le stockage sauvegardé ; pas de vrai redémarrage de téléphone.

## 6. Vérifications transverses
