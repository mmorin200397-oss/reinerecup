'use strict';
// Lot 13a : CT-93 reprise de L1 (filtre) et L2 (Achats, « Voir plus » jusqu'au bout), comptage dans le DOM (le premier passage comptait des lignes de texte dédoublonnées). Volume déjà chargé.
const K = require('./lot13a-lib.js');
const { r, ecran, attendre, aller, fs, etape } = K;
const path = require('node:path');
const sans = (s) => String(s).replace(/[\s  ]/g, '').replace(/[−–]/g, '-');
setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 280000);
(async () => {
  const R = {}; const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; await p.locator('#stock-resume').waitFor({ timeout: 90000 }); await attendre(p, 800);
  const art = (await K.fs.readFileSync(path.join(r.RACINE, '_local', '2026-12-14-recette', 'CT-93-export-Articles.csv'), 'utf8')).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(';'));
  const attendu = art.filter((a) => a[2] === 'Livres' && a[8] === 'en stock'); const somme = attendu.reduce((s, a) => s + Math.round(parseFloat(a[7].replace(',', '.')) * 100), 0);
  await etape(R, 'L1filtre', async () => {
    await aller(p, 'Stock'); await attendre(p, 800);
    const lab = await p.getByLabel('Catégorie').first().evaluate((s) => [...s.options].map((o) => o.text).find((t) => t.startsWith('Livres')));
    await p.getByLabel('Catégorie').first().selectOption({ label: lab }); await attendre(p, 1000);
    const e = (await ecran(p)).filter((l) => /article/.test(l) && /€/.test(l)).slice(0, 4);
    const nb = await p.locator('.stock-article').count(); let clics = 0; while (clics < 20) { const b = p.getByRole('button', { name: /Voir plus/ }); if (!(await b.count())) break; await b.first().click(); clics++; await attendre(p, 400); }
    const fin = await p.locator('.stock-article').count();
    return { option: lab, lignesTotaux: e, attendu: `${attendu.length} articles, ${(somme / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 })} €`, hautOK: sans(e.join('|')).includes(sans(`${attendu.length}articles`)) && sans(e.join('|')).includes(sans((somme / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2 }))), premierePage: nb, cartesApresVoirPlus: fin, attenduCartes: attendu.length, voirPlusOK: fin === attendu.length };
  });
  await etape(R, 'L2achats', async () => {
    await aller(p, 'Achats'); await attendre(p, 1000);
    const compte = () => p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^\d+ articles?$/.test(e.textContent.trim())).length);
    const pas = [await compte()]; let clics = 0;
    while (clics < 30) { const b = p.getByRole('button', { name: /Voir plus/ }); if (!(await b.count())) break; const avant = pas[pas.length - 1]; await b.first().click(); clics++;
      for (let k = 0; k < 15; k++) { await attendre(p, 200); if ((await compte()) > avant) break; } pas.push(await compte()); }
    const fin = pas[pas.length - 1]; const dates = await p.evaluate(() => [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^\d{2}\/\d{2}\/\d{4}$/.test(e.textContent.trim())).length);
    return { clics, pas, achatsAffiches: fin, lignesDate: dates, attendu: 500 + 0, ok: fin === 500, boutonVoirPlusRestant: await p.getByRole('button', { name: /Voir plus/ }).count() };
  });
  R.erreurs = o.erreurs.slice(-10); await o.fermer(); r.ecrire('CT-93-reprise-L1-L2.json', R); console.log(JSON.stringify(R)); process.exit(0);
})().catch((e) => { console.log('ERREUR', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(1); });
