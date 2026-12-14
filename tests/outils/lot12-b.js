'use strict';
// Lot 12 : CT-106 (L8 littérale, L9), CT-108, CT-109
const crypto = require('node:crypto');
const L = require('./lot12-lib.js'); const { r, U, L3, ecran, boutons, attendre, aller } = L;
const g = L.garde(290000);
(async () => {
  const R = { restauration: L.restaurer('JRF-lot12-ct108.json') }; const T = await L.jetons();
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  const lot = async (lieu) => { const a = (await L.achatsBase()).filter((x) => x.lieu === lieu).pop(); if (!a) return null; const ar = (await L.artsBase()).filter((x) => x.achat_id === a.id); return { prix: a.prix_centimes, nb: ar.length, articles: ar.map((x) => ({ cat: x.categorie_nom, rang: x.rang, prix: x.prix_centimes, cout: x.cout_centimes })) }; };
  const champLot = async () => L.etatChamp(L.champ(p, 'prix', 0));
  const clic = async (motif, n = 0) => { await p.locator('button', { hasText: motif }).nth(n).click(); await attendre(p, 800); };
  const fiche = async (lieu) => { await L.purge(p); await L.ouvrirParLieu(p, lieu); };
  // ---- CT-106 L8 (littérale : V1 au 10/11/2025 = jour de P1) et L9
  const V1 = (await L3.sorties(L.cfg)).find((s) => s.date_sortie === '2026-01-20');
  const modVente = async (v) => { await L.purge(p); await U.ouvrirAchat(p, '10/11/2025'); await clic(/Disney|Vendu|vendu|Sorti/); await clic(/Modifier la vente/); for (const [k, x] of Object.entries(v)) await U.form(p, k, x); const s = await L.soumettre(p); const b = (await L3.sorties(L.cfg)).find((y) => y.id === V1.id); return { sortie: s, base: { date: b.date_sortie, prix: b.prix_centimes } }; };
  await L.etape(R, 'CT106_L8', () => modVente({ date_sortie: '2025-11-10' }));
  await L.etape(R, 'CT106_L9', () => modVente({ prix: '100000,00' }));
  await L.etape(R, 'CT106_L10', () => modVente({ date_sortie: '2026-01-20', prix: '12,00' }));
  // ---- CT-108
  await L.etape(R, 'CT108_L1_L2', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'Ressourcerie', payePar: 'Lys', lignes: [{ categorie: 'Vêtements', quantite: 2, prix: '2,50' }, { categorie: 'Livres', quantite: 1, prix: '2' }] });
    const e = await champLot(); let tape = 'non essayé'; try { await L.champ(p, 'prix', 0).fill('99', { timeout: 3000 }); tape = 'saisie acceptée : ' + (await champLot()).valeur; } catch (x) { tape = 'refusée : ' + String(x.message).split('\n')[0].slice(0, 120); } return { champ_prix_lot: e, essai_taper: tape, apres: await champLot() }; });
  await L.etape(R, 'CT108_L3', async () => { const s = await L.soumettre(p); await L.ouvrirParLieu(p, 'Ressourcerie'); R.CT108_ecran_achat = (await ecran(p)).slice(0, 16); await r.preuve(p, 'CT-108-L3-achat'); return { s: s.nouveau.slice(0, 4), base: await lot('Ressourcerie') }; });
  await L.etape(R, 'CT108_L4', async () => { await fiche('Ressourcerie'); await clic(/Livres/); await clic(/Modifier l.article/); await U.form(p, 'prix', '9,00'); const s = await L.soumettre(p); return { s: s.nouveau.slice(0, 3), base: await lot('Ressourcerie') }; });
  await L.etape(R, 'CT108_L5', async () => { await fiche('Ressourcerie'); await clic(/Modifier l.achat/); const e = await champLot(); let tape; try { await L.champ(p, 'prix', 0).fill('50,00', { timeout: 3000 }); tape = 'saisie acceptée'; } catch (x) { tape = 'refusée : ' + String(x.message).split('\n')[0].slice(0, 100); } const s = await L.soumettre(p); return { champ: e, tape, s: s.nouveau.slice(0, 3), base: await lot('Ressourcerie') }; });
  await L.etape(R, 'CT108_L6', async () => { await fiche('Ressourcerie'); await clic(/Vêtements/); const b = await boutons(p); await clic(/Supprimer l.article/); const ok = p.locator('button', { hasText: /^(Oui|Supprimer|Confirmer)/ }); if (await ok.count()) { await ok.first().click(); await attendre(p, 1200); } return { boutons: b.slice(0, 6), dialogues: o.dialogues.slice(-2), base: await lot('Ressourcerie') }; });
  await L.etape(R, 'CT108_L7', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'LotL7', prix: '20,00', lignes: [{ categorie: 'Jouets', prix: '5,00' }, { categorie: 'Livres', prix: '3,00' }] }); const e = await champLot(); await L.remplir(p, { lignes: [{ categorie: 'Vêtements' }] }); const e8 = await champLot(); await L.abandonner(p); return { L7: e, L8: e8 }; });
  await L.etape(R, 'CT108_L9', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'LotL9', lignes: [{ categorie: 'Jouets', prix: '5,00' }, { categorie: 'Livres', prix: '3,00' }] }); const e = await champLot(); await L.remplir(p, { lignes: [{ categorie: 'Vêtements' }] }); const e9 = await champLot(); await L.abandonner(p); return { avant_ligne_sans_prix: e, apres: e9, base_rien: [await lot('LotL7'), await lot('LotL9')] }; });
  // ---- CT-109
  const creer = async (lieu, prix, lignes) => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu, prix, lignes }); const s = await L.soumettre(p); return { s: s.nouveau.slice(0, 3), enFormulaire: s.enFormulaire, base: await lot(lieu) }; };
  await L.etape(R, 'CT109_L1', () => creer('LotMixte1', '10,00', [{ categorie: 'Vêtements', prix: '3,00' }, { categorie: 'Livres', quantite: 2 }]));
  await L.etape(R, 'CT109_L2', () => creer('LotMixte2', '2,00', [{ categorie: 'Vêtements', prix: '3,00' }, { categorie: 'Livres' }]));
  await L.etape(R, 'CT109_L3', () => creer('LotAncien', '10,00', [{ categorie: 'Vêtements' }, { categorie: 'Livres' }, { categorie: 'Jouets' }]));
  await L.etape(R, 'CT109_L4', () => creer('LotMixte4', '10,00', [{ categorie: 'Vêtements', prix: '10,00' }, { categorie: 'Livres' }]));
  await L.etape(R, 'CT109_L5', async () => { await fiche('LotMixte1'); await clic(/Ajouter des articles/); await L.remplir(p, { lignes: [{ categorie: 'Jouets', prix: '8,00' }] }); const s = await L.soumettre(p); return { s: s.nouveau.slice(0, 3), enFormulaire: s.enFormulaire, base: await lot('LotMixte1') }; });
  await L.etape(R, 'CT109_L6', async () => { await fiche('LotMixte1'); await clic(/Vêtements/); await clic(/Modifier l.article/); await U.form(p, 'prix', '11,00'); const s = await L.soumettre(p); return { s: s.nouveau.slice(0, 3), base: await lot('LotMixte1') }; });
  await L.etape(R, 'CT109_L7', async () => { await fiche('LotMixte1'); await clic(/Modifier l.achat/); const e = await champLot(); await U.form(p, 'prix', '2,00'); const s = await L.soumettre(p); return { champ: e, s: s.nouveau.slice(0, 3), base: await lot('LotMixte1') }; });
  await L.etape(R, 'CT109_L8', async () => { const a = (await L.achatsBase()).filter((x) => x.lieu === 'LotMixte1').pop(); const x = await L.RPC('ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: 'Jouets', quantite: 1, prix_centimes: 800 }] }, T.lys.jeton); return { status: x.status, data: JSON.stringify(x.data).slice(0, 200), base: await lot('LotMixte1') }; });
  await L.etape(R, 'CT109_L9', async () => { const rr = []; for (let i = 0; i < 2; i++) { await fiche('LotMixte1'); await clic(/Livres/, 0); await clic(/Modifier l.article/); await U.form(p, 'prix', '2,00'); const s = await L.soumettre(p); rr.push(s.nouveau.slice(0, 2)); await p.waitForTimeout(300); } return { s: rr, base: await lot('LotMixte1') }; });
  R.erreurs = o.erreurs; R.dialogues = o.dialogues; await o.fermer();
  R.fin = L.restaurer('JRF-lot12-ct109-fin.json');
  L.sortie('CT-108-109', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
