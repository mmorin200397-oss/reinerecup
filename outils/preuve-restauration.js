// Preuve de restauration sur le projet de DEV uniquement (tranche 8, US-13.2, DC-93, DC-94).
// Lancé seul : il vide le dev un instant, donc jamais en même temps que la suite de tests.
// Usage : node outils/preuve-restauration.js
// Étapes : sauvegarde A (écrite avant de rien vider) ; garde des saisies récentes ; restauration d'une sauvegarde vide ;
// restauration de A ; A et la base relue égales table par table, mêmes chiffres relus en base ;
// restauration de A avec d'autres identifiants de profils (RD-8) ; compteur des listes.
const L = require('./sauvegarde-lib.js');
const { configDev, appel } = require('../tests/supabase-dev.js');
const { sauvegarder } = require('./sauvegarde.js');

const cfg = configDev({ comptes: false });
if (cfg.raison) { console.error(`Configuration du dev incomplète : ${cfg.raison}`); process.exit(1); }
const acces = { url: cfg.url, cle: cfg.secrete };

async function executer(sql) {
  const r = await appel(cfg, '/rest/v1/rpc/dev_executer_sql', { qui: 'secret', methode: 'POST', corps: { requete: sql } });
  if (r.status >= 300) { const e = new Error((r.data && r.data.message) || JSON.stringify(r.data)); e.refus = true; throw e; }
}

// Chiffres relus en base, par des requêtes à part du lecteur de la sauvegarde.
async function chiffresBase() {
  const lignes = {};
  for (const t of L.TABLES) {
    const r = await fetch(`${cfg.url}/rest/v1/${t.nom}?select=*&limit=1`, { headers: { apikey: cfg.secrete, Prefer: 'count=exact' } });
    lignes[t.nom] = Number(/\/(\d+)$/.exec(r.headers.get('content-range'))[1]);
  }
  const lire = async (chemin) => { const r = await appel(cfg, chemin, { qui: 'secret' }); if (r.status !== 200) throw new Error(`${chemin} : ${r.status}`); return r.data; };
  const comptes = await lire('/rest/v1/comptes_totaux?select=*&order=profil.asc');
  let stock = 0;
  for (let d = 0; ; d += 1000) {
    const p = await lire(`/rest/v1/articles_etat?select=id,cout_centimes&en_stock=is.true&order=id.asc&offset=${d}&limit=1000`);
    stock += p.reduce((t, x) => t + x.cout_centimes, 0);
    if (p.length < 1000) break;
  }
  return { lignes, comptes, stock };
}

const egal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let etape = 0;
function verifier(ok, quoi) {
  etape++;
  console.log(`${ok ? 'OK' : 'KO'} ${etape}. ${quoi}`);
  if (!ok) throw new Error(`Échec : ${quoi}`);
}

async function principal() {
  const debut = Date.now();
  const { s: A, fichier } = await sauvegarder({ instance: 'dev', ...acces });
  console.log(`Sauvegarde A : ${fichier} (${(JSON.stringify(A).length / 1e6).toFixed(2)} Mo)`);
  const avant = await chiffresBase();
  console.log(`Avant : ${JSON.stringify(avant.lignes)} ; stock ${avant.stock} centimes`);
  try {
    // Garde : une sauvegarde plus ancienne que des saisies est refusée, rien ne change.
    let refus = '';
    try { await executer(L.sqlRestauration({ ...A, date: '2000-01-01T00:00:00Z' })); } catch (e) { refus = e.message; }
    verifier(/plus récentes/.test(refus) && egal(await chiffresBase(), avant), 'sauvegarde plus ancienne que des saisies : refusée, base intacte');

    const vide = { ...A, tables: Object.fromEntries(L.TABLES.map((t) => [t.nom, t.nom === 'profils' ? A.tables.profils : []])) };
    await executer(L.sqlRestauration(vide, { ecraserRecent: true }));
    const apresVide = await chiffresBase();
    verifier(L.TABLES.every((t) => t.nom === 'profils' || apresVide.lignes[t.nom] === 0), 'restauration d\'une sauvegarde vide : toutes les tables de données à 0');

    await executer(L.sqlRestauration(A));
    const B = await L.lireInstance(acces, 'dev');
    const ecarts = L.comparer(A, B);
    verifier(ecarts.length === 0, `A restaurée : base relue égale à A table par table${ecarts.length ? ` (${ecarts.join(' ; ')})` : ''}`);
    verifier(egal(await chiffresBase(), avant), 'mêmes chiffres relus en base (lignes, comptes de chacune, valeur du stock)');
    verifier(egal(L.chiffres(A), L.chiffres(B)), 'mêmes chiffres de sauvegarde (payé, ventes, frais, règlements)');

    // RD-8 : autres identifiants de profils, mêmes prénoms : la traduction est exécutée.
    await executer(L.sqlRestauration(L.changerIdsProfils(A), { ecraserRecent: true }));
    const C = await L.lireInstance(acces, 'dev');
    verifier(L.comparer(A, C).length === 0, 'profils aux identifiants changés : base relue égale à A');

    // Compteur des listes : une catégorie ajoutée après restauration ne heurte pas un identifiant restauré.
    const maxi = Math.max(0, ...A.tables.categories.map((c) => Number(c.id)));
    const r = await appel(cfg, '/rest/v1/categories', { qui: 'secret', methode: 'POST', corps: { nom: `Essai compteur ${Date.now()}` }, entetes: { Prefer: 'return=representation' } });
    const id = r.data && r.data[0] && r.data[0].id;
    if (id) await appel(cfg, `/rest/v1/categories?id=eq.${id}`, { qui: 'secret', methode: 'DELETE' });
    verifier(r.status === 201 && Number(id) > maxi, `catégorie ajoutée après restauration : identifiant ${id} > ${maxi}`);
    verifier(egal(await chiffresBase(), avant), 'base finale identique au départ');
    console.log(`Preuve réussie en ${((Date.now() - debut) / 1000).toFixed(1)} s.`);
  } catch (e) {
    console.error(e.message);
    console.error(`Pour remettre le dev comme au départ : node outils/restauration.js "${fichier}" --appliquer-dev --ecraser-recent`);
    process.exit(1);
  }
}

principal().catch((e) => { console.error(e.message); process.exit(1); });
