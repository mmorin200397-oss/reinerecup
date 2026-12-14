'use strict';
const fs = require('node:fs');
const f = 'tests/RAPPORT-DE-TESTS-V1.md';
let t = fs.readFileSync(f, 'utf8');
const rep = (a, b) => { if (!t.includes(a)) throw new Error('ancre absente : ' + a.slice(0, 60)); t = t.replace(a, b); };
// §1
rep('- **Commit testé** : `1792d7b`', '- **Commit testé** : `da8ec5e` au lot 6 (bloc US-8) ; `1792d7b`');
rep('branche `recette`, campagne 1. **Date** : 12/12/2026.', 'branche `recette`, campagne 1. **Date** : 12/12/2026 (lots 1 à 5), 14/12/2026 (lot 6).');
// §2
const lot6 = `### Lot 6 (bloc US-8 : CT-54 à CT-59, et CC-2)
Chromium 160 (mobile 390 x 844, Lys et Léa) ; WebKit 27.2 rejoué pour CT-54, le règlement avec double appui sur « Oui » et la suppression d'un règlement. Départ **JR-F** (39 contrôles sur 39), CT-54 sur JR-F, CT-55 à CT-59 et CC-2 sur B0 restauré avant chaque séquence ; fin de lot : JR-F restaurée, **39 contrôles sur 39** (\`JRF-fin-lot6.json\`). Après le lot : \`node tests/outils/cahier.js\` donne **Verdicts : OK 43 ; KO 0 ; non joué 10 ; à jouer 70** (CC-2, dans un autre fichier, n'est pas compté par le script).
- **OK** : CT-54, 55, 56, 57, 58, 59. **KO** : CC-2 (ANO-5, probable défaut du cahier : son attendu écrit contredit celui de CT-55 et CD-7 ; l'appli donne les valeurs de CT-55). **Non joué** : aucun cas ; voir §5 pour les limites.
- Bords joués : double clic sur « On a fait les comptes » (une seule question) ; rechargement pendant la confirmation (rien d'écrit) et juste après « Oui » (rien d'écrit, dette inchangée) ; double appui sur « Oui » (un seul règlement, Chromium et WebKit) ; Lys et Léa règlent en même temps la même dette (un seul règlement, l'autre onglet reçoit « Les comptes ont changé… ») ; règlement forgé de mauvais montant (53, 51, 1, 0, négatif), de mauvais sens, de Léa à elle-même, avec montant texte, \`<script>\`, 400 chiffres ou décimal, sans identifiant, avec identifiant invalide, sans jeton (401), par le compte intrus (403) ; suppression forgée sans jeton (401), par l'intrus (403), identifiant inconnu ou invalide ; écritures directes dans la table (403) ; lectures anonymes (401) et par l'intrus (0 ligne) ; rejeu d'un règlement (idempotent) et rejeu après suppression (refusé). Aucun n'a cassé. Preuves : \`CT-56-59-bords-resultats.json\`, \`CT-57-58-resultats.json\`.
- Console : aucune erreur de l'appli ; seulement les 400 attendus de \`enregistrer_reglement\` (CT-58) ; sous WebKit, le refus de feuille de style (CSP) connu (artefact de l'outil, voir lot 1). Saisie des achats et des ventes des séquences par les fonctions de la base (jeton de Lys ou de Léa), comme aux lots 3 à 5 ; la lecture, le règlement, la suppression et la correction du prix de CT-56 passent par l'écran.
`;
rep('\n## 3. Anomalies', '\n' + lot6 + '\n## 3. Anomalies');
// §3
rep('\n## 4. Observations', `
- **ANO-5 (mineure, probable défaut du cahier) : CC-2 attend des dettes que CT-55 et CD-7 contredisent** (CC-2 L3 à L6 ; US-8.1, CD-7). Étapes : séquence de CC-2 sur B0 (Lys achète 100,00 ; Léa 40,00 ; vente de X 30,00 frais 5,00 par Lys ; vente de Y 20,00 par Lys ; Léa achète 10,00 ; Z donné), lecture de l'écran Comptes après chaque ligne. Attendu CC-2 : L3 « 20,00 € », L4 « 10,00 € », L5 et L6 « 5,00 € ». Obtenu : L1 50,00, L2 30,00 (conformes), L3 17,50, L4 7,50, L5 2,50, L6 2,50 : exactement les valeurs de CT-55 ; calcul à la main : Lys 100,00 − 25,00 net = 75,00 ; Léa 40,00 ; écart 35,00 ; dette 17,50 (frais à la charge de celle qui encaisse, CD-7, encaissé net de Lys 25,00 € vérifié en base : 2500). L'appli suit la spec ; c'est CC-2 qui se contredit (ses valeurs semblent un état ancien de CT-55). À trancher : corriger CC-2 (verdict alors OK). Preuve : \`CC-2-resultats.json\`, \`CT-55-resultats.json\`. État : ouverte.

## 4. Observations`);
// §4
rep('\n## 5. Non joué et pourquoi', `
- (Lot 6, une ligne chacune, sans numéro.) 1) Un règlement forgé de montant 0, négatif ou de profil inconnu reçoit « Les comptes ont changé, regarde le nouveau montant » plutôt que « Demande invalide » : sans conséquence, visible seulement par appel forgé. 2) Rejeu d'un règlement déjà supprimé : message correct (« Ce règlement a été supprimé sur l'autre téléphone ») mais code HTTP 500 au lieu d'un 4xx ; visible seulement par appel forgé. 3) Quand l'autre téléphone vient de solder la dette, l'écran de celle qui perd la course affiche « Vous êtes quittes » et « Les comptes ont changé, regarde le nouveau montant » ensemble : le « nouveau montant » n'existe plus ; à garder ou à préciser. 4) Rechargement de la page juste après « Oui » : la requête n'aboutit pas, rien n'est écrit et aucun message n'explique ; la dette reste affichée, on peut recommencer. 5) La confirmation de suppression d'un règlement a pour bouton « Supprimer » (pas « Oui »), et les 50 boutons « Supprimer » de la liste portent tous le même libellé.

## 5. Non joué et pourquoi`);
// §5
rep('\n## 6. Vérifications transverses', `
- Lot 6 : tout joué sur Chromium ; WebKit seulement pour CT-54, le double appui sur « Oui » et la suppression (pas CT-55, 57, 58 en entier, ni CT-59 sur 51 règlements). CT-56 L6 (correction du prix) et CT-59 : saisies des achats et règlements des 51 cycles par les fonctions de la base (comme le prévoit le cahier : « script jetable du testeur »). Date du règlement = jour de Paris : le cas d'un règlement entre 0 h et 2 h (RC-17) n'est pas joué (la date vient de l'heure de la base, qu'on ne peut pas simuler). « Deux onglets » joués avec deux navigateurs séparés (Lys et Léa), pas deux onglets d'un même téléphone. Pas de vrai téléphone.

## 6. Vérifications transverses`);
fs.writeFileSync(f, t);
