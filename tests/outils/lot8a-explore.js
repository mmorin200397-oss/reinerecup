'use strict';
const X = require('./lot8a-lib.js');
(async () => {
  const R = {};
  R.restaure = X.restaurerBase('S-B0');
  const T = await X.jetons(); for (const k of ['lys','lea','intrus']) T[k] = T[k] && { id: T[k].id, jeton: T[k].jeton, _k: Object.keys(T[k]) };
  R.cles = T.lys._k;
  R.prep = await X.prepCT116(await X.jetons());
  const o = await X.ouvrir('lys'); const p = o.page;
  await X.aller(p, 'Listes'); R.listes = (await X.txt(p)).slice(0, 600); R.b0 = await X.boutons(p);
  const html = await p.evaluate(() => [...document.querySelectorAll('button,a,[role=tab]')].filter((b) => b.offsetParent).map((b) => b.id + '|' + (b.dataset ? JSON.stringify(b.dataset) : '') + '|' + b.innerText.trim().slice(0, 30)));
  R.html = html.slice(0, 40);
  R.erreurs = o.erreurs; await o.fermer();
  X.r.ecrire('lot8a-exploration.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 3500));
})().catch((e) => { console.error(e); process.exit(1); });
