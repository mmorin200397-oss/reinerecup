'use strict';
// Lot 12 : CT-114 (B0)
const L = require('./lot12-lib2.js'); const { r, U, ecran, boutons, attendre, aller, lot } = L;
const L9 = require('./lot9-lib.js');
const g = L.garde(290000);
(async () => {
  const R = {};
  R.restauration_B0 = L9.restaurerB0().split('\n')[0].slice(0, 120);
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  const comptes = async () => { await L.allerComptes(p); return (await ecran(p)).filter((l) => /doit|quittes/.test(l)); };
  const nbAchats = async (lieu) => (await L.achatsBase()).filter((a) => a.lieu === lieu).length;
  const saisir = async (lieu, prix) => { await L.purge(p); await L.nouvel(p); await L.champ(p, 'consommable').check(); await L.remplir(p, { lieu, prix, payePar: 'Lys' }); return L.soumettre(p); };
  await L.etape(R, 'L0_creation', async () => { const s = await saisir('Action', '8,40'); return { s: s.nouveau.slice(0, 4), base: await lot('Action') }; });
  await L.etape(R, 'L1_comptes', comptes);
  await L.etape(R, 'L2_bilan_mois', async () => { await L.bilanMois(p); const e = await ecran(p); await r.preuve(p, 'CT-114-L2-bilan-mois'); const mp = await L.moisPage(p); return { decembre: mp['Décembre'] || null, total: Object.entries(mp).filter(([k]) => /^Total/.test(k)), ecran_extrait: e.filter((l) => /Dépensé|Encaissé|Bénéfice/.test(l)).slice(0, 6) }; });
  await L.etape(R, 'L3_correction_puis_suppression', async () => {
    await L.purge(p); await L.ouvrirParLieu(p, 'Action'); await p.locator('button', { hasText: /Modifier l.achat/ }).first().click(); await attendre(p, 600); await U.form(p, 'prix', '10,00'); const s = await L.soumettre(p);
    const c1 = await comptes(); const b1 = await lot('Action');
    await L.purge(p); await L.ouvrirParLieu(p, 'Action'); await p.locator('button', { hasText: /Supprimer l.achat/ }).first().click(); await attendre(p, 800);
    const ok = p.locator('button', { hasText: /^(Oui|Supprimer|Confirmer)/ }); const bs = await boutons(p); if (await ok.count()) { await ok.first().click(); await attendre(p, 1500); }
    return { s: s.nouveau.slice(0, 2), comptes_apres_correction: c1, prix_base: b1 && b1.prix, boutons_suppression: bs.slice(0, 6), comptes_apres_suppression: await comptes(), achats_restants: (await L.achatsBase()).length, dialogues: o.dialogues.slice(-2) };
  });
  await L.etape(R, 'L4_reseau_coupe', async () => {
    await L.purge(p); await L.nouvel(p); await L.champ(p, 'consommable').check(); await L.remplir(p, { lieu: 'Action', prix: '8,40', payePar: 'Lys' });
    await o.ctx.setOffline(true); await p.locator('form button[type=submit]').click(); await attendre(p, 2500); const e1 = (await ecran(p)).filter((l) => /refus|réseau|connexion|Réessayer|échou|impossible/i.test(l));
    const re = p.getByRole('button', { name: /Réessayer/ }); const t = []; for (let i = 0; i < 2; i++) { if (await re.count()) { await re.first().click(); await attendre(p, 2500); t.push((await ecran(p)).filter((l) => /refus|réseau|connexion|Réessayer|échou|impossible/i.test(l)).slice(0, 3)); } }
    const base_hors = (await L.achatsBase()).filter((a) => a.lieu === 'Action').length;
    await o.ctx.setOffline(false); await attendre(p, 800); if (await re.count()) { await re.first().click(); await attendre(p, 2500); }
    return { apres_envoi: e1.slice(0, 3), essais: t, achats_Action_pendant_coupure: base_hors, achats_Action_final: await nbAchats('Action'), ecran_final: (await ecran(p)).slice(0, 5) };
  });
  await L.etape(R, 'L5_export_achats', async () => { const x = await L.exporter(p, /^Achats$/, 'CT-114-L5-export-achats.csv', 1); const lignes = x.texte ? x.texte.split('\n') : []; return { boutons: x.boutons, nom: x.nom_telecharge, entete: lignes[0], ligne_Action: lignes.filter((l) => /Action/.test(l)), erreur: x.erreur }; });
  await L.etape(R, 'L6_sauvegarde_restauration', async () => { const s = L.sauvegarder(); const rest = L.restaurerDe(s.fichier); await L.purge(p); await aller(p, 'Achats'); const liste = (await ecran(p)).filter((l) => /Action|consommables/.test(l)); const x = await L.exporter(p, /^Achats$/, 'CT-114-L6-export-achats-apres-restauration.csv', 1); const lignes = x.texte ? x.texte.split('\n') : []; return { sauvegarde: s.fichier, restauration: rest.slice(0, 120), liste_achats: liste, ligne_export: lignes.filter((l) => /Action/.test(l)), base: await lot('Action'), erreur: x.erreur }; });
  await L.etape(R, 'L7_brouillon', async () => {
    await L.purge(p); await L.nouvel(p); await L.champ(p, 'consommable').check(); await L.remplir(p, { lieu: 'BrouillonC', prix: '4,20' }); await attendre(p, 600); await p.close();
    const p2 = await o.ctx.newPage(); await p2.goto(r.BASE); await attendre(p2, 2500); const ec = await ecran(p2); const form = (await p2.locator('form').count()) > 0; let vals = null;
    if (form) vals = await p2.evaluate(() => ({ lieu: document.querySelector('form [name=lieu]').value, prix: document.querySelector('form [name=prix]').value, consommable: document.querySelector('form [name=consommable]').checked }));
    else { const bt = p2.getByRole('button', { name: /Reprendre/ }); if (await bt.count()) { await bt.first().click(); await attendre(p2, 800); vals = await p2.evaluate(() => ({ lieu: document.querySelector('form [name=lieu]').value, prix: document.querySelector('form [name=prix]').value, consommable: document.querySelector('form [name=consommable]').checked })); } }
    await r.preuve(p2, 'CT-114-L7-reouverture'); return { formulaire_ouvert_seul: form, ecran_debut: ec.slice(0, 6), valeurs: vals, achat_cree: await nbAchats('BrouillonC') };
  });
  R.erreurs = o.erreurs; R.dialogues = o.dialogues; await o.fermer();
  R.fin_B0 = L9.restaurerB0().split('\n')[0].slice(0, 120);
  R.fin = L.restaurer('JRF-lot12-ct114-fin.json');
  L.sortie('CT-114', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
