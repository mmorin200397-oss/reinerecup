// Remplit les colonnes Verdict et Preuve du bloc US-4 (CT-28 à CT-35) et complète le rapport. Ne touche à aucune autre colonne.
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execSync } = require('node:child_process');
const R = path.join(__dirname, '..', '..'); const PR = 'tests/preuves-V1/campagne-1/';
const E = path.join(R, 'tests', 'preuves-V1', 'campagne-1');
const f = (...n) => n.map((x) => { if (!fs.existsSync(path.join(E, x))) throw new Error('preuve absente ' + x); return PR + x; }).join(', ');
const j = (x) => JSON.parse(fs.readFileSync(path.join(E, x), 'utf8'));
const o1 = j('CT-33-resultats.json'); const ordre = (x) => x.listeBrute.filter((l) => !/^Acheté/.test(l)).join('|');
if (ordre(o1.L1) !== ordre(o1.L3)) throw new Error('CT-33 L3 différent de L1');
const V = {
  'CT-28': ['OK c1', f('CT-28-resultats.json', 'CT-28-stock-30-06.txt', 'CT-28-stock-30-06.png', 'lot4-bords-webkit.json') + ' (en-tête « 5 articles en stock, valeur 29,98 € » ; ordre P4b, P4d, P5a, P5b, P5c ; 102 j / 15 j ; coûts 10,00 / 10,00 / 3,33 / 3,33 / 3,32 ; rejoué sous WebKit : identique)'],
  'CT-29': ['OK c1', f('CT-29-resultats.json', 'CT-29-2026-06-15.txt', 'CT-29-2027-01-01.txt', 'lot4-bords-webkit.json') + ' (L1 0 j ; L2 1 j ; L3 225 / 138 ; L4 286 / 199 ; L5 287 / 200 ; L3 rejoué sous WebKit : identique)'],
  'CT-30': ['OK c1', f('CT-30-resultats.json', 'lot4-bords-jrf.json') + ' (L1 à L8 conformes ; totaux de tout le stock gardés ; seconde ligne libellée « 3 affichés, valeur 16,66 € » et non « 3 articles », voir observations)'],
  'CT-31': ['OK c1', f('CT-31-resultats.json', 'lot4-bords-jrf.json') + ' (L1 à L5 et L7 : 0 article, message « Aucun article ne correspond » ; L6 : 5 articles, aucun filtre ; texte gardé dans le champ)'],
  'CT-32': ['OK c1', f('CT-32-resultats.json', 'lot4-bords-fiche-onglets.json', 'CT-32-apres-rafraichir.txt') + ' (étapes 2 et 3 : filtre et tri gardés ; étape 4 jouée par un rechargement de la page : remis à zéro)'],
  'CT-33': ['OK c1', f('CT-33-resultats.json', 'lot4-bords-webkit.json', 'CT-33-L3.txt') + ' (L1, L2, L3 conformes ; tri par catégorie rejoué sous WebKit : identique)'],
  'CT-34': ['OK c1', f('CT-34-resultats.json', 'lot4-bords-volume.json', 'CT-34-stock-101.txt') + ' (achats et stock : 49 et 50 sans « Voir plus » ; 51 : 50 puis 51 ; 101 : 50, 100, 101 ; zéro doublon, zéro manque ; valeur 101,00 €)'],
  'CT-35': ['OK c1', f('CT-35-resultats.json', 'CT-35-stock-vide.txt') + ' (« 0 article en stock, valeur 0,00 € » et « Rien en stock », aucune erreur)'],
};
const fa = path.join(R, 'tests', 'PLAN-DE-TESTS-V1-A-saisie-stock.md'); let t = fs.readFileSync(fa, 'utf8');
for (const [ct, [v, pr]] of Object.entries(V)) { const re = new RegExp(`(\\| ${ct} \\|[^\\n]*?)\\| *\\| *\\|\\s*$`, 'm'); if (!re.test(t)) throw new Error('ligne introuvable ' + ct); t = t.replace(re, `$1| ${v} | ${pr} |`); }
fs.writeFileSync(fa, t);
const cah = execSync('node tests/outils/cahier.js', { cwd: R }).toString(); const ver = (cah.match(/Verdicts[^\n]*/) || [''])[0]; console.log(ver);
const fr = path.join(R, 'tests', 'RAPPORT-DE-TESTS-V1.md'); let m = fs.readFileSync(fr, 'utf8');
const avant = (marque, texte) => { if (!m.includes(marque)) throw new Error('marque ' + marque); m = m.replace(marque, texte + marque); };
avant('## 3. Anomalies', `### Lot 4 (bloc US-4 : CT-28 à CT-35)
Chromium 160 (mobile 390 x 844) ; WebKit 27.2 rejoué pour CT-28, CT-29 L3, CT-33 et le filtre accentué. Dates simulées par \`page.clock.setFixedTime\` (jamais en base). Départ **JR-F** (restauré, 39 contrôles OK) ; CT-35 et CT-34 sur B0 (restauré), puis volume de 49 à 101 achats d'un article (données inventées, jetables) ; base remise à JR-F en fin de lot (restauration vérifiée par les 39 contrôles). Après le lot : ${ver}
- **OK** : CT-28, 29, 30, 31, 32, 33, 34, 35. **KO** : aucun. Aucune anomalie nouvelle.
- Bords joués : filtres combinés sans résultat (Puzzles + Dupuis ; Livres + BD + Dupuis + « puzzle ») avec « Effacer les filtres » qui remet les 5 articles ; texte \`<script>alert(1)</script>\`, \`<img src=x onerror=alert(2)>\`, guillemets, émoji, 5 000 caractères (0 article, aucune alerte, aucune balise injectée) ; « bébé », « bebe », « HOCHETS », « éveil », « ÉVEIL » trouvent tous l'article Éveil bébé ; rechargement (filtres remis à zéro, 5 articles) ; double clic sur « Rafraîchir » (rien de cassé) ; tri par catégorie sur 101 articles avec « Voir plus » (101 uniques, ordre conservé) ; texte « ART-101 » sur un article pas encore chargé (le filtre porte sur tout le stock : 1 article) et « art-0 » (99 affichés, page de 50 puis « Voir plus » jusqu'à 99, sans doublon) ; fiche d'un article ouverte avec filtres posés puis « Annuler » (filtres et tri conservés).
- Console : aucune erreur de l'appli ni requête en erreur, sauf, sous WebKit, le refus de feuille de style (CSP) connu après une capture Playwright (artefact de l'outil, voir lot 1).

`);
avant('## 5. Non joué et pourquoi', `- (Lot 4, une ligne chacune, sans numéro.) 1) La seconde ligne du stock filtré dit « 3 affichés, valeur 16,66 € » là où le cahier écrit « 3 articles » (CT-30, CT-31) : même information, autre mot ; à garder ou à aligner. 2) Le retour arrière du navigateur ne revient pas d'un onglet à l'autre : il quitte l'appli (la page précédente, ici about:blank) ; sur le téléphone, le bouton retour d'Android pourrait fermer l'appli au lieu de revenir au Stock ; à trancher. 3) Le choix « Marque » ne se réduit pas à la catégorie choisie (Puzzles + Dupuis est possible et donne 0 article avec « Aucun article ne correspond » et « Effacer les filtres ») : CD-21 demande seulement des choix présents dans le stock ; à garder ou à affiner. 4) Les onglets Achats et Stock donnent 50 lignes au premier affichage puis « Voir plus » : le libellé exact du bouton n'est pas prescrit par le cahier.

`);
avant('## 6. Vérifications transverses', `- Lot 4 : CT-32 étape 4 (« fermer l'appli puis la rouvrir ») jouée par un rechargement de la page, pas par un vrai redémarrage de l'appli installée sur téléphone ; CT-34 joué avec un article par achat (101 achats = 101 articles), pas avec un seul gros achat ; WebKit rejoué seulement sur CT-28, CT-29 L3, CT-33 et le filtre accentué (pas CT-34).

`);
m = m.replace(/(- \*\*Commit testé\*\* : )(`a8d7a3c` au lot 3)/, '$1`204d7d4` au lot 4 (bloc US-4) ; $2');
fs.writeFileSync(fr, m); console.log('rapport écrit');
