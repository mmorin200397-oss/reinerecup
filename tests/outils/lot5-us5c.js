// Lot 5, bloc US-5 : CT-39 (rejeu, chemin corrigé) et CT-40 (Bilan 2025).
'use strict';
const U = require('./lot5-us5.js');
const { L3, r, ecran, boutons, attendre, aller, ouvrirAchat, cliquer, achats, arts, cas, ouvrir } = U;
const conf = async (p, oui) => { await p.locator(oui ? '#conf-oui' : '#conf-non').click(); await attendre(p, 1600); };
const clic = async (p, sel) => { await p.locator(sel).click(); await attendre(p, 900); };
const nb = async (cfg) => ({ achats: (await achats(cfg)).length, articles: (await arts(cfg)).length, sorties: (await L3.sorties(cfg)).length });
(async () => {
  const cfg = r.configDev();
  await cas('CT-39b', async (t) => {
    const o = await ouvrir('lys'); const p = o.page; t.depart = await nb(cfg);
    await ouvrirAchat(p, '15/06/2026'); await cliquer(p, /Cadre · Djeco/); t.L1_fiche = (await ecran(p)).slice(0, 6); await clic(p, '#btn-supprimer'); t.L1_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L1 = { apres: await nb(cfg), couts_P5: (await arts(cfg)).filter((x) => x.date_achat === '2026-06-15').map((x) => x.cout_centimes), ecran: (await ecran(p)).slice(0, 8) };
    await ouvrirAchat(p, '10/11/2025'); await cliquer(p, /Disney/); await clic(p, '#btn-supprimer'); t.L2_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L2 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 8) };
    await ouvrirAchat(p, '05/03/2026'); await clic(p, '#btn-supprimer'); t.L3_confirmation = (await ecran(p)).slice(0, 3); await conf(p, false);
    t.L3 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 5) };
    await clic(p, '#btn-supprimer'); t.L4_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L4 = { apres: await nb(cfg), ecran: (await ecran(p)).slice(0, 5) };
    await ouvrirAchat(p, '20/03/2026'); await cliquer(p, /Albums \/ histoires/); t.L5_fiche = (await ecran(p)).slice(0, 8); await clic(p, '#btn-annuler-vente'); t.L5_confirmation = (await ecran(p)).slice(0, 3); await conf(p, true);
    t.L5 = { apres: await nb(cfg), P4a_en_stock: (await arts(cfg)).find((x) => x.date_achat === '2026-03-20' && x.rang === 1).en_stock, ecran: (await ecran(p)).slice(0, 6) };
    t.preuve = await r.preuve(p, 'CT-39-fin'); t.erreurs = o.erreurs; t.dialogues = o.dialogues; await o.fermer();
  });
  await cas('CT-40b', async (t) => {
    const o = await ouvrir('lys'); const p = o.page;
    await ouvrirAchat(p, '10/11/2025'); await clic(p, '#btn-supprimer'); await conf(p, true);
    await aller(p, 'Bilan');
    t.controles = await p.evaluate(() => [...document.querySelectorAll('select,input,button')].filter((e) => e.offsetParent).map((e) => `${e.tagName}[${e.id || e.name}]=${e.tagName === 'SELECT' ? [...e.options].map((x) => x.text).join('/') : (e.value || e.innerText || '').slice(0, 20)}`));
    const sel = p.locator('select').first();
    if (await sel.count()) { await sel.selectOption({ label: '2025' }).catch(async () => { t.selectErr = 'label 2025 absent'; }); await attendre(p, 1000); }
    else { await p.getByText(/^‹|^<|Précédent|2025/).first().click().catch(() => {}); await attendre(p, 1000); }
    t.bilan_2025 = (await ecran(p)).filter((l) => /Année|Novembre|Total|2025|Octobre|Décembre/.test(l) || /^(Dépensé|Encaissé|Bénéfice)/.test(l)).slice(0, 40);
    t.novembre = await p.evaluate(() => { const l = document.body.innerText.split('\n'); const i = l.findIndex((x) => x.trim() === 'Novembre'); return i < 0 ? null : l.slice(i, i + 4); });
    t.preuve = await r.preuve(p, 'CT-40-bilan-2025-vraie'); t.erreurs = o.erreurs; await o.fermer();
  });
  r.ecrire('lot5-us5c.json', U.R); console.log('fini');
})().catch((e) => { console.error(e); process.exit(1); });
