'use strict';
const fs = require('node:fs');
const K = require('./lot12-lib.js');
const { r, attendre, aller } = K;
// Exporte un fichier du Bilan > Exporter ; renvoie { nomFichier, texte, octets }.
const exporter = async (p, nom) => {
  await aller(p, 'Bilan'); await p.getByRole('button', { name: 'Exporter', exact: true }).click(); await attendre(p, 600);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.locator('#export').getByRole('button', { name: nom, exact: true }).click()]);
  const f = await dl.path(); const buf = fs.readFileSync(f);
  return { nomFichier: dl.suggestedFilename(), texte: buf.toString('utf8'), octets: buf.length };
};
const nbLignesCsv = (t) => t.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.length).length - 1;
module.exports = { ...K, exporter, nbLignesCsv, fs };
