'use strict';
// Aides du lot 12 (suite) : export, sauvegarde, restauration.
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const L = require('./lot12-lib.js'); const { r, ecran, boutons, attendre, aller } = L;
const lot = async (lieu) => { const a = (await L.achatsBase()).filter((x) => x.lieu === lieu).pop(); if (!a) return null; const ar = (await L.artsBase()).filter((x) => x.achat_id === a.id); return { id: a.id, prix: a.prix_centimes, consommable: a.consommable, nb: ar.length, articles: ar.map((x) => ({ cat: x.categorie_nom, rang: x.rang, prix: x.prix_centimes, cout: x.cout_centimes, emplacement: x.emplacement })) }; };
// Bilan > Exporter > bouton dont le texte correspond ; enregistre le fichier téléchargé dans les preuves.
const exporter = async (p, motif, nomFichier, n = 0) => {
  await aller(p, 'Bilan'); await attendre(p, 600); await p.getByRole('button', { name: /^Exporter$/ }).first().click(); await attendre(p, 700);
  const ec = (await ecran(p)).slice(0, 20); const bs = await boutons(p);
  const b = p.locator('button', { hasText: motif }).nth(n); if (!(await b.count())) return { ecran: ec, boutons: bs, erreur: 'bouton absent' };
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), b.click()]);
  const f = path.join(r.PREUVES, nomFichier); await dl.saveAs(f);
  return { ecran: ec, boutons: bs, fichier: 'tests/preuves-V1/campagne-1/' + nomFichier, nom_telecharge: dl.suggestedFilename(), texte: fs.readFileSync(f, 'utf8') };
};
const sauvegarder = () => {
  const dossier = path.join(r.RACINE, 'sauvegardes'); const avant = new Set(fs.readdirSync(dossier));
  const out = execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'sauvegarde.js')], { stdio: 'pipe' }).toString();
  const nouveau = fs.readdirSync(dossier).filter((f) => !avant.has(f) && f.endsWith('.json'))[0];
  return { out: out.split('\n').slice(0, 3).join(' | ').slice(0, 300), fichier: nouveau };
};
const restaurerDe = (fichier) => execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', fichier), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' }).toString().split('\n').slice(0, 2).join(' | ').slice(0, 300);
module.exports = { ...L, lot, exporter, sauvegarder, restaurerDe };
