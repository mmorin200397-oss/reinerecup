'use strict';
const K = require('./lot11-lib.js'); const { r, attendre, aller, ecran, boutons } = K;
const garde = setTimeout(() => process.exit(2), 120000);
const champs = (p) => p.evaluate(() => [...document.querySelectorAll('form input, form select, form textarea, form button')].filter((e) => e.offsetParent).map((e) => `${e.tagName.toLowerCase()}#${e.id}[${e.name}|${e.type}] ${e.placeholder || ''} ${(e.innerText || '').slice(0, 30)}`));
(async () => {
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page;
  await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700);
  console.log('NOUVEL', JSON.stringify(await champs(p)), JSON.stringify(await boutons(p)));
  await p.locator('#btn-ligne').click(); await attendre(p, 400);
  console.log('LIGNE', JSON.stringify(await champs(p)));
  console.log('ECRAN', JSON.stringify((await ecran(p)).slice(0, 40)));
  await o.fermer(); clearTimeout(garde); process.exit(0);
})().catch((e) => { console.log(e.stack); process.exit(1); });
