// Crée (ou remet d'aplomb) les trois comptes de test du projet de DEV (DC-21) :
// Lys-test et Léa-test avec leur profil, Intrus-test sans profil.
// Mots de passe tirés au hasard et rangés dans .env (jamais dans Git). Usage : node outils/comptes.js
const crypto = require('node:crypto');
const { configDev, lireEnv, ecrireEnv, appel } = require('../tests/supabase-dev.js');

const COMPTES = [
  { cle: 'LYS', mail: 'lys.test@example.com', prenom: 'Lys' },
  { cle: 'LEA', mail: 'lea.test@example.com', prenom: 'Léa' },
  { cle: 'INTRUS', mail: 'intrus.test@example.com', prenom: null },
];

async function principal() {
  const cfg = configDev({ comptes: false });
  if (cfg.raison) throw new Error(cfg.raison);
  const env = lireEnv();
  const liste = await appel(cfg, '/auth/v1/admin/users?per_page=1000', { qui: 'secret' });
  if (liste.status !== 200) throw new Error(`Liste des comptes impossible : ${liste.status} ${JSON.stringify(liste.data)}`);
  for (const c of COMPTES) {
    const mdp = env[`${c.cle}_TEST_MDP`] || crypto.randomBytes(18).toString('base64url');
    const existant = liste.data.users.find((u) => u.email === c.mail);
    let id;
    if (existant) {
      const r = await appel(cfg, `/auth/v1/admin/users/${existant.id}`, { qui: 'secret', methode: 'PUT', corps: { password: mdp } });
      if (r.status !== 200) throw new Error(`Mise à jour de ${c.mail} impossible : ${r.status}`);
      id = existant.id;
    } else {
      const r = await appel(cfg, '/auth/v1/admin/users', { qui: 'secret', methode: 'POST', corps: { email: c.mail, password: mdp, email_confirm: true } });
      if (r.status !== 200) throw new Error(`Création de ${c.mail} impossible : ${r.status} ${JSON.stringify(r.data)}`);
      id = r.data.id;
    }
    ecrireEnv({ [`${c.cle}_TEST_MAIL`]: c.mail, [`${c.cle}_TEST_MDP`]: mdp });
    if (c.prenom) {
      const r = await appel(cfg, '/rest/v1/profils?on_conflict=id', {
        qui: 'secret', methode: 'POST', corps: { id, prenom: c.prenom },
        entetes: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      });
      if (r.status >= 300) throw new Error(`Profil de ${c.prenom} impossible : ${r.status} ${JSON.stringify(r.data)}`);
    }
    console.log(`${c.mail} : ${existant ? 'mis à jour' : 'créé'}${c.prenom ? `, profil ${c.prenom}` : ', sans profil'}`);
  }
}

principal().catch((e) => { console.error(e.message); process.exit(1); });
