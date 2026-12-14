'use strict';
// Lot 13a : CT-93 L1 filtre au volume, attendu recalculé depuis un export Articles pris juste avant (état courant). Volume encore chargé.
const K = require('./lot13a-lib.js');
const { r, ecran, attendre, aller, exporter, etape } = K;
const sans = (s) => String(s).replace(/[\s  ]/g, '').replace(/[−–]/g, '-');
const fr = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 200000);
(async () => {
  const R = {}; const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; await p.locator('#stock-resume').waitFor({ timeout: 90000 }); await attendre(p, 800);
  const e = await exporter(p, 'Articles'); const art = e.texte.replace(/^﻿/, '').split(/\r?\n/).filter(Boolean).slice(1).map((l) => l.split(';'));
  const stock = art.filter((a) => a[8] === 'en stock'); const cout = (a) => Math.round(parseFloat(a[7].replace(',', '.')) * 100);
  R.stockTotal = { n: stock.length, somme: fr(stock.reduce((s, a) => s + cout(a), 0)) };
  const liv = stock.filter((a) => a[2] === 'Livres'); const sL = liv.reduce((s, a) => s + cout(a), 0); R.attendu = { n: liv.length, somme: fr(sL) };
  await aller(p, 'Stock'); await attendre(p, 800); R.hautSansFiltre = (await ecran(p))[0];
  const lab = await p.getByLabel('Catégorie').first().evaluate((s) => [...s.options].map((o) => o.text).find((t) => t.startsWith('Livres')));
  await p.getByLabel('Catégorie').first().selectOption({ label: lab }); await attendre(p, 1000);
  const l = (await ecran(p)); R.option = lab; R.lignesHaut = l.slice(0, 80).filter((x) => /^[\d\s\u00a0\u202f,]+ ?(articles?|€)/.test(x)).slice(0, 6); R.tete = l.slice(0, 80).filter((x) => !/\(\d+\)$/.test(x)).slice(0, 14);
  const b = sans(R.lignesHaut.join('|')); R.ok = { total: b.includes(sans(`${stock.length}articlesenstock`)) && b.includes(sans(R.stockTotal.somme)), filtre: b.includes(sans(`${liv.length}articles`)) && b.includes(sans(fr(sL))) };
  R.erreurs = o.erreurs.slice(-6); await o.fermer(); r.ecrire('CT-93-reprise2-L1-filtre.json', R); console.log(JSON.stringify(R)); process.exit(0);
})().catch((e) => { console.log('ERREUR', e.stack.split('\n').slice(0, 3).join(' | ')); process.exit(1); });
