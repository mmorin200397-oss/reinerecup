// Aides du lot 7 (bloc US-13). Boîte noire : boutons de l'écran Bilan > Exporter, fichiers téléchargés, outils en ligne de commande.
'use strict';
const fs = require('node:fs'); const path = require('node:path');
const L = require('./lot6-lib.js');
const PR = L.r.PREUVES;
const TYPES = ['achats', 'articles', 'ventes', 'reglements', 'listes'];
// Analyse octet par octet d'un CSV (séparateur ; guillemets doublés).
function analyser(buf) {
  const bom = [...buf.slice(0, 3)].map((x) => x.toString(16).toUpperCase());
  const t = buf.toString('utf8').replace(/^\uFEFF/, '');
  let crlf = 0, lfSeul = 0, crSeul = 0;
  for (let i = 0; i < t.length; i++) { if (t[i] === '\n') { if (t[i - 1] === '\r') crlf++; else lfSeul++; } else if (t[i] === '\r' && t[i + 1] !== '\n') crSeul++; }
  const recs = []; let rec = [], c = '', q = false, i = 0, entre = false;
  for (; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"' && c === '') { q = true; entre = true; }
    else if (ch === ';') { rec.push(c); c = ''; }
    else if (ch === '\r' && t[i + 1] === '\n') { rec.push(c); recs.push(rec); rec = []; c = ''; i++; }
    else c += ch;
  }
  if (c !== '' || rec.length) { rec.push(c); recs.push(rec); }
  const colonnes = [...new Set(recs.map((r) => r.length))];
  return { octets: buf.length, bom: bom.join(' '), crlf, lfSeul, crSeul, nbRecords: recs.length, colonnes, entete: recs[0], recs, guillemetsOuverts: q, nbEntreGuillemets: entre };
}
// Clique un bouton d'export et enregistre le fichier sous <nomCas>.csv ; renvoie { nom, buf }.
async function exporter(p, type, nomCas) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.locator(`[data-export=${type}]`).click()]);
  const f = path.join(PR, nomCas + '.csv'); await d.saveAs(f);
  return { nom: d.suggestedFilename(), buf: fs.readFileSync(f) };
}
async function ouvrirExport(compte = 'lys') {
  const o = await L.ouvrir(compte); o.dialogues = []; o.page.on('dialog', (d) => { o.dialogues.push(d.message()); d.accept(); });
  await L.aller(o.page, 'Bilan'); await o.page.locator('[data-vue-bilan=export]').click(); await L.attendre(o.page, 700);
  return o;
}
const comptes = async () => { const T = {}; for (const t of ['profils', 'achats', 'envois', 'articles', 'sorties', 'reglements', 'categories', 'sous_categories', 'marques', 'marques_categories', 'ids_supprimes']) { const x = await L.S(L.cfg, `/rest/v1/${t}?select=*&limit=5000`); T[t] = Array.isArray(x.data) ? x.data.length : 'ERR ' + x.status; } return T; };
module.exports = { ...L, PR, TYPES, analyser, exporter, ouvrirExport, comptes, fs, path };
