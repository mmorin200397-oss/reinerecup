'use strict';
const L = require('./lot3-lib.js'); const { r } = L;
(async () => {
  const cfg = r.configDev(); const R = { ct: 'CT-24 L4 suite (ajout d\'un article à P5)' };
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page;
  await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(1200);
  await p.getByText('15/06/2026').first().click(); await p.waitForTimeout(1000);
  await p.locator('#btn-ajouter').click(); await p.waitForTimeout(800);
  R.champs = await p.evaluate(() => [...document.querySelectorAll('input,select,textarea,button')].filter((e) => e.offsetParent).map((e) => `${e.tagName.toLowerCase()}[${e.name || e.id}]${(e.innerText || '').slice(0, 25)}`));
  R.texteForm = L.lignes(await L.txt(p)).slice(9, 40);
  await p.locator('#btn-ligne').click(); await p.waitForTimeout(300);
  await p.locator('form [name=categorie]').first().fill('Livres');
  const q = p.locator('form [name=quantite]'); if (await q.count()) await q.first().fill('1');
  await p.locator('form button[type=submit]').first().click(); await p.waitForTimeout(1800);
  R.apresAjout = L.lignes(await L.txt(p)).slice(9, 40);
  R.couts = (await L.S(cfg, '/rest/v1/articles_etat?select=rang,detail,categorie_nom,cout_centimes,en_stock&date_achat=eq.2026-06-15&order=rang')).data;
  R.achat = (await L.S(cfg, '/rest/v1/achats?select=prix_centimes,date_achat&date_achat=eq.2026-06-15')).data;
  R.preuveAchat = await r.preuve(p, 'CT-24-achat-P5-apres-ajout');
  // fiche de la vente de P5a
  const ours = p.locator('button', { hasText: /petit ours brun/ }).first(); await ours.click(); await p.waitForTimeout(1000);
  R.fiche_vente_P5a = L.lignes(await L.txt(p)).slice(9, 40);
  R.preuveFiche = await r.preuve(p, 'CT-24-fiche-vente-P5a');
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-24-resultats-L4-ajout.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 4500));
})();
