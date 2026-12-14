// Aides du lot 7 (suite) : outils en ligne de commande, signature de la base, comparaison de sauvegardes (indépendante des outils du projet).
'use strict';
const X = require('./lot7-lib.js');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const TABLES = ['profils', 'categories', 'sous_categories', 'marques', 'marques_categories', 'achats', 'envois', 'articles', 'sorties', 'reglements', 'ids_supprimes'];
const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}` : JSON.stringify(v));
// Lignes et empreinte de chaque table, lues avec la clé d'administration du dev.
async function signature() {
  const res = {};
  for (const t of TABLES) {
    const x = await X.S(X.cfg, `/rest/v1/${t}?select=*&limit=5000`);
    if (!Array.isArray(x.data)) { res[t] = { erreur: x.status }; continue; }
    const l = x.data.map(stable).sort();
    res[t] = { lignes: l.length, empreinte: crypto.createHash('sha1').update(l.join('\n')).digest('hex').slice(0, 12) };
  }
  return res;
}
const resume = (s) => Object.fromEntries(Object.entries(s).map(([t, v]) => [t, v.lignes + ':' + v.empreinte]));
// Lance un outil du dépôt, depuis la racine, avec des chemins relatifs ; renvoie code, sortie, erreur.
function outil(script, args = []) {
  const r = spawnSync(process.execPath, [script, ...args], { cwd: X.r.RACINE, encoding: 'utf8' });
  return { code: r.status, sortie: (r.stdout || '').trim().split('\n').slice(0, 12), erreur: (r.stderr || '').trim().split('\n').slice(0, 6) };
}
const lister = () => X.fs.readdirSync(X.path.join(X.r.RACINE, 'sauvegardes'));
// Compare deux sauvegardes JSON table par table (clé = id, ou paire de colonnes pour marques_categories).
function comparer(a, b) {
  const cle = (t, x) => (t === 'marques_categories' ? x.marque_id + '|' + x.categorie_id : x.id);
  const res = {};
  for (const t of TABLES) {
    const ma = new Map((a.tables[t] || []).map((x) => [cle(t, x), stable(x)])); const mb = new Map((b.tables[t] || []).map((x) => [cle(t, x), stable(x)]));
    let diff = 0; for (const [k, v] of ma) if (mb.get(k) !== v) diff++; for (const k of mb.keys()) if (!ma.has(k)) diff++;
    res[t] = { s1: ma.size, s2: mb.size, lignes_differentes: diff };
  }
  return res;
}
module.exports = { ...X, TABLES, stable, signature, resume, outil, lister, comparer };
