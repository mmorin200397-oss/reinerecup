'use strict';
const X = require('./lot8b-lib.js');
const { r, attendre, aller, boutons, lignes, txt } = X;
(async () => {
  const R = {};
  const o = await X.ouvrir('lys'); const p = o.page;
  // photos de test
  for (const [n, l, h] of [['p4000x3000.jpg', 4000, 3000], ['p3000x4000.jpg', 3000, 4000], ['p1200x900.jpg', 1200, 900], ['p800x600.jpg', 800, 600]]) await X.fabriquer(p, n, l, h);
  X.fs.writeFileSync(X.path.join(X.PH, 'zero.jpg'), Buffer.alloc(0));
  X.fs.writeFileSync(X.path.join(X.PH, 'texte.jpg'), 'ceci n est pas une image');
  R.tailles = Object.fromEntries(X.fs.readdirSync(X.PH).map((f) => [f, X.fs.statSync(X.path.join(X.PH, f)).size]));
  R.bucket0 = await X.listerBucket(X.cfg);
  await aller(p, 'Stock'); await attendre(p, 1500);
  R.stock = lignes(await txt(p)).slice(0, 30);
  R.boutonsStock = await boutons(p);
  const b = p.locator('button', { hasText: /€/ }).first(); R.premier = await b.innerText(); await b.click(); await attendre(p, 1000);
  R.fiche = lignes(await txt(p)); R.boutonsFiche = await boutons(p);
  R.inputs = await p.evaluate(() => [...document.querySelectorAll('input[type=file]')].map((i) => ({ name: i.name, id: i.id, accept: i.accept, capture: i.getAttribute('capture'), multiple: i.multiple, visible: !!i.offsetParent })));
  R.preuve = await r.preuve(p, 'CT-117-explore-fiche');
  R.erreurs = o.erreurs; r.ecrire('lot8b-explore.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 5000)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
