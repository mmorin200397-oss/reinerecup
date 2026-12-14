'use strict';
// Lot 12 : CT-121, CT-122 (JR-F)
const crypto = require('node:crypto');
const L = require('./lot12-lib2.js'); const { r, U, ecran, boutons, attendre, aller, lot } = L;
const g = L.garde(295000);
(async () => {
  const R = { restauration: L.restaurer('JRF-lot12-ct121.json') }; const T = await L.jetons();
  const o = await r.ouvrir({ compte: 'lys' }); let p = o.page; R.navigateur = o.navigateur;
  const clic = async (motif, n = 0) => { await p.locator('button', { hasText: motif }).nth(n).click(); await attendre(p, 700); };
  const fiche = async (lieu) => { await L.purge(p); await L.ouvrirParLieu(p, lieu); };
  const bandeau = async () => { const e = await ecran(p); return { saisie_en_cours: e.some((l) => /Saisie en cours/i.test(l)), reprendre: await p.getByRole('button', { name: /^Reprendre$/ }).count() > 0 }; };
  const question = async () => (await ecran(p)).filter((l) => /\?$/.test(l) && /Abandonner|saisie|correction|reprendre/i.test(l));
  const nbForm = async () => p.locator('form').count();
  const cliquerSi = async (nom) => { const b = p.getByRole('button', { name: nom }); if (await b.count()) { await b.first().click(); await attendre(p, 700); return true; } return false; };
  // Prépare Lot A (2 en stock, 1 vendu) et Lot B (2 en stock) par la base
  const mk = async (lieu) => { const id = crypto.randomUUID(); const x = await L.RPC('enregistrer_achat', { p: { id, date_achat: L.aujourdhui(), lieu, prix_centimes: lieu === 'LotA' ? 600 : 400, paye_par: T.lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: lieu === 'LotA' ? 3 : 2, detail: null }] } }, T.lys.jeton); return { id, status: x.status }; };
  const A = await mk('LotA'); const B = await mk('LotB'); R.prep = { A, B };
  const art = (await L.artsBase()).filter((x) => x.achat_id === A.id).sort((a, b) => a.rang - b.rang); const v = await L.RPC('enregistrer_sortie', { p: { id: crypto.randomUUID(), article_id: art[2].id, motif: 'vendu', date_sortie: L.aujourdhui(), prix_centimes: 500, frais_centimes: 0, encaisse_par: T.lys.id } }, T.lys.jeton); R.prep.vente = v.status;
  // ---------- CT-121
  await L.etape(R, 'CT121_L1', async () => { await L.purge(p); await L.nouvel(p); const a = await p.locator('#btn-annuler').boundingBox(); const t = await p.getByText('Nouvel achat', { exact: true }).first().boundingBox(); const s = await p.locator('form button[type=submit]').boundingBox(); await r.preuve(p, 'CT-121-L1-nouvel-achat'); return { annuler: a, titre: t, enregistrer: s }; });
  await L.etape(R, 'CT121_L2', async () => { await cliquerSi(/^Annuler$/); return { question: await question(), formulaires: await nbForm(), ecran: (await ecran(p)).slice(0, 3) }; });
  await L.etape(R, 'CT121_L3', async () => { await L.nouvel(p); await L.champ(p, 'lieu').fill('Essai121'); await p.locator('#btn-annuler').click(); await attendre(p, 600); const q = await question(); await r.preuve(p, 'CT-121-L3-question'); const bs = await boutons(p); await cliquerSi(/^Non$/); return { question: q, boutons: bs.slice(0, 6), apres_non: { formulaires: await nbForm(), lieu: await L.champ(p, 'lieu').inputValue() } }; });
  await L.etape(R, 'CT121_L4', async () => { await p.locator('#btn-annuler').click(); await attendre(p, 500); await cliquerSi(/^Abandonner$/); const a = { formulaires: await nbForm(), ecran: (await ecran(p)).slice(0, 3) }; await p.reload(); await attendre(p, 1800); return { ...a, apres_rechargement: { bandeau: await bandeau(), formulaires: await nbForm(), ecran: (await ecran(p)).slice(0, 3) } }; });
  await L.etape(R, 'CT121_L5', async () => { await L.nouvel(p); return { lieu: await L.champ(p, 'lieu').inputValue(), date: await L.champ(p, 'date_achat').inputValue(), lignes: await p.locator('form [name=categorie]').count() }; });
  const ecrans = {
    'Ajouter des articles': { ouvrir: async () => { await fiche('LotA'); await clic(/Ajouter des articles/); }, changer: async () => { await L.remplir(p, { lignes: [{ categorie: 'Jouets' }] }); } },
    'Vendre': { ouvrir: async () => { await fiche('LotA'); await clic(/Livres/, 0); }, changer: async () => { await U.form(p, 'prix', '5,00'); } },
    "Modifier l'achat": { ouvrir: async () => { await fiche('LotA'); await clic(/Modifier l.achat/); }, changer: async () => { await U.form(p, 'lieu', 'LotA2'); } },
    "Modifier l'article": { ouvrir: async () => { await fiche('LotA'); await clic(/Livres/, 0); await clic(/Modifier l.article/); }, changer: async () => { await U.form(p, 'emplacement', 'zz'); } },
    'Modifier la vente': { ouvrir: async () => { await fiche('LotA'); await clic(/Livres/, 2); await clic(/Modifier la vente/); }, changer: async () => { await U.form(p, 'prix', '4,00'); } },
  };
  for (const [nom, e] of Object.entries(ecrans)) {
    await L.etape(R, 'CT121_L6_' + nom, async () => {
      await e.ouvrir(); const a = await p.locator('#btn-annuler').boundingBox(); const s = await p.locator('form button[type=submit]').boundingBox(); const tit = (await ecran(p)).slice(0, 2);
      await p.locator('#btn-annuler').click(); await attendre(p, 600); const sans = { question: await question(), formulaires: await nbForm() };
      await e.ouvrir(); await e.changer(); await p.locator('#btn-annuler').click(); await attendre(p, 600); const q = await question(); const garde = { formulaires: await nbForm() }; await cliquerSi(/^Non$/); const apresNon = await nbForm();
      await p.locator('#btn-annuler').click(); await attendre(p, 500); await cliquerSi(/^Abandonner$/); return { annuler: a, enregistrer: s, tete: tit, sans_changement: sans, apres_changement_question: q, formulaire_encore_la_avant_non: garde.formulaires, formulaire_apres_non: apresNon, apres_abandon: { formulaires: await nbForm(), bandeau: await bandeau() } };
    });
  }
  // ---------- CT-122
  const lireForm = () => p.evaluate(() => ({ lieu: document.querySelector('form [name=lieu]').value, prix_lot: document.querySelectorAll('form [name=prix]')[0].value, lignes: [...document.querySelectorAll('form [name=categorie]')].map((c, i) => ({ cat: c.value, q: document.querySelectorAll('form [name=quantite]')[i].value, prix: document.querySelectorAll('form [name=prix]')[i + 1].value })), consommable: document.querySelector('form [name=consommable]').checked }));
  await L.etape(R, 'CT122_L1_L3', async () => {
    await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'Brouillon122', prix: '10,00', lignes: [{ categorie: 'Livres', quantite: 2, prix: '3,00' }, { categorie: 'Jouets' }] }); const avant = await lireForm(); const tabs = {};
    for (const n of ['Stock', 'Achats', 'Listes', 'Comptes', 'Bilan']) { await aller(p, n); tabs[n] = await bandeau(); }
    await r.preuve(p, 'CT-122-L2-bilan-bandeau'); await cliquerSi(/^Reprendre$/); const apres = await lireForm(); return { avant, tabs, apres, identique: JSON.stringify(avant) === JSON.stringify(apres) };
  });
  await L.etape(R, 'CT122_L4', async () => {
    await aller(p, 'Stock'); await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); const q = await question(); const bs = await boutons(p); await r.preuve(p, 'CT-122-L4-question'); await cliquerSi(/^Reprendre$/);
    const v = await lireForm(); await o.ctx.setOffline(true); await p.locator('form button[type=submit]').click(); await attendre(p, 2500); const msg = (await ecran(p)).filter((l) => /réseau|Réessayer/i.test(l)).slice(0, 2);
    const re = p.getByRole('button', { name: /Réessayer/ }); for (let i = 0; i < 2; i++) { if (await re.count()) { await re.first().click(); await attendre(p, 2000); } }
    const pendant = (await L.achatsBase()).filter((a) => a.lieu === 'Brouillon122').length; await o.ctx.setOffline(false); await attendre(p, 600); if (await re.count()) { await re.first().click(); await attendre(p, 2500); }
    return { question: q, boutons: bs.slice(0, 6), reprise: v, coupure: msg, achats_pendant: pendant, achats_final: (await L.achatsBase()).filter((a) => a.lieu === 'Brouillon122').length, bandeau_apres: await bandeau() };
  });
  await L.etape(R, 'CT122_L5', async () => {
    await L.nouvel(p); await L.champ(p, 'lieu').fill('Ancien122'); await aller(p, 'Comptes'); const b1 = await bandeau(); await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); const q = await question(); const bs = await boutons(p); await cliquerSi(/Abandonner et commencer/);
    return { bandeau_comptes: b1, question: q, boutons: bs.slice(0, 6), lieu_apres: await L.champ(p, 'lieu').inputValue(), formulaires: await nbForm() };
  });
  await L.etape(R, 'CT122_L6', async () => { await p.locator('#btn-annuler').click(); await attendre(p, 400); await cliquerSi(/^Abandonner$/); await fiche('LotB'); await clic(/Modifier l.achat/); await aller(p, 'Stock'); return { question: await question(), formulaires: await nbForm(), ecran: (await ecran(p)).slice(0, 2), bandeau: await bandeau() }; });
  await L.etape(R, 'CT122_L7', async () => { await fiche('LotB'); await clic(/Modifier l.achat/); await U.form(p, 'lieu', 'LotB7'); await aller(p, 'Stock'); const q1 = await question(); const bs = await boutons(p); await cliquerSi(/^Non$/); const l1 = await L.champ(p, 'lieu').inputValue(); await aller(p, 'Stock'); await cliquerSi(/^Abandonner$/); return { question: q1, boutons: bs.slice(0, 6), lieu_apres_non: l1, apres_abandon: { formulaires: await nbForm(), ecran: (await ecran(p)).slice(0, 2), bandeau: await bandeau() }, base_lieu_LotB: (await L.achatsBase()).filter((a) => a.id === B.id).map((a) => a.lieu) }; });
  await L.etape(R, 'CT122_L8', async () => {
    await L.purge(p); await L.nouvel(p); await L.champ(p, 'lieu').fill('Fermee122'); await aller(p, 'Stock'); await attendre(p, 500); await p.close(); p = await o.ctx.newPage(); await p.goto(r.BASE); await attendre(p, 2500);
    const f = (await nbForm()) > 0; let lieu = null; if (f) lieu = await L.champ(p, 'lieu').inputValue(); const b = await bandeau(); if (!f && b.reprendre) { await cliquerSi(/^Reprendre$/); lieu = await L.champ(p, 'lieu').inputValue(); }
    return { formulaire_ouvert_seul: f, bandeau: b, lieu };
  });
  await L.etape(R, 'CT122_L9', async () => {
    await p.locator('#btn-annuler').click(); await attendre(p, 400); await cliquerSi(/^Abandonner$/); await fiche('LotB'); await clic(/Ajouter des articles/); await L.remplir(p, { lignes: [{ categorie: 'Jouets', prix: '1,00' }] }); await aller(p, 'Bilan'); const b = await bandeau();
    await aller(p, 'Stock'); await attendre(p, 600); await p.locator('button', { hasText: /Livres/ }).first().click(); await attendre(p, 800); const q = await question(); const bs = await boutons(p); await r.preuve(p, 'CT-122-L9-question'); return { bandeau_ajout: b, question_vendre: q, boutons: bs.slice(0, 6) };
  });
  await L.etape(R, 'CT122_L10', async () => {
    await cliquerSi(/Abandonner et commencer/); await attendre(p, 600); const f1 = await nbForm(); await p.locator('#btn-annuler').click().catch(() => {}); await attendre(p, 400); await cliquerSi(/^Abandonner$/);
    await aller(p, 'Stock'); await p.locator('button', { hasText: /Livres/ }).first().click(); await attendre(p, 800); await U.form(p, 'prix', '7,50'); await aller(p, 'Comptes'); const b = await bandeau(); await cliquerSi(/^Reprendre$/); const prix = await p.locator('form [name=prix]').first().inputValue().catch(() => null);
    return { formulaires_apres_commencer: f1, bandeau_vente: b, prix_repris: prix };
  });
  R.erreurs = o.erreurs; await o.fermer();
  R.fin = L.restaurer('JRF-lot12-ct122-fin.json');
  L.sortie('CT-121-122', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
