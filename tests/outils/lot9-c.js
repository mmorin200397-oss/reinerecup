// Lot 9 : reprise CT-47, CT-49 (messages), CT-53 L3-L4 ; sonde de l'écran Renommer. État B0.
'use strict';
const L = require('./lot9-lib.js'); const { r, ecran, attendre } = L;
const MSG = /Déjà|existe|Indique|dépasser|caractères|vide|invalide/i;
const R = {}; const pas = async (nom, f) => { const t = (R[nom] = {}); try { await f(t); } catch (e) { t.exception = String(e.stack).slice(0, 600); } r.ecrire(nom + '-resultats-c.json', t); console.log(nom, JSON.stringify(t).slice(0, 2600)); };
const essai = async (p, liste, cat, nom) => { await L.listes(p, liste, cat); const x = await L.ajouter(p, nom); return (await ecran(p)).filter((l) => MSG.test(l)); };
(async () => {
  console.log('B0:', L.restaurerB0().split('\n').slice(0, 3).join(' | '));
  let o = await L.ouvrir('lys'); let p = o.page;
  await pas('CT-49-c', async (t) => {
    await L.listes(p, 'Marques'); await p.getByText('Haba', { exact: true }).first().locator('xpath=following::button[normalize-space()="Masquer"][1]').click(); await attendre(p, 1000);
    t.haba = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    const n0 = (await L.base('categories')).length;
    for (const [k, v] of Object.entries({ L1: 'livres', L2: 'LIVRES', L3: 'Livrés', L4: '  Livres  ' })) t[k] = await essai(p, 'Catégories', null, v);
    t.cat_apres = [n0, (await L.base('categories')).length];
    const m0 = (await L.base('marques')).length;
    for (const [k, v] of Object.entries({ L5: 'L’École des loisirs', L6: "l'ecole des loisirs" })) t[k] = await essai(p, 'Marques', null, v);
    t.marques_delta_L5_L6 = (await L.base('marques')).length - m0;
    t.L7 = await essai(p, 'Marques', null, 'Haba'); t.L7_base = (await L.base('marques', '&nom=eq.Haba')).map((m) => m.masque);
    t.L8 = await essai(p, 'Sous-catégories', 'Livres', 'Cadre'); t.L8_base = (await L.base('sous_categories')).filter((s) => s.nom === 'Cadre').length;
    t.L8_doublon_meme_cat = await essai(p, 'Sous-catégories', 'Livres', 'cadre');
    await L.ligne(p, 1); const ch = p.locator('form [name=categorie]').first(); await ch.fill('puzzles'); await ch.blur(); await p.locator('form [name=prix]').first().fill('1,00'); await p.locator('form [name=marque]').first().fill('Janod');
    await p.locator('form button[type=submit]').click(); await attendre(p, 2000); t.L9 = { categories: (await L.base('categories')).length, article: (await L.base('articles_etat', '&order=cree_le.desc')).slice(0, 1).map((a) => a.categorie_nom) };
  });
  await pas('CT-53-c', async (t) => { t.L3 = await essai(p, 'Marques', null, ''); t.L4 = await essai(p, 'Marques', null, '    '); t.L2 = await essai(p, 'Marques', null, 'N'.repeat(201)); t.base_delta = (await L.base('marques')).length;
    t.categorie_200 = await essai(p, 'Catégories', null, 'C'.repeat(200)); t.sous_201 = await essai(p, 'Sous-catégories', 'Livres', 'S'.repeat(201)); });
  await pas('CT-47-c', async (t) => {
    await L.listes(p, 'Marques'); t.ajout = (await L.ajouter(p, 'Marque Libre')).nouveau;
    await L.ligne(p, 1); const ch = p.locator('form [name=categorie]').first();
    const bc = await L.base('categories'); const bm = await L.base('marques'); const bl = await L.base('marques_categories'); const idc = (n) => bc.find((c) => c.nom === n).id;
    for (const [k, cat] of [['L1', 'Puzzles'], ['L2', 'Livres'], ['L3', 'Gros jouets'], ['L4', 'Éveil bébé']]) { await ch.fill(cat); await ch.blur(); await attendre(p, 500); const o2 = await L.suggestions(p, 'marque'); const liees = bl.filter((l) => l.categorie_id === idc(cat)).map((l) => bm.find((m) => m.id === l.marque_id).nom);
      t[k] = { categorie: cat, nb_options: o2.length, nb_liees_base: liees.length, premieres: o2.slice(0, liees.length), debut_egal_liees: JSON.stringify(o2.slice(0, liees.length).slice().sort()) === JSON.stringify(liees.slice().sort()), rang_marque_libre: o2.indexOf('Marque Libre') }; }
    const att = ['Djeco', 'Janod', 'Nathan', 'Ravensburger', 'Clementoni', 'Educa', 'Schmidt', 'Trefl', 'Haba', 'Melissa & Doug', 'Hape', 'Vilac', 'Orchard Toys']; t.L1_13_ok = JSON.stringify(t.L1.premieres.slice().sort()) === JSON.stringify(att.slice().sort());
    await ch.fill('Puzzles'); await ch.blur(); t.L5_apres_retour_puzzles = (await L.suggestions(p, 'marque')).filter((x) => /^marque libre/i.test(x)); t.preuve = await r.preuve(p, 'CT-47-saisie');
  });
  await pas('sonde-renommer', async (t) => {
    await L.listes(p, 'Marques'); await p.getByText('Dupuis', { exact: true }).first().locator('xpath=following::button[normalize-space()="Renommer"][1]').click(); await attendre(p, 800);
    t.ecran = (await ecran(p)).slice(0, 12); t.boutons = await L.boutons(p); t.champs = await p.evaluate(() => [...document.querySelectorAll('input,select,textarea')].filter((e) => e.offsetParent).map((e) => e.tagName + ' name=' + e.name + ' id=' + e.id + ' val=' + e.value)); t.dialogues = o.dialogues;
  });
  r.ecrire('lot9-c-erreurs-console.json', { erreurs: o.erreurs, dialogues: o.dialogues }); console.log('ERR', o.erreurs.slice(0, 5), o.dialogues); await o.fermer();
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); });
