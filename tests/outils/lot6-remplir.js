'use strict';
const fs = require('node:fs');
const C = 'campagne-1/';
const V = {
  'CT-54': ['OK c1', `${C}CT-54-resultats.json (onglets en 4e position, phrase « Lys doit 5,76 € à Léa » côtés Lys et Léa, totaux base 5498/5450 et 6001/4800), ${C}CT-54-lys.txt, ${C}CT-54-lea.txt, captures .png, ${C}JRF-lot6-ct54.json ; WebKit : ${C}CT-54-webkit-lea.txt`],
  'CT-55': ['OK c1', `${C}CT-55-resultats.json (L1 à L6 : 50,00 / 30,00 / 17,50 / 7,50 / 2,50 / 2,50 ; encaissé net de Lys en L3 = 2500 centimes), ${C}CT-55-fin-ecran-lea.txt ; saisie par les fonctions de la base avec le jeton de Lys ou de Léa, lecture par l'écran de Léa après rechargement à chaque ligne`],
  'CT-56': ['OK c1', `${C}CT-56-resultats.json, ${C}CT-56-confirmation.txt (« Léa a donné 2,50 € à Lys ? », aucun champ de saisie), ${C}CT-56-apres-oui.txt, ${C}CT-56-etape5.txt (« Lys doit 0,50 € à Léa »), ${C}CT-56-etape6.txt (« Lys doit 5,50 € à Léa » ; règlement daté 14/12/2026), captures .png`],
  'CT-57': ['OK c1', `${C}CT-57-58-resultats.json (L1 et L2 quittes ; L3 0,01 ; L4 0,01 ; L5 0,02), ${C}CT-57-fin-L5.txt`],
  'CT-58': ['OK c1', `${C}CT-57-58-resultats.json (refus « Les comptes ont changé, regarde le nouveau montant », 0 règlement, « Léa doit 4,50 € à Lys » ; double appui : 1 règlement de 4,50 €), ${C}CT-58-refus.txt, ${C}CT-58-double-appui.txt ; WebKit : ${C}CT-58-webkit-double-appui.txt, ${C}lot6-webkit-resultats.json`],
  'CT-59': ['OK c1', `${C}CT-59-resultats.json, ${C}CT-59-ordre-montants.json (50 lignes de 0,52 à 0,03, puis 51 lignes jusqu'à 0,02, ordre strictement décroissant), ${C}CT-59-historique-50.txt, ${C}CT-59-voir-plus.txt, ${C}CT-59-apres-suppression.txt (« Léa doit 0,52 € à Lys », aucun bouton de modification) ; WebKit : ${C}CT-59-webkit-suppression.txt`],
  'CC-2': ['KO c1', `${C}CC-2-resultats.json ; L3 à L6 : attendu écrit 20,00 / 10,00 / 5,00 / 5,00, obtenu 17,50 / 7,50 / 2,50 / 2,50 (les valeurs de CT-55, cohérentes avec CD-7 : encaissé net de Lys 25,00 €) ; L1, L2 conformes ; défaut probable du cahier (ANO-5)`],
};
for (const f of ['tests/PLAN-DE-TESTS-V1-B-partage-listes-comptes.md', 'tests/CAS-COMPLEMENTAIRES-V1.md']) {
  const lignes = fs.readFileSync(f, 'utf8').split('\n');
  for (let i = 0; i < lignes.length; i++) for (const [k, [v, pr]] of Object.entries(V)) {
    if (lignes[i].startsWith(`| ${k} |`) && / \| \| \|$/.test(lignes[i])) lignes[i] = lignes[i].replace(/ \| \| \|$/, ` | ${v} | ${pr} |`);
  }
  fs.writeFileSync(f, lignes.join('\n'));
}
