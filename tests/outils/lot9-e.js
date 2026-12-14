// Lot 9, CT-51, CT-52 (JR-F) puis bords de renommage et restauration de fin de lot.
'use strict';
const L = require('./lot9-lib.js'); const { r, ecran, attendre, aller } = L;
const R = {}; const SEUL = process.argv.slice(2); const pas = async (nom, f, restaurer = true) => { if (SEUL.length && !SEUL.includes(nom)) return; const t = (R[nom] = {}); try { if (restaurer) t.restauration = L.restaurerJRF('JRF-lot9-avant-' + nom + '.json'); await f(t); } catch (e) { t.exception = String(e.stack).slice(0, 600); } r.ecrire(nom + '-resultats.json', t); console.log(nom, JSON.stringify(t).slice(0, 3600)); };
(async () => {
  await pas('CT-51', async (t) => {
    const J = await L.jetons(); const o = await L.ouvrir('lys'); const p = o.page;
    const pz = (await L.base('categories')).find((c) => c.nom === 'Puzzles'); const sc0 = (await L.base('sous_categories')).filter((s) => s.categorie_id === pz.id);
    const x = await L.RPC('masquer_element', { p_id: pz.id, p_liste: 'categorie', p_masque: true }, J.lys.jeton); t.L1 = { status: x.status, data: JSON.stringify(x.data).slice(0, 150) };
    t.L1_base = (await L.base('categories', '&nom=eq.Puzzles')).map((c) => c.masque);
    if (t.L1.status >= 300 || !t.L1_base[0]) { t.non_joue = 'H-43 réfutée : la base refuse de masquer la catégorie'; await o.fermer(); return; }
    t.sous_masquees_eux_memes = (await L.base('sous_categories')).filter((s) => s.categorie_id === pz.id && s.masque).length;
    await L.ligne(p, 1); const ch = p.locator('form [name=categorie]').first(); t.L2_categories = await L.suggestions(p, 'categorie'); await ch.fill('Puzzles'); await ch.blur(); await attendre(p, 500); t.L2_sous_de_puzzles = await L.suggestions(p, 'sous_categorie');
    await ch.fill('Livres'); await ch.blur(); await attendre(p, 400); t.L2_temoin_livres = (await L.suggestions(p, 'sous_categorie')).length; await p.locator('#btn-annuler').click(); await attendre(p, 500);
    await aller(p, 'Stock'); const st = await ecran(p); t.L3_stock_puzzles = L.compte(st, /Puzzles/); t.L3_stock_boutons = (await L.boutons(p)).filter((b) => /Puzzles|Tout|Filtre/i.test(b)).slice(0, 6);
    await aller(p, 'Bilan'); t.L3_bilan = L.compte(await ecran(p), /Puzzles/); const bs = p.getByRole('button', { name: /^Statistiques$/ }); if (await bs.count()) { await bs.click(); await attendre(p, 1200); t.L3_stats = L.compte(await ecran(p), /Puzzles/); }
    t.L3_base_articles_puzzles = (await L.base('articles_etat')).filter((a) => a.categorie_nom === 'Puzzles').length; t.preuve_L3 = await r.preuve(p, 'CT-51-L3-stats');
    await L.listes(p, 'Sous-catégories'); t.L4_options = await p.locator('#l-cat option').allInnerTexts(); t.L4_ecran = (await L.brut(p)).slice(0, 6); await L.listes(p, 'Sous-catégories', 'Puzzles (masquée)'); t.L4_sous_visibles = (await L.noms(p)).length;
    await L.listes(p, 'Catégories'); t.L5_ecran_bas = (await L.brut(p)).slice(-5); const re = p.getByText('Puzzles', { exact: true }).first().locator('xpath=following::button[normalize-space()="Réafficher"][1]'); if (await re.count()) { await re.click(); await attendre(p, 1100); t.L5_par_ecran = true; } else { await L.RPC('masquer_element', { p_id: pz.id, p_liste: 'categorie', p_masque: false }, J.lys.jeton); t.L5_par_ecran = false; }
    t.L5_base = (await L.base('categories', '&nom=eq.Puzzles')).map((c) => c.masque);
    await L.ligne(p, 1); const c2 = p.locator('form [name=categorie]').first(); t.L6_categories_ok = (await L.suggestions(p, 'categorie')).includes('Puzzles'); await c2.fill('Puzzles'); await c2.blur(); await attendre(p, 500); t.L6_sous = (await L.suggestions(p, 'sous_categorie')).length; t.sous_attendues = sc0.length; await p.locator('#btn-annuler').click();
    t.erreurs = o.erreurs; await o.fermer();
  });
  await pas('CT-52', async (t) => {
    const o = await L.ouvrir('lys'); const p = o.page; await L.listes(p, 'Marques'); await L.sur(p, 'Dupuis', 'Masquer'); await L.sur(p, 'Haba', 'Masquer'); t.masquees = (await L.base('marques')).filter((m) => m.masque).map((m) => m.nom);
    const art = (await L.base('articles_etat')).filter((a) => a.date_achat === '2026-03-20' && a.marque_nom === 'Dupuis'); t.P4b_base_avant = art.map((a) => a.rang + ':' + a.marque_nom + ':' + a.detail);
    await L.U.ouvrirAchat(p, '20/03/2026'); await p.locator('button', { hasText: /Dupuis/ }).first().click(); await attendre(p, 800); await p.locator('button', { hasText: /Modifier l.article/ }).first().click(); await attendre(p, 800);
    t.L1_champs = await p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea')].map((e) => e.name + '=' + e.value)); await p.locator('form [name=detail]').first().fill('Détail corrigé L1'); await p.locator('form button[type=submit]').click(); await attendre(p, 1600);
    t.L1_base = (await L.base('articles_etat')).filter((a) => a.date_achat === '2026-03-20' && a.detail === 'Détail corrigé L1').map((a) => a.marque_nom); t.L1_dupuis_masque = (await L.base('marques', '&nom=eq.Dupuis')).map((m) => m.masque); t.L1_ecran = (await ecran(p)).slice(0, 6);
    await p.locator('button', { hasText: /Modifier l.article/ }).first().click().catch(() => {}); await attendre(p, 800); const f = p.locator('form [name=marque]'); if (await f.count()) { await f.first().fill('Haba'); await p.locator('form button[type=submit]').click(); await attendre(p, 1600); }
    t.L2_base = (await L.base('articles_etat')).filter((a) => a.date_achat === '2026-03-20' && a.detail === 'Détail corrigé L1').map((a) => a.marque_nom); t.L2_haba_masque = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    await L.listes(p, 'Marques'); const b = await L.brut(p); t.L3_masques_section = b.slice(b.lastIndexOf('Masqués')); t.L3_dupuis_masque = (await L.base('marques', '&nom=eq.Dupuis')).map((m) => m.masque); t.preuve = await r.preuve(p, 'CT-52-L3'); t.erreurs = o.erreurs; await o.fermer();
  });
  await pas('bords-renommage', async (t) => {
    const A = await L.ouvrir('lys'); const B = await L.ouvrir('lea'); const ids = (await L.base('marques', '&nom=eq.Asmodee'))[0].id;
    for (const o of [A, B]) { await L.listes(o.page, 'Marques'); await o.page.getByText('Asmodee', { exact: true }).first().locator('xpath=following::button[normalize-space()="Renommer"][1]').click(); await attendre(o.page, 500); }
    await A.page.locator('input[name=nom]').nth(1).fill('Asmodee Lys'); await B.page.locator('input[name=nom]').nth(1).fill('Asmodee Léa');
    await Promise.all([A.page, B.page].map((pg) => pg.getByRole('button', { name: /^Enregistrer$/ }).click())); await attendre(A.page, 2000);
    t.concurrent_base = (await L.base('marques')).filter((m) => /^Asmodee/.test(m.nom)).map((m) => m.id + ':' + m.nom); t.concurrent_ecran_lys = (await L.messages(A.page)); t.concurrent_ecran_lea = (await L.messages(B.page));
    t.lys_liste_avant_rafraichir = (await L.noms(A.page)).filter((n) => /^Asmodee/.test(n)); await B.page.locator('#btn-rafraichir').click(); await attendre(B.page, 1500); t.apres_rafraichir_lea = (await L.noms(B.page)).filter((n) => /^Asmodee/.test(n));
    const p = A.page; await L.listes(p, 'Marques'); await p.getByText('Auzou', { exact: true }).first().locator('xpath=following::button[normalize-space()="Renommer"][1]').click(); await attendre(p, 500); await p.locator('input[name=nom]').nth(1).fill('Auzou en cours'); await p.reload(); await attendre(p, 1800);
    t.reload_base = (await L.base('marques')).filter((m) => /^Auzou/.test(m.nom)).map((m) => m.nom); await L.listes(p, 'Marques'); t.reload_ecran = (await L.noms(p)).filter((n) => /^Auzou/.test(n)); t.reload_formulaire_ouvert = (await L.boutons(p)).some((b) => /annuler-renommer/.test(b));
    await L.listes(p, 'Marques'); t.renommer_201 = await L.renommer(p, 'Auzou', 'Z'.repeat(201)); await L.listes(p, 'Marques'); t.renommer_vide = await L.renommer(p, 'Auzou', '   '); await L.listes(p, 'Marques'); t.renommer_piege = await L.renommer(p, 'Auzou', '<img src=x onerror=alert(1)> "q"');
    t.piege_ecran = (await L.noms(p)).filter((n) => /img/.test(n)); t.dialogues = A.dialogues; t.erreurs = { A: A.erreurs, B: B.erreurs }; await A.fermer(); await B.fermer();
  });
  await pas('CT-50', async (t) => {
    const o = await L.ouvrir('lys'); const p = o.page; const nb = async () => ({ cat: (await L.base('categories')).length, art: (await L.base('articles_etat')).map((a) => a.categorie_nom + '|' + a.marque_nom + '|' + a.sous_categorie_nom).sort().join(';') });
    const avant = await nb(); await L.listes(p, 'Marques'); await L.sur(p, 'Haba', 'Masquer'); t.haba = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    await L.listes(p, 'Catégories'); t.L1 = await L.renommer(p, 'Livres', 'Puzzles');
    await L.listes(p, 'Marques'); await L.listes(p, 'Catégories'); t.L2 = await L.renommer(p, 'Livres', 'PUZZLÉS');
    await L.listes(p, 'Marques'); t.L3 = await L.renommer(p, 'Dupuis', 'Haba');
    await L.listes(p, 'Catégories'); t.L4 = await L.renommer(p, 'Livres', 'LIVRES'); t.L4_base = (await L.base('categories')).filter((c) => /^livres$/i.test(c.nom)).map((c) => c.nom);
    await L.listes(p, 'Sous-catégories', 'Puzzles'); t.L5 = await L.renommer(p, 'Cadre', '100 à 500 pièces');
    const apres = await nb(); t.categories = [avant.cat, apres.cat]; t.articles_inchanges = avant.art.replace(/Livres/g, 'LIVRES') === apres.art.replace(/Livres/g, 'LIVRES'); t.dupuis_existe = (await L.base('marques', '&nom=eq.Dupuis')).length; t.cadre_existe = (await L.base('sous_categories', '&nom=eq.Cadre')).length; t.haba_existe = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    t.preuve = await r.preuve(p, 'CT-50-apres'); t.erreurs = o.erreurs; await o.fermer();
  });
  console.log('FIN-DE-LOT', L.restaurerJRF('JRF-fin-lot9.json'));
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); });
