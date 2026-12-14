// Lot 2, partie D : appels forgés de enregistrer_achat avec un identifiant neuf à chaque fois (CT-16 L8-L9, CC-1, CT-17, CD-12, CD-13).
'use strict';
const crypto = require('node:crypto');
const B = require('./us2-base.js');
const { r } = B;
(async () => {
  const { cfg, lys } = await B.cfgEtJetons();
  const jour = (j) => new Date(Date.now() + j * 86400e3).toISOString().slice(0, 10);
  const F = {};
  const essai = async (nom, ach = {}, art = {}) => {
    const p = { id: crypto.randomUUID(), date_achat: jour(0), lieu: 'FORGE-' + nom, prix_centimes: 100, paye_par: lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: 1, detail: null, ...art }], ...ach };
    const x = await r.appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: lys.jeton, methode: 'POST', corps: { p } });
    F[nom] = { status: x.status, msg: x.status === 200 ? 'accepté' : (x.data && x.data.message) };
  };
  await essai('base-valide');
  for (const j of [1, 2, 3, 10]) await essai('date-J+' + j, { date_achat: jour(j) });
  await essai('lieu-200', { lieu: 'L' + 'é'.repeat(199) });
  await essai('lieu-201', { lieu: 'L' + 'é'.repeat(200) });
  await essai('detail-achat-1000', { detail: 'é'.repeat(1000) });
  await essai('detail-achat-1001', { detail: 'é'.repeat(1001) });
  await essai('detail-article-200', {}, { detail: 'é'.repeat(200) });
  await essai('detail-article-201', {}, { detail: 'é'.repeat(201) });
  await essai('quantite-100', {}, { quantite: 100 });
  await essai('quantite-0', {}, { quantite: 0 });
  await essai('quantite-101', {}, { quantite: 101 });
  await essai('prix-0', { prix_centimes: 0 });
  await essai('prix-10000000', { prix_centimes: 10000000 });
  await essai('prix-10000001', { prix_centimes: 10000001 });
  await essai('prix-negatif', { prix_centimes: -1 });
  await essai('sans-categorie', {}, { categorie: null });
  const A = await B.lire(cfg, 'achats');
  F.relus = A.filter((a) => /^FORGE-/.test(a.lieu || '') || /^L/.test(a.lieu || '') && (a.lieu || '').length > 150).map((a) => `${(a.lieu || '').slice(0, 24)} | date ${a.date_achat} | lieu ${(a.lieu || '').length} | detail ${(a.detail || '').length}`);
  r.ecrire('CT-16-CC-1-CT-17-forge-ids-neufs.json', F);
  console.log(JSON.stringify(F, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
