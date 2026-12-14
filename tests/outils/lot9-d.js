// Lot 9, CT-48 et CT-50 (état JR-F).
'use strict';
const L = require('./lot9-lib.js'); const { r, ecran, attendre, aller } = L;
const R = {}; const pas = async (nom, f) => { const t = (R[nom] = {}); try { t.restauration = L.restaurerJRF('JRF-lot9-avant-' + nom + '.json'); await f(t); } catch (e) { t.exception = String(e.stack).slice(0, 600); } r.ecrire(nom + '-resultats.json', t); console.log(nom, JSON.stringify(t).slice(0, 3800)); };
const DATES = ['10/11/2025', '12/01/2026', '20/03/2026', '15/06/2026', '05/03/2026'];
(async () => {
  await pas('CT-48', async (t) => {
    const o = await L.ouvrir('lys'); const p = o.page;
    t.avant_puzzles = (await L.base('articles_etat')).filter((a) => a.categorie_nom === 'Puzzles').length;
    await L.listes(p, 'Catégories'); t.L1 = { m: await L.ajouter(p, 'Vêtements') };
    await L.listes(p, 'Sous-catégories', 'Éveil bébé'); t.L2 = await L.ajouter(p, 'Bavoirs');
    await L.listes(p, 'Marques'); t.L3 = await L.ajouter(p, 'Marque Test');
    await L.ligne(p, 1); const ch = p.locator('form [name=categorie]').first(); t.L1_choix = (await L.suggestions(p, 'categorie')).includes('Vêtements'); await ch.fill('Éveil bébé'); await ch.blur(); await attendre(p, 400);
    t.L2_choix = (await L.suggestions(p, 'sous_categorie')).includes('Bavoirs'); t.L3_choix = (await L.suggestions(p, 'marque')).includes('Marque Test'); await p.locator('#btn-annuler').click(); await attendre(p, 600);
    await L.listes(p, 'Catégories'); t.L4_msg = await L.renommer(p, 'Puzzles', 'Puzzles et casse-têtes');
    const base4 = (await L.base('articles_etat')).filter((a) => /casse/.test(a.categorie_nom)); t.L4_base = base4.map((a) => a.date_achat + '#' + a.rang);
    await aller(p, 'Stock'); const st = await ecran(p); t.L4_stock = { nouveau: L.compte(st, /Puzzles et casse-têtes/), ancien: L.compte(st, /Puzzles(?! et casse)/) }; t.L4_stock_boutons = (await L.boutons(p)).slice(0, 12);
    t.L4_achats = {}; for (const d of DATES.slice(0, 4)) { const e = await L.achatTexte(p, d); t.L4_achats[d] = { nouveau: L.compte(e, /Puzzles et casse-têtes/), ancien: L.compte(e, /Puzzles(?! et casse)/) }; }
    await aller(p, 'Bilan'); const b = await ecran(p); t.L4_bilan = { nouveau: L.compte(b, /Puzzles et casse-têtes/), ancien: L.compte(b, /Puzzles(?! et casse)/), lignes: b.filter((l) => /Puzzles/.test(l)).slice(0, 4) };
    const bs = p.getByRole('button', { name: /^Statistiques$/ }); if (await bs.count()) { await bs.click(); await attendre(p, 1200); const s = await ecran(p); t.L4_stats = { nouveau: L.compte(s, /Puzzles et casse-têtes/), ancien: L.compte(s, /Puzzles(?! et casse)/) }; } t.preuve_L4 = await r.preuve(p, 'CT-48-L4-bilan');
    await L.listes(p, 'Marques'); await L.sur(p, 'Haba', 'Masquer'); t.L5_base = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    await L.ligne(p, 1); await p.locator('form [name=categorie]').first().fill('Jeux éducatifs'); t.L6_haba_propose = (await L.suggestions(p, 'marque')).includes('Haba'); await p.locator('#btn-annuler').click(); await attendre(p, 600);
    const p4d = (await L.base('articles_etat')).filter((a) => a.date_achat === '2026-03-20' && a.marque_nom === 'Haba'); t.L7_P4d_base = p4d.map((a) => a.rang + ':' + a.marque_nom);
    const e7 = await L.achatTexte(p, '20/03/2026'); t.L7_achat_haba = L.compte(e7, /Haba/); await aller(p, 'Stock'); t.L7_stock_haba = L.compte(await ecran(p), /Haba/);
    await L.listes(p, 'Marques'); t.L9_ecran_marques_bas = (await L.brut(p)).slice(-6); await L.sur(p, 'Haba', 'Réafficher'); t.L8_base = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    await L.ligne(p, 1); await p.locator('form [name=categorie]').first().fill('Jeux éducatifs'); t.L8_haba_propose = (await L.suggestions(p, 'marque')).includes('Haba'); await p.locator('#btn-annuler').click(); await attendre(p, 600);
    await L.listes(p, 'Sous-catégories', 'Livres'); t.L10_msg_BD = await L.renommer(p, 'BD', 'Bandes dessinées'); await L.listes(p, 'Marques'); t.L10_msg_Dupuis = await L.renommer(p, 'Dupuis', 'Éditions Dupuis');
    const bd = (await L.base('articles_etat')).filter((a) => a.sous_categorie_nom === 'Bandes dessinées' || a.marque_nom === 'Éditions Dupuis'); t.L10_base = bd.map((a) => a.date_achat + '#' + a.rang + ' ' + a.sous_categorie_nom + '/' + a.marque_nom + ' stock=' + a.en_stock);
    await aller(p, 'Stock'); const s10 = await ecran(p); t.L10_stock = { bd: L.compte(s10, /Bandes dessinées/), dupuis: L.compte(s10, /Éditions Dupuis/), ancien: L.compte(s10, /(^|[^a-zé])BD|(^|\s)Dupuis/) };
    t.L10_achats = {}; for (const d of ['10/11/2025', '20/03/2026', '15/06/2026']) { const e = await L.achatTexte(p, d); t.L10_achats[d] = { bd: L.compte(e, /Bandes dessinées/), dupuis: L.compte(e, /Éditions Dupuis/), ancien: L.compte(e, /(^|[^a-zé])BD\b|(^|\s)Dupuis/) }; }
    await L.achatTexte(p, '10/11/2025'); const lg = p.locator('button', { hasText: /Bandes dessinées|Éditions Dupuis/ }).first(); if (await lg.count()) { await lg.click(); await attendre(p, 900); t.L10_fiche_P1b = await ecran(p); t.preuve_L10 = await r.preuve(p, 'CT-48-L10-fiche'); }
    t.cles_stockage = L.CLES; t.erreurs = o.erreurs; await o.fermer();
  });
  await pas('CT-50', async (t) => {
    const o = await L.ouvrir('lys'); const p = o.page; const nb = async () => ({ cat: (await L.base('categories')).length, art: (await L.base('articles_etat')).map((a) => a.categorie_nom + '|' + a.marque_nom + '|' + a.sous_categorie_nom).sort().join(';') });
    const avant = await nb(); await L.listes(p, 'Marques'); await L.sur(p, 'Haba', 'Masquer'); t.haba = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    await L.listes(p, 'Catégories'); t.L1 = await L.renommer(p, 'Livres', 'Puzzles'); await L.listes(p, 'Catégories'); t.L2 = (await L.renommer(p, 'Livres', 'PUZZLÉS'));
    const e1 = await ecran(p); t.apres_L1_L2 = { formulaire_ouvert: (await L.boutons(p)).some((b) => /annuler-renommer/.test(b)) }; if (t.apres_L1_L2.formulaire_ouvert) await p.locator('#btn-annuler-renommer').click();
    await L.listes(p, 'Marques'); t.L3 = await L.renommer(p, 'Dupuis', 'Haba'); if ((await L.boutons(p)).some((b) => /annuler-renommer/.test(b))) await p.locator('#btn-annuler-renommer').click();
    await L.listes(p, 'Catégories'); t.L4 = await L.renommer(p, 'Livres', 'LIVRES'); t.L4_base = (await L.base('categories')).filter((c) => /^livres$/i.test(c.nom)).map((c) => c.nom);
    await L.listes(p, 'Sous-catégories', 'Puzzles'); t.L5 = await L.renommer(p, 'Cadre', '100 à 500 pièces'); if ((await L.boutons(p)).some((b) => /annuler-renommer/.test(b))) await p.locator('#btn-annuler-renommer').click();
    const apres = await nb(); t.categories = [avant.cat, apres.cat]; t.articles_inchanges = avant.art.replace(/Livres/g, 'LIVRES') === apres.art.replace(/Livres/g, 'LIVRES'); t.dupuis_existe = (await L.base('marques', '&nom=eq.Dupuis')).length; t.cadre_existe = (await L.base('sous_categories', '&nom=eq.Cadre')).length;
    t.preuve = await r.preuve(p, 'CT-50-apres'); t.erreurs = o.erreurs; await o.fermer();
  });
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); });
