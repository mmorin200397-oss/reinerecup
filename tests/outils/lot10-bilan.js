'use strict';
// Lot 10 : CT-64 à CT-67 (Bilan) et bords de montants. Départ JR-F (restauré par le script lui-même).
const fs = require('node:fs'); const path = require('node:path');
const L = require('./lot6-lib.js'); const { r, ecran, attendre, aller, restaurer, jetons, RPC, crypto, S, cfg } = L;
const R = {};
const tousBoutons = (p) => p.evaluate(() => [...document.querySelectorAll('button,a,[role=tab]')].filter((b) => b.offsetParent).map((b) => b.innerText.trim().replace(/\n/g, ' / ')).filter(Boolean));
const annees = async (p) => p.evaluate(() => { const s = document.querySelector('select'); return s ? { select: [...s.options].map((o) => o.text), valeur: s.value } : null; });
const lecture = (e) => { const m = {}; let cur = null; for (let i = 0; i < e.length; i++) { const l = e[i];
  if (/^(Janvier|Février|Mars|Avril|Mai|Juin|Juillet|Août|Septembre|Octobre|Novembre|Décembre|Total \d{4})$/.test(l)) { cur = l; m[cur] = []; continue; }
  if (cur && /^(Dépensé|Encaissé|Bénéfice) |^dont /.test(l)) m[cur].push(l.replace(/\u202f|\u00a0/g, ' ')); } return m; };
const ouvrirBilan = async (date, compte = 'lys') => { const o = await r.ouvrir({ compte, dateSimulee: date }); await aller(o.page, 'Bilan'); await attendre(o.page, 1200); return o; };
(async () => {
  R.depart = restaurer('JRF-lot10-bilan-depart.json');
  // CT-64 + CT-65
  let o = await ouvrirBilan('2026-06-30T10:00:00'); let p = o.page;
  R.navigation = await tousBoutons(p); R.selecteur2026 = await annees(p);
  let e = await ecran(p); R.ct64 = lecture(e); R.ct64_debut = e.slice(0, 12);
  await r.preuve(p, 'CT-64-bilan-2026');
  const sel = p.locator('select').first();
  if (await sel.count()) { await sel.selectOption({ label: '2025' }); } else { await p.getByText('2025', { exact: true }).first().click(); }
  await attendre(p, 1000); e = await ecran(p); R.ct65 = lecture(e); R.ct65_debut = e.slice(0, 8); await r.preuve(p, 'CT-65-bilan-2025');
  R.erreurs64 = o.erreurs; await o.fermer();
  // CT-66
  for (const [k, d] of [['L1', '2026-12-31T23:30:00'], ['L2', '2027-01-01T00:30:00']]) {
    o = await ouvrirBilan(d); p = o.page; e = await ecran(p); R['ct66_' + k] = { debut: e.slice(0, 10), selecteur: await annees(p), total: lecture(e)['Total 2027'] || lecture(e)['Total 2026'], mois: Object.keys(lecture(e)).length, tousZero: e.filter((l) => /^(Dépensé|Encaissé|Bénéfice) /.test(l)).every((l) => /0,00 €/.test(l)), texte: e.length };
    await r.preuve(p, 'CT-66-' + k); R['ct66_' + k].erreurs = o.erreurs; await o.fermer();
  }
  // CT-67 : ajouts A6 à A8, W1, W2
  const T = await jetons(); const ids = {}; const sans = (id, date, c, par) => RPC('enregistrer_achat', { p: { id, date_achat: date, lieu: null, prix_centimes: c, paye_par: T[par].id, detail: null, articles: [] } }, T[par].jeton);
  R.A6 = (await sans(crypto.randomUUID(), '2025-12-31', 500, 'lys')).status; R.A7 = (await sans(crypto.randomUUID(), '2026-01-01', 700, 'lea')).status;
  ids.a8 = crypto.randomUUID(); const art = { categorie: 'Livres', sous_categorie: null, marque: null, quantite: 1, detail: null };
  const x8 = await RPC('enregistrer_achat', { p: { id: ids.a8, date_achat: '2025-12-20', lieu: null, prix_centimes: 1200, paye_par: T.lys.id, detail: null, articles: [art, art] } }, T.lys.jeton); R.A8 = x8.status;
  const as = await L.articleDe(ids.a8); R.a8articles = as.length;
  R.W1 = (await L.vente(T, as[0].id, 'lys', 1000, 0, 'vendu', '2025-12-31')).status; R.W2 = (await L.vente(T, as[1].id, 'lea', 800, 0, 'vendu', '2026-01-01')).status;
  o = await ouvrirBilan('2026-06-30T10:00:00'); p = o.page; e = await ecran(p); R.ct67_2026 = { Janvier: lecture(e)['Janvier'], total: lecture(e)['Total 2026'] }; await r.preuve(p, 'CT-67-bilan-2026');
  await p.locator('select').first().selectOption({ label: '2025' }).catch(async () => { await p.getByText('2025', { exact: true }).first().click(); }); await attendre(p, 1000);
  e = await ecran(p); R.ct67_2025 = { Decembre: lecture(e)['Décembre'], total: lecture(e)['Total 2025'] }; await r.preuve(p, 'CT-67-bilan-2025'); R.erreurs67 = o.erreurs; await o.fermer();
  // Bords : 0,01 € et 99 999,99 € (achats sans article en mars 2026)
  R.b001 = (await sans(crypto.randomUUID(), '2026-02-10', 1, 'lys')); R.b001 = { status: R.b001.status, data: R.b001.data };
  const gros = await sans(crypto.randomUUID(), '2026-02-11', 9999999, 'lea'); R.bgros = { status: gros.status, data: gros.data };
  o = await ouvrirBilan('2026-06-30T10:00:00'); p = o.page; e = await ecran(p); R.bords_fevrier = lecture(e)['Février']; R.bords_total = lecture(e)['Total 2026']; await r.preuve(p, 'CT-67-bords-montants');
  R.erreursBords = o.erreurs; await o.fermer();
  R.fin = restaurer('JRF-lot10-bilan-fin.json');
  console.log(r.ecrire('CT-64-67-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 7000));
})().catch((err) => { console.error(err); process.exit(1); });
