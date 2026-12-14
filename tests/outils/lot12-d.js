'use strict';
// Lot 12 : CT-113 propre (JR-F + Action), CT-115 (JR-F)
const crypto = require('node:crypto');
const L = require('./lot12-lib2.js'); const { r, U, ecran, boutons, attendre, aller, lot } = L;
const L9 = require('./lot9-lib.js');
const g = L.garde(290000);
(async () => {
  const R = { restauration: L.restaurer('JRF-lot12-ct113.json') }; const T = await L.jetons();
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  const clic = async (motif, n = 0) => { await p.locator('button', { hasText: motif }).nth(n).click(); await attendre(p, 800); };
  const fiche = async (lieu) => { await L.purge(p); await L.ouvrirParLieu(p, lieu); };
  const stock = async () => { await aller(p, 'Stock'); await attendre(p, 600); return (await ecran(p)); };
  await L.etape(R, 'CT113', async () => {
    await L.purge(p); await L.nouvel(p); await L.champ(p, 'consommable').check(); await L.remplir(p, { lieu: 'Action', prix: '8,40' }); await L.soumettre(p);
    const a = await lot('Action'); const n0 = (await L.artsBase()).length;
    const x = await L.RPC('ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: 'Livres', quantite: 1 }] }, T.lys.jeton);
    const s = await stock(); await r.preuve(p, 'CT-113-stock-propre'); await L.bilanStats(p); const st = await L.stats(p); await r.preuve(p, 'CT-113-bilan-propre');
    return { rpc: { status: x.status, data: JSON.stringify(x.data).slice(0, 200) }, articles_avant: n0, articles_apres: (await L.artsBase()).length, stock: s.slice(0, 2), stock_mentions_Action: s.filter((l) => /Action/.test(l)).length, lieux_achat: st["Meilleurs lieux d'achat"] };
  });
  R.restauration2 = L.restaurer('JRF-lot12-ct115.json');
  await L.etape(R, 'CT115_L1_L2', async () => {
    await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'LotEmpl', prix: '6,00', payePar: 'Lys', lignes: [{ categorie: 'Livres', quantite: 3, emplacement: 'carton 3, garage' }] });
    const s = await L.soumettre(p); const b = await lot('LotEmpl');
    const st = await stock(); await r.preuve(p, 'CT-115-L2-stock'); const nEmp = st.filter((l) => /carton 3, garage/.test(l)).length;
    await fiche('LotEmpl'); await clic(/Livres/, 0); const fi = await ecran(p); await r.preuve(p, 'CT-115-L2-fiche');
    return { s: s.nouveau.slice(0, 3), base: b, stock_lignes_emplacement: nEmp, fiche: fi.slice(0, 10) };
  });
  await L.etape(R, 'CT115_L3', async () => {
    const avant = await stock(); const champsStock = await p.evaluate(() => [...document.querySelectorAll('input')].filter((e) => e.offsetParent).map((e) => e.type + '#' + e.id + '[' + e.name + '] ' + e.placeholder));
    const inp = p.locator('input[type=search], input[type=text]').filter({ visible: true }).first(); await inp.fill('garage'); await attendre(p, 800); const ap = await ecran(p); await r.preuve(p, 'CT-115-L3-filtre'); await inp.fill('');
    return { champsStock, avant_en_tete: avant.slice(0, 3), apres: ap.slice(0, 14), lignes_carton: ap.filter((l) => /carton 3, garage/.test(l)).length };
  });
  await L.etape(R, 'CT115_L4', async () => {
    await L.purge(p); await L.nouvel(p); await p.locator('#btn-ligne').click(); await attendre(p, 300); await L.champ(p, 'emplacement', 0).fill('car');
    const sug = await L9.suggestions(p, 'emplacement', 0); await L.abandonner(p); return { suggestions: sug };
  });
  await L.etape(R, 'CT115_L5', async () => {
    const rel = async () => { await L.bilanMois(p); const b = (await ecran(p)).slice(0, 40); await L.allerComptes(p); const c = (await ecran(p)).slice(0, 12); return { bilan: b, comptes: c }; };
    const avant = await rel(); await fiche('LotEmpl'); await clic(/Livres/, 0); await clic(/Modifier l.article/); await U.form(p, 'emplacement', 'étagère'); const s = await L.soumettre(p); const apres = await rel(); const b = await lot('LotEmpl');
    return { chiffres_identiques: JSON.stringify(avant) === JSON.stringify(apres), s: s.nouveau.slice(0, 2), emplacements_base: b.articles.map((a) => a.emplacement), avant_comptes: avant.comptes.slice(0, 5) };
  });
  await L.etape(R, 'CT115_L6', async () => {
    const x = await L.exporter(p, /Articles/, 'CT-115-L6-export-articles.csv');
    return { ecran: x.ecran, boutons: x.boutons, fichier: x.fichier, nom: x.nom_telecharge, entete: x.texte ? x.texte.split('\n')[0] : null, lignes_lot: x.texte ? x.texte.split('\n').filter((l) => /carton 3, garage|tagère/.test(l)).length : null, erreur: x.erreur };
  });
  await L.etape(R, 'CT115_L7', async () => {
    const s = L.sauvegarder(); const empl0 = (await lot('LotEmpl')).articles.map((a) => a.emplacement); const rest = L.restaurerDe(s.fichier); const empl1 = (await lot('LotEmpl')).articles.map((a) => a.emplacement);
    return { sauvegarde: s, restauration: rest, avant: empl0, apres_restauration: empl1 };
  });
  await L.etape(R, 'CT115_L8', async () => {
    const a = await lot('LotEmpl'); const x = await L.RPC('ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: 'Jouets', quantite: 1 }] }, T.lys.jeton); const b = await lot('LotEmpl');
    return { status: x.status, data: JSON.stringify(x.data).slice(0, 120), articles: b.articles.map((y) => [y.cat, y.emplacement]) };
  });
  await L.etape(R, 'CT115_L9', async () => {
    await fiche('LotEmpl'); await clic(/Livres/, 0); await clic(/Modifier l.article/); await U.form(p, 'emplacement', '=1+1'); const s = await L.soumettre(p); const x = await L.exporter(p, /Articles/, 'CT-115-L9-export-articles.csv');
    return { s: s.nouveau.slice(0, 2), lignes: x.texte ? x.texte.split('\n').filter((l) => /1\+1/.test(l)) : null, erreur: x.erreur };
  });
  R.erreurs = o.erreurs; R.dialogues = o.dialogues; await o.fermer();
  R.fin = L.restaurer('JRF-lot12-ct115-fin.json');
  L.sortie('CT-113-115', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
