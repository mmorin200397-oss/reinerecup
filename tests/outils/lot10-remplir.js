'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const RAC = path.join(__dirname, '..', '..'); const PV = path.join(RAC, 'tests', 'preuves-V1', 'campagne-1');
const V = {
  'CT-60': ['KO c1 (L6 : après l\'échec, pas de bouton « Réessayer » : seule la question « Oui / Non » reste, « Oui » relance ; L1 à L5 OK ; voir ANO-9)', 'CT-60-resultats.json (L1, L3, L5), CT-60b-resultats.json (L2, L4), CT-60c-resultats.json (L6, deux onglets), CT-60-fin.txt, CT-60-L6-reglement.txt, CT-60-L6-reglement.png, JRF-lot10-ct60-depart.json'],
  'CT-61': ['OK c1', 'CT-61-63-68-resultats.json (CT61 : achat 1 / 2 articles, vente 1, requête reçue puis réponse coupée), CT-61-fin.txt, CT-61-fin.png'],
  'CT-62': ['OK c1 (L1 à L3 : rouvrir réseau coupé impossible dans l\'outil, page non chargée ; réouverture jouée réseau rétabli ; vrai téléphone non joué)', 'CT-62-107-resultats.json (L1 à L8, clés du stockage local)'],
  'CT-63': ['OK c1 (CD-32 : en dev le texte dit « l\'administratrice », jamais « [administratrice] » ; prénom non réglé en dev, H-11 non tenue : OBS)', 'CT-61-63-68-resultats.json (CT63), CT-63-L1.txt, CT-63-L1.png, CT-63-L2.txt, CT-63-L2.png'],
  'CT-107': ['OK c1', 'CT-62-107-resultats.json (C107 : L1 à L9, stockage local)'],
};
const W = {
  'CT-64': ['OK c1', 'CT-64-67-resultats.json (ct64, navigation, sélecteur), CT-64-bilan-2026.txt, CT-64-bilan-2026.png, CT-64-bilan-page-complete.png (page mensuelle puis 2 graphiques)'],
  'CT-65': ['OK c1', 'CT-64-67-resultats.json (ct65), CT-65-bilan-2025.txt, CT-65-bilan-2025.png'],
  'CT-66': ['OK c1', 'CT-64-67-resultats.json (ct66_L1, ct66_L2), CT-66-L1.txt, CT-66-L1.png, CT-66-L2.txt, CT-66-L2.png'],
  'CT-67': ['OK c1', 'CT-64-67-resultats.json (ct67_2026, ct67_2025, bords 0,01 et 99 999,99), CT-67-bilan-2026.txt, CT-67-bilan-2025.txt, CT-67-bords-montants.txt, CT-67-bords-montants.png'],
  'CT-68': ['OK c1', 'CT-61-63-68-resultats.json (CT68), CT-68-bilan-B0.txt, CT-68-bilan-B0.png'],
};
const manque = [];
const remplir = (f, T) => { const fp = path.join(RAC, 'tests', f); const L = fs.readFileSync(fp, 'utf8').split('\n'); let n = 0;
  for (let i = 0; i < L.length; i++) { const m = L[i].match(/^\| (CT-\d+) \|/); if (!m || !T[m[1]]) continue; if (!/\|\s*\|\s*\|\s*$/.test(L[i])) { manque.push('ligne non vide ' + m[1]); continue; }
    for (const x of T[m[1]][1].match(/[\w.-]+\.(json|txt|png)/g)) if (!fs.existsSync(path.join(PV, x))) manque.push(m[1] + ':' + x);
    const pr = T[m[1]][1].replace(/([\w.-]+\.(json|txt|png))/g, 'campagne-1/$1');
    L[i] = L[i].replace(/\|\s*\|\s*\|\s*$/, '| ' + T[m[1]][0] + ' | ' + pr + ' |'); n++; }
  fs.writeFileSync(fp, L.join('\n')); return n; };
console.log('B', remplir('PLAN-DE-TESTS-V1-B-partage-listes-comptes.md', V), 'C', remplir('PLAN-DE-TESTS-V1-C-bilan-export-generales.md', W), 'manques', manque);
const verd = (execFileSync(process.execPath, [path.join(__dirname, 'cahier.js')]).toString().split('\n').find((l) => /Verdicts/.test(l)) || '').trim(); console.log(verd);
const rf = path.join(RAC, 'tests', 'RAPPORT-DE-TESTS-V1.md'); let r = fs.readFileSync(rf, 'utf8');
r = r.replace('- **Commit testé** : `70ec8c5` au lot 9', '- **Commit testé** : `f4d5561` au lot 10 (US-9, US-10, 14/12/2026) ; `70ec8c5` au lot 9');
const s2 = '\n\n### Lot 10 (US-9 et US-10 : CT-60 à CT-68, CT-107)\n' +
'Chromium (Playwright, mobile 390 x 844, Lys et Léa ; hors ligne par setOffline, réponse perdue et statut 540 par interception du navigateur) ; WebKit non joué (budget d\'appels). Départ **JR-F** (39 sur 39, `JRF-avant-lot10.json`) ; CT-61, 63 et 68 de **B0** ; base remise à JR-F en fin de lot (**39 sur 39**, `JRF-fin-lot10.json`). Après le lot : `node tests/outils/cahier.js` donne **' + verd.replace(/^.*Verdicts\s*:?\s*/, 'Verdicts : ') + '**.\n' +
'- **OK** : CT-61 à CT-68 et CT-107 (9 cas). **KO** : CT-60 (L6, règlement : pas de bouton « Réessayer », ANO-9). Aucun non joué complet ; lignes non jouées au §5.\n' +
'- Bords joués : coupure du réseau pendant l\'enregistrement (6 lignes), « Réessayer » 3 fois hors ligne puis 2 fois très vite, double appui sur « Enregistrer » (un seul achat), deux navigateurs de Lys qui enregistrent la même vente (une seule vente, le perdant reçoit « Cet article n\'est plus en stock »), rechargement et fermeture puis réouverture en pleine saisie, année 2027 sans donnée, achats de 0,01 € et de 99 999,99 € (cumul 100 000,00 € affiché).\n' +
'- Console : seulement les erreurs attendues (réseau coupé, requête abandonnée, 409 de la vente en double, 540 simulé) ; aucune autre.';
r = r.replace('\n\n## 3. Anomalies', s2 + '\n\n## 3. Anomalies');
const a9 = '- **ANO-9 (mineure) : règlement sans bouton « Réessayer » après un échec réseau** (CT-60 L6 ; US-9.1). Étapes : JR-F, Lys ; Comptes > « On a fait les comptes » ; couper le réseau ; toucher « Oui ». Attendu : message clair, saisie intacte, bouton « Réessayer ». Obtenu : message « Pas de réseau, réessaie » mais aucun bouton « Réessayer » : la question « Lys a donné 5,76 € à Léa ? » reste avec « Oui » et « Non » ; « Oui » (touché 3 fois hors ligne puis 2 fois très vite réseau rétabli) crée un seul règlement : pas de doublon, seul le libellé diffère. Preuve : `CT-60c-resultats.json`, `CT-60-L6-reglement.txt`. État : ouverte.';
r = r.replace('\n\n## 4. Observations', '\n' + a9 + '\n\n## 4. Observations');
const s4 = '- (Lot 10, une ligne chacune, sans numéro.) 1) CT-63 : en dev le message dit « l\'administratrice » (texte générique de la config de dev) : le prénom attendu par H-11 et Q-11 n\'est pas réglé, donc non vérifiable sur cette instance. 2) CT-62 : une page rouverte réseau coupé ne se charge pas dans l\'outil (navigation hors ligne refusée) : le comportement hors ligne de la PWA sur téléphone est à voir par l\'utilisateur. 3) Le brouillon reste lisible en clair dans le stockage local du téléphone après « Se déconnecter » (clé `rr-brouillon-<id du compte>`, champs saisis) : conforme à CD-65 (l\'autre compte ne le voit pas), à connaître sur un téléphone partagé. 4) Aucun plafond de montant : un achat de 99 999,99 € est accepté et affiché « 100 000,00 € » avec le 0,01 € du même mois (séparateur de milliers : espace). 5) La page rouverte après un brouillon d\'ajout d\'articles ou de vente affiche « Brouillon retrouvé : vérifie puis enregistre » ; l\'écran de saisie s\'ouvre sans bandeau « Saisie en cours » (le bandeau n\'apparaît que sur les autres écrans).';
r = r.replace('\n\n## 5. Non joué et pourquoi', '\n' + s4 + '\n\n## 5. Non joué et pourquoi');
const s5 = '- Lot 10 : WebKit non joué (budget d\'appels). CT-62 L1 à L3 : rouvrir « réseau coupé » impossible (page non chargée hors ligne), réouverture jouée réseau rétabli ; fermeture réelle de l\'appli sur Xiaomi et iPhone à jouer par l\'utilisateur. CT-61 et CT-63 : réponse perdue et statut 540 simulés par interception dans le navigateur (la requête part bien au serveur pour CT-61), pas par un vrai serveur en pause. CT-107 L2 : « Se déconnecter » n\'a demandé aucune confirmation.';
r = r.replace('\n\n## 6. Vérifications transverses', '\n' + s5 + '\n\n## 6. Vérifications transverses');
fs.writeFileSync(rf, r); console.log(['Lot 10 (US-9', 'ANO-9 (mineure)', 'Lot 10, une ligne', '- Lot 10 : WebKit', '`f4d5561`'].map((k) => k + ':' + r.includes(k)).join(' '));
