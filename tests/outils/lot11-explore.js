'use strict';
const L = require('./lot6-lib.js'); const { r, ecran, attendre, aller } = L;
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page;
  await aller(p, 'Bilan'); await attendre(p, 1200);
  const info = async () => p.evaluate(() => ({ boutons: [...document.querySelectorAll('button,a,[role=tab]')].filter((b) => b.offsetParent).map((b) => b.innerText.trim().replace(/\n/g, ' / ')).filter(Boolean), selects: [...document.querySelectorAll('select,input')].filter((s) => s.offsetParent).map((s) => ({ tag: s.tagName, name: s.name, id: s.id, type: s.type, val: s.value, opts: s.options ? [...s.options].map((x) => x.text) : null })) }));
  console.log('BILAN', JSON.stringify(await info()));
  await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(p, 1500);
  console.log('STATS', JSON.stringify(await info()));
  console.log((await ecran(p)).join(' | '));
  await r.preuve(p, 'CT-69-explore-stats');
  await p.getByRole('button', { name: /^Mois$/ }).first().click(); await attendre(p, 1000);
  console.log('MOIS', (await ecran(p)).slice(-30).join(' | '));
  console.log('SVG/canvas', await p.evaluate(() => [...document.querySelectorAll('svg,canvas,[role=img]')].map((e) => e.tagName + ':' + (e.getAttribute('aria-label') || '') + ':' + e.outerHTML.length)));
  console.log(o.erreurs); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
