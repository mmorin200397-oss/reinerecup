// Restauration d'une sauvegarde (tranche 8, choix 63, DC-88, DC-94).
// Usage : node outils/restauration.js <sauvegarde.json>                 écrit le SQL à côté (<même nom>.sql)
//         ... --appliquer-dev   l'applique au projet de dev, après une sauvegarde du dev
//         ... --ecraser-recent  sans la garde des saisies plus récentes (seulement après une sauvegarde du moment)
// Sur le réel : coller le fichier .sql dans l'éditeur SQL de Supabase, avec l'administratrice.
const fs = require('node:fs');
const L = require('./sauvegarde-lib.js');
const { configDev, appel } = require('../tests/supabase-dev.js');
const { sauvegarder } = require('./sauvegarde.js');

function lire(fichier) {
  let s;
  try { s = JSON.parse(fs.readFileSync(fichier, 'utf8')); } catch (e) { throw new Error(`Sauvegarde illisible (${fichier}) : ${e.message}`); }
  L.verifier(s);
  return s;
}

function ecrireSql(fichier, s, options) {
  const sql = L.sqlRestauration(s, options);
  const sortie = fichier.replace(/\.json$/i, '') + '.sql';
  fs.writeFileSync(sortie, sql);
  return { sql, sortie };
}

// Applique au dev seulement : refuse une sauvegarde du réel ou d'une autre adresse ; sauvegarde le dev juste avant.
async function appliquerDev(s, sql) {
  const cfg = configDev({ comptes: false });
  if (cfg.raison) throw new Error(`Configuration du dev incomplète : ${cfg.raison}`);
  L.verifierPourDev(s, cfg.url);
  const avant = await sauvegarder({ instance: 'dev', url: cfg.url, cle: cfg.secrete });
  const r = await appel(cfg, '/rest/v1/rpc/dev_executer_sql', { qui: 'secret', methode: 'POST', corps: { requete: sql } });
  if (r.status >= 300) {
    const m = (r.data && r.data.message) || JSON.stringify(r.data);
    throw new Error(`Restauration refusée, rien n'a changé : ${m}`);
  }
  return avant.fichier;
}

async function principal() {
  const fichier = process.argv[2];
  if (!fichier || fichier.startsWith('--')) throw new Error('Usage : node outils/restauration.js <sauvegarde.json> [--appliquer-dev] [--ecraser-recent]');
  const s = lire(fichier);
  const { sql, sortie } = ecrireSql(fichier, s, { ecraserRecent: process.argv.includes('--ecraser-recent') });
  console.log(`SQL écrit : ${sortie}`);
  if (process.argv.includes('--appliquer-dev')) {
    const avant = await appliquerDev(s, sql);
    console.log(`Sauvegarde du dev avant restauration : ${avant}`);
    console.log('Restauration appliquée au dev.');
  }
}

if (require.main === module) principal().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { lire, ecrireSql, appliquerDev };
