'use strict';
// CT-119 : photo, envoi raté, export, sauvegarde, puis suppression (US-15.5, 15.6, 15.7, CD-72, CD-73). Départ JR-F.
const X = require('./lot8b-lib.js');
const E = require('./lot7-lib.js');
const { execFileSync } = require('node:child_process');
const { r, attendre, boutons, lignes, txt, cfg } = X;
const aller = async (pg, nom) => { await pg.locator('#onglets').getByRole('button', { name: new RegExp('^' + nom + '$') }).click(); await attendre(pg, 900); };
const P = (n) => X.path.join(X.PH, n);
const imgs = (p) => p.evaluate(() => [...document.querySelectorAll('img')].map((i) => ({ w: i.naturalWidth, ok: i.complete && i.naturalWidth > 0 })));
const bucket = async () => (await X.listerBucket(cfg)).map((f) => f.split('|')[0]);
(async () => {
  const R = { dialogues: [] }; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  await X.effacerFichiers(cfg, await bucket());
  R.restauration = X.restaurerBase('S-JRF').split('\n').slice(-2)[0]; R.jrf = X.verifierJRF('JRF-lot8b-ct119.json').slice(0, 40);
  const T = await X.jetons(); const big = X.fs.readFileSync(P('p1200x900.jpg')); const vign = X.fs.readFileSync(P('v200x150.jpg'));
  const mk = async (date, n) => X.achat(T, Array.from({ length: n }, () => ({ categorie: 'Livres' })), date);
  const aX = await mk('2026-11-01', 1), aY = await mk('2026-11-02', 2), aZ = await mk('2026-11-03', 1), aW = await mk('2026-11-04', 1);
  const [A1] = aX.articles, [A2, A3] = aY.articles, [A4] = aZ.articles, [A5] = aW.articles; R.articles = { A1, A2, A3, A4, A5 };
  const poser = async (a) => { const ch = a + '/' + X.crypto.randomUUID(); const s1 = await X.stockage(cfg, 'POST', 'object/photos/' + ch + '.jpg', { jeton: T.lys.jeton, corps: big }); const s2 = await X.stockage(cfg, 'POST', 'object/photos/' + ch + '-v.jpg', { jeton: T.lys.jeton, corps: vign }); const s3 = await X.RPC('poser_photo', { p_article: a, p_photo: ch }, T.lys.jeton); return [ch, s1.status, s2.status, s3.status]; };
  const ph = {}; for (const [k, a] of Object.entries({ A1, A2, A3, A4 })) ph[k] = await poser(a); R.preparation = Object.fromEntries(Object.entries(ph).map(([k, v]) => [k, v.slice(1).join('/')])); R.bucket_depart = await bucket();
  const o = await X.ouvrir('lys'); let p = o.page; p.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
  const ouvrirA = async (pg, date) => { await aller(pg, 'Achats'); await pg.locator('button', { hasText: new RegExp(date) }).first().click(); await attendre(pg, 1000); };
  const ouvrirArt = async (pg, date, i = 0) => { await ouvrirA(pg, date); await pg.locator('#btn-ajouter').waitFor({ timeout: 5000 }); await pg.locator('button', { hasText: /Livres/ }).nth(i).click(); await attendre(pg, 1200); };
  const choisir = async (pg, nom) => { const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.locator('#btn-photo').click()]); await fc.setFiles(P(nom)); };
  await step('L1', async () => {
    await ouvrirArt(p, '04/11/2026'); await o.ctx.route('**/storage/v1/object/**', (rt) => rt.abort('internetdisconnected'));
    await choisir(p, 'p4000x3000.jpg'); await attendre(p, 3500);
    R.L1 = { message: lignes(await txt(p)).filter((l) => /photo|réessaie|non enregistr/i.test(l)), photo_en_base: await X.photoDe(A5), fichiers_A5: (await bucket()).filter((f) => f.startsWith(A5)), boutons: (await boutons(p)).filter((b) => /photo/i.test(b)), imgs: await imgs(p), preuve: await r.preuve(p, 'CT-119-L1-envoi-rate') };
  });
  await step('L2', async () => {
    const stockage = await p.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) })); await p.close(); p = await o.ctx.newPage(); p.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
    await p.goto(r.BASE); await attendre(p, 2500); const t = lignes(await txt(p));
    R.L2 = { cles_stockage_avant_fermeture: stockage, bandeau_saisie_en_cours: t.filter((l) => /Saisie en cours|Reprendre|Brouillon/i.test(l)), ecran: t.slice(0, 12), photo_A5: await X.photoDe(A5) };
  });
  await step('L3', async () => { await o.ctx.unroute('**/storage/v1/object/**'); await ouvrirArt(p, '04/11/2026'); await choisir(p, 'p4000x3000.jpg'); await attendre(p, 3000); R.L3 = { photo_en_base: !!(await X.photoDe(A5)), fichiers_A5: (await bucket()).filter((f) => f.startsWith(A5)), imgs: await imgs(p), preuve: await r.preuve(p, 'CT-119-L3-apres-reseau') }; });
  await step('L4', async () => { await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 1000); R.L4 = { entrees_fichier: await p.locator('input[type=file]').count(), mots_photo: lignes(await txt(p)).filter((l) => /photo|image/i.test(l)), boutons: (await boutons(p)).filter((b) => /photo/i.test(b)), preuve: await r.preuve(p, 'CT-119-L4-nouvel-achat') }; await p.locator('#btn-annuler').click().catch(() => {}); await attendre(p, 600); });
  await step('L5', async () => {
    await aller(p, 'Bilan'); await attendre(p, 1200); let sel = p.locator('[data-export=articles]'); if (!(await sel.count()) || !(await sel.first().isVisible())) { const b = p.locator('button', { hasText: /Exporter/ }).first(); if (await b.count()) { await b.click(); await attendre(p, 700); } }
    const e = await E.exporter(p, 'articles', 'CT-119-L5-export-articles'); const a = E.analyser(e.buf); const t = e.buf.toString('utf8'); const chemins = [A1, A2, A3, A4, A5];
    R.L5 = { fichier: e.nom, nbRecords: a.nbRecords, entete: a.entete, mot_photo_dans_entete: a.entete.some((c) => /photo|image|url/i.test(c)), jpg_ou_uuid_photo: /\.jpg|-v\b|data:image|\/storage\//i.test(t), chemin_photo_present: Object.values(ph).some((v) => t.includes(v[0].split('/')[1])), ids_articles_present: chemins.filter((c) => t.includes(c)).length };
  });
  let sauv = null;
  await step('L6', async () => {
    const sortie = execFileSync(process.execPath, [X.path.join(r.RACINE, 'outils', 'sauvegarde.js')], { stdio: 'pipe' }).toString(); const m = /(dev-[0-9-]+)\.json/.exec(sortie); sauv = m && m[1]; const f = X.path.join(r.RACINE, 'sauvegardes', sauv + '.json'); const j = X.fs.readFileSync(f, 'utf8');
    const o2 = JSON.parse(j); const arts = o2.articles || (o2.tables && o2.tables.articles) || [];
    R.L6 = { fichier: sauv + '.json', octets: j.length, cles: Object.keys(o2).slice(0, 14), data_image: /data:image|base64,\/9j|\/9j\/4AAQ/.test(j), mot_jpg: (j.match(/\.jpg/g) || []).length, colonne_photo_articles: Array.isArray(arts) ? arts.filter((a) => a.photo).length + ' articles avec une valeur photo sur ' + arts.length : 'tables non trouvées', exemple_photo: Array.isArray(arts) && arts.find((a) => a.photo) ? String(arts.find((a) => a.photo).photo).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '<uuid>') : null, ligne_sortie: sortie.split('\n').slice(0, 4).join(' | ') };
  });
  await step('L7', async () => {
    R.L7_restaure = X.restaurerBase(sauv).split('\n').slice(-2)[0]; await ouvrirArt(p, '03/11/2026'); await attendre(p, 1000);
    R.L7 = { photo_en_base: (await X.photoDe(A4)) === ph.A4[0], imgs: await imgs(p), boutons: (await boutons(p)).filter((b) => /photo/i.test(b)), preuve: await r.preuve(p, 'CT-119-L7-A4-apres-restauration') };
  });
  await step('L8', async () => {
    R.L8_effacement = await X.effacerFichiers(cfg, [ph.A4[0] + '.jpg', ph.A4[0] + '-v.jpg']); R.L8_restaure = X.restaurerBase(sauv).split('\n').slice(-2)[0]; const e0 = o.erreurs.length; await ouvrirArt(p, '03/11/2026'); await attendre(p, 1500);
    R.L8 = { photo_en_base: (await X.photoDe(A4)) === ph.A4[0], imgs: await imgs(p), boutons: (await boutons(p)).filter((b) => /photo/i.test(b)), ecran: lignes(await txt(p)).slice(7, 20), nouvelles_erreurs_console: o.erreurs.slice(e0).map((x) => x.slice(0, 120)), preuve: await r.preuve(p, 'CT-119-L8-A4-fichier-absent') };
    // on remet les fichiers de A4 pour que L9 et L10 vérifient qu'ils restent
    R.L8_remise = [(await X.stockage(cfg, 'POST', 'object/photos/' + ph.A4[0] + '.jpg', { jeton: T.lys.jeton, corps: big })).status, (await X.stockage(cfg, 'POST', 'object/photos/' + ph.A4[0] + '-v.jpg', { jeton: T.lys.jeton, corps: vign })).status];
  });
  const confirmer = async () => { const b = p.locator('#confirmation button, #conf-oui').filter({ hasText: /^(Supprimer|Oui)/ }).first(); const t = lignes(await p.evaluate(() => (document.getElementById('confirmation') || document.body).innerText)).slice(0, 4); if (await b.count()) await b.click(); await attendre(p, 2000); return t; };
  await step('L9', async () => {
    await ouvrirArt(p, '01/11/2026'); const av = (await bucket()).filter((f) => f.startsWith(A1)); await p.locator('#btn-supprimer').click(); await attendre(p, 700); const q = await confirmer();
    R.L9 = { fichiers_A1_avant: av.length, question: q, article_en_base: ((await X.S(cfg, '/rest/v1/articles?id=eq.' + A1 + '&select=id')).data || []).length, fichiers_A1_apres: (await bucket()).filter((f) => f.startsWith(A1)), ecran: lignes(await txt(p)).slice(7, 16) };
  });
  await step('L10', async () => {
    await ouvrirA(p, '02/11/2026'); const av = (await bucket()).filter((f) => f.startsWith(A2) || f.startsWith(A3)); await p.locator('#btn-supprimer').click(); await attendre(p, 700); const q = await confirmer();
    const b = await bucket(); R.L10 = { fichiers_A2_A3_avant: av.length, question: q, achat_en_base: ((await X.S(cfg, '/rest/v1/achats?id=eq.' + aY.id + '&select=id')).data || []).length, fichiers_A2_A3_apres: b.filter((f) => f.startsWith(A2) || f.startsWith(A3)), fichiers_A4: b.filter((f) => f.startsWith(A4)).length, fichiers_A5: b.filter((f) => f.startsWith(A5)).length, bucket_fin: b.length };
  });
  R.erreurs = o.erreurs.slice(0, 12); await o.fermer(); r.ecrire('CT-119-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 6500));
})().catch((e) => { console.error(e); process.exit(1); });
