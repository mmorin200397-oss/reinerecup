'use strict';
const L = require('./lot6-lib.js'); const { r, ecran, attendre, aller } = L;
(async () => {
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page;
  await aller(p, 'Bilan'); await attendre(p, 1200);
  console.log(await p.evaluate(() => [...document.querySelectorAll('svg')].map((s) => s.outerHTML.slice(0, 1800)).join('\n----\n')));
  console.log('CONTEXTE', await p.evaluate(() => { const s = document.querySelector('svg[aria-label]'); const n = s.parentElement; return n.outerHTML.replace(/<svg[\s\S]*<\/svg>/, '<SVG/>').slice(0, 800); }));
  console.log('bars', await p.evaluate(() => { const e = [...document.querySelectorAll('*')].find((x) => x.children.length === 0 && x.textContent.trim() === 'Livres'); return e && e.closest('li,div,tr').outerHTML.slice(0, 700); }));
  await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(p, 1200);
  console.log('JOURS', await p.evaluate(() => document.querySelector('#stat-jours').outerHTML + '||' + document.querySelector('#stat-jours').parentElement.outerHTML.slice(0, 600)));
  console.log('AVANT', (await ecran(p)).filter((l) => /Stock qui dort|articles ·/.test(l)).join(' | '));
  await p.fill('#stat-jours', '101'); await attendre(p, 600);
  console.log('APRES fill 101', (await ecran(p)).filter((l) => /articles ·|Veuillez|entre|nombre/i.test(l)).join(' | '), await p.inputValue('#stat-jours'));
  console.log(o.erreurs); await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
