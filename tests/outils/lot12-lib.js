'use strict';
// Aides du lot 12 (prix par article, consommables, emplacement, quitter une saisie). Boîte noire : écran + API de la base de dev.
const K = require('./lot11-lib.js');
const { r, U, L3, S, cfg, ecran, boutons, attendre, aller, RPC, jetons, restaurer } = K;
const garde = (ms = 280000) => setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, ms);
const purge = async (p) => { await p.evaluate(() => { for (const c of Object.keys(localStorage)) if (!/^sb-|auth/i.test(c)) localStorage.removeItem(c); }); await p.reload(); await attendre(p, 1500); };
const champ = (p, n, i = 0) => p.locator(`form [name=${n}]`).nth(i);
const etatChamp = (l) => l.evaluate((e) => ({ valeur: e.value, readOnly: e.readOnly, disabled: e.disabled, placeholder: e.placeholder }));
const nouvel = async (p) => { await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 600); };
// c : {date, lieu, prix, payePar, detail, consommable, lignes:[{categorie, sous, marque, quantite, prix, detail, emplacement}]}
const remplir = async (p, c) => {
  if (c.date !== undefined) await champ(p, 'date_achat').fill(c.date);
  if (c.lieu !== undefined) await champ(p, 'lieu').fill(c.lieu);
  if (c.payePar) await champ(p, 'paye_par').selectOption({ label: c.payePar });
  if (c.detail !== undefined) await p.locator('form textarea[name=detail]').fill(c.detail);
  if (c.consommable) await champ(p, 'consommable').check();
  if (c.prix !== undefined) await champ(p, 'prix', 0).fill(c.prix);
  const off = (await p.locator('form [name=paye_par]').count()) ? 1 : 0; const Ls = c.lignes || []; const dejaLignes = await p.locator('form [name=categorie]').count();
  for (let i = 0; i < Ls.length; i++) { const k = dejaLignes + i; await p.locator('#btn-ligne').click(); await attendre(p, 250); const l = Ls[i];
    if (l.categorie !== undefined) await champ(p, 'categorie', k).fill(l.categorie);
    if (l.sous !== undefined) await champ(p, 'sous_categorie', k).fill(l.sous);
    if (l.marque !== undefined) await champ(p, 'marque', k).fill(l.marque);
    if (l.quantite !== undefined) await champ(p, 'quantite', k).fill(String(l.quantite));
    if (l.prix !== undefined) await champ(p, 'prix', off + k).fill(l.prix);
    if (l.detail !== undefined) await p.locator('form input[name=detail]').nth(k).fill(l.detail);
    if (l.emplacement !== undefined) await champ(p, 'emplacement', k).fill(l.emplacement); }
};
const soumettre = async (p, attente = 1700) => { const avant = await ecran(p); await p.locator('form button[type=submit]').click(); await attendre(p, attente); const apres = await ecran(p); return { nouveau: apres.filter((l) => !avant.includes(l)), disparu: avant.filter((l) => !apres.includes(l)).slice(0, 8), enFormulaire: (await p.locator('form button[type=submit]').count()) > 0 }; };
const achatsBase = async () => (await S(cfg, '/rest/v1/achats?select=*&order=cree_le&limit=2000')).data;
const artsBase = async () => (await S(cfg, '/rest/v1/articles_etat?select=*&order=date_achat,rang&limit=2000')).data;
const ouvrirParLieu = async (p, lieu) => { await aller(p, 'Achats'); await p.getByText(lieu).first().click(); await attendre(p, 900); };
const etape = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).split('\n')[0].slice(0, 300) }; } };
const sortie = (nom, R) => { console.log(nom, JSON.stringify(R).slice(0, 6000)); r.ecrire(nom + '-resultats.json', R); };
const demain = () => { const d = new Date(Date.now() + 86400000); return d.toISOString().slice(0, 10); };
const aujourdhui = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const abandonner = async (p) => { await p.locator('#btn-annuler').click(); await attendre(p, 500); const b = p.getByRole('button', { name: /^Abandonner$/ }); if (await b.count()) { await b.first().click(); await attendre(p, 600); } };
module.exports = { ...K, garde, purge, champ, etatChamp, nouvel, remplir, soumettre, achatsBase, artsBase, ouvrirParLieu, etape, sortie, demain, aujourdhui, abandonner };
