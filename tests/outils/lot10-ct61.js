'use strict';
// CT-68 (Bilan sans saisie), CT-61 (réponse perdue), CT-63 (base en sommeil) depuis B0, puis bords de saisie. Fin : retour à JR-F vérifié.
const K = require('./lot10-lib.js'); const L9 = require('./lot9-lib.js');
const { r, ecran, boutons, aller, champs, compter, lignesMsg, S, cfg } = K; const attendre = K.attendre;
const R = {}; const pas = async (nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
const b0 = () => L9.restaurerB0().split('\n')[0];
const mois = (e) => e.filter((l) => /^(Dépensé|Encaissé|Bénéfice) |^Total \d{4}$/.test(l));
(async () => {
  R.b0_1 = b0();
  // CT-68
  await pas('CT68', async () => { const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; await aller(p, 'Bilan'); await attendre(p, 1200); const e = await ecran(p);
    const x = { debut: e.slice(0, 8), tout0: mois(e).filter((l) => !/Total/.test(l) && !/sur l'année/.test(l)).every((l) => /0,00 €/.test(l)), nbMois: e.filter((l) => /^(Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre)$/.test(l)).length, total: e.slice(e.indexOf('Total 2026')), messages: e.filter((l) => /erreur|impossible|échec/i.test(l)), erreurs: o.erreurs };
    await r.preuve(p, 'CT-68-bilan-B0'); await o.fermer(); return x; });
  // CT-61
  await pas('CT61', async () => {
    const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const t = {}; const cpt = { achat: 0, sortie: 0 }; let perdre = false;
    await p.route(/rpc\/enregistrer_achat/, async (route) => { cpt.achat++; if (perdre) { perdre = false; try { await route.fetch(); } catch (e) { /* réponse non lue */ } await route.abort('failed'); } else await route.continue(); });
    await p.route(/rpc\/enregistrer_sortie/, async (route) => { cpt.sortie++; if (perdre) { perdre = false; try { await route.fetch(); } catch (e) { /* réponse non lue */ } await route.abort('failed'); } else await route.continue(); });
    t.avant = await compter(); await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); await p.locator('form [name=prix]').first().fill('10'); for (let i = 0; i < 2; i++) await p.locator('#btn-ligne').click(); await attendre(p, 300);
    await p.locator('form [name=categorie]').nth(0).fill('Livres'); await p.locator('form [name=categorie]').nth(1).fill('Puzzles'); const c0 = JSON.stringify(await champs(p));
    perdre = true; await p.locator('form button[type=submit]').first().click(); await attendre(p, 3500); t.achatMsg = await lignesMsg(p); t.achatBouton = await boutons(p); t.achatServeurAReçu = await compter(); t.achatChampsIntacts = JSON.stringify(await champs(p)) === c0;
    await p.locator('button', { hasText: /Réessayer/ }).first().click(); await attendre(p, 3500); t.achatApres = await compter(); t.achatEcran = (await ecran(p)).slice(0, 6);
    // vente (réponse perdue)
    await aller(p, 'Stock'); await p.locator('button', { hasText: 'Livres' }).first().click(); await attendre(p, 900); await p.locator('input[name=prix]').fill('4'); const c1 = JSON.stringify(await champs(p));
    perdre = true; await p.locator('form button[type=submit]').first().click(); await attendre(p, 3500); t.venteMsg = await lignesMsg(p); t.venteServeurAReçu = await compter(); t.venteChampsIntacts = JSON.stringify(await champs(p)) === c1;
    await p.locator('button', { hasText: /Réessayer/ }).first().click(); await attendre(p, 3500); t.venteApres = await compter(); t.venteEcran = (await ecran(p)).slice(0, 6); t.appels = cpt; t.erreurs = o.erreurs;
    await r.preuve(p, 'CT-61-fin'); await o.fermer(); return t; });
  // CT-63
  R.b0_2 = b0();
  await pas('CT63', async () => {
    const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const t = {}; const sommeil = async (route) => route.fulfill({ status: 540, contentType: 'application/json', body: '{}' });
    await p.route(/supabase\.co/, sommeil); await p.reload(); await attendre(p, 3000); t.L1 = { ecran: (await ecran(p)).slice(0, 12) }; await r.preuve(p, 'CT-63-L1');
    await p.unroute(/supabase\.co/); await p.reload(); await attendre(p, 2500); t.reouverture = (await ecran(p)).slice(0, 4);
    await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); await p.locator('form [name=prix]').first().fill('10'); await p.locator('#btn-ligne').click(); await attendre(p, 300); await p.locator('form [name=categorie]').first().fill('Livres'); const c0 = JSON.stringify(await champs(p));
    await p.route(/rpc\/enregistrer_achat/, sommeil); await p.locator('form button[type=submit]').first().click(); await attendre(p, 3000); t.L2 = { msg: await lignesMsg(p), intacts: JSON.stringify(await champs(p)) === c0, achats: (await compter()).achats }; await r.preuve(p, 'CT-63-L2');
    await p.unroute(/rpc\/enregistrer_achat/); await p.locator('button', { hasText: /Réessayer/ }).first().click(); await attendre(p, 3500); t.L3 = { compte: await compter(), ecran: (await ecran(p)).slice(0, 4) }; t.erreurs = o.erreurs; await o.fermer(); return t; });
  // Bords : double appui, deux onglets (deux navigateurs, même compte), même vente
  R.b0_3 = b0();
  await pas('BORDS', async () => {
    const t = {}; const o1 = await r.ouvrir({ compte: 'lys' }); const p = o1.page;
    await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); await p.locator('form [name=prix]').first().fill('10'); for (let i = 0; i < 2; i++) await p.locator('#btn-ligne').click(); await attendre(p, 300);
    await p.locator('form [name=categorie]').nth(0).fill('Livres'); await p.locator('form [name=categorie]').nth(1).fill('Puzzles'); await p.locator('form button[type=submit]').first().dblclick(); await attendre(p, 3500); t.doubleAppuiAchat = await compter();
    const o2 = await r.ouvrir({ compte: 'lys' }); const q = o2.page; const ouvrirVente = async (pg) => { await aller(pg, 'Stock'); await pg.locator('button', { hasText: 'Livres' }).first().click(); await attendre(pg, 900); await pg.locator('input[name=prix]').fill('4'); };
    await ouvrirVente(p); await ouvrirVente(q); const avant = await compter();
    await Promise.all([p.locator('form button[type=submit]').first().click(), q.locator('form button[type=submit]').first().click()]); await attendre(p, 4000); t.memeVente = { avant, apres: await compter(), ecranP: (await ecran(p)).slice(0, 5), ecranQ: (await ecran(q)).slice(0, 5) };
    t.erreurs = { o1: o1.erreurs, o2: o2.erreurs }; await o1.fermer(); await o2.fermer(); return t; });
  R.fin = L9.restaurerJRF('JRF-fin-lot10.json'); console.log(r.ecrire('CT-61-63-68-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
