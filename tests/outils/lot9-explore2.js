'use strict';
const L = require('./lot6-lib.js');
(async () => {
  const o = await L.ouvrir('lys'); const p = o.page; const out = {};
  await L.aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await L.attendre(p, 800);
  await p.locator('#btn-ligne').click(); await L.attendre(p, 600);
  out.ligne = await L.ecran(p);
  out.champs = await p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea,datalist')].map((e) => e.tagName + ' id=' + e.id + ' name=' + (e.name || '') + ' list=' + (e.getAttribute('list') || '') + ' ' + (e.type || '') + ' ' + (e.maxLength || '') + (e.tagName === 'DATALIST' ? ' n=' + e.options.length : '')));
  await p.locator('#btn-annuler').click(); await L.attendre(p, 600);
  await L.aller(p, 'Listes');
  await p.getByRole('button', { name: /^Sous-catégories$/ }).click(); await L.attendre(p, 800);
  out.sous = await L.ecran(p).then((e) => e.slice(0, 14));
  out.sous_champs = await p.evaluate(() => [...document.querySelectorAll('select,input')].filter((e) => e.offsetParent).map((e) => e.tagName + ' id=' + e.id + ' name=' + e.name + ' ' + [...(e.options || [])].map((x) => x.text).join('|')));
  await p.getByRole('button', { name: /^Marques$/ }).click(); await L.attendre(p, 800);
  out.marques = await L.ecran(p).then((e) => e.slice(0, 14));
  out.marques_b = await L.boutons(p).then((b) => b.slice(0, 14));
  out.dom_listes = await p.evaluate(() => document.querySelector('main, #contenu, body').innerHTML.slice(0, 1800));
  out.erreurs = o.erreurs; require('./recette.js').ecrire('lot9-explore2.json', out); console.log(JSON.stringify(out, null, 1).slice(0, 6500)); await o.fermer();
})();
