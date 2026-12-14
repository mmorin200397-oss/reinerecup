'use strict';
// Lot 13a : CT-96 (aucune saisie perdue, aucune en double) : 20 achats puis 5 ventes, coupures réseau tirées d'une graine fixe. Départ B0. Boîte noire.
const K = require('./lot13a-lib.js');
const { r, cfg, S, ecran, attendre, aller, garde, nouvel, remplir, achatsBase, artsBase, restaurer, exporter, nbLignesCsv } = K;
garde(560000);
const GRAINE = 20261214;
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const rng = mulberry(GRAINE); const MODES = ['avant', 'apres', 'aucun'];
const R = { graine: GRAINE, tirage: [], ventesTirage: [] };
// Envoie le formulaire selon le mode, puis « Réessayer » jusqu'à la réussite (parfois deux appuis très rapides).
async function envoyer(o, rpcRe, boutonEnvoi, mode, doubleRetry, reussi) {
  const p = o.page; let intercepte = false;
  if (mode === 'apres') await p.route(rpcRe, async (route) => { if (!intercepte) { intercepte = true; try { await route.fetch(); } catch (e) {} await route.abort('connectionreset'); } else await route.continue(); });
  if (mode === 'avant') await o.ctx.setOffline(true);
  await boutonEnvoi.click(); await attendre(p, 1800);
  if (mode === 'avant') await o.ctx.setOffline(false);
  let essais = 0;
  while (!(await reussi()) && essais < 6) {
    essais++; const b = p.getByRole('button', { name: /Réessayer/ });
    if (await b.count()) { if (doubleRetry && essais === 1) await b.first().dblclick(); else await b.first().click(); }
    else { const s = p.locator('form button[type=submit]'); if (await s.count()) await s.first().click(); }
    await attendre(p, 2200);
  }
  await p.unroute(rpcRe).catch(() => {});
  return { essais, intercepte, reussi: await reussi() };
}
(async () => {
  R.depart = (await restaurer('JRF-lot13a-ct96-depart-b0.json', 'S-B0')).slice(0, 40);
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur; R.achats = [];
  for (let i = 0; i < 20; i++) {
    const mode = MODES[Math.floor(rng() * 3)]; const dbl = rng() < 0.4; const e = { i, mode, doubleRetry: dbl }; R.tirage.push(`${i}:${mode}${dbl ? '+double' : ''}`);
    try {
      await nouvel(p); await remplir(p, { date: '2026-12-14', lieu: `Lieu CT96 ${i}`, prix: `${3 + i},00`, lignes: [{ categorie: 'Livres', prix: `${3 + i},00`, detail: `CT96-article-${i}` }] });
      Object.assign(e, await envoyer(o, /rpc\/enregistrer_achat/, p.locator('form button[type=submit]'), mode, dbl, async () => (await p.locator('form').count()) === 0));
    } catch (x) { e.exception = String(x.message).split('\n')[0].slice(0, 200); }
    R.achats.push(e);
  }
  const A = await achatsBase(); const T = await artsBase();
  R.base = { achats: A.length, articles: T.length, lieuxDistincts: new Set(A.map((a) => a.lieu)).size, detailsDistincts: new Set(T.map((a) => a.detail)).size, manquants: Array.from({ length: 20 }, (_, i) => i).filter((i) => !T.some((t) => t.detail === `CT96-article-${i}`)) };
  const ex = async (nom, fichier) => { const e = await exporter(p, nom); r.ecrire(fichier, e.texte); return { lignes: nbLignesCsv(e.texte), octets: e.octets }; };
  R.exportAchats = await ex('Achats', 'CT-96-export-achats.csv');
  R.exportArticles = await ex('Articles', 'CT-96-export-articles.csv');
  // ---- 5 ventes
  R.ventes = [];
  for (let k = 0; k < 5; k++) {
    const mode = k < 3 ? MODES[k] : MODES[Math.floor(rng() * 3)]; const dbl = rng() < 0.4; const e = { k, mode, doubleRetry: dbl }; R.ventesTirage.push(`${k}:${mode}${dbl ? '+double' : ''}`);
    try {
      await aller(p, 'Stock'); await p.locator('.stock-article').first().click(); await attendre(p, 700);
      await p.getByLabel('Prix de vente').fill(`${10 + k},00`);
      Object.assign(e, await envoyer(o, /rpc\/enregistrer_sortie/, p.getByRole('button', { name: 'Enregistrer la vente' }), mode, dbl, async () => (await p.getByLabel('Prix de vente').count()) === 0));
    } catch (x) { e.exception = String(x.message).split('\n')[0].slice(0, 200); }
    R.ventes.push(e);
  }
  const so = await S(cfg, '/rest/v1/sorties?select=*&limit=200'); R.sorties = { status: so.status, n: (so.data || []).length, motifs: [...new Set((so.data || []).map((s) => s.motif))], articlesDistincts: new Set((so.data || []).map((s) => s.article_id)).size, prix: (so.data || []).map((s) => s.prix_centimes).sort() };
  R.exportVentes = await ex('Ventes', 'CT-96-export-ventes.csv');
  R.erreurs = o.erreurs.slice(-15); await r.preuve(p, 'CT-96-fin'); await o.fermer();
  R.fin = await restaurer('JRF-lot13a-ct96-fin-jrf.json');
  K.sortie('CT-96', R); process.exit(0);
})().catch((e) => { console.log('ERREUR', e.message); process.exit(1); });
