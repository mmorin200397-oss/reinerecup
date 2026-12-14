'use strict';
// Lot 12 : CT-112 L8 / H-45, visibilité des lignes quand « Consommables » est cochée (aucune écriture)
const L = require('./lot12-lib2.js'); const { r, attendre } = L; const g = L.garde(120000);
(async () => {
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const R = {};
  await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'H45', lignes: [{ categorie: 'Livres', prix: '2,00' }] });
  const vis = () => p.evaluate(() => ({ champ_categorie_visible: [...document.querySelectorAll('form [name=categorie]')].map((e) => !!e.offsetParent), bouton_ajouter: !!(document.getElementById('btn-ligne') || {}).offsetParent }));
  R.avant = await vis(); await L.champ(p, 'consommable').check(); await attendre(p, 400); R.cochee = await vis(); await r.preuve(p, 'CT-112-L8-case-cochee-avec-ligne');
  await L.champ(p, 'consommable').uncheck(); await attendre(p, 400); R.decochee = await vis();
  await L.abandonner(p); R.erreurs = o.erreurs; await o.fermer(); L.sortie('CT-112-L8-visibilite', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
