'use strict';
// Lot 4 : sortie de la fiche d'un article avec filtres posés ; contenu réel des onglets (CT-32 étape 2).
const { L, r, lignes, txt, vue, choisir, texte, resume } = require('./lot4-lib.js');
(async () => {
  const D = {};
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00+02:00' }); const p = o.page; await p.waitForTimeout(2500);
  await choisir(p, 'f-categorie', 'Livres'); await choisir(p, 'f-sous', 'BD'); await choisir(p, 'f-tri', 'Par');
  await p.locator('button', { hasText: /Lucky/ }).first().click(); await p.waitForTimeout(800);
  D.fiche_boutons = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()));
  D.fiche_texte = lignes(await txt(p)).slice(9);
  await r.preuve(p, 'CT-32-bord-fiche');
  const annul = p.getByRole('button', { name: /annuler|fermer|retour/i }); D.nb_annuler = await annul.count();
  if (D.nb_annuler) await annul.first().click(); else await p.getByRole('button', { name: /^Stock$/ }).click();
  await p.waitForTimeout(800);
  try { const v = await resume(p); D.apres_sortie_fiche = { valeurs: v.valeurs, lignes: v.lignes, haut: v.listeBrute.slice(0, 3) }; } catch (e) { D.apres_sortie_fiche = { erreur: 'écran stock absent', texte: lignes(await txt(p)).slice(9, 20) }; }
  D.onglets = {};
  for (const n of ['Achats', 'Listes', 'Comptes', 'Bilan']) { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).click(); await p.waitForTimeout(900); D.onglets[n] = lignes(await txt(p)).slice(9, 15); }
  await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForTimeout(800);
  try { const v = await resume(p); D.retour_stock = { valeurs: v.valeurs, lignes: v.lignes }; } catch (e) { D.retour_stock = { erreur: e.message.slice(0, 60), texte: lignes(await txt(p)).slice(9, 20) }; }
  D.erreurs = o.erreurs; await o.fermer();
  D.jrf_ok_fin = L.restaurerJRF();
  console.log(r.ecrire('lot4-bords-fiche-onglets.json', D)); console.log(JSON.stringify(D, null, 1).slice(0, 3500));
})().catch((e) => { console.error(e); process.exit(1); });
