'use strict';
const K = require('./lot11-lib.js'); const { r, attendre, aller, ecran } = K;
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page;
  await aller(p, 'Listes'); await attendre(p, 1000);
  console.log((await ecran(p)).slice(0, 40).join(' | '));
  console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('button,a,[role=tab]')].filter((b) => b.offsetParent).map((b) => b.innerText.trim().replace(/\n/g, ' / ') + (b.dataset ? ' ' + JSON.stringify(b.dataset) : '')).filter(Boolean))).slice(0, 2500));
  await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
