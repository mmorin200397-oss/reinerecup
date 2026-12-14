'use strict';
// Lot 11 : CT-69 L7 (reprise), bords (ventes à 0,00 €, frais > prix, noms piégés, double appui, B0 sans vente), WebKit. Fin : JR-F restauré et vérifié.
const K = require('./lot11-lib.js'); const { r, attendre, aller, ecran, bilanMois, bilanStats, choisir, stats, courbe, moisPage, nettoyer, restaurer, jetons, RPC, crypto, S, cfg } = K;
const R = {}; const D = '2026-06-30T10:00:00';
const art = (cat) => ({ categorie: cat, sous_categorie: null, marque: null, quantite: 1, detail: null });
const barres = (p) => p.evaluate(() => [...document.querySelectorAll('li.barre')].map((li) => [li.querySelector('.nom').textContent.trim(), li.querySelector('.valeur').textContent.trim()]));
const idArt = async (date, marque) => (await S(cfg, '/rest/v1/articles_etat?date_achat=eq.' + date + '&marque_nom=eq.' + marque + '&select=id')).data[0].id;
(async () => {
  const T = await jetons();
  // CT-69 L7 (reprise : confirmer la suppression de Puzzles)
  R.depart69 = restaurer('JRF-lot11-ct69b.json'); let o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); let p = o.page; R.ct69 = {};
  await aller(p, 'Listes'); await attendre(p, 900);
  await p.locator('li', { hasText: /^Puzzles/ }).first().getByRole('button', { name: 'Supprimer' }).click(); await attendre(p, 600);
  await p.locator('button', { hasText: /^Non$/ }).first().locator('xpath=preceding-sibling::button[1]').click(); await attendre(p, 1200);
  R.ct69.listeApres = (await ecran(p)).map(nettoyer).slice(0, 14).join(' | '); await r.preuve(p, 'CT-69-L7-listes');
  await bilanMois(p); await choisir(p, '#bilan-annee', '2026'); await choisir(p, '#bilan-periode', 'Année 2026'); R.ct69.barres = await barres(p); await r.preuve(p, 'CT-69-L7-barres');
  await bilanStats(p); R.ct69.categories = await p.evaluate(() => [...document.getElementById('stat-categorie').options].map((x) => x.text)); R.ct69.catStats = ((await stats(p))['Catégories rentables'] || []).join(' | '); R.ct69.erreurs = o.erreurs; await o.fermer();
  // Bord : ventes à 0,00 € et frais plus grands que le prix
  R.depart_b2 = restaurer('JRF-lot11-bords2.json');
  R.b2_zero = (await K.vente(T, await idArt('2026-06-15', 'Nathan'), 'lys', 0, 0, 'vendu', '2026-06-21')).status;
  const f = await K.vente(T, await idArt('2026-06-15', 'Djeco'), 'lys', 500, 800, 'vendu', '2026-06-22'); R.b2_frais = { status: f.status, data: JSON.stringify(f.data).slice(0, 200) };
  o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); p = o.page; await bilanMois(p); await choisir(p, '#bilan-annee', '2026'); let m = await moisPage(p); R.b2 = { juin: m['Juin'], total: m['Total 2026'], barres: await barres(p), courbe: await courbe(p) };
  await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const s2 = await stats(p); R.b2.stats = { cat: s2['Catégories rentables'], prix: s2['Prix de vente moyen'], delai: s2['Délai de vente'] }; await r.preuve(p, 'CT-bords-zero-frais'); R.b2.erreurs = o.erreurs; await o.fermer();
  // Bord : noms piégés (catégories, lieux)
  R.depart_b3 = restaurer('JRF-lot11-bords3.json'); o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); p = o.page; const dialogues = []; p.on('dialog', async (d) => { dialogues.push(d.message()); await d.dismiss(); });
  const piege = '<b>Zz</b> <script>alert(1)</script> "é" 🎲'; const long = 'C' + 'é'.repeat(199);
  await aller(p, 'Listes'); await attendre(p, 800); R.b3 = { ajouts: {} };
  for (const [k, nom] of [['piege', piege], ['long200', long]]) { await p.getByLabel('Nouveau nom').fill(nom); await p.getByRole('button', { name: 'Ajouter' }).click(); await attendre(p, 1000); const l = (await ecran(p)).map(nettoyer); R.b3.ajouts[k] = { present: l.some((x) => x === nom || x.startsWith(nom.slice(0, 20))), erreur: l.filter((x) => /impossible|trop|erreur|caract/i.test(x)) }; }
  const cats = { piege: R.b3.ajouts.piege.present ? piege : 'Livres', long: R.b3.ajouts.long200.present ? long : 'Livres' };
  const lieuP = "<script>alert('lieu')</script>"; const lieuL = 'L' + 'é'.repeat(199);
  for (const [lieu, cat] of [[lieuP, cats.piege], [lieuL, cats.long]]) { const id = crypto.randomUUID(); const a = await RPC('enregistrer_achat', { p: { id, date_achat: '2026-06-10', lieu, prix_centimes: 500, paye_par: T.lys.id, detail: null, articles: [art(cat)] } }, T.lys.jeton); const as = await K.articleDe(id);
    (R.b3.achats = R.b3.achats || []).push({ lieu: lieu.slice(0, 12), cat: cat.slice(0, 12), status: a.status, data: a.status === 200 ? null : JSON.stringify(a.data).slice(0, 150) }); if (as && as[0]) R.b3.vente = (R.b3.vente || []).concat((await K.vente(T, as[0].id, 'lys', 1000, 0, 'vendu', '2026-06-22')).status); }
  await bilanMois(p); await choisir(p, '#bilan-annee', '2026'); R.b3.barres = (await barres(p)).map((b) => [b[0].slice(0, 40), b[1]]); await r.preuve(p, 'CT-bords-noms-pieges-mois');
  await bilanStats(p); await choisir(p, '#bilan-annee', '2026'); const s3 = await stats(p); R.b3.lieux = (s3["Meilleurs lieux d'achat"] || []).map((x) => x.slice(0, 60)); R.b3.cat = (s3['Catégories rentables'] || []).map((x) => x.slice(0, 60)); await r.preuve(p, 'CT-bords-noms-pieges-stats');
  R.b3.injection = await p.evaluate(() => ({ scripts: document.querySelectorAll('#ecran script').length, b: document.querySelectorAll('#ecran b').length, debordeHorizontal: document.documentElement.scrollWidth > window.innerWidth + 1 })); R.b3.dialogues = dialogues; R.b3.erreurs = o.erreurs; await o.fermer();
  // Bord : double appui rapide, rechargement
  R.depart_b4 = restaurer('JRF-lot11-bords4.json'); o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); p = o.page; R.b4 = {};
  await bilanMois(p); await p.selectOption('#bilan-periode', { label: 'Mars 2026' }); await p.selectOption('#bilan-periode', { label: 'Janvier 2026' }); await attendre(p, 1500); R.b4.mois = { val: await p.inputValue('#bilan-periode'), barres: await barres(p) };
  await p.locator('#courbe circle.point[data-mois="3"]').dblclick({ force: true }); await attendre(p, 500); R.b4.doubleClicPoint = (await courbe(p)).etiquette;
  await p.getByRole('button', { name: /^Statistiques$/ }).first().dblclick(); await attendre(p, 1200); R.b4.statsApresDouble = { select: await p.inputValue('#stat-periode'), nbCatLignes: ((await stats(p))['Catégories rentables'] || []).length };
  await p.selectOption('#stat-periode', { label: 'Mars 2026' }); await p.selectOption('#stat-periode', { label: 'Avril 2026' }); await p.selectOption('#stat-periode', { label: 'Année 2026' }); await attendre(p, 1500); const sx = await stats(p); R.b4.stats = { val: await p.inputValue('#stat-periode'), cat: sx['Catégories rentables'] };
  await p.reload(); await attendre(p, 1500); await aller(p, 'Bilan'); await attendre(p, 800); await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(p, 1200); R.b4.apresRechargement = { periode: await p.inputValue('#stat-periode'), cat: await p.inputValue('#stat-categorie'), erreursAffichees: (await ecran(p)).filter((l) => /erreur|impossible/i.test(l)) };
  R.b4.erreurs = o.erreurs; await o.fermer();
  // WebKit : lectures de base sur JR-F
  try { o = await r.ouvrir({ navigateur: 'webkit', compte: 'lys', dateSimulee: D }); p = o.page; R.webkit = { navigateur: o.navigateur }; await bilanMois(p); R.webkit.barres = await barres(p); R.webkit.courbe = (await courbe(p)).etiquette;
    await p.locator('#courbe circle.point[data-mois="3"]').click({ force: true }); await attendre(p, 400); R.webkit.point3 = (await courbe(p)).etiquette;
    await bilanStats(p); const sw = await stats(p); R.webkit.cat = sw['Catégories rentables']; R.webkit.dort = (sw['Stock qui dort'] || []).slice(0, 1); R.webkit.delai = sw['Délai de vente'];
    await p.click('#stat-jours'); await p.keyboard.press('Control+A'); await p.keyboard.type('101'); await p.keyboard.press('Enter'); await attendre(p, 800); R.webkit.dort101 = ((await stats(p))['Stock qui dort'] || []).slice(0, 1); await r.preuve(p, 'CT-lot11-webkit-stats'); R.webkit.erreurs = o.erreurs; await o.fermer(); } catch (e) { R.webkit = { echec: String(e).slice(0, 300) }; }
  // B0 : aucune saisie
  R.depart_b0 = restaurer('JRF-lot11-ignore-b0.json', 'S-B0'); o = await r.ouvrir({ compte: 'lys', dateSimulee: D }); p = o.page; await bilanMois(p); R.b0 = { barres: await barres(p), courbe: await courbe(p) }; await bilanStats(p); const sb = await stats(p); R.b0.stats = Object.fromEntries(Object.entries(sb).map(([k, v]) => [k, v.slice(0, 2).join(' | ')])); R.b0.categories = await p.evaluate(() => [...document.getElementById('stat-categorie').options].map((x) => x.text)); await r.preuve(p, 'CT-bords-B0-stats'); R.b0.erreurs = o.erreurs; await o.fermer();
  R.fin = restaurer('JRF-fin-lot11.json');
  console.log(r.ecrire('CT-lot11-bords-resultats.json', R)); console.log(JSON.stringify(R));
})().catch((e) => { console.error(e); process.exit(1); });
