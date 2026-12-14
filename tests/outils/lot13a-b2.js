'use strict';
// Lot 13a : CT-91 étape 4 (reprise : l'étape avait échoué par une faute du script du testeur, bouton « Achats » en double sur l'écran Exporter). Départ B0.
const K = require('./lot13a-lib.js');
const { r, cfg, S, ecran, attendre, aller, garde, etape, nouvel, remplir, achatsBase, restaurer, bilanStats, stats } = K;
garde(200000);
const R = {}; const tx = async (p) => (await ecran(p)).map((l) => l.replace(/[  ]/g, ' ').trim());
(async () => {
  R.departB0 = (await restaurer('JRF-lot13a-ct91b-depart-b0.json', 'S-B0')).slice(0, 60);
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const LIEU = 'Café de l’École œuvre ç ñ ß', DET = '😀 "test" ; ça';
  await nouvel(p); await remplir(p, { date: '2026-12-14', lieu: LIEU, prix: '5,00', detail: DET, lignes: [{ categorie: 'Éveil bébé', prix: '5,00', detail: 'hochet CT91' }] });
  await p.locator('form button[type=submit]').click(); await attendre(p, 2500);
  await nouvel(p); const l = p.locator('form [name=lieu]').first(); await l.fill('cafe de l\'ecole OEUVRE'); await attendre(p, 500);
  R.suggestions = await p.evaluate(() => [...document.querySelectorAll('datalist option')].map((e) => e.value));
  R.valeurSaisie = await l.inputValue();
  await remplir(p, { date: '2026-12-14', prix: '2,00', lignes: [{ categorie: 'Livres', prix: '2,00', detail: 'livre CT91b' }] });
  await p.locator('form button[type=submit]').click(); await attendre(p, 2500); R.ecranApres = (await tx(p)).slice(0, 12);
  R.achats = (await achatsBase()).map((x) => x.lieu);
  for (const t of ['lieux', 'lieu']) { const x = await S(cfg, `/rest/v1/${t}?select=*&limit=50`); R['table_' + t] = { status: x.status, data: x.status === 200 ? x.data : String(JSON.stringify(x.data)).slice(0, 100) }; }
  await etape(R, 'statsLieux', async () => { await bilanStats(p); const s = await stats(p); return s["Meilleurs lieux d'achat"]; });
  await r.preuve(p, 'CT-91-etape4'); R.erreurs = o.erreurs.slice(-10); await o.fermer();
  R.fin = await restaurer('JRF-lot13a-ct91b-fin-jrf.json');
  K.sortie('CT-91-etape4', R); process.exit(0);
})().catch((e) => { console.log('ERREUR', e.message); process.exit(1); });
