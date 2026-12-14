// Aides lot 2 : ouverture du formulaire, tentative de saisie, comptage en base (lecture par la clé de service, dev seulement).
'use strict';
const L = require('./us2-lib.js');
const { r, texte, lignesDe, nouvelAchat, remplir } = L;

async function cfgEtJetons() {
  const cfg = r.configDev();
  const lys = await r.connecter(cfg, cfg.comptes.lys);
  const lea = await r.connecter(cfg, cfg.comptes.lea);
  return { cfg, lys, lea };
}
async function lire(cfg, table, qui = 'secret', select = '*') {
  const x = await r.appel(cfg, `/rest/v1/${table}?select=${select}&limit=1000`, { qui });
  return x.status === 200 ? x.data : { erreur: x.status, data: x.data };
}
async function ouvrirForm(p) {
  if (await p.locator('form [name=prix]').count()) { await p.locator('#btn-annuler').click(); await p.waitForTimeout(400); }
  await nouvelAchat(p);
}
// Tente un enregistrement ; compare achats/articles avant-après en base.
async function tente(p, cfg, champs, { attente = 1800, double = false } = {}) {
  await ouvrirForm(p);
  await remplir(p, champs);
  const A0 = await lire(cfg, 'achats'); const R0 = await lire(cfg, 'articles');
  const avant = lignesDe(await texte(p));
  const bouton = p.locator('form button[type=submit]');
  if (double) await bouton.dblclick(); else await bouton.click();
  await p.waitForTimeout(attente);
  const apres = lignesDe(await texte(p));
  const invalide = await p.evaluate(() => { const e = document.querySelector('form :invalid'); return e ? `${e.name}: ${e.validationMessage}` : null; });
  const A1 = await lire(cfg, 'achats'); const R1 = await lire(cfg, 'articles');
  const ids0 = new Set(A0.map((a) => a.id));
  const nouveaux = A1.filter((a) => !ids0.has(a.id));
  return {
    enregistre: nouveaux.length > 0, nbAchatsCrees: nouveaux.length, nbArticlesCrees: R1.length - R0.length,
    achat: nouveaux[0] || null, message: apres.filter((l) => !avant.includes(l)), invalideNatif: invalide,
  };
}
const court = (s) => (s === null || s === undefined ? s : String(s).length > 60 ? String(s).slice(0, 30) + `…(${String(s).length} car.)` : s);
module.exports = { ...L, cfgEtJetons, lire, ouvrirForm, tente, court };
