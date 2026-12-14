'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const RAC = path.join(__dirname, '..', '..'); const PV = path.join(RAC, 'tests', 'preuves-V1', 'campagne-1');
const V = {
  'CT-43': ['OK c1 (L2 : retour dans l\'appli émulé par l\'événement visibilitychange, la visibilité ne change pas sans fenêtre ; avant l\'événement, rien n\'apparaît chez Léa)', 'CT-43-resultats.json, CT-43-L3-lea.txt, CT-43-L3-lea.png, JRF-lot9-ct43-44.json'],
  'CT-44': ['OK c1 (L1 : le visiteur reçoit un refus 401, plus strict que « zéro ligne »)', 'CT-44-resultats.json (lectures L1, L4, L6), CT-44-ecritures-bien-formees.json (L2, L5 : tables et 21 fonctions refusées, avant = après), CT-44-complement-resultats.json, CT-44-L3-intrus.txt, CT-44-L3-intrus.png'],
  'CT-45': ['OK c1', 'CT-45-annexe-A-comparaison.txt (base = annexe A : 7 / 51 / 72, hors annexe et manquantes vides), CT-45-resultats.json (écran = base, 11/7/7/6/5/8/7 sous-catégories, 72 marques distinctes), CT-45-listes-marques.txt, CT-45-listes-marques.png'],
  'CT-46': ['OK c1 (L1, L3 : propositions lues dans la liste du champ, le menu natif n\'est pas capturable)', 'CT-46-resultats.json, CT-46-L8-saisie.txt, CT-46-L8-saisie.png'],
  'CT-47': ['OK c1', 'CT-47-c-resultats-c.json (13 / 19 / 11 premières marques, Marque Libre après), CT-47-saisie.txt, CT-47-saisie.png'],
  'CT-48': ['OK c1', 'CT-48-resultats.json, CT-48-L4-bilan.txt, CT-48-L4-bilan.png, CT-48-L10-fiche.txt, CT-48-L10-fiche.png, JRF-lot9-avant-CT-48.json'],
  'CT-49': ['OK c1', 'CT-49-c-resultats-c.json (messages L1 à L6, 7 catégories, Haba réaffichée, Cadre accepté), CT-49-resultats.json (1re passe)'],
  'CT-50': ['OK c1', 'CT-50-resultats.json (messages exacts L1, L2, L3, L5 ; 7 catégories ; articles inchangés), CT-50-apres.txt, CT-50-apres.png, bords-renommage-resultats.json'],
  'CT-51': ['OK c1 (H-43 tenue : la base accepte de masquer une catégorie)', 'CT-51-resultats.json, CT-51-L3-stats.txt, CT-51-L3-stats.png'],
  'CT-52': ['OK c1', 'CT-52-resultats.json, CT-52-L3.txt, CT-52-L3.png'],
  'CT-53': ['OK c1', 'CT-53-resultats.json (L1 200 accepté, L2 201 refusé, bords), CT-53-c-resultats-c.json (L3, L4 : « Indique un nom »), CT-53-apres.txt, CT-53-apres.png'],
};
const manque = []; for (const [k, [, pr]] of Object.entries(V)) for (const f of pr.match(/[\w.-]+\.(json|txt|png)/g)) if (!fs.existsSync(path.join(PV, f))) manque.push(k + ':' + f);
const cf = path.join(RAC, 'tests', 'PLAN-DE-TESTS-V1-B-partage-listes-comptes.md'); const lignes = fs.readFileSync(cf, 'utf8').split('\n'); let n = 0;
for (let i = 0; i < lignes.length; i++) { const m = lignes[i].match(/^\| (CT-\d+) \|/); if (!m || !V[m[1]]) continue; if (!/\|\s*\|\s*\|\s*$/.test(lignes[i])) { manque.push('ligne non vide ' + m[1]); continue; }
  lignes[i] = lignes[i].replace(/\|\s*\|\s*\|\s*$/, `| ${V[m[1]][0]} | ${V[m[1]][1].split(', ').map((x) => (/^[A-Z]/.test(x) && /\.(json|txt|png)/.test(x) ? 'campagne-1/' + x : x)).join(', ')} |`); n++; }
fs.writeFileSync(cf, lignes.join('\n')); console.log('lignes remplies', n, 'manques', manque);
const verd = (execFileSync(process.execPath, [path.join(__dirname, 'cahier.js')]).toString().split('\n').find((l) => /Verdicts/.test(l)) || '').trim(); console.log(verd);
const rf = path.join(RAC, 'tests', 'RAPPORT-DE-TESTS-V1.md'); let r = fs.readFileSync(rf, 'utf8');
r = r.replace('- **Commit testé** : `b6b3278` au lot 8b', '- **Commit testé** : `70ec8c5` au lot 9 (US-6, US-7, 14/12/2026) ; `b6b3278` au lot 8b');
const s2 = `

### Lot 9 (US-6 et US-7 : CT-43 à CT-53)
Chromium 160 (mobile 390 x 844, Lys, Léa et compte intrus, API de la base de dev) ; WebKit non joué (budget d'appels). Départ **JR-F** (39 sur 39, \`JRF-avant-lot9.json\`) ; CT-45, 46, 47, 49 et 53 repartis de **B0** (7 / 51 / 72), CT-48, 50, 51 et 52 de JR-F ; base remise à JR-F en fin de lot (**39 sur 39**, \`JRF-fin-lot9.json\`). Après le lot : \`node tests/outils/cahier.js\` donne **${verd.replace(/^.*Verdicts\s*:?\s*/, 'Verdicts : ')}**.
- **OK** : CT-43 à CT-53 (11 cas), aucun KO. CT-43 L2 : retour dans l'appli émulé (événement visibilitychange) ; CT-46 L1 et L3 : propositions lues dans la liste du champ (menu natif non capturable) ; CT-44 : le visiteur reçoit un refus 401 (pas « zéro ligne »), l'intrus lit zéro ligne, écritures forgées (tables et 21 fonctions) toutes refusées, comptes avant et après identiques ; CT-51 : H-43 tenue.
- Bords joués : noms vides, de 200 et 201 caractères, espaces seuls, \`<script>\`, guillemets et emoji (affichés comme du texte, aucune alerte), doublons à la casse, aux accents, à l'apostrophe et aux espaces près, double appui sur « Ajouter » (une seule entrée), renommage simultané Lys et Léa, rechargement pendant un renommage (rien changé), renommage vide, de 201 caractères ou piégé, écritures directes sans jeton et par le compte intrus.
- Console : seulement les 409 attendus des renommages refusés (CT-50) ; aucune autre erreur.`;
r = r.replace('\n\n## 3. Anomalies', s2 + '\n\n## 3. Anomalies');
r = r.replace('\n\n## 4. Observations', '\n- (Lot 9) Aucune anomalie nouvelle : CT-43 à CT-53 sont tous OK.\n\n## 4. Observations');
const s4 = `- (Lot 9, une ligne chacune, sans numéro.) 1) Renommage simultané de la même entrée par Lys et Léa : le dernier enregistrement gagne, sans message à l'autre (essai 1 : « Asmodee Léa » retenu, essai 2 : « Asmodee Lys »), l'autre ne voit le nom retenu qu'après « Rafraîchir » : à trancher. 2) La fonction \`dev_executer_sql\` existe dans l'instance de dev (refusée au visiteur et à l'intrus) : à ne pas avoir sur la vraie base ; \`cle_nom\` et \`est_membre\` répondent au compte intrus (200, sans effet). 3) Le visiteur sans jeton reçoit un refus 401 et non « zéro ligne » ; pour le compte intrus, \`instance\` et \`ids_supprimes\` sont refusées (403) au lieu de renvoyer zéro ligne. 4) Après « Annuler » d'un formulaire de saisie où des données ont été tapées, le bandeau « Saisie en cours » reste et, à la saisie suivante, le bouton « Ajouter une ligne » n'a pas été retrouvé tant que le brouillon existait (l'outil a vidé le brouillon pour continuer ; non exploré, à voir sur téléphone). 5) H-40 tenue : une marque écrite à la saisie est liée à la catégorie de l'article (« Zébulon Test » vient après les 19 marques de Livres).`;
r = r.replace('\n\n## 5. Non joué et pourquoi', '\n' + s4 + '\n\n## 5. Non joué et pourquoi');
const s5 = `- Lot 9 : WebKit non joué (budget d'appels). CT-43 L2 : le vrai retour dans l'appli après un changement d'application sur téléphone n'est pas observable en navigateur sans fenêtre (événement émulé), à jouer par l'utilisateur ; CT-46 : le menu natif des propositions n'est pas capturé.`;
r = r.replace('\n\n## 6. Vérifications transverses', '\n' + s5 + '\n\n## 6. Vérifications transverses');
fs.writeFileSync(rf, r); console.log(['Lot 9 (US-6', 'Aucune anomalie nouvelle', 'Lot 9, une ligne', '- Lot 9 : WebKit', '`70ec8c5`'].map((k) => k + ':' + r.includes(k)).join(' '));
