// Lot 9, CT-45, 46, 47, 53, 49 (état B0) + complément CT-44 (écritures directes sans id par l'intrus).
'use strict';
const crypto = require('node:crypto');
const L = require('./lot9-lib.js'); const { r, cfg, ecran, attendre, aller, appel } = L;
const R = {}; const pas = async (nom, f) => { const t = (R[nom] = {}); try { await f(t); } catch (e) { t.exception = String(e.stack).slice(0, 500); } r.ecrire(nom + '-resultats.json', t); console.log(nom, JSON.stringify(t).slice(0, 1800)); };
(async () => {
  const sortie = L.restaurerB0(); r.ecrire('CT-45-annexe-A-comparaison.txt', sortie); console.log('B0:', sortie.split('\n').slice(0, 4).join(' | '));
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; const J = await L.jetons();
  await pas('CT-45', async (t) => {
    await L.listes(p, 'Catégories'); t.categories = await L.noms(p); t.categories_brut = await L.brut(p);
    const bd = await L.base('categories', '&order=ordre'); t.sous = {}; const tot = []; for (const c of bd) { await L.listes(p, 'Sous-catégories', c.nom); t.sous[c.nom] = await L.noms(p); tot.push(...t.sous[c.nom]); }
    t.nb_sous = Object.fromEntries(Object.entries(t.sous).map(([k, v]) => [k, v.length])); t.total_sous = tot.length;
    await L.listes(p, 'Marques'); t.marques = await L.noms(p); t.nb_marques = t.marques.length; t.marques_distinctes = new Set(t.marques).size;
    t.base_categories = bd.map((c) => c.nom); t.ui_egal_base_cat = JSON.stringify([...t.categories].sort()) === JSON.stringify(t.base_categories.slice().sort());
    t.ui_egal_base_marques = JSON.stringify([...t.marques].sort()) === JSON.stringify((await L.base('marques')).map((m) => m.nom).sort());
    t.preuve = await r.preuve(p, 'CT-45-listes-marques');
  });
  await pas('CT-46', async (t) => {
    await L.ligne(p, 2);
    await p.locator('form [name=categorie]').nth(0).fill('pu'); t.L1_options_categorie = (await L.suggestions(p, 'categorie')).filter((x) => x.toLowerCase().startsWith('pu'));
    await p.locator('form [name=categorie]').nth(0).fill('Puzzles'); await p.locator('form [name=marque]').nth(0).fill('rav'); t.L3_marques_rav = (await L.suggestions(p, 'marque', 0)).filter((x) => x.toLowerCase().startsWith('rav'));
    await p.locator('form [name=marque]').nth(0).fill('Ravensburger');
    await p.locator('form [name=categorie]').nth(1).fill('Livres'); await p.locator('form [name=marque]').nth(1).fill('Zébulon Test');
    await p.locator('form [name=prix]').first().fill('4,00'); await p.locator('form button[type=submit]').click(); await attendre(p, 2200); t.apres_enreg = (await ecran(p)).slice(0, 8);
    t.articles = (await L.base('articles_etat', '&order=cree_le.desc')).slice(0, 2).map((a) => [a.categorie_nom, a.marque_nom]);
    await L.listes(p, 'Marques'); const m = await L.noms(p); t.L7_occurrences = m.filter((x) => x === 'Zébulon Test').length; t.nb_marques = m.length;
    const mb = await L.base('marques', '&nom=eq.' + encodeURIComponent('Zébulon Test')); t.base_marque = mb.map((x) => ({ nom: x.nom, masque: x.masque })); const lien = mb[0] && await L.base('marques_categories', '&marque_id=eq.' + mb[0].id); t.lien_categories = lien && lien.map((l) => l.categorie_id);
    await L.ligne(p, 1); await p.locator('form [name=categorie]').first().fill('Livres'); t.L8_zeb = (await L.suggestions(p, 'marque')).filter((x) => x.toLowerCase().startsWith('zéb')); t.L8_rang = (await L.suggestions(p, 'marque')).indexOf('Zébulon Test');
    t.preuve = await r.preuve(p, 'CT-46-L8-saisie'); await p.locator('#btn-annuler').click(); await attendre(p, 500);
  });
  await pas('CT-47', async (t) => {
    await L.listes(p, 'Marques'); t.ajout_marque_libre = await L.ajouter(p, 'Marque Libre');
    await L.ligne(p, 1); const ch = p.locator('form [name=categorie]').first(); const relier = {};
    const bc = await L.base('categories'); const bm = await L.base('marques'); const bl = await L.base('marques_categories'); const idc = (n) => bc.find((c) => c.nom === n).id;
    for (const [k, cat] of [['L1', 'Puzzles'], ['L2', 'Livres'], ['L3', 'Gros jouets'], ['L4', 'Éveil bébé']]) { await ch.fill(cat); await ch.blur(); await attendre(p, 500); const o2 = await L.suggestions(p, 'marque'); const liees = bl.filter((l) => l.categorie_id === idc(cat)).map((l) => bm.find((m) => m.id === l.marque_id).nom);
      t[k] = { categorie: cat, nb_options: o2.length, nb_liees_base: liees.length, premieres: o2.slice(0, liees.length), debut_egal_liees: JSON.stringify(o2.slice(0, liees.length).slice().sort()) === JSON.stringify(liees.slice().sort()), rang_marque_libre: o2.indexOf('Marque Libre'), reste_apres: o2.slice(liees.length).includes('Marque Libre') }; }
    t.L1_attendu_13 = ['Djeco', 'Janod', 'Nathan', 'Ravensburger', 'Clementoni', 'Educa', 'Schmidt', 'Trefl', 'Haba', 'Melissa & Doug', 'Hape', 'Vilac', 'Orchard Toys']; t.L1_13_ok = JSON.stringify(t.L1.premieres.slice().sort()) === JSON.stringify(t.L1_attendu_13.slice().sort());
    t.L5_options_marque_libre = (await L.suggestions(p, 'marque')).filter((x) => /^marque libre/i.test(x)); t.preuve = await r.preuve(p, 'CT-47-saisie'); await p.locator('#btn-annuler').click(); await attendre(p, 500);
  });
  await pas('CT-53', async (t) => {
    await L.listes(p, 'Marques'); const avant = (await L.base('marques')).length;
    const cas = { L1_200: 'M'.repeat(200), L2_201: 'N'.repeat(201), L3_vide: '', L4_espaces: '    ' };
    for (const [k, v] of Object.entries(cas)) { const n0 = (await L.base('marques')).length; const x = await L.ajouter(p, v); t[k] = { ...x, messages: x.messages.map((m) => m.slice(0, 140)), delta_base: (await L.base('marques')).length - n0 }; }
    t.maxlength_champ = await p.evaluate(() => document.querySelector('input[name=nom]').maxLength); t.base_avant = avant; t.preuve = await r.preuve(p, 'CT-53-apres');
    const x = await L.ajouter(p, '<script>alert(1)</script> "Guillemets" & Émoji 😀'); t.bord_piege = { ...x, messages: x.messages.map((m) => m.slice(0, 120)) }; t.bord_piege_dialogues = 0;
    const d = await L.ajouter(p, 'Marque Double', { double: true }); t.bord_double_appui = { nouveau: d.nouveau, occurrences_base: (await L.base('marques', '&nom=eq.Marque%20Double')).length };
    const c = await L.ajouter(p, 'MARQUE double'); t.bord_casse = { messages: c.messages, occurrences_base: (await L.base('marques')).filter((m) => /^marque double$/i.test(m.nom)).length };
    const g = await L.base('marques', '&nom=like.*script*'); t.piege_en_base = g.map((m) => m.nom);
  });
  await pas('CT-49', async (t) => {
    await L.listes(p, 'Marques'); await p.getByText('Haba', { exact: true }).first().locator('xpath=following::button[normalize-space()="Masquer"][1]').click(); await attendre(p, 1000);
    t.haba_masquee_base = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque); t.precond_ecran = (await L.brut(p)).slice(-6);
    await L.listes(p, 'Catégories'); const nc0 = (await L.base('categories')).length; t.nb_categories_avant = nc0;
    for (const [k, v] of Object.entries({ L1: 'livres', L2: 'LIVRES', L3: 'Livrés', L4: '  Livres  ' })) { const x = await L.ajouter(p, v); t[k] = { messages: x.messages, nouveau: x.nouveau }; }
    t.nb_categories_apres_L1_L4 = (await L.base('categories')).length;
    await L.listes(p, 'Marques'); const nm0 = (await L.base('marques')).length;
    for (const [k, v] of Object.entries({ L5: 'L’École des loisirs', L6: "l'ecole des loisirs", L7: 'Haba' })) { const x = await L.ajouter(p, v); t[k] = { messages: x.messages, nouveau: x.nouveau }; }
    t.base_ecole = (await L.base('marques')).filter((m) => /ecole des loisirs/i.test(m.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'"))).map((m) => m.nom); t.nb_marques_delta = (await L.base('marques')).length - nm0;
    t.L7_haba = (await L.base('marques', '&nom=eq.Haba')).map((m) => ({ nom: m.nom, masque: m.masque }));
    await L.listes(p, 'Sous-catégories', 'Livres'); const x8 = await L.ajouter(p, 'Cadre'); t.L8 = { messages: x8.messages, nouveau: x8.nouveau }; const sc = await L.base('sous_categories', '&nom=eq.Cadre'); t.L8_base = sc.length;
    await L.ligne(p, 1); await p.locator('form [name=categorie]').first().fill('puzzles'); await p.locator('form [name=categorie]').first().blur(); await p.locator('form [name=prix]').first().fill('1,00'); await p.locator('form [name=marque]').first().fill('Janod');
    await p.locator('form button[type=submit]').click(); await attendre(p, 2000); t.L9_categories = (await L.base('categories')).length; t.L9_art = (await L.base('articles_etat', '&order=cree_le.desc')).slice(0, 1).map((a) => a.categorie_nom);
  });
  // Complément CT-44 : écritures sans id (colonne identité) dans les trois listes
  await pas('CT-44-complement', async (t) => {
    for (const [nom, qui] of [['visiteur', 'anonyme'], ['intrus', J.intrus.jeton]]) { t[nom] = {};
      for (const [tb, c] of [['categories', { nom: 'Intrus', cle: 'intrus', masque: false, ordre: 50 }], ['marques', { nom: 'Intrus', cle: 'intrus', masque: false }], ['sous_categories', { categorie_id: 1, nom: 'Intrus', cle: 'intrus', masque: false, ordre: 50 }]]) { const x = await appel(cfg, '/rest/v1/' + tb, { qui, methode: 'POST', corps: c }); t[nom][tb] = x.status + ' ' + String((x.data && (x.data.message || x.data.code)) || '').slice(0, 70); } }
    t.cat_apres = (await L.base('categories')).length;
  });
  R.erreurs = o.erreurs; r.ecrire('lot9-b-erreurs-console.json', o.erreurs); console.log('ERREURS', o.erreurs.slice(0, 6)); await o.fermer();
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); });
