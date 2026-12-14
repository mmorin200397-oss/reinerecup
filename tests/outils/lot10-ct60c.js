'use strict';
// CT-60 L6 (règlement : « Oui » sert de relance) et deux onglets sur la même vente (message du perdant). Départ JR-F, fin JR-F.
const K = require('./lot10-lib.js'); const { r, ecran, boutons, aller, champs, compter, lignesMsg, restaurer } = K; const attendre = K.attendre;
const R = {};
(async () => {
  R.depart = restaurer('JRF-lot10-ct60c-depart.json');
  let o = await r.ouvrir({ compte: 'lys' }); let p = o.page; const t = {};
  await aller(p, 'Comptes'); await attendre(p, 800); t.phrase = (await ecran(p)).filter((l) => /doit/.test(l)); await p.locator('#btn-regler').click(); await attendre(p, 800); t.question = (await ecran(p)).slice(0, 4); t.avant = await compter();
  await o.ctx.setOffline(true); await p.locator('#conf-oui').click(); await attendre(p, 3000); t.msg1 = await lignesMsg(p); t.boutons1 = await boutons(p);
  for (let i = 0; i < 2; i++) { await p.locator('#conf-oui').click().catch(() => {}); await attendre(p, 2500); } t.msg3 = await lignesMsg(p); t.pendant = await compter().catch(() => 'illisible');
  await o.ctx.setOffline(false); await attendre(p, 500); await p.locator('#conf-oui').dblclick().catch((e) => { t.err = String(e.message).slice(0, 80); }); await attendre(p, 4000);
  t.apres = await compter(); t.ecranFin = (await ecran(p)).slice(0, 8); t.reglements = (await K.S(K.cfg, '/rest/v1/reglements?select=montant_centimes&limit=20')).data; await r.preuve(p, 'CT-60-L6-reglement'); R.L6 = t; R.erreursL6 = o.erreurs.filter((e) => !/ERR_INTERNET/.test(e)); await o.fermer();
  // deux onglets, même vente (JR-F : Le petit ours brun)
  const u = {}; const o1 = await r.ouvrir({ compte: 'lys' }); const o2 = await r.ouvrir({ compte: 'lys' });
  const ouv = async (pg) => { await aller(pg, 'Stock'); await pg.locator('button', { hasText: 'Le petit ours brun' }).first().click(); await attendre(pg, 900); await pg.locator('input[name=prix]').fill('4,00'); };
  await ouv(o1.page); await ouv(o2.page); u.avant = await compter(); await Promise.all([o1.page.locator('form button[type=submit]').first().click(), o2.page.locator('form button[type=submit]').first().click()]); await attendre(o1.page, 4500);
  u.apres = await compter(); u.ecran1 = (await ecran(o1.page)).slice(0, 10); u.ecran2 = (await ecran(o2.page)).slice(0, 10); u.boutons1 = await boutons(o1.page); u.boutons2 = await boutons(o2.page);
  await r.preuve(o1.page, 'CT-60-deux-onglets-1'); await r.preuve(o2.page, 'CT-60-deux-onglets-2'); u.err = [o1.erreurs, o2.erreurs]; R.deuxOnglets = u; await o1.fermer(); await o2.fermer();
  R.fin = restaurer('JRF-fin-lot10.json'); console.log(r.ecrire('CT-60c-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 5000));
})().catch((e) => { console.error(e); process.exit(1); });
