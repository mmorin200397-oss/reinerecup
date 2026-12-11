// Applique des fichiers SQL au projet Supabase de DEV (jamais au réel : configDev refuse toute autre adresse).
// Usage : node outils/migrer-dev.js supabase/003_ventes.sql [autres fichiers…]
// Passe par la fonction dev_executer_sql (supabase/dev/000_executer_sql_DEV_SEULEMENT.sql), appelable par la clé secrète seule.
const fs = require('node:fs');
const { configDev, appel } = require('../tests/supabase-dev.js');

(async () => {
  const fichiers = process.argv.slice(2);
  if (!fichiers.length) { console.error('Usage : node outils/migrer-dev.js <fichier.sql>…'); process.exit(2); }
  const cfg = configDev({ comptes: false });
  if (cfg.raison) { console.error(`Impossible : ${cfg.raison}`); process.exit(2); }
  for (const f of fichiers) {
    const requete = fs.readFileSync(f, 'utf8');
    const r = await appel(cfg, '/rest/v1/rpc/dev_executer_sql', { qui: 'secret', methode: 'POST', corps: { requete } });
    if (r.status >= 300) { console.error(`ÉCHEC ${f} : ${r.status} ${JSON.stringify(r.data)}`); process.exit(1); }
    console.log(`appliqué : ${f}`);
  }
  // Laisse à PostgREST le temps de relire le schéma (notify pgrst dans la fonction).
  await new Promise((ok) => setTimeout(ok, 1500));
})();
