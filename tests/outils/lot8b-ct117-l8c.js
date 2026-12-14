'use strict';
// CT-117 L8 (reprise) : mêmes 200 articles avec photo ; d'abord sans limitation, puis 4G émulée, avec statuts des réponses du stockage.
const X = require('./lot8b-lib.js');
const { r, attendre, boutons, lignes, txt } = X;
async function passe(nom, reseau, attenteInitiale) {
  const o = await X.ouvrir('lys'); const p = o.page; const R = { nom };
  if (reseau) { const cdp = await p.context().newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 4 * 1024 * 1024 / 8, uploadThroughput: 3 * 1024 * 1024 / 8 }); }
  const st = []; p.on('response', (x) => { if (/\/storage\/v1\/object\//.test(x.url())) st.push(x.status()); });
  const reqs = []; p.on('request', (q) => { if (/\/storage\/v1\/object\//.test(q.url())) reqs.push(1); });
  await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForFunction(() => /\d+ articles? en stock/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  await attendre(p, attenteInitiale);
  const etat = () => p.evaluate(() => { const im = [...document.querySelectorAll('button img')]; return { lignes: document.querySelectorAll('button[data-id], button.ligne, main button').length, imgs: im.length, chargees: im.filter((i) => i.complete && i.naturalWidth > 0).length, sansSrc: im.filter((i) => !i.getAttribute('src')).length }; });
  R.avant_defilement = { requetes: reqs.length, reponses: st.reduce((m, s) => (m[s] = (m[s] || 0) + 1, m), {}), ...(await etat()), entete: lignes(await txt(p)).find((l) => /articles? en stock/.test(l)) };
  await p.mouse.move(195, 500); R.pas = [];
  for (let i = 0; i < 14; i++) { await p.mouse.wheel(0, 1000); await attendre(p, 1000); R.pas.push([i + 1, await p.evaluate(() => Math.round(window.scrollY)), reqs.length, ...Object.values(await etat())].join(',')); }
  await attendre(p, 5000);
  R.fin = { requetes: reqs.length, reponses: st.reduce((m, s) => (m[s] = (m[s] || 0) + 1, m), {}), ...(await etat()) };
  R.dernieres_lignes = lignes(await txt(p)).slice(-6); R.boutons_fin = (await boutons(p)).slice(-3);
  r.ecrire('CT-117-L8-' + nom + '.json', R); await r.preuve(p, 'CT-117-L8-' + nom + '-fin'); await o.fermer(); return R;
}
(async () => {
  const A = await passe('sans-limite', false, 6000); const B = await passe('4g', true, 15000);
  console.log(JSON.stringify({ A, B }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
