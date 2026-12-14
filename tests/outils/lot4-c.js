'use strict';
// Lot 4 : bords du bloc US-4 (101 articles, puis JR-F) et rejeu WebKit (CT-28, CT-29 L3, filtre accentué).
const path = require('node:path'); const { execFileSync } = require('node:child_process');
const { L, r, lignes, txt, vue, choisir, texte, resume } = require('./lot4-lib.js');
const n3 = (m) => m;
(async () => {
  const B = { volume: {}, jrf: {}, webkit: {} };
  // --- sur la base à 101 articles (laissée par lot4-b.js)
  let o, p, j, v; const SKIP = !!process.env.SKIP_VOL;
  if (!SKIP) {
  o = await r.ouvrir({ compte: 'lys' }); p = o.page; await p.waitForTimeout(2500);
  const jetons = async () => (await txt(p)).match(/ART-\d{3}/g) || [];
  await choisir(p, 'f-tri', 'Par'); await p.waitForTimeout(500);
  for (let k = 0; k < 3; k++) { const b = p.getByRole('button', { name: /voir plus/i }); if (!(await b.count())) break; await b.first().click(); await p.waitForTimeout(1200); }
  const jetons2 = async () => (await txt(p)).match(/ART-\d{3}/g) || [];
  j = await jetons2(); B.volume.tri_categorie_apres_voir_plus = { n: j.length, uniques: new Set(j).size, ordreCroissant: j.every((x, i) => i === 0 || x > j[i - 1]), premier: j[0], dernier: j[j.length - 1] };
  await choisir(p, 'f-tri', 'Plus'); await p.reload(); await p.waitForTimeout(2500);
  await texte(p, 'ART-101'); v = await resume(p); B.volume.texte_sur_article_non_charge_ART101 = { lignes: v.lignes, secondeLigne: v.listeBrute[0], voirPlus: await p.getByRole('button', { name: /voir plus/i }).count() };
  await texte(p, 'art-0'); v = await resume(p); B.volume.texte_art0 = { lignes: v.lignes, secondeLigne: v.listeBrute[0], voirPlus: await p.getByRole('button', { name: /voir plus/i }).count(), totaux: v.totaux };
  for (let k = 0; k < 3; k++) { const b = p.getByRole('button', { name: /voir plus/i }); if (!(await b.count())) break; await b.first().click(); await p.waitForTimeout(1200); }
  j = await jetons2(); B.volume.texte_art0_apres_voir_plus = { n: j.length, uniques: new Set(j).size, secondeLigne: (await resume(p)).listeBrute[0] };
  B.volume.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('lot4-bords-volume.json', B.volume));
  B.jrf_restauration_ok = L.restaurerJRF(); }
  B.jrf_restauration_ok = B.jrf_restauration_ok || 'deja JR-F';
  o = await r.ouvrir({ compte: 'lys' }); p = o.page; await p.waitForTimeout(2500);
  const dialogues = []; p.on('dialog', async (d) => { dialogues.push(d.message()); await d.dismiss(); });
  const nbScripts = await p.evaluate(() => document.querySelectorAll('script').length);
  // filtres combinés vides
  await choisir(p, 'f-categorie', 'Puzzles'); await choisir(p, 'f-marque', 'Dupuis'); v = await resume(p);
  B.jrf.puzzles_et_dupuis = { lignes: v.lignes, haut: v.listeBrute.slice(0, 4) };
  await p.getByRole('button', { name: /effacer les filtres/i }).click(); await p.waitForTimeout(400); v = await resume(p);
  B.jrf.apres_effacer = { lignes: v.lignes, valeurs: v.valeurs };
  await choisir(p, 'f-categorie', 'Livres'); await choisir(p, 'f-sous', 'BD'); await choisir(p, 'f-marque', 'Dupuis'); await texte(p, 'puzzle'); v = await resume(p);
  B.jrf.livres_bd_dupuis_et_texte_puzzle = { lignes: v.lignes, haut: v.listeBrute.slice(0, 4), totaux: v.totaux };
  await texte(p, ''); await choisir(p, 'f-categorie', null); await choisir(p, 'f-marque', null);
  // textes spéciaux
  B.jrf.textes = {};
  for (const s of ['<script>alert(1)</script>', '"\'`', '<img src=x onerror=alert(2)>', '😀', 'bébé', 'bebe', 'HOCHETS', 'éveil', 'ÉVEIL', 'x'.repeat(5000)]) { await texte(p, s); v = await resume(p); B.jrf.textes[s.slice(0, 30)] = { lignes: v.lignes, haut: v.listeBrute.slice(0, 3), champ: (await p.locator('#f-texte').inputValue()).length }; }
  await texte(p, ''); B.jrf.dialogues = dialogues.slice(); B.jrf.scripts_avant_apres = [nbScripts, await p.evaluate(() => document.querySelectorAll('script').length)]; B.jrf.balises_injectees = await p.evaluate(() => document.querySelectorAll('img[src=x]').length);
  // filtres gardés après ouverture d'une fiche
  await choisir(p, 'f-categorie', 'Livres'); await choisir(p, 'f-sous', 'BD');
  await p.locator('button', { hasText: /Lucky/ }).first().click(); await p.waitForTimeout(800);
  B.jrf.fiche_ouverte = lignes(await txt(p)).slice(0, 12);
  const ret = p.getByRole('button', { name: /retour/i }); B.jrf.bouton_retour = await ret.count();
  if (B.jrf.bouton_retour) { await ret.first().click(); await p.waitForTimeout(800); }
  try { v = await resume(p); B.jrf.apres_retour_fiche = { valeurs: v.valeurs, lignes: v.lignes }; } catch (e) { B.jrf.apres_retour_fiche = { erreur: e.message.slice(0, 80), texte: lignes(await txt(p)).slice(0, 15) }; await r.preuve(p, 'bord-retour-fiche'); }
  // retour arrière du navigateur
  const u0 = p.url(); for (const n of ['Achats', 'Listes', 'Stock']) { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).click(); await p.waitForTimeout(500); }
  const hist = await p.evaluate(() => history.length); let rep = null; try { rep = await p.goBack({ timeout: 5000 }); } catch (e) { rep = 'erreur ' + e.message.slice(0, 80); }
  await p.waitForTimeout(1200);
  B.jrf.retour_arriere = { url_avant: u0, url_apres: p.url(), history_length: hist, reponse: rep && rep.url ? rep.url() : rep, texte_apres: lignes(await txt(p)).slice(0, 12) };
  B.jrf.erreurs = o.erreurs; await o.fermer();
  // double clic Rafraîchir
  o = await r.ouvrir({ compte: 'lea' }); p = o.page; await p.waitForTimeout(2500);
  await p.locator('#btn-rafraichir').dblclick(); await p.waitForTimeout(1500); v = await resume(p); B.jrf.dblclic_rafraichir = { totaux: v.totaux, lignes: v.lignes, erreurs: o.erreurs.slice() }; await o.fermer();
  console.log(r.ecrire('lot4-bords-jrf.json', B.jrf));
  // --- WebKit
  o = await r.ouvrir({ navigateur: 'webkit', compte: 'lys', dateSimulee: '2026-06-30T10:00:00+02:00' }); p = o.page; await p.waitForTimeout(3000);
  v = await resume(p); B.webkit.navigateur = o.navigateur; B.webkit.CT28 = { totaux: v.totaux, liste: v.listeBrute, date: await p.evaluate(() => new Date().toString()) };
  await texte(p, 'EVEIL'); v = await resume(p); B.webkit.filtre_EVEIL = { lignes: v.lignes, haut: v.listeBrute.slice(0, 3) }; await texte(p, '');
  await choisir(p, 'f-categorie', 'Livres'); v = await resume(p); B.webkit.filtre_Livres = { haut: v.listeBrute.slice(0, 2) }; await choisir(p, 'f-categorie', null);
  await choisir(p, 'f-tri', 'Par'); v = await resume(p); B.webkit.tri_categorie = v.listeBrute.filter((l) => !/^Acheté/.test(l)); await r.preuve(p, 'CT-33-webkit-tri');
  B.webkit.erreurs = o.erreurs; await o.fermer();
  o = await r.ouvrir({ navigateur: 'webkit', compte: 'lys', dateSimulee: '2026-10-31T10:00:00+01:00' }); p = o.page; await p.waitForTimeout(3000);
  v = await resume(p); B.webkit.CT29_L3 = { date: await p.evaluate(() => new Date().toString()), articles: v.listeBrute.filter((l) => /^Acheté/.test(l)) }; B.webkit.erreurs2 = o.erreurs; await o.fermer();
  console.log(r.ecrire('lot4-bords-webkit.json', B.webkit));
  console.log(JSON.stringify(B, null, 1).slice(0, 7500));
})().catch((e) => { console.error(e); process.exit(1); });
