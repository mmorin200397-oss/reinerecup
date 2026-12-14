'use strict';
// Nettoyage de fin de lot 8b : stockage de dev (fichiers envoyés pendant le lot), retour à JR-F, vérification.
const X = require('./lot8b-lib.js');
(async () => {
  const avant = await X.listerBucket(X.cfg); X.r.ecrire('lot8b-stockage-avant-nettoyage.json', avant);
  const st = await X.effacerFichiers(X.cfg, avant.map((f) => f.split('|')[0]));
  const apres = await X.listerBucket(X.cfg); X.r.ecrire('lot8b-stockage-apres.json', apres);
  console.log('stockage : avant nettoyage', avant.length, 'fichiers, effacement', st, ', après', apres.length);
  console.log(X.restaurerBase('S-JRF').split('\n').slice(-2)[0]); console.log(X.verifierJRF('JRF-fin-lot8b.json'));
})().catch((e) => { console.error(e); process.exit(1); });
