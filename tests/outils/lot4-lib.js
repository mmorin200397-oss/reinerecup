'use strict';
// Aides du lot 4 (bloc US-4, voir le stock) : relevé de l'écran Stock, gestes de filtre et de tri.
const L = require('./lot3-lib.js'); const { r, lignes, txt } = L;
async function vue(p) {
  const t = lignes(await txt(p));
  const iCat = t.findIndex((l) => l === 'Catégorie'); const iRech = t.findIndex((l) => l === 'Rechercher');
  const lignesRes = t.slice(iRech + 1);
  return { totaux: t.slice(t.findIndex((l) => l === 'Bilan') + 1, iCat), liste: lignesRes,
    articles: lignesRes.filter((l) => /^Acheté le /.test(l)),
    options: await p.evaluate(() => Object.fromEntries(['f-categorie', 'f-sous', 'f-marque', 'f-tri'].map((i) => [i, [...document.getElementById(i).options].map((o) => o.text)]))),
    valeurs: await p.evaluate(() => Object.fromEntries(['f-categorie', 'f-sous', 'f-marque', 'f-tri', 'f-texte'].map((i) => { const e = document.getElementById(i); return [i, e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value]; }))) };
}
async function choisir(p, sel, debut) {
  const v = await p.evaluate(([s, d]) => { const e = document.getElementById(s); const x = d === null ? e.options[0] : [...e.options].find((q) => q.text.startsWith(d)); return x ? x.value : null; }, [sel, debut]);
  if (v === null) throw new Error('option absente ' + sel + ' ' + debut);
  await p.locator('#' + sel).selectOption(v); await p.waitForTimeout(250);
}
async function texte(p, s) { await p.locator('#f-texte').fill(s); await p.waitForTimeout(400); }
async function resume(p) { const v = await vue(p); return { totaux: v.totaux, lignes: v.articles.length, articles: v.liste.filter((l) => !/^Acheté le /.test(l)), valeurs: v.valeurs, optionsSous: v.options['f-sous'], optionsMarque: v.options['f-marque'], optionsCat: v.options['f-categorie'], listeBrute: v.liste }; }
module.exports = { L, r, lignes, txt, vue, choisir, texte, resume };
