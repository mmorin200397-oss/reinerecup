// Aides du lot 8a (US-7.6, US-7.7 : suppression de catégories et de sous-catégories). Boîte noire : écran + API publique de la base de dev.
'use strict';
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const L = require('./lot6-lib.js');
const { r, S, RPC, cfg, crypto, attendre, aller, ouvrir, lignes, txt, boutons } = L;
const restaurerBase = (quoi) => execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', quoi + '.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' }).toString().slice(-300);
const verifierJRF = (nom) => { try { return execFileSync(process.execPath, [path.join(__dirname, 'monter-jrf.js'), '--verifier', nom], { stdio: 'pipe' }).toString().split('\n').slice(0, 3).join(' | '); } catch (e) { return 'ECHEC ' + String(e.stdout).slice(0, 200); } };
// Achat d'articles : liste de { categorie, sous_categorie, marque }. Renvoie { id, articles:[ids] }.
async function achat(T, arts, date = '2026-12-14') {
  const id = crypto.randomUUID();
  const p = { id, date_achat: date, lieu: null, prix_centimes: 1000, paye_par: T.lys.id, detail: null, articles: arts.map((a) => ({ categorie: a.categorie, sous_categorie: a.sous_categorie || null, marque: a.marque || null, quantite: 1, detail: null })) };
  const x = await RPC('enregistrer_achat', { p }, T.lys.jeton);
  const ids = x.status < 300 ? (await S(cfg, `/rest/v1/articles?achat_id=eq.${id}&select=id&order=rang`)).data.map((a) => a.id) : [];
  return { id, status: x.status, data: x.data, articles: ids };
}
const sortie = async (T, articleId, motif) => { const p = { id: crypto.randomUUID(), article_id: articleId, motif, date_sortie: '2026-12-14', prix_centimes: motif === 'vendu' ? 500 : null, frais_centimes: motif === 'vendu' ? 0 : null, encaisse_par: motif === 'vendu' ? T.lys.id : null }; const x = await RPC('enregistrer_sortie', { p }, T.lys.jeton); return x.status; };
const ajouter = async (T, liste, nom, cat) => RPC('ajouter_element', { p_liste: liste, p_nom: nom, p_categorie: cat || null }, T.lys.jeton);
const supprAchat = (T, id, na, ns) => RPC('supprimer_achat', { p_id: id, p_articles: na, p_sorties: ns }, T.lys.jeton);
const cats = async () => (await S(cfg, '/rest/v1/categories?select=*&order=nom&limit=500')).data;
const sous = async () => (await S(cfg, '/rest/v1/sous_categories?select=*&order=nom&limit=500')).data;
const marquesCat = async () => (await S(cfg, '/rest/v1/marques_categories?select=*&limit=2000')).data;
const marques = async () => (await S(cfg, '/rest/v1/marques?select=*&limit=500')).data;
const idCat = async (nom) => (await cats()).find((c) => c.nom === nom);
// Données de départ CT-116 (cahier). Renvoie un journal.
async function prepCT116(T) {
  const J = {};
  const a1 = await achat(T, [{ categorie: 'Jetable', sous_categorie: 'Jet-sous', marque: 'MarqueJ' }]); J.a1 = [a1.status, a1.articles.length];
  J.sup_a1 = (await supprAchat(T, a1.id, 1, 0)).status;
  const a2 = await achat(T, [{ categorie: 'Vendue' }, { categorie: 'Stockée' }, { categorie: 'Donnée' }, { categorie: 'Plusieurs' }, { categorie: 'Plusieurs' }]); J.a2 = [a2.status, a2.articles.length];
  J.vendu = await sortie(T, a2.articles[0], 'vendu'); J.donne = await sortie(T, a2.articles[2], 'donne');
  const c = await ajouter(T, 'categorie', 'Cachée'); J.ajout_cachee = c.status;
  const cc = await idCat('Cachée'); J.masquer = (await RPC('masquer_element', { p_liste: 'categorie', p_id: cc.id, p_masque: true }, T.lys.jeton)); J.masquer = [J.masquer.status, J.masquer.data];
  J.cats = (await cats()).filter((x) => /Jetable|Vendue|Stockée|Donnée|Plusieurs|Cachée/.test(x.nom)).map((x) => [x.nom, x.masque]);
  return J;
}
module.exports = { ...L, restaurerBase, verifierJRF, achat, sortie, ajouter, supprAchat, cats, sous, marquesCat, marques, idCat, prepCT116 };
