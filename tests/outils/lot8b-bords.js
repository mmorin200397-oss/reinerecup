'use strict';
// Bords du lot 8b (US-15) : fichiers anormaux, double appui, rechargement pendant l'envoi, article vendu, cache après effacement du fichier.
const X = require('./lot8b-lib.js');
const { r, attendre, boutons, lignes, txt, cfg } = X;
const aller = async (pg, nom) => { await pg.locator('#onglets').getByRole('button', { name: new RegExp('^' + nom + '$') }).click(); await attendre(pg, 900); };
const P = (n) => X.path.join(X.PH, n);
const imgs = (p) => p.evaluate(() => [...document.querySelectorAll('img')].map((i) => ({ w: i.naturalWidth, ok: i.complete && i.naturalWidth > 0 })));
const bucket = async () => (await X.listerBucket(cfg)).map((f) => f.split('|')[0]);
const ouvrirArt = async (pg, date, i = 0) => { await aller(pg, 'Achats'); await pg.locator('button', { hasText: new RegExp(date) }).first().click(); await attendre(pg, 1000); await pg.locator('#btn-ajouter').waitFor({ timeout: 5000 }); await pg.locator('button', { hasText: /Livres/ }).nth(i).click(); await attendre(pg, 1200); };
(async () => {
  const R = { dialogues: [] }; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  const T = await X.jetons(); const o = await X.ouvrir('lys'); const p = o.page; p.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
  const A5 = (await X.S(cfg, '/rest/v1/achats?date_achat=eq.2026-11-04&select=id')).data[0].id; const a5 = (await X.S(cfg, '/rest/v1/articles?achat_id=eq.' + A5 + '&select=id')).data[0].id;
  const A4 = (await X.S(cfg, '/rest/v1/articles_etat?date_achat=eq.2026-11-03&select=id,photo')).data[0]; R.a4 = A4.id;
  R.depart = { photo_a5: await X.photoDe(a5), fichiers_a5: (await bucket()).filter((f) => f.startsWith(a5)).length };
  const choisir = async (nom, attente = 3500) => { const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#btn-photo').click()]); await fc.setFiles(P(nom)); await attendre(p, attente); };
  const etatA5 = async () => ({ photo_changee: (await X.photoDe(a5)) !== R.depart.photo_a5, photo_en_base: !!(await X.photoDe(a5)), fichiers: (await bucket()).filter((f) => f.startsWith(a5)).length, imgs: await imgs(p), messages: lignes(await txt(p)).filter((l) => /photo|réessaie|image|fichier|trop|erreur/i.test(l) && !/^(Changer|Retirer|Ajouter) la photo$/.test(l)), blocage: await p.locator('#btn-photo').isDisabled().catch(() => null) });
  await ouvrirArt(p, '04/11/2026');
  const gros = await X.fabriquer(p, 'p20mo.jpg', 4600, 3600, true); let taille = X.fs.statSync(gros).size; if (taille < 20 * 1024 * 1024) { X.fs.appendFileSync(gros, Buffer.alloc(20 * 1024 * 1024 - taille + 1024)); taille = X.fs.statSync(gros).size; } R.taille_20mo = taille;
  for (const [k, nom] of [['zero_octet', 'zero.jpg'], ['texte_renomme', 'texte.jpg'], ['image_20mo', 'p20mo.jpg']]) await step(k, async () => { const t0 = Date.now(); await choisir(nom, nom === 'p20mo.jpg' ? 9000 : 3000); R[k] = { ...(await etatA5()), ms: Date.now() - t0 }; if (k === 'image_20mo') R[k].preuve = await r.preuve(p, 'CT-117-bord-20mo'); });
  await step('double_appui', async () => {
    const av = R.depart.photo_a5; let choosers = 0; p.on('filechooser', () => { choosers++; }); await p.locator('#btn-photo').dblclick({ delay: 30 }); await attendre(p, 1200); R.double_appui = { selecteurs_ouverts: choosers };
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null), Promise.resolve()]); if (fc) await fc.setFiles(P('p1200x900.jpg')); await attendre(p, 3500); R.double_appui.apres = await etatA5(); R.double_appui.fichiers_dossier = (await bucket()).filter((f) => f.startsWith(a5));
  });
  await step('rechargement_pendant_envoi', async () => {
    await p.reload(); await attendre(p, 1500); await ouvrirArt(p, '04/11/2026'); const avant = (await bucket()).filter((f) => f.startsWith(a5)); const ph0 = await X.photoDe(a5);
    await o.ctx.route('**/storage/v1/object/**', async (rt) => { await new Promise((s) => setTimeout(s, 2500)); rt.continue().catch(() => {}); });
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#btn-photo').click()]); await fc.setFiles(P('p3000x4000.jpg')); await attendre(p, 600); await p.reload(); await attendre(p, 6000); await o.ctx.unroute('**/storage/v1/object/**');
    const apres = (await bucket()).filter((f) => f.startsWith(a5)); const t = lignes(await txt(p));
    R.rechargement = { photo_inchangee: (await X.photoDe(a5)) === ph0, fichiers_avant: avant.length, fichiers_apres: apres.length, orphelins: apres.filter((f) => !f.startsWith(ph0)).length, ecran: t.slice(0, 10), bandeau: t.filter((l) => /Saisie en cours|Reprendre|Brouillon/i.test(l)) };
    R.rechargement.fichiers_apres_detail = apres.map((f) => f.slice(37, 45) + f.slice(-6));
  });
  await step('article_vendu', async () => {
    await ouvrirArt(p, '20/03/2026', 0); const sorti = lignes(await txt(p)).filter((l) => /Sorti|Vendu|Donn/.test(l)); const av = await boutons(p); await p.locator('#btn-photo').waitFor({ timeout: 3000 }).catch(() => {}); R.vendu = { ecran: sorti, bouton_photo: av.filter((b) => /photo/i.test(b)) };
    if (R.vendu.bouton_photo.length) { await choisir('p800x600.jpg', 3000); const id = (await X.S(cfg, '/rest/v1/articles_etat?photo=not.is.null&en_stock=eq.false&select=id,photo')).data; R.vendu.apres_ajout_en_base = id.length; R.vendu.imgs = await imgs(p); R.vendu.preuve = await r.preuve(p, 'CT-117-bord-article-vendu'); }
  });
  R.erreurs_session = o.erreurs.slice(0, 10); await o.fermer();
  await step('cache_apres_effacement', async () => {
    R.efface = await X.effacerFichiers(cfg, [A4.photo + '.jpg', A4.photo + '-v.jpg']);
    const o2 = await X.ouvrir('lys'); const q = o2.page; await ouvrirArt(q, '03/11/2026'); const f = { photo_en_base: !!(await X.photoDe(A4.id)), imgs: await imgs(q), boutons: (await boutons(q)).filter((b) => /photo/i.test(b)), erreurs_visibles: lignes(await txt(q)).filter((l) => /erreur|échec|introuvable|non enregistr/i.test(l)) };
    await aller(q, 'Stock'); await attendre(q, 1800); f.stock_imgs = await q.evaluate(() => [...document.querySelectorAll('button img')].map((i) => ({ ok: i.complete && i.naturalWidth > 0 }))); f.stock_boutons = (await boutons(q)).length; f.erreurs_console = o2.erreurs.slice(0, 5).map((e) => e.slice(0, 110)); f.preuve = await r.preuve(q, 'CT-119-L8-bis-session-neuve'); R.session_neuve = f; await o2.fermer();
  });
  r.ecrire('lot8b-bords-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 7000));
})().catch((e) => { console.error(e); process.exit(1); });
