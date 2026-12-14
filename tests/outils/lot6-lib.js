// Aides du lot 6 (bloc US-8, comptes). Boîte noire : écran et lectures/écritures par l'API publique de la base de dev.
'use strict';
const U = require('./lot5-us5.js');
const { r, L3, S, ecran, boutons, attendre, aller, ouvrir, lignes, txt } = U;
const crypto = require('node:crypto');
const { appel, connecter } = r;
const cfg = r.configDev();
const iso = () => new Date().toISOString();
async function jetons() { return { lys: await connecter(cfg, cfg.comptes.lys), lea: await connecter(cfg, cfg.comptes.lea), intrus: await connecter(cfg, cfg.comptes.intrus) }; }
const RPC = (nom, corps, qui) => appel(cfg, '/rest/v1/rpc/' + nom, { qui, methode: 'POST', corps });
async function achat(T, par, centimes, { date = '2026-12-14', avecArticle = false, id = crypto.randomUUID() } = {}) {
  const p = { id, date_achat: date, lieu: null, prix_centimes: centimes, paye_par: T[par].id, detail: null, articles: avecArticle ? [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: 1, detail: null }] : [] };
  const x = await RPC('enregistrer_achat', { p }, T[par].jeton); return { id, status: x.status, data: x.data };
}
async function articleDe(achatId) { return (await S(cfg, `/rest/v1/articles?achat_id=eq.${achatId}&select=id&order=rang`)).data; }
async function vente(T, articleId, par, prix, frais, motif = 'vendu', date = '2026-12-14') {
  const p = { id: crypto.randomUUID(), article_id: articleId, motif, date_sortie: date, prix_centimes: motif === 'vendu' ? prix : null, frais_centimes: motif === 'vendu' ? frais : null, encaisse_par: motif === 'vendu' ? T[par].id : null };
  const x = await RPC('enregistrer_sortie', { p }, T.lys.jeton); return { status: x.status, data: x.data };
}
const reglements = async () => (await S(cfg, '/rest/v1/reglements?select=*&order=cree_le&limit=1000')).data;
const totaux = async () => (await S(cfg, '/rest/v1/comptes_totaux?select=*')).data;
async function allerComptes(p) { await aller(p, 'Comptes'); await p.waitForFunction(() => /Comptes entre nous/.test(document.body.innerText), null, { timeout: 10000 }).catch(() => {}); await attendre(p, 700); }
const phrase = (e) => e.find((l) => /doit .* à |quittes/.test(l)) || null;
const restaurer = (nomFichier, quoi = 'S-JRF') => { const { execFileSync } = require('node:child_process'); const path = require('node:path');
  execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', quoi + '.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
  const o = (() => { try { return execFileSync(process.execPath, [path.join(__dirname, 'monter-jrf.js'), '--verifier', nomFichier], { stdio: 'pipe' }).toString().split('\n')[0]; } catch (e) { return 'ECHEC ' + String(e.stdout).slice(0, 200); } })(); return o; };
module.exports = { U, r, L3, S, ecran, boutons, attendre, aller, ouvrir, lignes, txt, cfg, iso, jetons, RPC, achat, articleDe, vente, reglements, totaux, allerComptes, phrase, restaurer, crypto, appel };
