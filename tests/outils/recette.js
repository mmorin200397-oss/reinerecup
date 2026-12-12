// Outillage de recette (sans dépendance). Ouvre l'appli sur le port de recette, connectée en Lys ou Léa,
// et écrit des preuves brutes (texte de page, capture, JSON) dans tests/preuves-V1/campagne-1/.
// Les identifiants viennent de .env (via tests/supabase-dev.js) : jamais tapés à la main ni recopiés.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const RACINE = path.join(__dirname, '..', '..');
const PREUVES = path.join(RACINE, 'tests', 'preuves-V1', 'campagne-1');
const BASE = 'http://localhost:3225/';
const MOBILE = { viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true };

function playwright() {
  return require(path.join(path.dirname(process.execPath), 'node_modules/@playwright/cli/node_modules/playwright'));
}

// Écrit un fichier de preuve ; un objet est écrit en JSON. Renvoie le chemin relatif au dépôt.
function ecrire(nom, contenu) {
  fs.mkdirSync(PREUVES, { recursive: true });
  const f = path.join(PREUVES, nom);
  fs.writeFileSync(f, typeof contenu === 'string' ? contenu : JSON.stringify(contenu, null, 2));
  return path.relative(RACINE, f).replace(/\\/g, '/');
}

// Texte visible de la page + capture : <nom>.txt et <nom>.png.
async function preuve(page, nom) {
  const texte = await page.evaluate(() => document.body.innerText);
  // Les champs de saisie sont masqués : une capture ne doit jamais montrer un identifiant ni un mot de passe.
  await page.screenshot({ path: path.join(PREUVES, `${nom}.png`), mask: [page.locator('input')] });
  return [ecrire(`${nom}.txt`, `URL : ${page.url()}\n\n${texte}\n`), `tests/preuves-V1/campagne-1/${nom}.png`];
}

// Ouvre l'appli. options : navigateur ('chromium'|'webkit'), compte ('lys'|'lea'|null = non connecté),
// viewport, dateSimulee (Date ou ISO, via page.clock.setFixedTime).
// Renvoie { page, ctx, navigateur: 'Chromium 1.2.3', erreurs: [console/pageerror], fermer() }.
async function ouvrir({ navigateur = 'chromium', compte = 'lys', viewport, dateSimulee, url = BASE } = {}) {
  const pw = playwright();
  const b = await pw[navigateur].launch();
  const ctx = await b.newContext({ ...MOBILE, ...(viewport ? { viewport } : {}) });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => erreurs.push(`pageerror: ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) erreurs.push(`http ${r.status()} ${r.url().split('?')[0]}`); });
  if (dateSimulee) await page.clock.setFixedTime(new Date(dateSimulee));
  await page.goto(url);
  if (compte) await seConnecter(page, compte);
  return { page, ctx, navigateur: `${navigateur} ${b.version()}`, erreurs, fermer: () => b.close() };
}

// Saisit le mail et le mot de passe du compte de test (lus dans .env) et valide.
async function seConnecter(page, compte) {
  const cfg = configDev();
  if (cfg.raison) throw new Error(cfg.raison);
  const c = cfg.comptes[compte];
  await page.getByLabel(/mail/i).fill(c.mail);
  await page.getByLabel(/mot de passe/i).fill(c.mdp);
  await page.getByRole('button', { name: /se connecter/i }).click();
  await page.getByRole('button', { name: /se déconnecter/i }).first().waitFor({ state: 'attached', timeout: 15000 }).catch(() => {});
}

module.exports = { RACINE, PREUVES, BASE, MOBILE, playwright, ecrire, preuve, ouvrir, seConnecter, configDev, appel, connecter };
