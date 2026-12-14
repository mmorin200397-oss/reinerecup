'use strict';
const X = require('./lot8b-lib.js');
const { r, attendre, aller, boutons, lignes, txt } = X;
(async () => {
  const R = {};
  const o = await X.ouvrir('lys'); const p = o.page;
  await aller(p, 'Achats'); await attendre(p, 1200);
  R.achats = await boutons(p);
  await p.locator('button', { hasText: /20\/03\/2026/ }).first().click(); await attendre(p, 1200);
  R.achat = lignes(await txt(p)); R.boutonsAchat = await boutons(p);
  const art = p.locator('button', { hasText: /Lucky Luke/ }).first(); if (await art.count()) { await art.click(); await attendre(p, 1200); }
  R.fiche = lignes(await txt(p)); R.boutonsFiche = await boutons(p);
  R.inputs = await p.evaluate(() => [...document.querySelectorAll('input[type=file]')].map((i) => ({ name: i.name, id: i.id, accept: i.accept, capture: i.getAttribute('capture'), multiple: i.multiple, visible: !!i.offsetParent, cls: i.className })));
  R.html = await p.evaluate(() => { const e = [...document.querySelectorAll('button,label')].find((x) => /photo/i.test(x.innerText)); return e ? e.outerHTML.slice(0, 400) : null; });
  R.preuve = await r.preuve(p, 'CT-117-explore-fiche-article');
  R.erreurs = o.erreurs; console.log(JSON.stringify(R, null, 1).slice(0, 4500)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
