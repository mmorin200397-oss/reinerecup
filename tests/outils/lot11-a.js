'use strict';
// Lot 11, lectures seules sur JR-F (D_sim 30/06/2026) : CT-69 (sauf L7), 70 (L1-L4), 71 (L1-L3), 72, 73 (L1-L2), 74 + CC-3 (L1-L3), 75, 76 (L1-L10, L12), 77 (L1-L3), 78, 79 (L1-L3), 80.
const K = require('./lot11-lib.js'); const { r, attendre, aller, bilanMois, bilanStats, choisir, stats, barres, courbe, toucher, moisPage } = K;
const R = {};
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; R.navigateur = o.navigateur;
  // CT-69
  await bilanMois(p); R.ct69 = {}; R.ct69.L1 = await barres(p);
  await r.preuve(p, 'CT-69-L1');
  const sel = await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.id)); R.ct69.selects = sel;
  const per = sel.find((i) => /periode/.test(i)); R.ct69.selecteurPeriode = per;
  for (const [k, lab] of [['L2', 'Tout'], ['L3', 'Mars 2026'], ['L4', 'Avril 2026'], ['L5', 'Janvier 2026'], ['L6', 'Février 2026']]) { await choisir(p, '#' + per, lab); R.ct69[k] = await barres(p); }
  await choisir(p, '#' + per, 'Année 2026');
  await choisir(p, '#bilan-annee', '2025'); R.ct69.L8_options = await p.evaluate((i) => [...document.getElementById(i).options].map((o) => o.text), per); R.ct69.L8_val = await p.inputValue('#' + per); R.ct69.L8 = await barres(p); await r.preuve(p, 'CT-69-L8');
  // CT-70
  await bilanMois(p); R.ct70 = { L1: await courbe(p) }; await r.preuve(p, 'CT-70-L1');
  R.ct70.L2 = await toucher(p, 3); R.ct70.L3 = await toucher(p, 5); R.ct70.tous = {}; for (let m = 1; m <= 6; m++) R.ct70.tous[m] = (await toucher(p, m)).etiquette;
  await choisir(p, '#bilan-annee', '2025'); R.ct70.L4 = await courbe(p); R.ct70.L4_nov = await toucher(p, 11); R.ct70.L4_jan = await toucher(p, 1); R.ct70.L4_dec = await toucher(p, 12); await r.preuve(p, 'CT-70-L4');
  // CT-71 L1-L3
  await bilanMois(p); const m26 = await moisPage(p); R.ct71 = { mois2026: m26 };
  await choisir(p, '#bilan-annee', '2025'); R.ct71.total2025 = (await moisPage(p))['Total 2025'];
  // CT-72
  const o2 = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const q = o2.page; R.ct72 = {};
  await aller(q, 'Bilan'); await attendre(q, 800);
  R.ct72.boutons = await q.evaluate(() => [...document.querySelectorAll('button,a,[role=tab]')].filter((b) => b.offsetParent).map((b) => b.innerText.trim().replace(/\n/g, ' / ')).filter(Boolean));
  await q.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(q, 1000);
  R.ct72.stat = await q.evaluate(() => ({ periode: [...document.getElementById('stat-periode').options].map((x) => x.text), pval: document.getElementById('stat-periode').selectedOptions[0].text, cat: [...document.getElementById('stat-categorie').options].map((x) => x.text), cval: document.getElementById('stat-categorie').selectedOptions[0].text, annee: [...document.getElementById('bilan-annee').options].map((x) => x.text) }));
  await choisir(q, '#bilan-annee', '2025'); R.ct72.periodes2025 = await q.evaluate(() => [...document.getElementById('stat-periode').options].map((x) => x.text)); await choisir(q, '#bilan-annee', '2026');
  await choisir(q, '#stat-periode', 'Mars 2026'); await choisir(q, '#stat-categorie', 'Livres');
  await aller(q, 'Comptes'); await attendre(q, 800); await aller(q, 'Bilan'); await attendre(q, 900);
  R.ct72.retour = await q.evaluate(() => ({ vues: [...document.querySelectorAll('[data-vue-bilan]')].map((b) => b.dataset.vueBilan + '=' + b.getAttribute('aria-pressed')), pval: document.getElementById('stat-periode') ? document.getElementById('stat-periode').selectedOptions[0].text : null, cval: document.getElementById('stat-categorie') ? document.getElementById('stat-categorie').selectedOptions[0].text : null }));
  R.ct72.onglets = await q.evaluate(() => [...document.querySelectorAll('nav button, nav a')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()).filter(Boolean));
  await q.reload(); await attendre(q, 1500); await aller(q, 'Bilan'); await attendre(q, 800);
  R.ct72.apresRechargement = await q.evaluate(() => ({ vues: [...document.querySelectorAll('[data-vue-bilan]')].map((b) => b.dataset.vueBilan + '=' + b.getAttribute('aria-pressed')) }));
  await q.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(q, 1000);
  R.ct72.apresRechargement.stat = await q.evaluate(() => [document.getElementById('stat-periode').selectedOptions[0].text, document.getElementById('stat-categorie').selectedOptions[0].text]);
  R.erreurs72 = o2.erreurs; await o2.fermer();
  // Lectures Statistiques
  await bilanStats(p); R.stat = { anneeAvant: await p.inputValue('#bilan-annee') }; await choisir(p, '#bilan-annee', '2026'); R.stat.L1 = await stats(p); await r.preuve(p, 'CT-73-L1-statistiques');
  await choisir(p, '#stat-periode', 'Année 2026'); R.stat.annee2026 = await stats(p);
  await choisir(p, '#stat-periode', 'Mars 2026'); R.stat.mars = await stats(p); await r.preuve(p, 'CT-74-L2-mars');
  await choisir(p, '#stat-periode', 'Avril 2026'); R.stat.avril = await stats(p);
  await choisir(p, '#stat-periode', 'Mai 2026'); R.stat.mai = await stats(p);
  await choisir(p, '#stat-periode', 'Tout');
  await choisir(p, '#stat-categorie', 'Livres'); R.stat.livres = await stats(p);
  await choisir(p, '#stat-categorie', 'Puzzles'); R.stat.puzzles = await stats(p);
  await choisir(p, '#stat-categorie', 'Éveil bébé'); R.stat.eveil = await stats(p);
  await choisir(p, '#stat-categorie', 'Jeux de construction'); R.stat.jeux = await stats(p);
  await choisir(p, '#stat-categorie', 'Livres'); await choisir(p, '#stat-periode', 'Mars 2026'); R.stat.livresMars = await stats(p);
  await choisir(p, '#stat-categorie', 'Puzzles'); await choisir(p, '#stat-periode', 'Année 2026'); R.stat.puzzlesAnnee = await stats(p);
  await choisir(p, '#stat-periode', 'Mars 2026'); await choisir(p, '#stat-categorie', 'Toutes'); R.stat.mars_dort = (await stats(p))['Stock qui dort'];
  await choisir(p, '#stat-periode', 'Tout'); await choisir(p, '#stat-categorie', 'Livres'); await p.fill('#stat-jours', '14'); await attendre(p, 700); R.stat.livres14 = (await stats(p))['Stock qui dort'];
  await choisir(p, '#stat-categorie', 'Éveil bébé'); await p.fill('#stat-jours', '90'); await attendre(p, 700); R.stat.eveil90 = (await stats(p))['Stock qui dort'];
  await choisir(p, '#stat-categorie', 'Toutes');
  R.ct76 = {};
  for (const [k, v] of [['L1', '101'], ['L2', '102'], ['L3', '14'], ['L4', '15'], ['L5', '1'], ['L6', '3650'], ['L7', '0'], ['L8', '3651'], ['L9', ''], ['L10', 'abc']]) {
    await p.fill('#stat-jours', v); await attendre(p, 700); const s = (await stats(p))['Stock qui dort'] || [];
    const msgs = await p.evaluate(() => [...document.querySelectorAll('.erreur,[role=alert],.aide,.message')].map((e) => e.innerText.trim()).filter(Boolean));
    R.ct76[k] = { saisi: v, champ: await p.inputValue('#stat-jours'), resume: s.filter((l) => /articles? ·/.test(l)), msgs };
    if (k === 'L7') await r.preuve(p, 'CT-76-L7-N0');
  }
  await p.fill('#stat-jours', '14'); await attendre(p, 600); await aller(p, 'Stock'); await attendre(p, 700); await bilanStats(p);
  R.ct76.L12 = { champ: await p.inputValue('#stat-jours') };
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-69-80-lecture-resultats.json', R)); console.log(JSON.stringify(R).length);
})().catch((e) => { console.error(e); process.exit(1); });
