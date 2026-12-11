// Tranche 1 : règles d'accès, fonctions d'enregistrement et listes de départ, contre le projet Supabase de DEV (DC-24).
// Sans .env complet ou sans réseau, chaque test s'annonce « ignoré », jamais « passé ».
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev(); // lève une erreur si .env vise une autre instance que le dev
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = Date.now().toString(36); // suffixe unique par exécution
const id = () => crypto.randomUUID();
const TABLES = ['profils', 'categories', 'sous_categories', 'marques', 'marques_categories', 'achats', 'envois', 'articles'];
const VUES = ['achats_resume', 'lieux'];
const FONCTIONS = ['enregistrer_achat', 'ajouter_articles', 'est_membre', 'cle_nom', '_inserer_articles', '_trouver_categorie', '_trouver_marque'];
const crees = { achats: [], noms: [] }; // pour le nettoyage
// Appels avec leurs vrais paramètres : un corps vide donnerait « fonction introuvable » (404) quels que soient les droits.
const ARGS = () => ({
  enregistrer_achat: { p: { id: id(), date_achat: '2026-12-11', prix_centimes: 100, paye_par: lys.id, articles: [] } },
  ajouter_articles: { p_achat: id(), p_envoi: id(), p_lignes: [] },
  est_membre: {},
  cle_nom: { nom: 'x' },
  _inserer_articles: { p_achat: id(), p_envoi: id(), p_lignes: [], p_moi: lys.id },
  _trouver_categorie: { p_nom: 'x' },
  _trouver_marque: { p_cat: 1, p_nom: 'x' },
});
const refuse = (r) => r.status === 401 || r.status === 403;

let lys, lea, intrus;
test.before(async () => {
  if (skip) return;
  [lys, lea, intrus] = await Promise.all(['lys', 'lea', 'intrus'].map((c) => connecter(cfg, cfg.comptes[c])));
  // Une ligne à cacher dans chaque table et vue : sans elle, « zéro ligne » ne prouverait rien.
  const a = achat({ lieu: `Fixture ${S}`, articles: [{ categorie: 'Puzzles', marque: 'Djeco', quantite: 1 }] });
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: a });
  if (r.status !== 200) throw new Error(`fixture : ${r.status} ${JSON.stringify(r.data)}`);
  for (const t of [...TABLES, ...VUES]) {
    const n = (await lire('secret', `${t}?select=*&limit=1`)).data.length;
    if (n < 1) throw new Error(`fixture : ${t} est vide, le test « zéro ligne » ne prouverait rien`);
  }
});

const rpc = (qui, f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui, methode: 'POST', corps });
const lire = (qui, chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui });
function achat(sur = {}) {
  const a = { id: id(), date_achat: '2026-12-11', lieu: `Brocante ${S}`, prix_centimes: 1000, paye_par: lea.id, detail: null, articles: [], ...sur };
  crees.achats.push(a.id);
  return a;
}
const nbArticles = async (achatId) => (await lire('secret', `articles?select=id&achat_id=eq.${achatId}`)).data.length;

// Zéro ligne : refus net (401/403) ou liste vide.
function zeroLigne(r, quoi) {
  assert.ok(r.status === 401 || r.status === 403 || (r.status === 200 && Array.isArray(r.data) && r.data.length === 0),
    `${quoi} : attendu zéro ligne, reçu ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
}

test('US-1.5 : on ne peut pas créer de compte depuis l\'appli', { skip }, async () => {
  const r = await appel(cfg, '/auth/v1/signup', { methode: 'POST', corps: { email: `inscription.${S}@example.com`, password: `Essai-${S}-123456` } });
  assert.strictEqual(r.status, 422);
  assert.strictEqual(r.data.error_code, 'signup_disabled');
});

test('US-6.2 / EG-8 : un visiteur sans compte lit zéro ligne et n\'appelle aucune fonction', { skip }, async () => {
  for (const t of [...TABLES, ...VUES]) zeroLigne(await lire('anonyme', `${t}?select=*&limit=1`), `anonyme lit ${t}`);
  const args = ARGS();
  for (const f of FONCTIONS) {
    const r = await rpc('anonyme', f, args[f]);
    assert.ok(refuse(r), `anonyme appelle ${f} : ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
});

test('EG-8 : la fonction de dev qui exécute du SQL n\'est appelable qu\'avec la clé secrète', { skip }, async () => {
  for (const [qui, jeton] of [['anonyme', 'anonyme'], ['Lys', lys.jeton], ['intrus', intrus.jeton]]) {
    const r = await rpc(jeton, 'dev_executer_sql', { requete: 'select 1' });
    assert.ok(refuse(r), `${qui} appelle dev_executer_sql : ${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
  const r = await rpc('secret', 'dev_executer_sql', { requete: 'select 1' });
  assert.ok(r.status === 200 || r.status === 204, `clé secrète : ${r.status} ${JSON.stringify(r.data)}`);
});

test('US-6.2 / EG-8 : un troisième compte (sans profil) lit zéro ligne et ne peut rien enregistrer', { skip }, async () => {
  for (const t of [...TABLES, ...VUES]) zeroLigne(await lire(intrus.jeton, `${t}?select=*&limit=1`), `intrus lit ${t}`);
  const a = achat({ paye_par: lys.id });
  const r = await rpc(intrus.jeton, 'enregistrer_achat', { p: a });
  assert.ok(r.status >= 400, `intrus enregistre : ${r.status}`);
  assert.strictEqual(await nbArticles(a.id), 0);
  assert.strictEqual((await lire('secret', `achats?id=eq.${a.id}`)).data.length, 0);
  const args = ARGS();
  for (const f of ['_inserer_articles', '_trouver_categorie', '_trouver_marque']) {
    const r = await rpc(intrus.jeton, f, args[f]);
    assert.ok(refuse(r), `intrus appelle ${f} : ${r.status}`);
  }
  // ajouter_articles est permise aux comptes connectés, mais refuse un non-membre.
  const r2 = await rpc(intrus.jeton, 'ajouter_articles', args.ajouter_articles);
  assert.ok(r2.status >= 400 && r2.status < 500 && r2.status !== 404, `intrus ajoute des articles : ${r2.status}`);
});

test('EG-8 : même un membre ne peut écrire directement dans aucune table (profils compris)', { skip }, async () => {
  for (const t of TABLES) {
    const r = await appel(cfg, `/rest/v1/${t}`, { qui: lys.jeton, methode: 'POST', corps: {} });
    assert.ok(r.status === 401 || r.status === 403, `écriture directe dans ${t} : ${r.status}`);
    const col = t === 'marques_categories' ? 'marque_id' : 'id'; // colonne qui existe, sinon 400 sans rien prouver
    const d = await appel(cfg, `/rest/v1/${t}?${col}=not.is.null`, { qui: lys.jeton, methode: 'DELETE' });
    assert.ok(refuse(d), `suppression dans ${t} : ${d.status}`);
  }
  const p = await appel(cfg, `/rest/v1/profils?id=eq.${lys.id}`, { qui: lys.jeton, methode: 'PATCH', corps: { prenom: 'Léa' } });
  assert.ok(p.status === 401 || p.status === 403, `modif de profil : ${p.status}`);
  const args = ARGS();
  for (const f of ['_inserer_articles', '_trouver_categorie', '_trouver_marque']) {
    const r = await rpc(lys.jeton, f, args[f]);
    assert.ok(refuse(r), `membre appelle ${f} : ${r.status}`);
  }
});

test('US-1.6 : chaque membre lit les deux profils avec leur prénom', { skip }, async () => {
  const r = await lire(lys.jeton, 'profils?select=id,prenom&order=prenom');
  assert.deepStrictEqual(r.data.map((p) => p.prenom).sort(), ['Lys', 'Léa'].sort());
  assert.strictEqual(r.data.find((p) => p.id === lea.id).prenom, 'Léa');
});

test('US-2 / US-6.1 / US-2.8 : Lys enregistre un achat et ses articles, Léa le relit, « qui » ne se falsifie pas', { skip }, async () => {
  const a = achat({
    prix_centimes: 1000, cree_par: lea.id, cree_le: '2000-01-01T00:00:00Z',
    articles: [
      { categorie: 'Puzzles', sous_categorie: 'Cadre', marque: 'Djeco', detail: `Puzzle ${S}`, quantite: 3 },
      { categorie: 'Livres', quantite: 1 },
    ],
  });
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: a });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  const vu = await lire(lea.jeton, `achats_resume?id=eq.${a.id}`);
  assert.strictEqual(vu.data.length, 1);
  const v = vu.data[0];
  assert.strictEqual(v.nb_articles, 4);
  assert.strictEqual(v.prix_centimes, 1000);
  assert.strictEqual(v.paye_par_prenom, 'Léa');
  assert.strictEqual(v.cree_par, lys.id, 'cree_par doit être l\'appelant, pas la valeur envoyée');
  assert.ok(v.cree_le > '2026', 'cree_le doit être l\'heure de la base');
  const arts = await lire(lea.jeton, `articles?achat_id=eq.${a.id}&select=rang,cree_par,detail&order=rang`);
  assert.deepStrictEqual(arts.data.map((x) => x.rang), [1, 2, 3, 4]);
  assert.ok(arts.data.every((x) => x.cree_par === lys.id));
});

test('US-2.7 / US-2.6 : un achat sans article est « à trier », puis on lui ajoute des articles', { skip }, async () => {
  const a = achat();
  assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: a })).status, 200);
  assert.strictEqual((await lire(lea.jeton, `achats_resume?id=eq.${a.id}&select=nb_articles`)).data[0].nb_articles, 0);
  const envoi = id();
  const r = await rpc(lea.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: envoi, p_lignes: [{ categorie: 'Livres', quantite: 2 }] });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  assert.strictEqual(await nbArticles(a.id), 2);
  // un second ajout prend les rangs suivants
  await rpc(lea.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: id(), p_lignes: [{ categorie: 'Livres' }] });
  const rangs = (await lire(lea.jeton, `articles?achat_id=eq.${a.id}&select=rang&order=rang`)).data.map((x) => x.rang);
  assert.deepStrictEqual(rangs, [1, 2, 3]);
  // achat inconnu refusé
  assert.ok((await rpc(lea.jeton, 'ajouter_articles', { p_achat: id(), p_envoi: id(), p_lignes: [] })).status >= 400);
});

test('EG-3 : rejouer un envoi ne crée pas de doublon, même deux appels en même temps', { skip }, async () => {
  const a = achat({ articles: [{ categorie: 'Livres', quantite: 2 }] });
  const [r1, r2] = await Promise.all([rpc(lys.jeton, 'enregistrer_achat', { p: a }), rpc(lea.jeton, 'enregistrer_achat', { p: a })]);
  assert.strictEqual(r1.status, 200); assert.strictEqual(r2.status, 200);
  const r3 = await rpc(lys.jeton, 'enregistrer_achat', { p: { ...a, prix_centimes: 9999 } });
  assert.strictEqual(r3.status, 200);
  assert.strictEqual(await nbArticles(a.id), 2);
  assert.strictEqual((await lire('secret', `achats?id=eq.${a.id}&select=prix_centimes`)).data[0].prix_centimes, 1000, 'la première version gagne');
  const envoi = id();
  const lignes = [{ categorie: 'Livres', quantite: 3 }];
  const [e1, e2] = await Promise.all([
    rpc(lys.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: envoi, p_lignes: lignes }),
    rpc(lea.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: envoi, p_lignes: lignes }),
  ]);
  assert.ok(e1.status < 300 && e2.status < 300, `${e1.status} ${e2.status}`);
  await rpc(lys.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: envoi, p_lignes: lignes });
  assert.strictEqual(await nbArticles(a.id), 5);
});

test('US-2.2 / US-2.3 / US-2.4 : la base refuse prix négatif ou démesuré, quantité 0 ou 101, catégorie vide, champs obligatoires manquants', { skip }, async () => {
  const cas = {
    'prix négatif': { prix_centimes: -1 },
    'prix > 100 000 €': { prix_centimes: 10000001 },
    'quantité 0': { articles: [{ categorie: 'Livres', quantite: 0 }] },
    'quantité 101': { articles: [{ categorie: 'Livres', quantite: 101 }] },
    'catégorie vide': { articles: [{ categorie: '   ' }] },
    'sans date': { date_achat: null },
    'sans prix': { prix_centimes: null },
    'payé par un inconnu': { paye_par: intrus.id },
    'lieu trop long': { lieu: 'x'.repeat(201) },
    'détail d\'achat > 1 000': { detail: 'x'.repeat(1001) },
    'détail d\'article > 200': { articles: [{ categorie: 'Livres', detail: 'x'.repeat(201) }] },
    'catégorie > 200': { articles: [{ categorie: 'x'.repeat(201) }] },
    'marque > 200': { articles: [{ categorie: 'Livres', marque: 'x'.repeat(201) }] },
  };
  for (const [nom, sur] of Object.entries(cas)) {
    const a = achat(sur);
    const r = await rpc(lys.jeton, 'enregistrer_achat', { p: a });
    assert.ok(r.status >= 400, `${nom} accepté (${r.status})`);
    assert.strictEqual((await lire('secret', `achats?id=eq.${a.id}`)).data.length, 0, `${nom} : achat écrit à moitié`);
  }
  // Identifiant qui n'est pas un UUID : refusé (pas ajouté à crees, le nettoyage filtre sur des UUID).
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: { ...achat(), id: 'pas-un-uuid' } });
  assert.ok(r.status >= 400, `id non UUID accepté (${r.status})`);
});

test('US-7.2 / US-7.5 : un nom tapé est ajouté une fois ; majuscules, accents, espaces et apostrophe ne créent pas de doublon', { skip }, async () => {
  const nom = `Zz${S} Éveil`;
  for (const variante of [nom, `  zz${S.toUpperCase()}   eveil `, `ZZ${S} ÉVEIL`]) {
    const r = await rpc(lys.jeton, 'enregistrer_achat', { p: achat({ articles: [{ categorie: variante, sous_categorie: `Sous ${S}`, marque: `L’École des loisirs` }] }) });
    assert.strictEqual(r.status, 200, `${variante} : ${JSON.stringify(r.data)}`);
  }
  const cats = await lire(lea.jeton, `categories?select=id,nom&nom=ilike.zz${S}*`);
  assert.strictEqual(cats.data.length, 1, JSON.stringify(cats.data));
  assert.strictEqual(cats.data[0].nom, nom, 'le premier nom écrit est gardé');
  crees.noms.push(cats.data[0].id);
  const marques = await lire(lea.jeton, `marques?select=nom&nom=ilike.*cole des loisirs*`);
  assert.deepStrictEqual(marques.data.map((m) => m.nom), ["L'École des loisirs"]);
  const sous = await lire(lea.jeton, `sous_categories?select=id&categorie_id=eq.${cats.data[0].id}`);
  assert.strictEqual(sous.data.length, 1);
});

test('US-7.1 / US-7.3 : les listes de départ sont celles de l\'annexe A, marques de la catégorie dans l\'ordre de l\'annexe', { skip }, async () => {
  const spec = fs.readFileSync(path.join(__dirname, '..', '..', 'SPEC.md'), 'utf8');
  const lignes = spec.slice(spec.indexOf('## Annexe A')).split('\n')
    .filter((l) => l.startsWith('| ') && !l.startsWith('| Catégorie'))
    .map((l) => l.split('|').slice(1, 4).map((c) => c.trim()));
  assert.strictEqual(lignes.length, 7);
  const cats = (await lire(lys.jeton, 'categories?select=id,nom,ordre&ordre=lt.1000&order=ordre')).data;
  assert.deepStrictEqual(cats.map((c) => c.nom), lignes.map((l) => l[0]));
  for (const [cat, sous, marques] of lignes) {
    const c = cats.find((x) => x.nom === cat);
    const s = (await lire(lys.jeton, `sous_categories?select=nom&categorie_id=eq.${c.id}&ordre=lt.1000&order=ordre`)).data.map((x) => x.nom);
    assert.deepStrictEqual(s, sous.split(',').map((x) => x.trim()), cat);
    const m = (await lire(lys.jeton, `marques_categories?select=ordre,marques(nom)&categorie_id=eq.${c.id}&ordre=lt.1000&order=ordre`)).data.map((x) => x.marques.nom);
    assert.deepStrictEqual(m, marques.split(',').map((x) => x.replace(/\*\*/g, '').trim()), cat);
  }
  const puzzles = cats.find((x) => x.nom === 'Puzzles');
  const m = (await lire(lys.jeton, `marques_categories?select=marques(nom)&categorie_id=eq.${puzzles.id}&order=ordre&limit=4`)).data.map((x) => x.marques.nom);
  assert.deepStrictEqual(m, ['Djeco', 'Janod', 'Nathan', 'Ravensburger']);
});

test.after(async () => {
  if (skip || !crees.achats.length) return;
  const liste = crees.achats.join(',');
  for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  for (const c of crees.noms) {
    await appel(cfg, `/rest/v1/marques_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/sous_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/categories?id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  }
});
