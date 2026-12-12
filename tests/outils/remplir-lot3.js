'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execSync } = require('node:child_process');
const R = path.join(__dirname, '..', '..'); const P = 'tests/preuves-V1/campagne-1/';
const fa = path.join(R, 'tests', 'PLAN-DE-TESTS-V1-A-saisie-stock.md');
const V = {
  'CT-23': ['OK c1', `${P}CT-23-resultats.json, ${P}CT-23-formulaire.txt, ${P}CT-23-apres-vente.txt`],
  'CT-24': ['KO c1', `${P}CT-24-resultats-L1-L4.json, ${P}CT-24-resultats-L4-ajout.json (L1 à L3, L4 à 6,67 et coûts 2,50 / 2,50 / 2,49 / 2,49 conformes ; KO : la fiche de la vente de P5a n'affiche aucun bénéfice, 7,50 € introuvable à l'écran, voir ANO-4)`],
  'CT-25': ['OK c1', `${P}CT-25-27-resultats.json (L1 à L3, L7 à L11), ${P}CT-26-resultats.json (L6, double clic) ; L4 et L5 par appel direct dans CT-25-27-resultats.json`],
  'CT-26': ['OK c1', `${P}CT-26-resultats.json (T1 à T5, T8), ${P}CT-26-T6-T7-resultats.json (T6 par appel direct, T7 par l'écran) ; T6 jouée par appel direct car l'écran rafraîchit la liste après un refus`],
  'CT-27': ['OK c1', `${P}CT-25-27-resultats.json (CT27_*), ${P}CT-27-formulaire-donne.txt, ${P}CT-27-fin.txt`],
};
let t = fs.readFileSync(fa, 'utf8');
for (const [ct, [v, pr]] of Object.entries(V)) { const re = new RegExp(`(\\| ${ct} \\|[^\\n]*?)\\| *\\| *\\|\\s*$`, 'm'); if (!re.test(t)) throw new Error('ligne introuvable ' + ct); t = t.replace(re, `$1| ${v} | ${pr} |`); }
fs.writeFileSync(fa, t);
const cah = execSync('node tests/outils/cahier.js', { cwd: R }).toString(); console.log(cah.split('\n').filter((l) => /Verdicts/.test(l)).join('\n'));
const commit = execSync('git rev-parse --short HEAD', { cwd: R }).toString().trim();
const ver = (cah.match(/Verdicts[^\n]*/) || [''])[0];
const fr = path.join(R, 'tests', 'RAPPORT-DE-TESTS-V1.md'); let m = fs.readFileSync(fr, 'utf8');
const avant = (marque, texte) => { if (!m.includes(marque)) throw new Error('marque ' + marque); m = m.replace(marque, texte + marque); };
avant('## 3. Anomalies', `### Lot 3 (JR-F, bloc US-3 : CT-23 à CT-27)
Chromium 160 seulement (mobile 390 x 844), Lys et Léa, état de départ **JR-F** (monté par \`tests/outils/monter-jrf.js\` à partir de B0 : 5 achats, 13 articles, 7 ventes, 1 donné, stock de 5 articles à 29,98 € ; **39 contrôles passés** contre le tableau du cahier §4.2, preuve \`JRF-verification.json\` ; sauvegarde \`sauvegardes/S-JRF.json\`, restauration vérifiée par les mêmes 39 contrôles : \`JRF-restauration-verification.json\`). Dette recalculée à part : Lys doit 5,76 € à Léa. Commit du dépôt au départ : \`${commit}\`. Après le lot : ${ver}
- **OK** : CT-23, CT-25, CT-26, CT-27. **KO** : CT-24 (ANO-4). Base remise à JR-F en fin de lot (contrôle des 39 points : OK).
- Bords joués : prix vide, 400 chiffres, \`<script>\`/guillemets/accents/émoji, frais « abc » et « -1 » (tous refusés par un message clair, aucune ligne écrite) ; double clic sur « Enregistrer la vente » (une seule vente, prix 100 000,00 €, bénéfice 99 996,67 €) ; rechargement pendant la saisie (le formulaire revient avec le prix saisi, rien d'écrit) ; trois onglets (Lys x2, Léa) sur le même article (refus « Cet article n'est plus en stock… », rien d'écrit) ; requêtes forgées (article inconnu, encaissé par un inconnu ou par le compte intrus, compte intrus : 403, sans jeton : 401, écriture directe, modification et suppression dans la table : 403, motif inconnu, prix et frais négatifs ou > 100 000 €, date J+2 ou avant l'achat, prix vide, texte dans le prix, rejeu d'identifiant : tous refusés, 10 sorties avant et après). Preuve : \`CT-26-resultats.json\`. Aucun n'a cassé.
- Console : seulement les 409 attendus des ventes refusées.

`);
avant('## 4. Observations', `- **ANO-4 (mineure) : la fiche d'une vente n'affiche pas le bénéfice** (CT-24 L4 ; US-3.3, CD-24). Étapes : vendre P5a 10,00 € sans frais (bandeau : bénéfice 6,67 €), ajouter 1 article à l'achat P5 (coûts 2,50 / 2,50 / 2,49 / 2,49), ouvrir la fiche de l'article P5a. Attendu : le bénéfice de la vente devient 7,50 € (bandeau s'il est encore affiché, sinon fiche de la vente). Obtenu : le bandeau a disparu (il ne dure que le temps de l'écran) et la fiche indique « coût 2,50 € » et « Vendu le 12/12/2026 : 10,00 € − 0,00 € de frais, encaissé par Lys » sans aucun bénéfice ; 7,50 € est calculable mais affiché nulle part dans l'écran de l'article. Le coût est bien recalculé en base (250). Preuves : \`CT-24-resultats-L4-ajout.json\`, \`CT-24-fiche-vente-P5a.txt\`. État : ouverte.

`);
avant('## 5. Non joué et pourquoi', `- (Lot 3, une ligne chacune, sans numéro.) Au premier affichage de l'onglet Stock, « 0 article en stock, valeur 0,00 € / Rien en stock » reste visible environ une seconde avant les 5 vrais articles : faux état vide transitoire. Les montants négatifs s'écrivent avec un trait d'union (« -13,00 € ») alors que le reste de la ligne utilise le signe « − » : à trancher (H-12). Après un refus « n'est plus en stock », le bouton « Retour au stock » recharge la liste : on ne peut pas enchaîner un second geste sur la liste périmée (T6 jouée par appel direct). Le bandeau « Vendu … » disparaît dès que l'on quitte l'écran ; il porte « Annuler cette vente » (utile). L'annulation d'une vente passe par la fiche de l'article, avec confirmation « Oui, remettre en stock ».

`);
avant('## 6. Vérifications transverses', `- Lot 3 : WebKit non rejoué (budget) ; CT-25 L3 « date demain par le téléphone » jouée par la date maximale de l'écran (message « La date ne peut pas être dans le futur ») sur Chromium émulé, pas sur un vrai téléphone ; CT-26 T6 jouée par appel direct (voir ci-dessus).

`);
m = m.replace(/- \*\*Commit testé\*\* : (`0ae50ec`)/, '- **Commit testé** : `' + commit + '` au lot 3 (JR-F, bloc US-3) ; $1');
fs.writeFileSync(fr, m);
console.log('rapport écrit');
