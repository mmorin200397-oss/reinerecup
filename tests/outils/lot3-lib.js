// Aides du lot 3 (bloc US-3, ventes) : restauration de JR-F, lecture des sorties, gestes de l'écran Stock. Tout passe par l'interface ou l'API publique.
'use strict';
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const r = require('./recette.js');
const crypto = require('node:crypto');
const S = (cfg, c, o = {}) => r.appel(cfg, c, { qui: 'secret', ...o });
const lignes = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
const txt = (p) => p.evaluate(() => document.body.innerText);
function restaurerJRF() {
  execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', 'S-JRF.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
  try { execFileSync(process.execPath, [path.join(__dirname, 'monter-jrf.js'), '--verifier', 'JRF-controle-courant.json'], { stdio: 'pipe' }); return true; } catch { return false; }
}
async function sorties(cfg) { return (await S(cfg, '/rest/v1/sorties?select=*&order=cree_le&limit=1000')).data; }
async function articles(cfg) { return (await S(cfg, '/rest/v1/articles_etat?select=*&order=date_achat,rang&limit=1000')).data; }
async function allerStock(p) {
  await p.getByRole('button', { name: /^Stock$/ }).click();
  await p.waitForFunction(() => /[1-9]\d* articles? en stock/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(300);
}
// Ouvre la fiche « Vendre ou sortir » de l'article dont le bouton contient ce motif (regex).
async function ouvrirArticle(p, motif) {
  const b = p.locator('button', { hasText: motif }).first();
  if (!(await b.count())) throw new Error('article absent de la liste : ' + motif);
  await b.click(); await p.waitForSelector('form [name=prix]', { timeout: 5000 });
}
async function etatForm(p) {
  return p.evaluate(() => { const g = (n) => document.querySelector(`form [name=${n}]`); const o = (e) => e ? { valeur: e.value, placeholder: e.placeholder || null, inputmode: e.inputMode || null, invalide: !e.checkValidity() ? e.validationMessage : null, max: e.max || null, min: e.min || null } : null;
    const sel = g('encaisse_par'); return { date: o(g('date_sortie')), prix: o(g('prix')), frais: o(g('frais')), encaisse_par: sel ? sel.options[sel.selectedIndex].text : null,
      focus: document.activeElement && (document.activeElement.name || document.activeElement.tagName),
      motifs: [...document.querySelectorAll('button')].filter((b) => /^(Vendu|Donné|Perdu|Gardé)$/.test(b.innerText.trim())).map((b) => b.innerText.trim() + (b.getAttribute('aria-pressed') === 'true' || /actif|active|selected|choisi/.test(b.className) ? ' (choisi)' : '')),
      champsVisibles: [...document.querySelectorAll('form input, form select')].filter((e) => e.offsetParent).map((e) => e.name) }; });
}
// Remplit et envoie la vente par l'écran ; renvoie le message vu, les sorties créées et l'état du formulaire.
async function vendre(p, cfg, motifArticle, { motif, date, prix, frais, par, double = false, attente = 1500 } = {}) {
  await ouvrirArticle(p, motifArticle);
  if (motif) await p.getByRole('button', { name: new RegExp('^' + motif + '$') }).click();
  const f = (n) => p.locator(`form [name=${n}]`);
  if (date !== undefined) await f('date_sortie').fill(date);
  if (prix !== undefined && await f('prix').count() && await f('prix').isVisible()) await f('prix').fill(prix);
  if (frais !== undefined && await f('frais').count() && await f('frais').isVisible()) await f('frais').fill(frais);
  if (par) await f('encaisse_par').selectOption({ label: par });
  const avantTexte = lignes(await txt(p)); const S0 = (await sorties(cfg)).length;
  const form = await etatForm(p);
  const bouton = p.locator('form button[type=submit]');
  if (double) await bouton.dblclick(); else await bouton.click();
  await p.waitForTimeout(attente);
  const apresTexte = lignes(await txt(p)); const S1 = await sorties(cfg);
  return { formulaire: form, nouveauxTextes: apresTexte.filter((l) => !avantTexte.includes(l)), disparus: avantTexte.filter((l) => !apresTexte.includes(l)), sortiesAvant: S0, sortiesApres: S1.length, dernieres: S1.slice(S0), haut: apresTexte.slice(0, 16) };
}
module.exports = { r, S, lignes, txt, restaurerJRF, sorties, articles, allerStock, ouvrirArticle, etatForm, vendre, crypto };
