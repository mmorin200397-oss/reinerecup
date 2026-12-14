// CT-57 (quittes et arrondi) puis CT-58 (règlement refusé si la dette a changé, double appui) puis bord « deux onglets règlent en même temps ».
'use strict';
const L = require('./lot6-lib.js');
const { execFileSync } = require('node:child_process'); const path = require('node:path');
const b0 = () => execFileSync(process.execPath, [path.join(L.r.RACINE, 'outils', 'restauration.js'), path.join(L.r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
const voir = async (p) => { await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); return await L.ecran(p); };
const essai = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
(async () => {
  const T = await L.jetons(); const R = { debut: L.iso() };
  // ---------- CT-57
  b0(); const C57 = R.CT57 = { etats: [] };
  const o = await L.ouvrir('lys'); const p = o.page;
  C57.L1 = { ecran: await voir(p) };
  for (let n = 1; n <= 4; n++) { const a = await L.achat(T, 'lys', 1, { avecArticle: false }); C57.etats.push({ ligne: 'L' + (n + 1), achats_0_01: n, api: a.status, erreur: a.status === 200 ? undefined : a.data, phrase: L.phrase(await voir(p)) }); }
  C57.preuve = await L.r.preuve(p, 'CT-57-fin-L5');
  // ---------- CT-58
  b0(); const C58 = R.CT58 = {};
  await L.achat(T, 'lys', 500, { avecArticle: false });
  const oA = await L.ouvrir('lea'); const A = oA.page; await L.allerComptes(A); C58.avant_A = await L.ecran(A);
  await A.locator('#btn-regler').click(); await L.attendre(A, 500); C58.conf_A = await L.ecran(A);
  C58.achat_B = (await L.achat(T, 'lys', 400, { avecArticle: false })).status;   // B (Lys) saisit 4,00 €
  await A.locator('#conf-oui').click(); await L.attendre(A, 1500);
  C58.apres_oui_A = await L.ecran(A); C58.preuve_refus = await L.r.preuve(A, 'CT-58-refus'); C58.reglements_apres_refus = (await L.reglements()).length;
  C58.relu_A = await voir(A);
  // étape 5 : double appui rapide sur « Oui » (dette valide 4,50 €)
  await A.locator('#btn-regler').click(); await L.attendre(A, 500);
  await A.locator('#conf-oui').dblclick({ delay: 10 }).catch((e) => { C58.dblclick_exc = String(e.message).slice(0, 150); }); await L.attendre(A, 1800);
  C58.apres_double = await L.ecran(A); C58.reglements_apres_double = await L.reglements(); C58.preuve_double = await L.r.preuve(A, 'CT-58-double-appui');
  C58.erreurs_A = oA.erreurs; await oA.fermer();
  // ---------- bord : Lys et Léa règlent en même temps sur la même dette
  b0(); const B = R.BORD_2_ONGLETS = {};
  await L.achat(T, 'lys', 800, { avecArticle: false });
  const oL = await L.ouvrir('lys'), oE = await L.ouvrir('lea');
  for (const q of [oL.page, oE.page]) { await L.allerComptes(q); await q.locator('#btn-regler').click(); await L.attendre(q, 500); }
  B.avant = { lys: await L.ecran(oL.page), lea: await L.ecran(oE.page) };
  await Promise.all([oL.page.locator('#conf-oui').click(), oE.page.locator('#conf-oui').click()]); await L.attendre(oL.page, 1800);
  B.apres = { lys: await L.ecran(oL.page), lea: await L.ecran(oE.page) }; B.reglements = await L.reglements(); B.nb = B.reglements.length;
  B.relu_lys = await voir(oL.page); B.erreurs = { lys: oL.erreurs, lea: oE.erreurs };
  await oL.fermer(); await oE.fermer();
  C57.erreurs = o.erreurs; await o.fermer(); R.fin = L.iso();
  console.log(L.r.ecrire('CT-57-58-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
