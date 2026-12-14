'use strict';
const L = require('./lot6-lib.js');
(async () => {
  const o = await L.ouvrir('lys'); const p = o.page; const out = {};
  out.accueil = await L.ecran(p); out.b0 = await L.boutons(p);
  await L.aller(p, 'Listes'); out.listes = await L.ecran(p); out.listes_b = await L.boutons(p);
  out.listes_html = await p.evaluate(() => [...document.querySelectorAll('select,input,[role=tab],[role=combobox]')].filter((e) => e.offsetParent).map((e) => e.tagName + ' ' + (e.id || '') + ' ' + (e.name || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.type || '') + ' ' + (e.maxLength || '')));
  await L.aller(p, 'Achats'); out.achats_b = await L.boutons(p);
  const nb = p.locator('button', { hasText: /Nouvel achat|Ajouter un achat|Nouveau|\+/ }).first();
  if (await nb.count()) { await nb.click(); await L.attendre(p, 900); out.form = await L.ecran(p); out.form_b = await L.boutons(p);
    out.form_champs = await p.evaluate(() => [...document.querySelectorAll('form input,form select,form textarea,form datalist')].map((e) => e.tagName + ' ' + (e.id || '') + ' name=' + (e.name || '') + ' list=' + (e.getAttribute('list') || '') + ' ' + (e.type || '') + ' ' + (e.maxLength || ''))); }
  out.erreurs = o.erreurs; require('./recette.js').ecrire('lot9-explore.json', out); console.log(JSON.stringify(out, null, 1).slice(0, 7000)); await o.fermer();
})();
