'use strict';
// Lot 11, cas qui écrivent (chacun repart de JR-F restauré) : CT-71 L4, CT-73 L3, CT-74 L4 + CC-3 L4, CT-79 L4, CT-76 L11, CT-69 L7. Fin : JR-F restauré et vérifié.
const K = require('./lot11-lib.js'); const { r, attendre, aller, ecran, bilanMois, bilanStats, choisir, stats, courbe, moisPage, nettoyer, restaurer, jetons, RPC, crypto, S, cfg } = K;
const R = {}; const D = '2026-06-30T10:00:00';
const p5b = async () => (await S(cfg, '/rest/v1/articles_etat?date_achat=eq.2026-06-15&marque_nom=eq.Dupuis&select=id,en_stock')).data[0].id;
const barres = (p) => p.evaluate(() => [...document.querySelectorAll('li.barre')].map((li) => [li.querySelector('.nom').textContent.trim(), li.querySelector('.valeur').textContent.trim()]));
async function ouvrirD() { const o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); return o; }
(async () => {
  const T = await jetons();
  // CT-71 L4
  R.depart71 = restaurer('JRF-lot11-ct71.json'); let x = await K.vente(T, await p5b(), 'lys', 1200, 0, 'vendu', '2026-06-20'); R.ct71_vente = x.status;
  let o = await ouvrirD(); let p = o.page; await bilanMois(p); await choisir(p, '#bilan-annee', '2026');
  const m = await moisPage(p); R.ct71 = { juin: m['Juin'], total2026: m['Total 2026'], barres: await barres(p), courbe: await courbe(p) }; await r.preuve(p, 'CT-71-L4'); R.ct71.erreurs = o.erreurs; await o.fermer();
  // CT-73 L3
  R.depart73 = restaurer('JRF-lot11-ct73.json'); x = await K.vente(T, await p5b(), 'lys', 1201, 0, 'vendu', '2026-06-20'); R.ct73_vente = x.status;
  o = await ouvrirD(); p = o.page; await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const s = await stats(p);
  R.ct73 = { cat: s['Catégories rentables'], sous: s['Sous-catégories rentables'], marques: s['Marques rentables'] }; await r.preuve(p, 'CT-73-L3'); R.ct73.erreurs = o.erreurs; await o.fermer();
  // CT-74 L4 et CC-3 L4
  R.depart74 = restaurer('JRF-lot11-ct74.json'); x = await K.vente(T, await p5b(), 'lys', 1201, 0, 'vendu', '2026-06-23'); R.ct74_vente = x.status;
  o = await ouvrirD(); p = o.page; await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); R.ct74 = { delai: (await stats(p))['Délai de vente'] }; await r.preuve(p, 'CT-74-L4'); R.ct74.erreurs = o.erreurs; await o.fermer();
  // CT-79 L4
  R.depart79 = restaurer('JRF-lot11-ct79.json'); const id8 = crypto.randomUUID(); const art = { categorie: 'Livres', sous_categorie: null, marque: null, quantite: 1, detail: null };
  const a8 = await RPC('enregistrer_achat', { p: { id: id8, date_achat: '2025-12-20', lieu: null, prix_centimes: 1200, paye_par: T.lys.id, detail: null, articles: [art, art] } }, T.lys.jeton); R.ct79_A8 = a8.status;
  const as = await K.articleDe(id8); R.ct79_W1 = (await K.vente(T, as[0].id, 'lys', 1000, 0, 'vendu', '2025-12-31')).status; R.ct79_W2 = (await K.vente(T, as[1].id, 'lea', 800, 0, 'vendu', '2026-01-01')).status;
  o = await ouvrirD(); p = o.page; await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const sa = (await stats(p))['Saisonnalité'] || []; R.ct79 = { texte: sa.join(' | '), lignes: sa.length }; await r.preuve(p, 'CT-79-L4'); R.ct79.erreurs = o.erreurs; await o.fermer();
  // CT-76 L11 : 62 articles achetés le 01/03/2026 (121 jours), 62,00 € le lot
  R.depart76 = restaurer('JRF-lot11-ct76.json'); const id62 = crypto.randomUUID();
  const a62 = await RPC('enregistrer_achat', { p: { id: id62, date_achat: '2026-03-01', lieu: 'Lot test 62', prix_centimes: 6200, paye_par: T.lys.id, detail: null, articles: Array.from({ length: 62 }, () => art) } }, T.lys.jeton); R.ct76_achat62 = a62.status;
  o = await ouvrirD(); p = o.page; await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const sd = (await stats(p))['Stock qui dort'] || []; R.ct76 = { champ: await p.inputValue('#stat-jours'), resume: sd.slice(0, 1), nbLignes: sd.length, fin: sd.slice(-3), plusAnciens: sd.slice(1, 4) }; await r.preuve(p, 'CT-76-L11'); R.ct76.erreurs = o.erreurs; await o.fermer();
  // CT-69 L7 : Supprimer la catégorie Puzzles dans Listes, puis barres de l'année
  R.depart69 = restaurer('JRF-lot11-ct69.json'); o = await ouvrirD(); p = o.page; R.ct69 = {};
  p.on('dialog', (d) => d.accept()); await aller(p, 'Listes'); await attendre(p, 900);
  await p.locator('li', { hasText: /^Puzzles/ }).first().getByRole('button', { name: 'Supprimer' }).click(); await attendre(p, 800);
  const conf = p.getByRole('button', { name: /confirm|oui|supprimer définitivement|retirer/i }); if (await conf.count()) { R.ct69.confirmation = await conf.first().innerText(); await conf.first().click(); await attendre(p, 1000); }
  R.ct69.listeApres = (await ecran(p)).map(nettoyer).slice(0, 25).join(' | '); await r.preuve(p, 'CT-69-L7-listes');
  await bilanMois(p); await choisir(p, '#bilan-annee', '2026'); await choisir(p, '#bilan-periode', 'Année 2026'); R.ct69.barres = await barres(p); await r.preuve(p, 'CT-69-L7-barres');
  await bilanStats(p); R.ct69.categories = await p.evaluate(() => [...document.getElementById('stat-categorie').options].map((x) => x.text)); R.ct69.catStats = ((await stats(p))['Catégories rentables'] || []).join(' | '); R.ct69.erreurs = o.erreurs; await o.fermer();
  R.fin = restaurer('JRF-fin-lot11.json'); R.erreursGlobales = [];
  console.log(r.ecrire('CT-lot11-ecritures-resultats.json', R)); console.log(JSON.stringify(R));
})().catch((e) => { console.error(e); process.exit(1); });
