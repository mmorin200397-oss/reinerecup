'use strict';
// Lot 12 : CT-110 (B0), puis (JR-F) CT-109 L9, CT-112, CT-113
const crypto = require('node:crypto');
const L = require('./lot12-lib.js'); const { r, U, ecran, boutons, attendre, aller } = L;
const L9 = require('./lot9-lib.js');
const g = L.garde(290000);
(async () => {
  const R = {}; const T = await L.jetons();
  R.restauration_B0 = L9.restaurerB0().split('\n')[0].slice(0, 200);
  let o = await r.ouvrir({ compte: 'lys' }); let p = o.page; R.navigateur = o.navigateur; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  const lot = async (lieu) => { const a = (await L.achatsBase()).filter((x) => x.lieu === lieu).pop(); if (!a) return null; const ar = (await L.artsBase()).filter((x) => x.achat_id === a.id); return { id: a.id, prix: a.prix_centimes, consommable: a.consommable, nb: ar.length, articles: ar.map((x) => ({ cat: x.categorie_nom, rang: x.rang, prix: x.prix_centimes, cout: x.cout_centimes })) }; };
  const clic = async (motif, n = 0) => { await p.locator('button', { hasText: motif }).nth(n).click(); await attendre(p, 800); };
  const fiche = async (lieu) => { await L.purge(p); await L.ouvrirParLieu(p, lieu); };
  const comptes = async () => { await K_allerComptes(p); return (await ecran(p)).filter((l) => /doit|quittes/.test(l)); };
  const K_allerComptes = L.allerComptes;
  // ---- CT-110 (B0)
  await L.etape(R, 'CT110_L0', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'ATrier', prix: '30,00', payePar: 'Lys' }); const s = await L.soumettre(p); R.ct110_creation = { s: s.nouveau.slice(0, 3), base: await lot('ATrier') }; return await comptes(); });
  await L.etape(R, 'CT110_L1', async () => { await fiche('ATrier'); await clic(/Ajouter des articles/); await L.remplir(p, { lignes: [{ categorie: 'Vêtements', quantite: 2, prix: '10,00' }, { categorie: 'Livres', prix: '5,00' }] }); const s = await L.soumettre(p); return { s: s.nouveau.slice(0, 3), enFormulaire: s.enFormulaire }; });
  await L.etape(R, 'CT110_L2', async () => { const b = await lot('ATrier'); await fiche('ATrier'); R.ct110_ecran = (await ecran(p)).slice(0, 14); await r.preuve(p, 'CT-110-L2-achat'); return b; });
  await L.etape(R, 'CT110_L3', comptes);
  o.erreurs.length = 0; await o.fermer();
  // ---- JR-F
  R.restauration_JRF = L.restaurer('JRF-lot12-ct112.json');
  o = await r.ouvrir({ compte: 'lys' }); p = o.page; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  await L.etape(R, 'CT109_L9', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'LotMixte1', prix: '10,00', lignes: [{ categorie: 'Vêtements', prix: '3,00' }, { categorie: 'Livres', quantite: 2 }] }); await L.soumettre(p); const rr = [];
    for (let i = 0; i < 2; i++) { await fiche('LotMixte1'); await clic(/Livres/, i); await clic(/Modifier l.article/); await U.form(p, 'prix', '2,00'); const s = await L.soumettre(p); rr.push(s.nouveau.slice(0, 2)); } return { s: rr, base: await lot('LotMixte1') }; });
  // ---- CT-112
  const stockAvant = async () => { await aller(p, 'Stock'); return (await ecran(p)).slice(0, 4); };
  R.stock_avant = await stockAvant();
  await L.etape(R, 'CT112_L1_L2_L3', async () => { await L.purge(p); await L.nouvel(p); const c = L.champ(p, 'consommable'); const L1 = await c.isChecked(); await c.check(); await attendre(p, 400); const lignes = await p.locator('form [name=categorie]').count(); const btn = await p.locator('#btn-ligne').count(); const btnVisible = btn ? await p.locator('#btn-ligne').isVisible() : false;
    const date = await L.champ(p, 'date_achat').inputValue(); const paye = await L.champ(p, 'paye_par').evaluate((e) => e.options[e.selectedIndex].text);
    await r.preuve(p, 'CT-112-L2-formulaire'); await L.remplir(p, { lieu: 'Action', prix: '8,40', detail: 'scotch et cartons' }); const s = await L.soumettre(p);
    return { L1_cochee_au_depart: L1, L2_lignes: lignes, L2_bouton_ajouter: { present: btn, visible: btnVisible }, L3_date: date, aujourdhui: L.aujourdhui(), L3_paye_par: paye, enregistrement: s.nouveau.slice(0, 4), base: await lot('Action') }; });
  await L.etape(R, 'CT112_L4', async () => { await aller(p, 'Achats'); const e = await ecran(p); await r.preuve(p, 'CT-112-L4-liste'); const i = e.findIndex((l) => /Action/.test(l)); return e.slice(Math.max(0, i - 2), i + 4); });
  await L.etape(R, 'CT112_L5', async () => { await fiche('Action'); await r.preuve(p, 'CT-112-L5-achat'); return { ecran: (await ecran(p)).slice(0, 12), boutons: (await boutons(p)).slice(0, 8) }; });
  await L.etape(R, 'CT112_L6', async () => { await clic(/Modifier l.achat/); const c = L.champ(p, 'consommable'); const n = await c.count(); const st = n ? await c.evaluate((e) => ({ coche: e.checked, disabled: e.disabled, visible: !!e.offsetParent })) : null; await r.preuve(p, 'CT-112-L6-modifier'); let essai = null; if (n && st.visible && !st.disabled) { try { await c.uncheck({ timeout: 2000 }); essai = 'décochée : ' + (await c.isChecked()); } catch (x) { essai = 'refus : ' + String(x.message).split('\n')[0].slice(0, 80); } } return { present: n, etat: st, essai }; });
  // ---- CT-113
  await L.etape(R, 'CT113', async () => { const a = await lot('Action'); const avant = (await L.artsBase()).length; const x = await L.RPC('ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: 'Livres', quantite: 1 }] }, T.lys.jeton);
    const apres = (await L.artsBase()).length; const stock = await stockAvant(); await r.preuve(p, 'CT-113-stock'); const exp = (await ecran(p)).filter((l) => /Action/.test(l));
    await L.bilanStats(p); const st = await L.stats(p); await r.preuve(p, 'CT-113-bilan-stats'); const lieux = st["Meilleurs lieux d'achat"] || null;
    return { rpc: { status: x.status, data: JSON.stringify(x.data).slice(0, 200) }, articles_avant: avant, articles_apres: apres, stock_debut: stock, stock_mentions_Action: exp, lieux_achat: lieux, base: await lot('Action') }; });
  // ---- CT-112 L7, L8
  await L.etape(R, 'CT112_L7', async () => { await L.purge(p); await L.nouvel(p); await L.champ(p, 'consommable').check(); await L.remplir(p, { lieu: 'ActionL7' }); const rep = {};
    for (const v of ['-1', '12,505', '', '8.40']) { await L.champ(p, 'prix', 0).fill(v); const s = await L.soumettre(p); rep[v === '' ? '(vide)' : v] = { msg: s.nouveau.slice(0, 3), enFormulaire: s.enFormulaire, base: (await lot('ActionL7')) }; if (!s.enFormulaire) break; }
    return rep; });
  await L.etape(R, 'CT112_L8', async () => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'ActionL8', lignes: [{ categorie: 'Livres', prix: '1,00' }] }); await L.champ(p, 'consommable').check(); await attendre(p, 400); const lg = await p.locator('form [name=categorie]').count(); await L.champ(p, 'prix', 0).fill('5,00'); const s = await L.soumettre(p); return { lignes_apres_cocher: lg, s: s.nouveau.slice(0, 3), base: await lot('ActionL8') }; });
  // boutons des écrans (recherche de l'export)
  await L.etape(R, 'boutons_ecrans', async () => { const out = {}; for (const n of ['Comptes', 'Bilan', 'Listes']) { await aller(p, n); out[n] = (await boutons(p)).slice(0, 14); } return out; });
  R.erreurs = o.erreurs; await o.fermer();
  R.fin = L.restaurer('JRF-lot12-ct112-fin.json');
  L.sortie('CT-110-112-113', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
