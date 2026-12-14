'use strict';
const X = require('./lot8b-lib.js');
const { r, attendre, aller, boutons, lignes, txt, cfg } = X;
const P = (n) => X.path.join(X.PH, n);
(async () => {
  const R = {}; const T = await X.jetons();
  // L5 (poids de la requête d'envoi) rejoué par l'écran avec en-têtes
  const o0 = await X.ouvrir('lys'); const p0 = o0.page;
  const envois = []; p0.on('request', async (q) => { if (/\/storage\/v1\/object\//.test(q.url()) && q.method() === 'POST') { const h = await q.allHeaders(); envois.push({ url: q.url().split('/').pop().replace(/^[0-9a-f-]{36}/, '<uuid>'), contentLength: Number(h['content-length']), type: h['content-type'] }); } });
  await aller(p0, 'Achats'); await p0.locator('button', { hasText: /20\/03\/2026/ }).first().click(); await attendre(p0, 900); await p0.locator('button', { hasText: /Lucky Luke/ }).first().click(); await attendre(p0, 900);
  const [fc] = await Promise.all([p0.waitForEvent('filechooser'), p0.locator('#btn-photo').click()]); await fc.setFiles(P('p4000x3000.jpg')); await attendre(p0, 2500);
  const b = await X.listerBucket(cfg); R.L5 = { envois, fichiers: b, somme_fichiers: b.reduce((s, f) => s + Number(f.split('|')[1]), 0), somme_envois: envois.reduce((s, e) => s + e.contentLength, 0) };
  await p0.locator('#btn-retirer-photo').click(); await attendre(p0, 500); R.L7_question = lignes(await p0.evaluate(() => (document.getElementById('confirmation') || document.body).innerText)).slice(0, 4); await p0.locator('#conf-oui').click(); await attendre(p0, 1500); R.apres_retrait = await X.listerBucket(cfg); await o0.fermer();
  // L8 : 200 articles avec photo
  const id = X.crypto.randomUUID();
  const x = await X.RPC('enregistrer_achat', { p: { id, date_achat: '2026-12-14', lieu: null, prix_centimes: 20000, paye_par: T.lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: 200, detail: null }] } }, T.lys.jeton);
  R.achat200 = x.status; R.achat200_data = x.status < 300 ? null : x.data;
  const ids = (await X.S(cfg, '/rest/v1/articles?achat_id=eq.' + id + '&select=id&order=rang')).data.map((a) => a.id); R.nb_articles = ids.length;
  const big = X.fs.readFileSync(P('p800x600.jpg')); const o1 = await X.ouvrir('lys', null); const pt = o1.page;
  const mini = await X.fabriquer(pt, 'v200x150.jpg', 200, 150); const vign = X.fs.readFileSync(mini); await o1.fermer();
  const up = async (a) => { const u = X.crypto.randomUUID(); const ch = a + '/' + u; const s1 = await X.stockage(cfg, 'POST', 'object/photos/' + ch + '.jpg', { jeton: T.lys.jeton, corps: big }); const s2 = await X.stockage(cfg, 'POST', 'object/photos/' + ch + '-v.jpg', { jeton: T.lys.jeton, corps: vign }); const s3 = await X.RPC('poser_photo', { p_article: a, p_photo: ch }, T.lys.jeton); return [s1.status, s2.status, s3.status].join('/'); };
  const res = []; for (let i = 0; i < ids.length; i += 10) res.push(...await Promise.all(ids.slice(i, i + 10).map(up)));
  R.uploads = res.reduce((m, s) => (m[s] = (m[s] || 0) + 1, m), {});
  const o = await X.ouvrir('lys'); const p = o.page; const cdp = await p.context().newCDPSession(p);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 4 * 1024 * 1024 / 8, uploadThroughput: 3 * 1024 * 1024 / 8 });
  const reqs = []; p.on('request', (q) => { if (/\/storage\/v1\/object\//.test(q.url())) reqs.push({ t: Date.now(), u: q.url().split('?')[0].replace(/^.*\/object\//, '').replace(/[0-9a-f-]{36}/g, '<id>') }); });
  const t0 = Date.now(); await p.getByRole('button', { name: /^Stock$/ }).click();
  await p.waitForFunction(() => /\d+ articles? en stock/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {}); R.affichage_liste_ms = Date.now() - t0;
  await attendre(p, 6000);
  const stat = async () => ({ requetes: reqs.length, imgs: await p.evaluate(() => document.querySelectorAll('button img').length), boutons: (await boutons(p)).length });
  R.avant_defilement = { ...(await stat()), entete: lignes(await txt(p)).find((l) => /articles? en stock/.test(l)), hauteurPage: await p.evaluate(() => document.documentElement.scrollHeight) };
  r.ecrire('CT-117-L8-avant-defilement.json', R.avant_defilement); await r.preuve(p, 'CT-117-L8-avant-defilement');
  R.defilement = []; await p.mouse.move(195, 500);
  for (let i = 0; i < 24; i++) { await p.mouse.wheel(0, 1000); await attendre(p, 700); R.defilement.push({ pas: i + 1, y: await p.evaluate(() => Math.round(window.scrollY)), ...(await stat()) }); }
  await attendre(p, 4000); R.fin_defilement = await stat(); R.erreurs = o.erreurs.slice(0, 5); R.vignettes_distinctes = new Set(reqs.map((q) => q.u)).size;
  R.types = reqs.reduce((m, q) => { const k = q.u.replace(/<id>\/<id>/, 'X/Y'); m[k] = (m[k] || 0) + 1; return m; }, {});
  r.ecrire('CT-117-L8-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 7000)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
