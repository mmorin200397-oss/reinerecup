'use strict';
const path = require('node:path'); const { execFileSync } = require('node:child_process');
const L = require('./lot6-lib.js');
const { r, S, cfg, ecran, attendre, aller } = L;
const ACT = /^(Renommer|Supprimer|Masquer|Réafficher)$/;
const restaurerB0 = () => { execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
  try { return execFileSync(process.execPath, [path.join(__dirname, 'monter-b0.js')], { stdio: 'pipe' }).toString(); } catch (e) { return 'ECHEC ' + String(e.stdout); } };
const listes = async (p, liste, cat) => { await aller(p, 'Listes'); const bt = p.getByRole('button', { name: new RegExp('^' + liste + '$') }); if (await bt.isDisabled()) { await p.reload(); await attendre(p, 1500); await aller(p, 'Listes'); } if (await bt.isEnabled()) { await bt.click(); await attendre(p, 700); }
  if (cat) { await p.locator('#l-cat').selectOption({ label: cat }); await attendre(p, 700); } };
const brut = async (p) => { const e = await ecran(p); const i = e.lastIndexOf('Ajouter'); return i < 0 ? e : e.slice(i + 1); };
const noms = async (p) => (await brut(p)).filter((l) => !ACT.test(l));
const ajouter = async (p, nom, { double = false } = {}) => { const avant = new Set(await ecran(p)); await p.locator('input[name=nom]').first().fill(nom); const b = p.getByRole('button', { name: /^Ajouter$/ }); if (double) await b.dblclick(); else await b.click(); await attendre(p, 1300);
  const apres = await ecran(p); return { messages: apres.filter((l) => !avant.has(l) && !ACT.test(l)).slice(0, 4), nouveau: !avant.has(nom) && apres.includes(nom) }; };
const base = async (t, q = '') => (await S(cfg, `/rest/v1/${t}?select=*${q}&limit=5000`)).data;
const CLES = []; const purge = async (p) => { const k = await p.evaluate(() => { const g = Object.keys(localStorage); for (const c of g) if (!/^sb-|auth/i.test(c)) localStorage.removeItem(c); return g; }); if (!CLES.length) CLES.push(...k); await p.reload(); await attendre(p, 1500); };
const ligne = async (p, nb = 1) => { await purge(p); await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); for (let i = 0; i < nb; i++) { await p.locator('#btn-ligne').click(); await attendre(p, 400); } };
const options = (p, n = 0) => p.evaluate((n) => { const m = document.querySelectorAll('form [name=marque]')[n]; const d = document.getElementById(m.getAttribute('list')); return [...d.options].map((o) => o.value); }, n);
const suggestions = (p, champ, n = 0) => p.evaluate(({ champ, n }) => { const m = document.querySelectorAll(`form [name=${champ}]`)[n]; const d = document.getElementById(m.getAttribute('list')); return [...d.options].map((o) => o.value); }, { champ, n });
module.exports = { ...L, CLES, purge, restaurerB0, listes, brut, noms, ajouter, base, ligne, options, suggestions, ACT };
// --- ajouts lot 9 (écrans Renommer, Masquer, Réafficher)
const MSG = /Déjà|existe|Indique|dépasser|caractères|vide|invalide|masqués?|réaffiche/i;
const messages = async (p) => (await ecran(p)).filter((l) => MSG.test(l) && !/^Masqués?$/.test(l));
const renommer = async (p, ancien, nouveau, { valider = true } = {}) => { await p.getByText(ancien, { exact: true }).first().locator('xpath=following::button[normalize-space()="Renommer"][1]').click(); await attendre(p, 600);
  await p.locator('input[name=nom]').nth(1).fill(nouveau); if (!valider) return []; await p.getByRole('button', { name: /^Enregistrer$/ }).click(); await attendre(p, 1300); return messages(p); };
const sur = async (p, nom, action) => { await p.getByText(nom, { exact: true }).first().locator(`xpath=following::button[normalize-space()="${action}"][1]`).click(); await attendre(p, 1100); };
const achatTexte = async (p, date) => { await L.U.ouvrirAchat(p, date); return ecran(p); };
const compte = (lignes, re) => lignes.filter((l) => re.test(l)).length;
module.exports = { ...module.exports, MSG, messages, renommer, sur, achatTexte, compte, restaurerJRF: L.restaurer };
