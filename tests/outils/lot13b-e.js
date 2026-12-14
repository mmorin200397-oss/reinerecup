'use strict';
// Lot 13b : CT-123 L5, complément : sous ?verre, fond réel des zones de contenu (listes, montants, formulaires) : couche translucide ou flou ?
const r = require('./recette.js');
const garde = setTimeout(() => { console.log('DELAI'); process.exit(2); }, 100000);
const MES = () => {
  const b1 = document.querySelector('#btn-rafraichir'); const header = b1.closest('header') || b1.parentElement; const on = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Stock'); const tabs = on.closest('nav') || on.parentElement;
  const cs = (e) => getComputedStyle(e); const A = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return v.length > 3 ? v[3] : 1; };
  const out = { html: [cs(document.documentElement).backgroundColor, cs(document.documentElement).backgroundImage.slice(0, 60)], body: [cs(document.body).backgroundColor, cs(document.body).backgroundImage.slice(0, 60)], translucides: [], flou: [], opaques_avec_texte: 0, transparents_avec_texte: 0 };
  for (const e of document.body.querySelectorAll('*')) { if (header.contains(e) || tabs.contains(e) || e.contains(header) || e.contains(tabs) || !e.getClientRects().length) continue; const s = cs(e); const a = A(s.backgroundColor); const bf = s.backdropFilter || s.webkitBackdropFilter; const nom = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ':' + (e.innerText || '').trim().slice(0, 18);
    if (a > 0 && a < 1) out.translucides.push(nom + ' a=' + a); if (bf && bf !== 'none') out.flou.push(nom); if (a === 1 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) out.opaques_avec_texte++; if (a === 0 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) out.transparents_avec_texte++; }
  out.translucides = out.translucides.slice(0, 6); out.flou = out.flou.slice(0, 6); return out; };
(async () => { const o = await r.ouvrir({ url: r.BASE + '?verre', viewport: { width: 360, height: 780 } }); const p = o.page; await p.waitForTimeout(1800); const R = {};
  const t = async (n) => { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).first().click(); await p.waitForTimeout(1300); R[n] = await p.evaluate(MES); };
  for (const n of ['Stock', 'Achats', 'Comptes', 'Bilan', 'Listes']) await t(n);
  await p.getByRole('button', { name: /^Achats$/ }).first().click(); await p.waitForTimeout(700); await p.locator('#btn-nouvel').click(); await p.waitForTimeout(700); R['Nouvel achat'] = await p.evaluate(MES);
  console.log(r.ecrire('CT-123-L5-fond-reel.json', R)); for (const [k, v] of Object.entries(R)) console.log(k, JSON.stringify(v)); await o.fermer(); clearTimeout(garde); })().catch((e) => { console.log('ERR', e.message); process.exit(1); });
