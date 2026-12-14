'use strict';
// Aides du lot 11 : lecture des écrans Bilan > Mois (barres, courbe) et Bilan > Statistiques. Boîte noire (texte affiché).
const L = require('./lot6-lib.js'); const { r, ecran, attendre, aller } = L;
const HEAD = ['Catégories rentables', 'Sous-catégories rentables', 'Marques rentables', 'Délai de vente', 'Stock qui dort', "Meilleurs lieux d'achat", 'Prix de vente moyen', 'Saisonnalité'];
const nettoyer = (l) => l.replace(/[  ]/g, ' ').trim();
async function bilanMois(p) { await aller(p, 'Bilan'); await attendre(p, 700); await p.getByRole('button', { name: /^Mois$/ }).first().click(); await attendre(p, 900); }
async function bilanStats(p) { await aller(p, 'Bilan'); await attendre(p, 700); await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await attendre(p, 1200); }
async function choisir(p, sel, label) { try { await p.selectOption(sel, { label }, { timeout: 4000 }); } catch (e) { const ops = await p.evaluate((x) => [...document.querySelector(x).options].map((o) => o.text), sel); throw new Error('choisir ' + sel + ' ' + label + ' parmi ' + JSON.stringify(ops)); } await attendre(p, 900); }
async function stats(p) {
  const e = (await ecran(p)).map(nettoyer); const S = {}; let cur = null;
  for (const l of e) { const h = HEAD.find((x) => l.startsWith(x)); if (h) { cur = h; S[cur] = []; continue; } if (cur) S[cur].push(l); }
  return S;
}
async function barres(p) { return p.evaluate(() => [...document.querySelectorAll('li.barre')].map((li) => [li.querySelector('.nom').textContent.trim(), li.querySelector('.valeur').textContent.trim()])); }
async function courbe(p) {
  const e = (await ecran(p)).map(nettoyer);
  const pts = await p.locator('#courbe circle.point').count();
  return { points: pts, etiquette: e.filter((l) => /^[a-zéû]+ : [-−]?[\d ]+,\d\d €$/.test(l)) };
}
async function toucher(p, mois) { await p.locator('#courbe circle.point[data-mois="' + mois + '"]').dispatchEvent('click'); await attendre(p, 400); return courbe(p); }
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
async function moisPage(p) { const e = (await ecran(p)).map(nettoyer); const m = {}; let cur = null; for (const l of e) { if (MOIS.includes(l) || /^Total \d{4}$/.test(l)) { cur = l; m[cur] = []; continue; } if (cur && /^(Dépensé|Encaissé|Bénéfice) |^dont /.test(l)) m[cur].push(l); } return m; }
module.exports = { ...L, HEAD, nettoyer, bilanMois, bilanStats, choisir, stats, barres, courbe, toucher, moisPage, MOIS };
