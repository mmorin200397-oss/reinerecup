// Lot 5, bloc US-5 (CT-36 à CT-42). Boîte noire : écran et lectures de la base (dev). Chaque cas repart de JR-F.
'use strict';
const L3 = require('./lot3-lib.js');
const { r, lignes, txt, S } = L3;
const ent = /^(Reines Récup|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/;
const ecran = async (p) => lignes(await txt(p)).filter((l) => !ent.test(l));
const boutons = (p) => p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => (b.id ? '#' + b.id + ':' : '') + b.innerText.trim().replace(/\n/g, ' / ').slice(0, 50)).filter((t) => !/^(Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(t)));
const attendre = (p, ms = 900) => p.waitForTimeout(ms);
const aller = async (p, nom) => { await p.getByRole('button', { name: new RegExp('^' + nom + '$') }).click(); await attendre(p, 900); };
const ouvrirAchat = async (p, date) => { await aller(p, 'Achats'); await p.getByText(date).first().click(); await attendre(p); };
const cliquer = async (p, motif) => { await p.locator('button', { hasText: motif }).first().click(); await attendre(p); };
const form = async (p, n, v) => p.locator(`form [name=${n}]`).first().fill(v);
const enregistrer = async (p, double = false) => { const b = p.locator('form button[type=submit]'); if (double) await b.dblclick(); else await b.click(); await attendre(p, 1700); };
const achats = async (cfg) => (await S(cfg, '/rest/v1/achats?select=*&order=date_achat&limit=1000')).data;
const arts = async (cfg) => (await S(cfg, '/rest/v1/articles_etat?select=*&order=date_achat,rang&limit=1000')).data;
const profils = async (cfg) => (await S(cfg, '/rest/v1/profils?select=*')).data;
const R = {};
const cas = async (nom, f) => { const t = {}; R[nom] = t; t.jrf = L3.restaurerJRF(); try { await f(t); } catch (e) { t.exception = String(e.message).slice(0, 400); } r.ecrire(`${nom}-retest-resultats.json`, t); };
const ouvrir = async (compte) => { const o = await r.ouvrir({ compte }); o.dialogues = []; o.page.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); }); return o; };
module.exports = { L3, r, lignes, txt, S, ecran, boutons, attendre, aller, ouvrirAchat, cliquer, form, enregistrer, achats, arts, profils, cas, ouvrir, R };

if (require.main === module) (async () => {
  const cfg = r.configDev();
  const pr = await profils(cfg); const nom = (id) => (pr.find((x) => x.id === id) || {}).prenom || id;
  // ---------------- CT-36
  await cas('CT-36', async (t) => {
    const o = await ouvrir('lea'); const p = o.page;
    await ouvrirAchat(p, '10/11/2025'); t.avant = await ecran(p);
    await cliquer(p, /Modifier l.achat/); t.formulaire = await ecran(p);
    await form(p, 'prix', '33,00'); await enregistrer(p);
    t.apres_enregistrement = await ecran(p);
    await ouvrirAchat(p, '10/11/2025'); t.relu = await ecran(p); t.preuve_achat = await r.preuve(p, 'CT-36-achat-P1-apres');
    const a = (await achats(cfg)).find((x) => x.date_achat === '2025-11-10'); t.base_achat = { prix_centimes: a.prix_centimes, cree_par: nom(a.cree_par), modifie_par: nom(a.modifie_par), modifie_le: a.modifie_le, cree_le: a.cree_le, colonnes: Object.keys(a) };
    t.couts = (await arts(cfg)).filter((x) => x.date_achat === '2025-11-10').map((x) => x.cout_centimes);
    await aller(p, 'Stock'); t.stock = (await ecran(p)).slice(0, 4);
    t.tables_historique = (await S(cfg, '/rest/v1/?')).status;
    t.erreurs = o.erreurs; t.dialogues = o.dialogues; await o.fermer();
  });
  // ---------------- CT-37
  await cas('CT-37', async (t) => {
    const o = await ouvrir('lys'); const p = o.page;
    await ouvrirAchat(p, '10/11/2025'); await cliquer(p, /Disney/); t.fiche_avant = await ecran(p);
    await cliquer(p, /Modifier la vente/); await form(p, 'prix', '13,00'); await enregistrer(p); t.apres_vente = await ecran(p);
    await cliquer(p, /Modifier l.article/); await form(p, 'sous_categorie', 'BD'); await enregistrer(p); t.apres_article = await ecran(p);
    t.preuve_P1a = await r.preuve(p, 'CT-37-fiche-P1a');
    t.base_P1a = (await arts(cfg)).find((x) => x.date_achat === '2025-11-10' && x.rang === 1);
    t.sortie_P1a = (await L3.sorties(cfg)).filter((s) => s.prix_centimes === 1300);
    // P3a donné
    await ouvrirAchat(p, '05/03/2026'); t.achat_P3 = await ecran(p); t.boutons_P3 = await boutons(p);
    await cliquer(p, /Lego|Briques/); t.fiche_P3a_avant = await ecran(p); t.boutons_fiche_P3a = await boutons(p);
    await cliquer(p, /Modifier la sortie|Modifier la vente|Modifier/);
    t.form_sortie = await ecran(p);
    await form(p, 'date_sortie', '2026-05-03'); await enregistrer(p); t.fiche_P3a_apres_date = await ecran(p);
    t.sortie_P3a_base = (await L3.sorties(cfg)).filter((s) => s.motif === 'donne');
    t.boutons_apres = await boutons(p);
    await cliquer(p, /Annuler (la sortie|le don|la vente)/); t.confirmation_annul = await ecran(p); t.boutons_confirm = await boutons(p);
    const oui = p.locator('button', { hasText: /^Oui/ }).first(); if (await oui.count()) { await oui.click(); await attendre(p, 1500); }
    t.apres_annulation = await ecran(p);
    t.sorties_apres = (await L3.sorties(cfg)).length; t.P3a_en_stock = (await arts(cfg)).find((x) => x.date_achat === '2026-03-05').en_stock;
    await aller(p, 'Stock'); t.stock = (await ecran(p)).slice(0, 4);
    t.erreurs = o.erreurs; t.dialogues = o.dialogues; await o.fermer();
  });
  // ---------------- CT-38
  await cas('CT-38', async (t) => {
    const o = await ouvrir('lys'); const p = o.page;
    await L3.allerStock(p); t.stock_avant = (await ecran(p)).slice(0, 3);
    const v = await L3.vendre(p, cfg, /Lucky Luke/, { prix: '12,00' }); t.vente = v.haut.slice(0, 8); t.boutons_banniere = await boutons(p);
    await cliquer(p, /Annuler cette vente/); t.apres_clic = await ecran(p).then((e) => e.slice(0, 10)); t.boutons_conf = await boutons(p);
    const oui = p.locator('button', { hasText: /^Oui/ }).first(); if (await oui.count()) { await oui.click(); await attendre(p, 1500); }
    t.apres_annulation = (await ecran(p)).slice(0, 8);
    await L3.allerStock(p); t.stock_apres = (await ecran(p)).slice(0, 3); t.P4b_en_stock = (await arts(cfg)).find((x) => x.detail && /Lucky/.test(x.detail)).en_stock;
    t.sorties_apres_1 = (await L3.sorties(cfg)).length;
    // 3) vendre P5b, annuler depuis la fiche
    const v2 = await L3.vendre(p, cfg, /BD · Dupuis[\s\S]*15\/06\/2026/, { prix: '5,00' }); t.vente2 = v2.haut.slice(0, 4);
    await ouvrirAchat(p, '15/06/2026'); await cliquer(p, /BD/); t.fiche_P5b = await ecran(p);
    await cliquer(p, /Annuler la vente/); t.conf_fiche = (await ecran(p)).slice(0, 10); t.boutons_conf2 = await boutons(p);
    const oui2 = p.locator('button', { hasText: /^Oui/ }).first(); if (await oui2.count()) { await oui2.click(); await attendre(p, 1500); }
    t.apres_fiche = (await ecran(p)).slice(0, 8);
    await L3.allerStock(p); t.stock_fin = (await ecran(p)).slice(0, 3); t.sorties_fin = (await L3.sorties(cfg)).length;
    t.erreurs = o.erreurs; t.dialogues = o.dialogues; await o.fermer();
  });
  console.log('suite : voir fichiers *-retest-resultats.json');
  r.ecrire('lot5-us5-partie1.json', R);
  console.log(JSON.stringify(R, null, 1).slice(0, 14000));
})().catch((e) => { console.error(e); process.exit(1); });
