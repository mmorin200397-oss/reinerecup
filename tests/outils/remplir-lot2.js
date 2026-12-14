// Remplit les colonnes Verdict et Preuve du bloc US-2 (CT-12 à CT-22) et de CC-1. Ne touche à aucune autre colonne.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const R = path.join(__dirname, '..');
const P = 'campagne-1/';
const f = (...n) => n.map((x) => P + x).join(', ');
const V = {
  'CT-12': ['KO c1', f('CT-12-etape5-enregistrement.json', 'CT-12-liste-achats.txt', 'CT-12-ecran-achat.txt', 'CT-12-stock.txt') + ' ; tout conforme sauf US-2.8 : « Saisi par Lys le 12/12/2026 » sans l\'heure (ANO-1)'],
  'CT-13': ['OK c1', f('CT-13-fin.txt', 'lot2-a-sortie.txt') + ' (bloc CT-13 : suggestions, lieu neuf, sans lieu, « VIDE-GRENIERS  LYON » : 2 lieux en table, pas de doublon)'],
  'CT-14': ['OK c1', f('CT-14-16-CC-1-resultats.json') + ' (L1 à L12, plus bords de forme de prix)'],
  'CT-15': ['non joué c1 : vrai téléphone, joué par l\'utilisateur', 'constat du testeur : le champ prix porte inputmode=decimal (lot2-a, hors verdict)'],
  'CT-16': ['OK c1', f('CT-14-16-CC-1-resultats.json', 'CT-16-CC-1-CT-17-forge-ids-neufs.json') + ' (L1 à L7 par la page ; L8 J+1 accepté, L9 J+2 refusé par la base)'],
  'CT-17': ['KO c1', f('CT-17-resultats.json', 'CT-17-frappe-201.json', 'CT-16-CC-1-CT-17-forge-ids-neufs.json') + ' ; L2, L4, L6 : la page coupe à 200 ou 1 000 caractères sans message et enregistre (ANO-2) ; la base refuse bien 201 et 1 001 ; L1, L3, L5, L7 à L11 conformes'],
  'CT-18': ['OK c1', f('CT-18-resultats-relus.json') + ' (L1 à L8 conformes, sommes exactes)'],
  'CT-19': ['OK c1', f('CT-19-resultats-relus.json', 'CT-19-resultats.json', 'CT-19-liste-achats.txt') + ' (coûts 2,50 x4 puis 5,00 x2 puis « à trier » ; effectif du Stock 479, 480, 478, 476 ; coûts unitaires du Stock non relus ligne à ligne)'],
  'CT-20': ['OK c1', f('CT-20-resultats.json')],
  'CT-21': ['KO c1', f('CT-21-resultats.json', 'CT-21-article-vu-par-lys.txt') + ' ; « Saisi par Léa le 12/12/2026 » sans l\'heure, alors que la base garde l\'heure (ANO-1)'],
  'CT-22': ['OK c1', f('CT-22-resultats.json', 'CT-22-liste.txt', 'CT-22-stock-recherche.txt')],
  'CC-1': ['KO c1', f('CT-14-16-CC-1-resultats.json', 'CT-16-CC-1-CT-17-forge-ids-neufs.json') + ' ; L9 (J+2) refusé par la base alors que CC-1 attend « accepté » ; L1 à L8 conformes (ANO-3)'],
};
for (const fic of ['PLAN-DE-TESTS-V1-A-saisie-stock.md', 'CAS-COMPLEMENTAIRES-V1.md']) {
  const chemin = path.join(R, fic);
  const lignes = fs.readFileSync(chemin, 'utf8').split('\n');
  let n = 0;
  const sortie = lignes.map((l) => {
    const m = /^\| (CT-\d+|CC-1) \|/.exec(l);
    if (!m || !V[m[1]]) return l;
    if (!/ \| \| \|\s*$/.test(l)) { console.log('déjà rempli ou format inattendu :', m[1]); return l; }
    n++;
    return l.replace(/ \| \| \|\s*$/, ` | ${V[m[1]][0]} | ${V[m[1]][1]} |`);
  });
  fs.writeFileSync(chemin, sortie.join('\n'));
  console.log(fic, n, 'lignes remplies');
}
