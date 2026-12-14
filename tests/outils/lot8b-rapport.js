'use strict';
// Écrit les verdicts du lot 8b dans le cahier A et le texte du lot dans le rapport (aucun autre fichier touché).
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const RACINE = path.join(__dirname, '..', '..');
const CAHIER = path.join(RACINE, 'tests', 'PLAN-DE-TESTS-V1-A-saisie-stock.md'); const RAPPORT = path.join(RACINE, 'tests', 'RAPPORT-DE-TESTS-V1.md');
const V = {
  'CT-117': ["OK c1 (L2 non joué : vrai téléphone, réservé à l'utilisateur)", "CT-117-resultats.json (L1, L3 à L7), CT-117-explore-fiche-article.png, CT-117-L3-fiche.png, CT-117-L4-stock.png, CT-117-L7-apres-retrait.png, CT-117-L5-poids-envoi.json (L5 : 26 177 octets envoyés pour 25 623 de fichiers), CT-117-L8-avant-defilement.json, CT-117-L8-sans-limite.json, CT-117-L8-4g.json (L8 : 3 vignettes demandées avant défilement sur 205 articles, 45 après 50 lignes) ; constat du testeur : le champ fichier est `accept=image/*` sans `capture` (L2 laissé à l'utilisateur)"],
  'CT-118': ['OK c1', 'CT-118-resultats.json (L1 à L5 : adresses publique, authenticated, signée, directe : refus 400 sans image, avant et après lecture de Lys ; envoi, remplacement, suppression, liste refusés ; 2 fichiers avant et après), CT-118-L4-lea-fiche.png, CT-118-L4-lea-stock.png'],
  'CT-119': ['KO c1 (L8 : image cassée au lieu de « sans photo », voir ANO-8)', 'CT-119-resultats.json (L1 à L10), CT-119-L1-envoi-rate.png, CT-119-L3-apres-reseau.png, CT-119-L4-nouvel-achat.png, CT-119-L5-export-articles.csv, CT-119-L7-A4-apres-restauration.png, CT-119-L8-A4-fichier-absent.png (même session : photo encore affichée), lot8b-bords-resultats.json (session neuve : image cassée), CT-119-L8-bis-session-neuve.png'],
};
let c = fs.readFileSync(CAHIER, 'utf8'); const lignes = c.split('\n');
for (const [id, [verdict, preuve]] of Object.entries(V)) {
  const i = lignes.findIndex((l) => l.startsWith('| ' + id + ' |')); if (i < 0) throw new Error(id + ' absent');
  if (!/ \| \| \|\s*$/.test(lignes[i])) throw new Error(id + ' : fin de ligne inattendue');
  lignes[i] = lignes[i].replace(/ \| \| \|(\s*)$/, () => ' | ' + verdict + ' | ' + preuve + ' |');
}
fs.writeFileSync(CAHIER, lignes.join('\n'));
const sortie = execFileSync(process.execPath, [path.join(__dirname, 'cahier.js')], { cwd: RACINE }).toString(); const ver = (/Verdicts : [^\n]*/.exec(sortie) || ['?'])[0];
let t = fs.readFileSync(RAPPORT, 'utf8'); const avant = (s, ancre, ajout) => { if (!s.includes(ancre)) throw new Error('ancre absente : ' + ancre); return s.replace(ancre, () => ajout + ancre); };
t = t.replace('- **Commit testé** : `473eb04` au lot 8a', () => '- **Commit testé** : `b6b3278` au lot 8b (US-15, 14/12/2026) ; `473eb04` au lot 8a');
const lot = `### Lot 8b (US-15 : CT-117 à CT-119)
Chromium 160 (mobile 390 x 844, Lys, Léa et compte intrus, API du stockage de dev) ; WebKit non joué (budget). Départ **JR-F** (39 sur 39, \`JRF-avant-lot8b.json\`) ; CT-118 et CT-119 repartis de JR-F ; stockage vidé de mes fichiers (\`lot8b-stockage-avant.json\` : 0 fichier ; \`lot8b-stockage-apres.json\` : 0) puis base remise à JR-F en fin de lot (**39 sur 39**, \`JRF-fin-lot8b.json\`). Après le lot : \`node tests/outils/cahier.js\` donne **${ver.replace('Verdicts : ', '')}**.
- **OK** : CT-117 (L2 non joué : vrai téléphone), CT-118. **KO** : CT-119 (L8, ANO-8, mineure). Grande photo 1 200 px et vignette 200 px au plus, 800 x 600 non agrandie, requête d'envoi 26 177 octets pour 25 623 de fichiers, ancien fichier effacé au changement ; 205 articles : 3 vignettes demandées avant défilement, 45 après 50 lignes (« Voir plus »), identique sous 4G émulée (4 Mbit/s).
- Bords joués : photo de 0 octet et texte renommé en .jpg (« Photo non enregistrée, réessaie », rien changé), image de 48 Mo (acceptée, réduite, 9,4 s), double appui (2 sélecteurs ouverts, 1 seule photo), rechargement pendant l'envoi (rien d'orphelin, pas de bandeau), photo sur article vendu (acceptée), chemin forgé vers un autre dossier (refusé par la base), requêtes sans jeton et du compte intrus (tout refusé).
- Console : seulement les erreurs attendues (réseau coupé, 400 du fichier effacé de ANO-8) ; 429 sur quelques vignettes une seule fois, juste après 400 envois groupés (non reproduit).
`;
t = avant(t, '\n## 3. Anomalies', '\n' + lot);
const ano = `- **ANO-8 (mineure) : fichier de photo absent du stockage : image cassée au lieu de « sans photo »** (CT-119 L8 ; US-15.7, CD-73). Étapes : article A4 avec photo ; retirer ses deux fichiers du stockage ; restaurer la sauvegarde ; ouvrir la fiche de A4 dans une session neuve (nouveau navigateur). Attendu : A4 revient sans photo affichée, sans message d'erreur. Obtenu : la fiche contient une image en erreur (largeur 0) et propose « Changer la photo » / « Retirer la photo » comme s'il y avait une photo ; dans le stock, la vignette de A4 est cassée aussi ; 400 dans la console. Dans la session déjà ouverte, la photo reste affichée (cache de la session). Preuve : \`lot8b-bords-resultats.json\` (session_neuve), \`CT-119-L8-bis-session-neuve.png\`, \`CT-119-resultats.json\` (L8). État : ouverte.
`;
t = avant(t, '\n## 4. Observations', '\n' + ano);
const obs = `- (Lot 8b, une ligne chacune, sans numéro.) 1) La sauvegarde JSON garde le chemin de la photo de chaque article (5 articles sur 18 dans l'essai), jamais l'image : c'est ce qui permet H-46, mais la spec dit « pas dans la sauvegarde » : à préciser (CD-73). 2) Le double appui sur « Ajouter une photo » ouvre le sélecteur de fichier deux fois (une seule photo enregistrée). 3) Le stockage n'impose pas le dossier : un membre peut déposer un fichier dans le dossier d'un autre article (fichier orphelin sans effet, la base refuse de le rattacher) ; la suppression groupée par un inconnu répond 200 avec une liste vide (rien d'effacé) au lieu d'un refus. 4) Photo ajoutée possible sur un article déjà vendu (la spec ne dit rien) ; image de 48 Mo acceptée, sans limite d'entrée. 5) Après effacement du fichier et restauration, la session déjà ouverte garde la photo affichée (cache) ; le texte de confirmation « Retirer la photo ? » (H-51) convient.
`;
t = avant(t, '\n## 5. Non joué et pourquoi', '\n' + obs);
const nj = `- Lot 8b : CT-117 L2 (appareil photo et galerie : vrai téléphone, joué par l'utilisateur ; seul l'attribut du champ fichier est constaté). WebKit non joué (budget d'appels). CT-117 L8 : 200 articles et leurs photos créés par la base et le stockage (jeton de Lys), photo de 800 x 600 réutilisée ; 4G émulée = 4 Mbit/s descendant, 100 ms. CT-119 L1 : réseau coupé joué par blocage des requêtes du stockage (envoi interrompu), pas par une vraie coupure ; L7 et L8 : « base d'essai » = base de dev ; L8 : fichiers de A4 remis ensuite pour jouer L9 et L10. Les sauvegardes \`dev-2026-12-14-19*.json\` du dossier \`sauvegardes/\` (dont deux écrites par \`outils/sauvegarde.js\` pour CT-119 L6) sont laissées en place.
`;
t = avant(t, '\n## 6. Vérifications transverses', '\n' + nj);
fs.writeFileSync(RAPPORT, t); console.log(ver); console.log(sortie.split('\n').slice(-3).join('\n'));
