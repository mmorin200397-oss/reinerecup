'use strict';
// Lot 4, CT-28 : stock nominal à D_sim 30/06/2026 ; relève aussi les commandes de l'écran (filtres, tri).
const L = require('./lot3-lib.js'); const { r } = L;
(async () => {
  const R = { ct: 'CT-28', jrf_ok: L.restaurerJRF() };
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00+02:00' }); const p = o.page; R.navigateur = o.navigateur;
  R.date_navigateur = await p.evaluate(() => new Date().toString());
  await p.waitForTimeout(2500);
  R.ecran_ouverture = L.lignes(await L.txt(p));
  R.onglet_actif = await p.evaluate(() => [...document.querySelectorAll('nav button, [role=tab], button[aria-current]')].map((b) => b.innerText.trim() + (b.getAttribute('aria-current') || b.getAttribute('aria-selected') || '')));
  R.commandes = await p.evaluate(() => [...document.querySelectorAll('select, input, button')].filter((e) => e.offsetParent).map((e) => ({ tag: e.tagName, id: e.id, name: e.name, texte: (e.innerText || '').trim().slice(0, 40), options: e.options ? [...e.options].map((x) => x.text) : undefined })));
  R.preuve = await r.preuve(p, 'CT-28-stock-30-06');
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-28-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 6000));
})();
