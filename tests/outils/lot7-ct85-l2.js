// CT-85 L2 propre : page neuve, réseau ralenti, double appui sur « Articles » ; puis double clic natif ; puis deux boutons différents presque ensemble.
'use strict';
const X = require('./lot7-lib.js');
(async () => {
  const o = await X.ouvrirExport('lys'); const p = o.page; const R = {};
  const etat = (t) => p.locator(`[data-export=${t}]`).evaluate((b) => ({ disabled: b.disabled, texte: b.innerText.trim() }));
  const dls = []; p.on('download', (d) => { dls.push(d.suggestedFilename()); d.saveAs(X.path.join(X.PR, `CT-85-L2-propre-${dls.length}.csv`)).catch(() => {}); });
  const reqs = []; p.on('request', (rq) => { if (/rest\/v1\//.test(rq.url())) reqs.push(rq.url().split('?')[0].split('/').pop()); });
  await p.route('**/rest/v1/**', async (r) => { await new Promise((ok) => setTimeout(ok, 1200)); await r.continue(); });
  await p.locator('[data-export=articles]').click({ noWaitAfter: true }); R.etat_pendant = await etat('articles'); await X.attendre(p, 6000);
  R.un_appui = { fichiers: dls.splice(0), requetes: reqs.splice(0) };
  await Promise.all([p.locator('[data-export=articles]').click({ noWaitAfter: true }), p.locator('[data-export=articles]').click({ noWaitAfter: true, force: true })]);
  R.etat_pendant_double = await etat('articles'); await X.attendre(p, 6000);
  R.deux_appuis = { fichiers: dls.splice(0), requetes: reqs.splice(0), etat_final: await etat('articles') };
  await p.unroute('**/rest/v1/**');
  await p.locator('[data-export=articles]').dblclick({ delay: 5 }); await X.attendre(p, 4000);
  R.dblclick_natif = { fichiers: dls.splice(0), requetes: reqs.splice(0) };
  await Promise.all([p.locator('[data-export=achats]').click({ noWaitAfter: true }), p.locator('[data-export=ventes]').click({ noWaitAfter: true })]); await X.attendre(p, 4000);
  R.deux_boutons = { fichiers: dls.splice(0), erreurs_texte: (await X.ecran(p)).filter((l) => /erreur|impossible|réseau/i.test(l)) };
  R.erreurs = o.erreurs; await o.fermer();
  console.log(X.r.ecrire('CT-85-L2-propre-resultats.json', R)); console.log(JSON.stringify(R, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
