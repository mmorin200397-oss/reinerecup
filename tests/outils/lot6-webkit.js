// Lot 6 sous WebKit : CT-54 (JR-F), puis règlement avec double appui sur « Oui », suppression depuis l'historique, retour à la dette d'origine.
'use strict';
const L = require('./lot6-lib.js');
const essai = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
(async () => {
  const R = { debut: L.iso() };
  R.verif_depart = L.restaurer('JRF-lot6-webkit.json');
  const o = await L.r.ouvrir({ compte: 'lea', navigateur: 'webkit' }); const p = o.page; R.navigateur = o.navigateur;
  R.ordre_onglets = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^(Stock|Achats|Listes|Comptes|Bilan)$/.test(b.innerText.trim())).map((b) => [b.innerText.trim(), Math.round(b.getBoundingClientRect().x)]));
  await L.allerComptes(p); R.CT54_ecran = await L.ecran(p); R.CT54_preuve = await L.r.preuve(p, 'CT-54-webkit-lea');
  await essai(R, 'confirmation_non', async () => { await p.locator('#btn-regler').click(); await L.attendre(p, 600); const c = await L.ecran(p); await p.locator('#conf-non').click(); await L.attendre(p, 600); return { question: c[0], nb_reglements: (await L.reglements()).length }; });
  await essai(R, 'oui_double_appui', async () => { await p.locator('#btn-regler').click(); await L.attendre(p, 600); await p.locator('#conf-oui').dblclick({ delay: 10 }).catch(() => {}); await L.attendre(p, 1800); return { ecran: await L.ecran(p), reglements: (await L.reglements()).map((x) => [x.date_reglement, x.montant_centimes]), preuve: await L.r.preuve(p, 'CT-58-webkit-double-appui') }; });
  await essai(R, 'suppression', async () => { await p.locator('button', { hasText: /^Supprimer$/ }).first().click(); await L.attendre(p, 600); const c = (await L.ecran(p))[0]; await p.locator('#conf-oui').click(); await L.attendre(p, 1500); return { question: c, ecran: await L.ecran(p), reglements: (await L.reglements()).length, preuve: await L.r.preuve(p, 'CT-59-webkit-suppression') }; });
  R.erreurs = o.erreurs; await o.fermer();
  R.verif_fin = L.restaurer('JRF-fin-lot6.json'); R.fin = L.iso();
  console.log(L.r.ecrire('lot6-webkit-resultats.json', R));
  console.log(JSON.stringify(R, null, 1).slice(0, 5000));
})().catch((e) => { console.error(e); process.exit(1); });
