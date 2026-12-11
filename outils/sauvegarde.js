// Sauvegarde datée (tranche 8, choix 62, DC-94). Lecture seule : rien n'est écrit en base.
// Usage : node outils/sauvegarde.js          sauvegarde le projet de dev
//         node outils/sauvegarde.js --reel   sauvegarde l'instance réelle (REEL_URL et REEL_CLE_SECRETE dans .env)
// Fichier : sauvegardes/<instance>-AAAA-MM-JJ-HHMMSS.json (dossier exclu de Git), jamais écrasé.
const fs = require('node:fs');
const path = require('node:path');
const L = require('./sauvegarde-lib.js');
const { URL_DEV, lireEnv, configDev } = require('../tests/supabase-dev.js');

const DOSSIER = path.join(__dirname, '..', 'sauvegardes');
const euros = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;

function acces(reel) {
  if (!reel) {
    const cfg = configDev({ comptes: false });
    if (cfg.raison) throw new Error(`Configuration du dev incomplète : ${cfg.raison}`);
    return { instance: 'dev', url: cfg.url, cle: cfg.secrete };
  }
  const env = lireEnv();
  if (!env.REEL_URL || !env.REEL_CLE_SECRETE) throw new Error('Il manque REEL_URL ou REEL_CLE_SECRETE dans .env');
  // On croirait sauvegarder le réel alors qu'on lit le dev.
  if (env.REEL_URL.replace(/\/$/, '') === URL_DEV) throw new Error('Refus : REEL_URL vaut l\'adresse du projet de dev');
  return { instance: 'reel', url: env.REEL_URL, cle: env.REEL_CLE_SECRETE };
}

// Écrit la sauvegarde en une fois, sous un nom temporaire puis renommé : une coupure ne laisse aucun fichier à moitié.
async function sauvegarder(a, date = new Date()) {
  const s = await L.lireInstance({ url: a.url, cle: a.cle }, a.instance);
  fs.mkdirSync(DOSSIER, { recursive: true });
  const fichier = path.join(DOSSIER, L.nomSauvegarde(a.instance, date));
  if (fs.existsSync(fichier)) throw new Error(`Refus : ${fichier} existe déjà`);
  const provisoire = `${fichier}.en-cours`;
  fs.writeFileSync(provisoire, JSON.stringify(s));
  fs.renameSync(provisoire, fichier);
  return { s, fichier };
}

function afficherChiffres(s) {
  const c = L.chiffres(s);
  console.log(Object.entries(c.lignes).map(([t, n]) => `  ${t} : ${n}`).join('\n'));
  console.log(`  payé : ${euros(c.paye)} ; ventes : ${euros(c.ventes)} ; frais : ${euros(c.frais)} ; règlements : ${euros(c.reglements)}`);
}

async function principal() {
  const a = acces(process.argv.includes('--reel'));
  console.log(`Sauvegarde de l'instance ${a.instance}… (à faire de préférence quand personne ne saisit)`);
  const { s, fichier } = await sauvegarder(a);
  console.log(`Écrit : ${fichier}`);
  afficherChiffres(s);
}

if (require.main === module) principal().catch((e) => { console.error(e.message); process.exit(1); });

module.exports = { acces, sauvegarder, afficherChiffres, DOSSIER };
