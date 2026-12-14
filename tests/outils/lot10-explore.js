'use strict';
const L = require('./lot6-lib.js'); const { r, ecran, boutons, attendre, aller } = L;
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; const out = {};
  out.onglets = await boutons(p);
  await aller(p, 'Achats'); out.achats = (await ecran(p)).slice(0, 25); out.achatsB = await boutons(p);
  await p.locator('#btn-nouvel').click(); await attendre(p, 700);
  out.form = await p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea')].map((e) => `${e.tagName}:${e.name}:${e.type}`));
  out.formB = await boutons(p); out.formE = (await ecran(p)).slice(0, 30);
  await p.locator('#btn-ligne').click(); await attendre(p, 400);
  out.form2 = await p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea')].map((e) => `${e.tagName}:${e.name}:${e.type}`));
  await p.reload(); await attendre(p, 1500); out.apresReload = (await ecran(p)).slice(0, 15); out.apresB = await boutons(p);
  out.ls = await p.evaluate(() => Object.keys(localStorage));
  for (const n of ['Stock', 'Bilan']) { try { await aller(p, n); out[n] = (await ecran(p)).slice(0, 60); out[n + 'B'] = await boutons(p); } catch (e) { out[n] = 'ERR ' + e.message.slice(0, 80); } }
  out.erreurs = o.erreurs; r.ecrire('lot10-explore.json', out); console.log(JSON.stringify(out, null, 1).slice(0, 9000)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
