// Aides de saisie pour le bloc US-2 (achats). Aucune lecture du code de l'appli : tout passe par l'interface.
'use strict';
const r = require('./recette.js');
const lignesDe = (t) => t.split('\n').map((x) => x.trim()).filter(Boolean);
async function texte(p) { return p.evaluate(() => document.body.innerText); }
async function allerAchats(p) { await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(400); }
async function allerStock(p) { await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForTimeout(600); }
async function nouvelAchat(p) {
  await allerAchats(p);
  await p.getByRole('button', { name: /nouvel achat/i }).first().click();
  await p.waitForTimeout(400);
}
// c : {date, lieu, prix, payePar, detail, lignes:[{categorie, sous, marque, quantite, detail}]}
async function remplir(p, c) {
  const f = (n) => p.locator(`form [name=${n}]`).first();
  if (c.date !== undefined) await f('date_achat').fill(c.date);
  if (c.lieu !== undefined) await f('lieu').fill(c.lieu);
  if (c.prix !== undefined) await f('prix').fill(c.prix);
  if (c.payePar) await f('paye_par').selectOption({ label: c.payePar });
  if (c.detail !== undefined) await p.locator('form textarea[name=detail]').fill(c.detail);
  const L = c.lignes || [];
  for (let i = 0; i < L.length; i++) {
    await p.locator('#btn-ligne').click();
    const l = L[i];
    if (l.categorie !== undefined) await p.locator('form [name=categorie]').nth(i).fill(l.categorie);
    if (l.sous !== undefined) await p.locator('form [name=sous_categorie]').nth(i).fill(l.sous);
    if (l.marque !== undefined) await p.locator('form [name=marque]').nth(i).fill(l.marque);
    if (l.quantite !== undefined) await p.locator('form [name=quantite]').nth(i).fill(String(l.quantite));
    if (l.detail !== undefined) await p.locator('form input[name=detail]').nth(i).fill(l.detail);
  }
}
// Clique Enregistrer ; renvoie {avant, apres, nouveau}
async function enregistrer(p, attente = 1800) {
  const avant = lignesDe(await texte(p));
  await p.locator('form button[type=submit]').click();
  await p.waitForTimeout(attente);
  const apres = lignesDe(await texte(p));
  return { avant, apres, nouveau: apres.filter((l) => !avant.includes(l)) };
}
module.exports = { r, lignesDe, texte, allerAchats, allerStock, nouvelAchat, remplir, enregistrer };
