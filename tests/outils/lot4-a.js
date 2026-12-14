'use strict';
// Lot 4, CT-29 à CT-33 (Chromium). Sortie : CT-29-resultats.json, CT-30-31-resultats.json, CT-32-33-resultats.json.
const { L, r, vue, choisir, texte, resume, txt, lignes } = require('./lot4-lib.js');
const D = (j) => `${j}T10:00:00+02:00`;
(async () => {
  L.restaurerJRF();
  // CT-29
  const R29 = { ct: 'CT-29', dates: {} };
  for (const [nom, d] of [['L1 15/06/2026', '2026-06-15'], ['L2 16/06/2026', '2026-06-16'], ['L3 31/10/2026', '2026-10-31'], ['L4 31/12/2026', '2026-12-31'], ['L5 01/01/2027', '2027-01-01']]) {
    const o = await r.ouvrir({ compte: 'lys', dateSimulee: D(d) }); const p = o.page; await p.waitForTimeout(2500);
    const v = await vue(p); R29.navigateur = o.navigateur;
    R29.dates[nom] = { dateNavigateur: await p.evaluate(() => new Date().toString()), totaux: v.totaux, articles: v.articles, liste: v.liste.filter((l) => /^(Livres|Éveil|Puzzles)/.test(l)), erreurs: o.erreurs };
    await r.preuve(p, 'CT-29-' + d); await o.fermer();
  }
  console.log(r.ecrire('CT-29-resultats.json', R29));
  // CT-30 / CT-31 / CT-32 / CT-33
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: D('2026-06-30') }); const p = o.page; await p.waitForTimeout(2500);
  const R30 = { ct: 'CT-30', navigateur: o.navigateur, depart: await resume(p) };
  const raz = async () => { await choisir(p, 'f-categorie', null); await texte(p, ''); };
  await choisir(p, 'f-categorie', 'Livres'); R30.L1 = await resume(p);
  await choisir(p, 'f-sous', 'BD'); R30.L2 = await resume(p);
  await choisir(p, 'f-marque', 'Dupuis'); R30.L3 = await resume(p);
  await raz(); await choisir(p, 'f-marque', null); await texte(p, 'dupuis'); R30.L4 = await resume(p);
  await texte(p, 'lucky'); R30.L5 = await resume(p);
  await texte(p, 'EVEIL'); R30.L6 = await resume(p);
  await texte(p, 'livres bd'); R30.L7 = await resume(p);
  await texte(p, ''); await choisir(p, 'f-categorie', 'Puzzles'); R30.L8 = await resume(p);
  // changer de catégorie vide la sous-catégorie
  await choisir(p, 'f-categorie', 'Livres'); await choisir(p, 'f-sous', 'BD'); await choisir(p, 'f-categorie', 'Puzzles'); R30.cat_change_vide_sous = (await resume(p)).valeurs;
  await raz(); await choisir(p, 'f-marque', null);
  console.log(r.ecrire('CT-30-resultats.json', R30));
  const R31 = { ct: 'CT-31' };
  for (const [k, s] of [['L1', 'zzz'], ['L2', '%'], ['L3', '*'], ['L4', '('], ['L5', '\\'], ['L6', ' '], ['L7', 'dupuis lego']]) { await texte(p, s); const x = await resume(p); R31[k] = { saisi: JSON.stringify(s), champ_apres: await p.locator('#f-texte').inputValue(), ...x }; }
  await texte(p, ''); 
  R31.erreurs_page = o.erreurs.slice();
  console.log(r.ecrire('CT-31-resultats.json', R31));
  // CT-32
  const R32 = { ct: 'CT-32' };
  await choisir(p, 'f-categorie', 'Livres'); await choisir(p, 'f-sous', 'BD'); await choisir(p, 'f-tri', 'Par'); R32.pose = await resume(p);
  R32.onglets = {};
  for (const n of ['Achats', 'Listes', 'Comptes', 'Bilan']) { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).click(); await p.waitForTimeout(700); R32.onglets[n] = lignes(await txt(p)).slice(0, 6); }
  await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForTimeout(800); R32.retour_stock = await resume(p);
  await p.locator('#btn-rafraichir').click(); await p.waitForTimeout(1800); R32.apres_rafraichir = await resume(p);
  await r.preuve(p, 'CT-32-apres-rafraichir');
  await p.reload(); await p.waitForTimeout(2500); R32.apres_rechargement = await resume(p);
  // CT-33
  const R33 = { ct: 'CT-33' };
  R33.L1 = (await resume(p)); 
  await choisir(p, 'f-categorie', null); await choisir(p, 'f-tri', "Plus"); R33.L1 = await resume(p);
  await choisir(p, 'f-tri', 'Par'); R33.L2 = await resume(p);
  await choisir(p, 'f-tri', 'Plus'); R33.L3 = await resume(p);
  await r.preuve(p, 'CT-33-L3');
  R32.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-32-resultats.json', R32)); console.log(r.ecrire('CT-33-resultats.json', R33));
  const abr = (x) => ({ totaux: x.totaux, valeurs: x.valeurs, art: x.listeBrute && x.listeBrute.filter((l) => /^(Livres|Éveil|Puzzles) ›/.test(l)) });
  console.log(JSON.stringify({ R29: Object.fromEntries(Object.entries(R29.dates).map(([k, v]) => [k, v.articles])), L1: abr(R30.L1), L2: abr(R30.L2), L3: abr(R30.L3), L4: abr(R30.L4), L5: abr(R30.L5), L6: abr(R30.L6), L7: abr(R30.L7), L8: abr(R30.L8), cat: R30.cat_change_vide_sous, sousL1opt: R30.L1.optionsSous, marqueL1: R30.L1.optionsMarque, R31: Object.fromEntries(['L1','L2','L3','L4','L5','L6','L7'].map((k) => [k, { t: R31[k].totaux, n: R31[k].lignes, champ: R31[k].champ_apres, msg: R31[k].articles }])), R32: ['pose', 'retour_stock', 'apres_rafraichir', 'apres_rechargement'].map((k) => [k, abr(R32[k])]), R33: ['L1', 'L2', 'L3'].map((k) => abr(R33[k])) }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
