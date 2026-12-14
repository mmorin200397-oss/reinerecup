'use strict';
const X = require('./lot8b-lib.js');
const { r, attendre, aller, boutons, lignes, txt, cfg } = X;
const P = (n) => X.path.join(X.PH, n);
(async () => {
  const R = { dialogues: [] };
  const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  R.bucket_avant = await X.listerBucket(cfg); r.ecrire('lot8b-stockage-avant.json', R.bucket_avant);
  const art = (await X.S(cfg, '/rest/v1/articles_etat?detail=eq.' + encodeURIComponent('Lucky Luke n° 3') + '&select=id,achat_id')).data[0]; R.art = art;
  const o = await X.ouvrir('lys'); const p = o.page; let mode = 'refuse';
  p.on('dialog', (d) => { R.dialogues.push(d.type() + ': ' + d.message() + ' [' + mode + ']'); mode === 'refuse' ? d.dismiss() : d.accept(); });
  const envois = []; p.on('request', (q) => { if (/\/storage\/v1\/object\//.test(q.url()) && ['POST', 'PUT'].includes(q.method())) envois.push({ m: q.method(), url: q.url().split('?')[0].replace(/^.*\/object\//, ''), poids: (q.postDataBuffer() || Buffer.alloc(0)).length }); });
  const ouvrirFiche = async () => { await aller(p, 'Achats'); await p.locator('button', { hasText: /20\/03\/2026/ }).first().click(); await attendre(p, 900); await p.locator('button', { hasText: /Lucky Luke/ }).first().click(); await attendre(p, 900); };
  const imgs = (sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, ok: i.complete && i.naturalWidth > 0, rect: [Math.round(i.getBoundingClientRect().left), Math.round(i.getBoundingClientRect().width), Math.round(i.getBoundingClientRect().height)], src: (i.src || '').replace(/\?.*$/, '?…').slice(0, 120) })), sel);
  const etat = async () => { const ph = await X.photoDe(art.id); const b = await X.listerBucket(cfg); const d = {}; for (const f of b) { const n = f.split('|')[0]; d[n] = [Number(f.split('|')[1]), (await X.lireFichier(cfg, n)).dims]; } return { photo: ph, fichiers: d }; };
  const choisir = async (nom, bouton = '#btn-photo') => { envois.length = 0; const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.locator(bouton).click()]); await fc.setFiles(P(nom)); const t0 = Date.now(); for (let i = 0; i < 40; i++) { if ((await X.photoDe(art.id)) && (await imgs('img')).length) break; await p.waitForTimeout(250); } await attendre(p, 600); return Date.now() - t0; };
  await ouvrirFiche();
  R.boutons_avant = await boutons(p);
  R.input = await p.evaluate(() => { const i = document.getElementById('choix-photo'); return { accept: i.accept, capture: i.getAttribute('capture') }; });
  await step('L1', async () => { R.L1 = { delai_ms: await choisir('p4000x3000.jpg'), etat: await etat(), envois: envois.slice(), ecran: lignes(await txt(p)).slice(8), boutons: await boutons(p) }; });
  await step('L3', async () => { R.L3 = { imgs: await imgs('img'), preuve: await r.preuve(p, 'CT-117-L3-fiche') }; });
  const f1 = (R.L1 && R.L1.etat && R.L1.etat.fichiers) || {};
  R.L5 = { fichiers: f1, envois: R.L1 && R.L1.envois, somme_envois: ((R.L1 && R.L1.envois) || []).reduce((s, e) => s + e.poids, 0), somme_fichiers: Object.values(f1).reduce((s, v) => s + v[0], 0), original: X.fs.statSync(P('p4000x3000.jpg')).size };
  await step('L4', async () => { await aller(p, 'Stock'); await attendre(p, 1800); R.L4 = { imgs: await imgs('button img'), nbBoutons: (await boutons(p)).length, preuve: await r.preuve(p, 'CT-117-L4-stock'), lignes: lignes(await txt(p)).slice(7, 30) }; });
  await ouvrirFiche();
  for (const [k, nom] of [['L6a', 'p3000x4000.jpg'], ['L6b', 'p1200x900.jpg'], ['L6c', 'p800x600.jpg']]) await step(k, async () => { const b = (await boutons(p)).filter((x) => /photo/i.test(x)); R[k] = { bouton: b, delai_ms: await choisir(nom, '#btn-photo'), etat: await etat(), envois: envois.slice(), somme_envois: envois.reduce((s, e) => s + e.poids, 0) }; });
  await step('L7', async () => {
    const av = await etat(); R.L7 = { avant: av, boutons: (await boutons(p)).filter((x) => /photo/i.test(x)) };
    const retirer = p.locator('button', { hasText: /Retirer la photo/ }).first();
    mode = 'refuse'; await retirer.click(); await attendre(p, 800);
    R.L7.apres_clic = { dialogues: R.dialogues.slice(), boutons: await boutons(p), ecran: lignes(await txt(p)).slice(8, 20) };
    const non = p.locator('#confirmation button, button', { hasText: /^(Non|Annuler|Garder)/ }).first(); if (!R.dialogues.length && await non.count()) { R.L7.refus_bouton = await non.innerText(); await non.click(); await attendre(p, 700); }
    R.L7.apres_refus = await etat(); R.L7.apres_refus_imgs = (await imgs('img')).length;
    mode = 'accepte'; await retirer.click().catch(() => {}); await attendre(p, 800);
    const oui = p.locator('#confirmation button', { hasText: /^(Oui|Retirer|Supprimer|Confirmer)/ }).first(); if (await oui.count()) { R.L7.oui_bouton = await oui.innerText(); await oui.click(); }
    await attendre(p, 1800); R.L7.apres_confirmation = await etat(); R.L7.imgs_fin = (await imgs('img')).length; R.L7.ecran_fin = lignes(await txt(p)).slice(8, 20); R.L7.preuve = await r.preuve(p, 'CT-117-L7-apres-retrait');
  });
  R.dialogues_total = R.dialogues; R.erreurs = o.erreurs; R.bucket_apres = await X.listerBucket(cfg);
  r.ecrire('CT-117-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 9000)); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
