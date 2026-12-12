// Tranche 8 : sauvegarde et restauration (US-13.2, choix 62 et 63, DC-85, DC-87, DC-88, DC-94).
// Fonctions pures de outils/sauvegarde-lib.js, sans réseau ; puis une sauvegarde du dev lue de bout en bout (lecture seule).
const test = require('node:test');
const assert = require('node:assert');
const L = require('../../outils/sauvegarde-lib.js');
const { configDev, appel } = require('../supabase-dev.js');

const LYS = '00000000-0000-4000-8000-00000000000a', LEA = '00000000-0000-4000-8000-00000000000b';
function jeu() {
  return {
    format: 1, instance: 'dev', url: 'https://exemple.supabase.co', date: '2026-12-11T20:00:00.000Z',
    tables: {
      profils: [{ id: LYS, prenom: 'Lys' }, { id: LEA, prenom: 'Léa' }],
      categories: [{ id: 1, nom: 'Livres', cle: 'livres', masque: false, ordre: 10 }],
      sous_categories: [{ id: 3, categorie_id: 1, nom: 'BD', cle: 'bd', masque: true, ordre: 1000 }],
      marques: [{ id: 2, nom: "L'École des loisirs", cle: "l'ecole des loisirs", masque: false }],
      marques_categories: [{ marque_id: 2, categorie_id: 1, ordre: 1000 }],
      achats: [{ id: 'a1', date_achat: '2026-03-02', lieu: 'Vide-grenier $r_x$ ; drop table', prix_centimes: 1250, paye_par: LEA, detail: "lot d'été", cree_par: LYS, cree_le: '2026-03-02T10:00:00+00:00', modifie_par: null, modifie_le: null }],
      envois: [{ id: 'e1', achat_id: 'a1', cree_par: LYS, cree_le: '2026-03-02T10:00:00+00:00' }],
      articles: [{ id: 'r1', achat_id: 'a1', envoi_id: 'e1', categorie_id: 1, sous_categorie_id: 3, marque_id: 2, detail: null, rang: 1, cree_par: LYS, cree_le: '2026-03-02T10:00:00+00:00', modifie_par: null, modifie_le: null }],
      sorties: [{ id: 's1', article_id: 'r1', motif: 'vendu', date_sortie: '2026-04-01', prix_centimes: 300, frais_centimes: 50, encaisse_par: LEA, cree_par: LEA, cree_le: '2026-04-01T09:00:00+00:00', modifie_par: null, modifie_le: null }],
      reglements: [{ id: 'g1', date_reglement: '2026-05-01', montant_centimes: 99, de: LYS, a: LEA, cree_par: null, cree_le: '2026-05-01T09:00:00+00:00' }],
      ids_supprimes: [{ id: 'z1', quoi: 'achat', supprime_le: '2026-04-02T09:00:00+00:00' }],
    },
  };
}
// Tirage imposé : d'abord « x » (présent dans les données sous la forme $r_x$), puis « y ».
const tirage = () => { const v = ['x', 'x', 'y', 'y', 'z', 'z']; let k = 0; return () => v[k++] || `n${k}`; };

test('US-13.2 / DC-85 : une sauvegarde abîmée est refusée avant tout SQL', () => {
  assert.throws(() => L.sqlRestauration({ ...jeu(), format: 2 }), /format/i);
  const sansTable = jeu(); delete sansTable.tables.reglements;
  assert.throws(() => L.sqlRestauration(sansTable), /reglements/);
  const pasListe = jeu(); pasListe.tables.achats = {};
  assert.throws(() => L.sqlRestauration(pasListe), /achats/);
  assert.throws(() => L.sqlRestauration(null), /sauvegarde/i);
});

test('US-13.2 / DC-88 / RD-1 : un seul bloc do, étiquettes tirées absentes des données', () => {
  const sql = L.sqlRestauration(jeu(), { alea: tirage() });
  const corps = sql.replace(/^--.*\n/gm, '');
  assert.match(corps, /^do \$r_y\$\n/);
  assert.ok(corps.trimEnd().endsWith('$r_y$;'));
  assert.ok(!sql.includes('$d_x$'), "l'étiquette intérieure évite aussi le texte des données");
  assert.strictEqual(corps.split('$r_y$').length, 3, 'étiquette extérieure : ouverture et fermeture seulement');
  // Le texte piégé reste dans le JSON, entre les étiquettes intérieures.
  const debut = corps.indexOf('$d_'), fin = corps.lastIndexOf('$d_');
  assert.ok(corps.indexOf('drop table') > debut && corps.indexOf('drop table') < fin);
});

test('US-13.2 / DC-88 : suppressions dans l\'ordre des clés étrangères, profils jamais supprimés', () => {
  const sql = L.sqlRestauration(jeu(), { alea: tirage() });
  const ordre = ['sorties', 'articles', 'envois', 'achats', 'reglements', 'marques_categories', 'sous_categories', 'marques', 'categories', 'ids_supprimes']
    .map((t) => sql.indexOf(`delete from public.${t} where true;`));
  assert.ok(ordre.every((i) => i > 0), 'chaque table est vidée');
  assert.deepStrictEqual([...ordre].sort((a, b) => a - b), ordre);
  assert.ok(!/delete from public\.profils/.test(sql));
  assert.ok(!/insert into public\.profils/.test(sql));
});

test('US-13.2 / DC-88 : insertions dans l\'ordre, identifiants des listes imposés, personnes traduites par prénom', () => {
  const sql = L.sqlRestauration(jeu(), { alea: tirage() });
  const ordre = ['categories', 'sous_categories', 'marques', 'marques_categories', 'achats', 'envois', 'articles', 'sorties', 'reglements', 'ids_supprimes']
    .map((t) => sql.indexOf(`insert into public.${t} (`));
  assert.ok(ordre.every((i) => i > 0));
  assert.deepStrictEqual([...ordre].sort((a, b) => a - b), ordre);
  for (const t of ['categories', 'sous_categories', 'marques']) assert.match(sql, new RegExp(`insert into public\\.${t} \\([^)]*\\) overriding system value`));
  assert.ok(!/insert into public\.achats \([^)]*\) overriding/.test(sql));
  for (const c of ['paye_par', 'cree_par', 'modifie_par', 'encaisse_par', 'de', 'a']) assert.ok(sql.includes(`(select nouveau from _p where ancien = r.${c})`), c);
  assert.match(sql, /Crée d''abord les comptes de/);
  assert.match(sql, /setval\(pg_get_serial_sequence\('public\.categories', 'id'\)/);
  assert.match(sql, /information_schema\.columns/);
});

test('US-13.2 / DC-94 / RD-3 : garde contre les saisies plus récentes, levée par --ecraser-recent', () => {
  const garde = L.sqlRestauration(jeu(), { alea: tirage() });
  assert.match(garde, /Des saisies sont plus récentes que la sauvegarde/);
  assert.ok(garde.includes("'2026-12-11T20:00:00.000Z'::timestamptz"));
  for (const t of ['achats', 'envois', 'articles', 'sorties', 'reglements']) assert.ok(garde.includes(`from public.${t} where cree_le >`), t);
  assert.ok(garde.includes('from public.ids_supprimes where supprime_le >'));
  const force = L.sqlRestauration(jeu(), { alea: tirage(), ecraserRecent: true });
  assert.ok(!/plus récentes/.test(force));
});

test('US-13.2 / DC-94 / RD-2 : en-tête avec l\'instance et la date d\'origine, consigne de sauvegarde', () => {
  const sql = L.sqlRestauration(jeu(), { alea: tirage() });
  const tete = sql.split('\ndo ')[0];
  assert.match(tete, /instance dev/);
  assert.match(tete, /2026-12-11T20:00:00\.000Z/);
  assert.match(tete, /sauvegarde/i);
});

test('US-13.2 / relecture M1 : le SQL vérifie la base où il tourne (dev seul porte dev_executer_sql)', () => {
  const avant = (sql) => sql.slice(sql.indexOf('\nbegin'), sql.indexOf('delete from'));
  const dev = avant(L.sqlRestauration(jeu(), { alea: tirage(), ecraserRecent: true }));
  assert.match(dev, /if to_regproc\('public\.dev_executer_sql'\) is null then raise exception 'Sauvegarde du dev : refusée hors du projet de dev'/);
  const reel = avant(L.sqlRestauration({ ...jeu(), instance: 'reel' }, { alea: tirage(), ecraserRecent: true }));
  assert.match(reel, /if to_regproc\('public\.dev_executer_sql'\) is not null then raise exception 'Sauvegarde du réel : refusée sur le projet de dev'/);
});

test('US-13.2 / S-2 : le SQL exige d\'abord le marqueur de la base (table instance), avant toute autre garde', () => {
  const avant = (sql) => sql.slice(sql.indexOf('\nbegin'), sql.indexOf('delete from'));
  const dev = avant(L.sqlRestauration(jeu(), { alea: tirage(), ecraserRecent: true }));
  const reel = avant(L.sqlRestauration({ ...jeu(), instance: 'reel' }, { alea: tirage(), ecraserRecent: true }));
  assert.match(dev, /^\nbegin\n  if not exists \(select 1 from public\.instance where nature = 'dev'\) then raise exception 'Cette base n''est pas marquée « dev » : restauration refusée, rien n''a changé'; end if;/);
  assert.match(reel, /^\nbegin\n  if not exists \(select 1 from public\.instance where nature = 'reel'\) then raise exception 'Cette base n''est pas marquée « reel » : restauration refusée, rien n''a changé'; end if;/);
  assert.match(dev, /dev_executer_sql/, 'l\'ancienne garde reste en plus');
});

test('US-13.2 / relecture m1 : la garde voit aussi une liste ajoutée après la sauvegarde', () => {
  const garde = L.sqlRestauration(jeu(), { alea: tirage() });
  assert.ok(garde.includes('exists (select 1 from public.categories where id > 1)'));
  assert.ok(garde.includes('exists (select 1 from public.sous_categories where id > 3)'));
  assert.ok(garde.includes('exists (select 1 from public.marques where id > 2)'));
  const vide = jeu(); vide.tables.marques = [];
  assert.ok(L.sqlRestauration(vide, { alea: tirage() }).includes('exists (select 1 from public.marques where id > 0)'));
});

test('US-13.2 / relecture m2 : une sauvegarde aux clés en double ou à un lien cassé est refusée', () => {
  assert.doesNotThrow(() => L.coherence(jeu()));
  const double = jeu(); double.tables.articles.push({ ...double.tables.articles[0] });
  assert.throws(() => L.coherence(double), /articles.*double/);
  const casse = jeu(); casse.tables.sorties[0].article_id = 'r9';
  assert.throws(() => L.coherence(casse), /sorties.*article_id.*r9/);
  const sansAchat = jeu(); sansAchat.tables.achats = [];
  assert.throws(() => L.coherence(sansAchat), /achat_id/);
  const nul = jeu(); nul.tables.articles[0].marque_id = null;
  assert.doesNotThrow(() => L.coherence(nul));
});

test('US-13.2 / relecture m2 : lue pendant une saisie, la base est relue (3 fois au plus) avant de refuser', async () => {
  const casse = jeu(); casse.tables.achats = [];
  let n = 0;
  const s = await L.lireInstance({}, 'dev', { lire: async () => (++n === 1 ? casse : jeu()), pause: 0 });
  assert.strictEqual(n, 2);
  assert.strictEqual(s.tables.achats.length, 1);
  n = 0;
  await assert.rejects(L.lireInstance({}, 'dev', { lire: async () => { n++; return casse; }, pause: 0 }), /incohérente.*quand personne ne saisit/s);
  assert.strictEqual(n, 3);
  n = 0;
  await assert.rejects(L.lireInstance({}, 'dev', { lire: async () => { n++; throw new Error('Lecture de achats impossible : 500'); }, pause: 0 }), /impossible/);
  assert.strictEqual(n, 1, 'une panne du serveur ne se relit pas');
});

test('US-13.2 / DC-94 / RD-2 : une sauvegarde du réel ne s\'applique jamais au dev', () => {
  const dev = 'https://dev.supabase.co';
  assert.doesNotThrow(() => L.verifierPourDev({ ...jeu(), instance: 'dev', url: dev }, dev));
  assert.throws(() => L.verifierPourDev({ ...jeu(), instance: 'reel', url: dev }, dev), /réel/);
  assert.throws(() => L.verifierPourDev({ ...jeu(), instance: 'dev', url: 'https://autre.supabase.co' }, dev), /dev/);
});

test('US-13.2 / DC-94 / RD-4 : nom daté à la seconde, heure locale', () => {
  assert.strictEqual(L.nomSauvegarde('dev', new Date(2026, 11, 1, 0, 5, 9)), 'dev-2026-12-01-000509.json');
  assert.strictEqual(L.nomSauvegarde('reel', new Date(2026, 0, 31, 23, 59, 59)), 'reel-2026-01-31-235959.json');
});

test('US-13.2 : chiffres d\'une sauvegarde (lignes par table et totaux)', () => {
  const c = L.chiffres(jeu());
  assert.strictEqual(c.lignes.achats, 1);
  assert.strictEqual(c.lignes.profils, 2);
  assert.strictEqual(c.lignes.marques_categories, 1);
  assert.deepStrictEqual({ paye: c.paye, ventes: c.ventes, frais: c.frais, reglements: c.reglements }, { paye: 1250, ventes: 300, frais: 50, reglements: 99 });
});

test('US-13.2 : comparer deux sauvegardes, table par table, sans tenir compte de l\'ordre', () => {
  const a = jeu(), b = jeu();
  b.tables.categories.reverse();
  assert.deepStrictEqual(L.comparer(a, b), []);
  b.tables.achats[0].prix_centimes = 1251;
  b.tables.reglements = [];
  const d = L.comparer(a, b);
  assert.ok(d.some((x) => /achats/.test(x)) && d.some((x) => /reglements/.test(x)), d.join('\n'));
});

test('US-13.2 / RD-8 : changer les identifiants des profils garde les prénoms et suit chaque colonne de personne', () => {
  const a = jeu();
  let k = 0;
  const b = L.changerIdsProfils(a, () => `11111111-1111-4111-8111-11111111111${k++}`);
  assert.notStrictEqual(b.tables.profils[0].id, a.tables.profils[0].id);
  assert.strictEqual(b.tables.achats[0].paye_par, b.tables.profils.find((p) => p.prenom === 'Léa').id);
  assert.notStrictEqual(b.tables.profils[0].id, b.tables.profils[1].id);
  assert.strictEqual(b.tables.reglements[0].de, b.tables.profils.find((p) => p.prenom === 'Lys').id);
  assert.strictEqual(b.tables.reglements[0].cree_par, null);
  assert.strictEqual(a.tables.achats[0].paye_par, LEA, "l'original n'est pas touché");
});

const cfg = (() => { try { return configDev({ comptes: false }); } catch (x) { return { raison: x.message }; } })();
test('US-13.2 / DC-94 / RD-6 : sauvegarde du dev lue en entier, chaque table au compte de la base', { skip: cfg.raison ? `ignoré : ${cfg.raison}` : false, timeout: 120000 }, async () => {
  const s = await L.lireInstance({ url: cfg.url, cle: cfg.secrete }, 'dev');
  assert.ok(Math.abs(new Date(s.date) - Date.now()) < 10 * 60e3, 'date = heure du serveur (relecture m1)');
  assert.doesNotThrow(() => L.coherence(s));
  assert.strictEqual(s.format, 1);
  assert.strictEqual(s.instance, 'dev');
  for (const t of L.TABLES.map((x) => x.nom)) assert.ok(Array.isArray(s.tables[t]), t);
  assert.ok(s.tables.profils.some((p) => p.prenom === 'Lys'));
  assert.ok(s.tables.categories.length > 0);
  assert.doesNotThrow(() => L.sqlRestauration(s));
});

// S-2 (relecture de sécurité V1) : la base de dev porte le marqueur « dev » ; un SQL fait pour le réel s'y arrête dès sa
// première ligne, sur le marqueur. Le bloc do lève avant toute écriture : rien ne change, même avec d'autres tests en cours.
test('S-2 : la base de dev est marquée « dev » ; le SQL d\'une sauvegarde du réel y est refusé par le marqueur', { skip: cfg.raison ? `ignoré : ${cfg.raison}` : false }, async () => {
  const exec = (requete) => appel(cfg, '/rest/v1/rpc/dev_executer_sql', { qui: 'secret', methode: 'POST', corps: { requete } });
  const lu = await exec("do $m$ begin if not exists (select 1 from public.instance where nature = 'dev') then raise exception 'pas de marqueur dev'; end if; end $m$;");
  assert.ok(lu.status < 300, `marqueur « dev » absent : ${lu.status} ${JSON.stringify(lu.data)}`);
  const r = await exec(L.sqlRestauration({ ...jeu(), instance: 'reel' }, { ecraserRecent: true }));
  assert.ok(r.status >= 300, 'le SQL du réel ne doit jamais passer sur le dev');
  assert.match(JSON.stringify(r.data), /pas marquée « reel »/);
});
