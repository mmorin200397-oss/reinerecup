'use strict';
const L = require('./lot6-lib.js'); const { r, ecran, boutons, attendre, aller } = L;
const champs = (p) => p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea')].map((e) => `${e.tagName}:${e.name}:${e.type}:${e.value}`));
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; const out = {};
  const svg = async (n) => p.evaluate(() => ({ svg: document.querySelectorAll('svg').length, canvas: document.querySelectorAll('canvas').length }));
  await aller(p, 'Bilan'); out.graphMois = await svg(); await p.getByRole('button', { name: /^Statistiques$/ }).click(); await attendre(p, 1200); out.graphStats = await svg(); out.statsTexte = (await ecran(p)).slice(0, 40);
  await aller(p, 'Stock'); await p.locator('button', { hasText: 'Le petit ours brun' }).first().click(); await attendre(p, 900);
  out.fiche = (await ecran(p)).slice(0, 25); out.ficheB = await boutons(p);
  await p.locator('button', { hasText: /^Vendre|Vendu/ }).first().click().catch(() => {}); await attendre(p, 800);
  out.vente = (await ecran(p)).slice(0, 25); out.venteB = await boutons(p); out.venteC = await champs(p);
  await p.reload(); await attendre(p, 1200); out.ventePostReload = (await ecran(p)).slice(0, 12);
  await p.locator('#btn-annuler').click().catch(() => {}); await attendre(p, 600); out.apresAnnuler = (await ecran(p)).slice(0, 12); out.apresAnnulerB = await boutons(p);
  await aller(p, 'Achats'); await p.getByText('15/06/2026').first().click(); await attendre(p, 900); out.achatFiche = (await ecran(p)).slice(0, 30); out.achatFicheB = await boutons(p);
  await aller(p, 'Comptes'); await attendre(p, 1000); out.comptes = (await ecran(p)).slice(0, 25); out.comptesB = await boutons(p);
  out.erreurs = o.erreurs; r.ecrire('lot10-explore2.json', out); console.log(JSON.stringify(out, null, 1).slice(0, 8500)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
