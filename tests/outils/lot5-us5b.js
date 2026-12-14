// Lot 5, bloc US-5 suite : CT-37 (rejeu précis), CT-39 à CT-42.
'use strict';
const U = require('./lot5-us5.js');
const { L3, r, S, ecran, boutons, attendre, aller, ouvrirAchat, cliquer, form, enregistrer, achats, arts, cas, ouvrir } = U;
const ch = (n) => 'Ôé'.repeat(Math.ceil(n / 2)).slice(0, n);
const conf = async (p, oui) => { const b = p.locator(oui ? '#conf-oui' : '#conf-non'); await b.click(); await attendre(p, 1600); };
const clic = async (p, sel) => { await p.locator(sel).click(); await attendre(p, 900); };
const nb = async (cfg) => ({ achats: (await achats(cfg)).length, articles: (await arts(cfg)).length, sorties: (await L3.sorties(cfg)).length });
(async () => {
  const cfg = r.configDev();
  await cas('CT-37b', async (t) => {
    const o = await ouvrir('lys'); const p = o.page;
    await ouvrirAchat(p, '10/11/2025'); await cliquer(p, /Disney/);
    await clic(p, '#btn-modifier'); t.form_article = await p.evaluate(() => [...document.querySelectorAll('form input')].map((e) => e.name + '=' + e.value));
    await form(p, 'sous_categorie', 'BD'); await p.locator('form button[type=submit]').click(); await attendre(p, 2500);
    t.apres_article = await ecran(p); t.base = (await arts(cfg)).find((x) => x.date_achat === '2025-11-10' && x.rang === 1);
    t.preuve_article = await r.preuve(p, 'CT-37-fiche-P1a-apres-article');
    // bord ANO-2 sur la modification d'un article
    if (!(await p.locator('#btn-modifier').count())) { await aller(p, 'Achats'); await ouvrirAchat(p, '10/11/2025'); await cliquer(p, /BD · Disney|Disney/); }
    await clic(p, '#btn-modifier'); await form(p, 'detail', ch(201)); await p.locator('form button[type=submit]').click(); await attendre(p, 1800);
    t.bord_detail_201 = { ecran: (await ecran(p)).filter((l) => /dépasser|caractères/.test(l)), detail_en_base: (await arts(cfg)).find((x) => x.date_achat === '2025-11-10' && x.rang === 1).detail };
    await o.fermer();
    const o2 = await ouvrir('lys'); const q = o2.page;
    await ouvrirAchat(q, '05/03/2026'); await cliquer(q, /Lego/);
    await clic(q, '#btn-modifier-vente'); t.form_sortie = await q.evaluate(() => [...document.querySelectorAll('form input,form select')].map((e) => e.name + '=' + e.value));
    await form(q, 'date_sortie', '2026-05-03'); await q.locator('form button[type=submit]').click(); await attendre(q, 2500);
    t.fiche_P3a_apres_date = await ecran(q); t.sortie_donne = (await L3.sorties(cfg)).filter((s) => s.motif === 'donne').map((s) => ({ date: s.date_sortie, modifie_le: s.modifie_le }));
    t.preuve_P3a = await r.preuve(q, 'CT-37-fiche-P3a-date');
    await clic(q, '#btn-annuler-vente'); t.confirmation = (await ecran(q)).slice(0, 3); await conf(q, true);
    t.apres_remise = (await ecran(q)).slice(0, 8); t.P3a_en_stock = (await arts(cfg)).find((x) => x.date_achat === '2026-03-05').en_stock; t.sorties = (await nb(cfg)).sorties;
    t.erreurs = [...o.erreurs, ...o2.erreurs]; await o2.fermer();
  });
  await cas('CT-39', async (t) => {
    const o = await ouvrir('lys'); const p = o.page; t.depart = await nb(cfg);
    // L1 : P5c en stock
    await L3.allerStock(p); await cliquer(p, /Cadre · Djeco/); await clic(p, '#btn-supprimer'); t.L1_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L1 = { apres: await nb(cfg), couts_P5: (await arts(cfg)).filter((x) => x.date_achat === '2026-06-15').map((x) => x.cout_centimes), ecran: (await ecran(p)).slice(0, 5) };
    // L2 : P1a vendu
    await ouvrirAchat(p, '10/11/2025'); await cliquer(p, /Disney/); await clic(p, '#btn-supprimer'); t.L2_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L2 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 5) };
    // L3 : P3 puis Non
    await ouvrirAchat(p, '05/03/2026'); await clic(p, '#btn-supprimer'); t.L3_confirmation = (await ecran(p)).slice(0, 3); await conf(p, false);
    t.L3 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 5) };
    // L4 : P3 puis Oui
    await clic(p, '#btn-supprimer'); t.L4_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L4 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 5) };
    // L5 : vente de P4a depuis sa fiche
    await ouvrirAchat(p, '20/03/2026'); await cliquer(p, /Albums \/ histoires/); t.L5_fiche = (await ecran(p)).slice(0, 8); await clic(p, '#btn-annuler-vente'); t.L5_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L5 = { apres: await nb(cfg), P4a_en_stock: (await arts(cfg)).find((x) => x.date_achat === '2026-03-20' && x.rang === 1).en_stock, ecran: (await ecran(p)).slice(0, 6) };
    t.preuve = await r.preuve(p, 'CT-39-fin'); t.erreurs = o.erreurs; t.dialogues = o.dialogues; await o.fermer();
  });
  await cas('CT-40', async (t) => {
    const o = await ouvrir('lys'); const p = o.page; t.depart = await nb(cfg);
    await ouvrirAchat(p, '10/11/2025'); await clic(p, '#btn-supprimer'); t.confirmation = (await ecran(p)).slice(0, 4); t.preuve_conf = await r.preuve(p, 'CT-40-confirmation'); await conf(p, true);
    t.apres = await nb(cfg); t.ecran_apres = (await ecran(p)).slice(0, 6);
    await aller(p, 'Stock'); t.stock = (await ecran(p)).slice(0, 2);
    await aller(p, 'Achats'); t.achats = (await ecran(p)).slice(0, 14);
    await aller(p, 'Bilan'); t.bilan_boutons = await boutons(p); t.bilan_defaut = (await ecran(p)).slice(0, 40);
    for (const an of ['2025', '2026']) { const b = p.locator('button, select option', { hasText: new RegExp(an) }).first(); if (await b.count()) { try { await p.locator('select').first().selectOption({ label: an }).catch(() => b.click()); } catch (e) { /* noop */ } await attendre(p, 1000); } t['bilan_' + an] = (await ecran(p)).slice(0, 60); t['preuve_bilan_' + an] = await r.preuve(p, 'CT-40-bilan-' + an); }
    await aller(p, 'Comptes'); t.comptes = (await ecran(p)).slice(0, 14); t.preuve_comptes = await r.preuve(p, 'CT-40-comptes');
    t.erreurs = o.erreurs; await o.fermer();
  });
  await cas('CT-41', async (t) => {
    const o = await ouvrir('lys'); const o2 = await ouvrir('lea'); const p = o.page; const q = o2.page;
    await ouvrirAchat(p, '12/01/2026'); await ouvrirAchat(q, '12/01/2026'); t.depart = (await ecran(p)).slice(0, 4);
    // bord ANO-2 : lieu de 201 caractères en modification d'achat
    await clic(p, '#btn-modifier'); await form(p, 'lieu', ch(201)); await p.locator('form button[type=submit]').click(); await attendre(p, 1500);
    t.bord_lieu_201 = { message: (await ecran(p)).filter((l) => /dépasser/.test(l)), lieu_en_base: (await achats(cfg)).find((a) => a.date_achat === '2026-01-12').lieu };
    await form(p, 'lieu', 'vide-greniers lyon');
    await clic(q, '#btn-modifier'); // Léa ouvre le formulaire avant la sauvegarde de Lys
    await form(p, 'prix', '25,00'); await enregistrer(p); t.lys_apres = (await ecran(p)).slice(0, 4);
    await form(q, 'prix', '30,00'); await enregistrer(q); t.lea_apres = (await ecran(q)).slice(0, 10);
    await p.reload(); await attendre(p, 1500); await ouvrirAchat(p, '12/01/2026'); t.relu_lys = (await ecran(p)).slice(0, 10); t.preuve = await r.preuve(p, 'CT-41-relu');
    const a = (await achats(cfg)).find((x) => x.date_achat === '2026-01-12'); t.base = { prix: a.prix_centimes, modifie_par_est_lea: a.modifie_par !== a.cree_par, lieu: a.lieu };
    t.couts = (await arts(cfg)).filter((x) => x.date_achat === '2026-01-12').map((x) => x.cout_centimes);
    t.erreurs = [...o.erreurs, ...o2.erreurs]; await o.fermer(); await o2.fermer();
  });
  await cas('CT-42', async (t) => {
    const o = await ouvrir('lys'); const o2 = await ouvrir('lea'); const p = o.page; const q = o2.page; t.depart = await nb(cfg);
    await ouvrirAchat(p, '15/06/2026'); await clic(p, '#btn-supprimer'); t.confirmation_avant = (await ecran(p)).slice(0, 3);
    await L3.allerStock(q); const v = await L3.vendre(q, cfg, /petit ours brun/, { prix: '10,00' }); t.vente_lea = { sorties: [v.sortiesAvant, v.sortiesApres] };
    await conf(p, true); t.apres_confirmation = (await ecran(p)).slice(0, 8); t.apres = await nb(cfg); t.preuve_refus = await r.preuve(p, 'CT-42-refus');
    await aller(p, 'Achats'); await ouvrirAchat(p, '15/06/2026'); await clic(p, '#btn-supprimer'); t.confirmation_apres_relecture = (await ecran(p)).slice(0, 3); await conf(p, false);
    t.final = await nb(cfg); t.erreurs = [...o.erreurs, ...o2.erreurs]; t.dialogues = o.dialogues; await o.fermer(); await o2.fermer();
  });
  r.ecrire('lot5-us5b.json', U.R);
  console.log('fini', new Date().toString());
})().catch((e) => { console.error(e); process.exit(1); });
