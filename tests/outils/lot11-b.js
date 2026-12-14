'use strict';
// Lot 11, reprise des lectures : CT-70, CT-71 (L1-L3), CT-75 L3, CT-76 (L1-L10, L12) avec saisie au clavier + Entrée, L1 de CT-77 et CT-79 (Tout).
const K = require('./lot11-lib.js'); const { r, attendre, aller, ecran, bilanMois, bilanStats, choisir, stats, courbe, moisPage, nettoyer } = K;
const R = {};
async function toucherVrai(p, m) { await p.locator('#courbe circle.point[data-mois="' + m + '"]').click({ force: true }); await attendre(p, 400); return (await courbe(p)).etiquette; }
async function saisirN(p, v, mode) {
  await p.click('#stat-jours'); await p.keyboard.press('Control+A'); if (v === '') await p.keyboard.press('Backspace'); else await p.keyboard.type(v, { delay: 30 });
  await attendre(p, 500); const avant = ((await stats(p))['Stock qui dort'] || []).slice(0, 1);
  if (mode === 'enter') await p.keyboard.press('Enter'); else if (mode === 'tab') await p.keyboard.press('Tab');
  await attendre(p, 700); const s = (await stats(p))['Stock qui dort'] || [];
  const autres = (await ecran(p)).map(nettoyer).filter((l) => /entre|invalide|nombre|1 et|3 ?650|jours? (doit|valide)/i.test(l) && !/^Stock qui dort/.test(l) && !/jours$/.test(l));
  return { saisi: v, mode, avantValidation: avant, champ: await p.inputValue('#stat-jours'), resume: s.slice(0, 1), nbLignes: s.length, autres };
}
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; R.navigateur = o.navigateur;
  await bilanMois(p); await choisir(p, '#bilan-annee', '2026');
  R.ct70 = { L1: await courbe(p) }; await r.preuve(p, 'CT-70-L1');
  R.ct70.L2 = await toucherVrai(p, 3); R.ct70.L3 = await toucherVrai(p, 5); R.ct70.tous = {}; for (let m = 1; m <= 6; m++) R.ct70.tous[m] = await toucherVrai(p, m);
  R.ct70.pointsEtDernier = (await courbe(p)).points;
  const m26 = await moisPage(p); R.ct71 = { benefices2026: Object.fromEntries(Object.entries(m26).map(([k, v]) => [k, v.find((l) => /^Bénéfice/.test(l))])), total2026: m26['Total 2026'] };
  const barres = await p.evaluate(() => [...document.querySelectorAll('li.barre')].map((li) => [li.querySelector('.nom').textContent.trim(), li.querySelector('.valeur').textContent.trim()])); R.ct71.barresAnnee = barres;
  await choisir(p, '#bilan-annee', '2025'); R.ct70.L4 = await courbe(p); R.ct70.L4_nov = await toucherVrai(p, 11); R.ct70.L4_jan = await toucherVrai(p, 1); R.ct70.L4_dec = await toucherVrai(p, 12); await r.preuve(p, 'CT-70-L4');
  R.ct71.total2025 = (await moisPage(p))['Total 2025'];
  await choisir(p, '#bilan-annee', '2026');
  await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const s1 = await stats(p); R.tout = { lieux: s1["Meilleurs lieux d'achat"], saison: s1['Saisonnalité'] ? s1['Saisonnalité'].length : null, saisonTexte: (s1['Saisonnalité'] || []).join(' | '), prix: s1['Prix de vente moyen'] };
  // CT-75 L3 et CT-76
  R.ct75 = {}; await choisir(p, '#stat-categorie', 'Livres'); R.ct75.L3_N90 = (await stats(p))['Stock qui dort'].slice(0, 1);
  R.ct75.L3 = await saisirN(p, '14', 'enter'); R.ct75.L3_liste = (await stats(p))['Stock qui dort'];
  await choisir(p, '#stat-categorie', 'Toutes'); R.ct76 = { apresChangementCat: (await stats(p))['Stock qui dort'].slice(0, 1), champ: await p.inputValue('#stat-jours') };
  R.ct76.methodes = { sans: await saisirN(p, '101', 'rien'), tab: await saisirN(p, '101', 'tab'), enter: await saisirN(p, '101', 'enter') };
  for (const [k, v] of [['L1', '101'], ['L2', '102'], ['L3', '14'], ['L4', '15'], ['L5', '1'], ['L6', '3650'], ['L7', '0'], ['L8', '3651'], ['L9', ''], ['L10', 'abc']]) {
    R.ct76[k] = await saisirN(p, v, 'enter');
    if (k === 'L7' || k === 'L10') await r.preuve(p, 'CT-76-' + k);
  }
  await saisirN(p, '14', 'enter'); await aller(p, 'Stock'); await attendre(p, 700); await bilanStats(p);
  R.ct76.L12 = { champ: await p.inputValue('#stat-jours'), resume: ((await stats(p))['Stock qui dort'] || []).slice(0, 1) };
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-70-76-reprise-resultats.json', R)); console.log(JSON.stringify(R, null, 0));
})().catch((e) => { console.error(e); process.exit(1); });
