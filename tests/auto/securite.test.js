// Tranches 1 et 2 : règles d'accès, fonctions d'enregistrement et listes de départ, contre le projet Supabase de DEV (DC-24).
// Sans .env complet ou sans réseau, chaque test s'annonce « ignoré », jamais « passé ».
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');
const { coutsDesArticles, benefice } = require('../../docs/js/calculs.js');

const cfg = configDev(); // lève une erreur si .env vise une autre instance que le dev
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = Date.now().toString(36); // suffixe unique par exécution
const id = () => crypto.randomUUID();
const TABLES = ['profils', 'categories', 'sous_categories', 'marques', 'marques_categories', 'achats', 'envois', 'articles', 'sorties', 'ids_supprimes', 'reglements'];
const VUES = ['achats_resume', 'lieux', 'articles_etat', 'comptes_totaux'];
const MODIFIABLE = { profils: 'prenom', categories: 'nom', sous_categories: 'nom', marques: 'nom', marques_categories: 'marque_id',
  achats: 'lieu', envois: 'cree_le', articles: 'detail', sorties: 'motif', ids_supprimes: 'supprime_le', reglements: 'montant_centimes' };
const FONCTIONS = ['enregistrer_achat', 'ajouter_articles', 'enregistrer_sortie', 'est_membre', 'cle_nom', '_inserer_articles', '_trouver_categorie', '_trouver_marque', '_reponse_sortie', '_lire_centimes',
  'modifier_achat', 'modifier_article', 'modifier_sortie', 'annuler_sortie', 'supprimer_article', 'supprimer_achat', '_valeurs_sortie', '_lire_id',
  'enregistrer_reglement', 'supprimer_reglement', '_dette', '_reponse_reglement'];
const crees = { achats: [], noms: [], marques: [], reglements: [] }; // pour le nettoyage
// Appels avec leurs vrais paramètres : un corps vide donnerait « fonction introuvable » (404) quels que soient les droits.
const ARGS = () => ({
  enregistrer_achat: { p: { id: id(), date_achat: '2026-12-11', prix_centimes: 100, paye_par: lys.id, articles: [] } },
  ajouter_articles: { p_achat: id(), p_envoi: id(), p_lignes: [] },
  enregistrer_sortie: { p: { id: id(), article_id: id(), motif: 'donne', date_sortie: '2026-12-11' } },
  est_membre: {},
  cle_nom: { nom: 'x' },
  _inserer_articles: { p_achat: id(), p_envoi: id(), p_lignes: [], p_moi: lys.id },
  _trouver_categorie: { p_nom: 'x' },
  _trouver_marque: { p_cat: 1, p_nom: 'x' },
  _reponse_sortie: { p_id: id() },
  _lire_centimes: { p_texte: '1', p_quoi: 'x' },
  modifier_achat: { p: { id: id(), date_achat: '2026-12-11', prix_centimes: 100, paye_par: lys.id } },
  modifier_article: { p: { id: id(), categorie: 'Livres' } },
  modifier_sortie: { p: { id: id(), motif: 'donne', date_sortie: '2026-12-11' } },
  annuler_sortie: { p_id: id() },
  supprimer_article: { p_id: id(), p_sorties: 0 },
  supprimer_achat: { p_id: id(), p_articles: 0, p_sorties: 0 },
  _valeurs_sortie: { p: {}, p_date_achat: '2026-12-11' },
  _lire_id: { p_texte: id() },
  enregistrer_reglement: { p: { id: id(), de: lys.id, a: lea.id, montant_centimes: 100 } },
  supprimer_reglement: { p_id: id() },
  _dette: { x: {}, y: {} },
  _reponse_reglement: { p_id: id() },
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
  const [art] = await articlesDe(a.id);
  const v = await rpc(lys.jeton, 'enregistrer_sortie', { p: { id: id(), article_id: art.id, motif: 'donne', date_sortie: a.date_achat } });
  if (v.status !== 200) throw new Error(`fixture sortie : ${v.status} ${JSON.stringify(v.data)}`);
  const jetable = achat({ lieu: `Jetable ${S}` }); // remplit ids_supprimes
  await rpc(lys.jeton, 'enregistrer_achat', { p: jetable });
  await rpc(lys.jeton, 'supprimer_achat', { p_id: jetable.id, p_articles: 0, p_sorties: 0 });
  // Un règlement posé par la clé d'administration (sans passer par la garde de dette), retiré à la fin.
  const g = { id: id(), date_reglement: '2026-12-11', montant_centimes: 1, de: lys.id, a: lea.id };
  const rg = await appel(cfg, '/rest/v1/reglements', { qui: 'secret', methode: 'POST', corps: g });
  if (rg.status >= 300) throw new Error(`fixture règlement : ${rg.status} ${JSON.stringify(rg.data)}`);
  crees.reglements.push(g.id);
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
const articlesDe = async (achatId) => (await lire('secret', `articles?select=*&achat_id=eq.${achatId}&order=rang,cree_le,id`)).data;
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
  for (const f of ['_inserer_articles', '_trouver_categorie', '_trouver_marque', '_reponse_sortie', '_lire_centimes']) {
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
    for (const [qui, jeton] of [['membre', lys.jeton], ['anonyme', 'anonyme']]) {
      const d = await appel(cfg, `/rest/v1/${t}?${col}=not.is.null`, { qui: jeton, methode: 'DELETE' });
      assert.ok(refuse(d), `${qui} supprime dans ${t} : ${d.status}`);
      // Colonne ordinaire qui existe (un id auto-généré donnerait 400 avant même les droits).
      const m = await appel(cfg, `/rest/v1/${t}?${col}=not.is.null`, { qui: jeton, methode: 'PATCH', corps: { [MODIFIABLE[t]]: null } });
      assert.ok(refuse(m), `${qui} modifie ${t} : ${m.status}`);
    }
  }
  const p = await appel(cfg, `/rest/v1/profils?id=eq.${lys.id}`, { qui: lys.jeton, methode: 'PATCH', corps: { prenom: 'Léa' } });
  assert.ok(p.status === 401 || p.status === 403, `modif de profil : ${p.status}`);
  const args = ARGS();
  for (const f of ['_inserer_articles', '_trouver_categorie', '_trouver_marque', '_reponse_sortie', '_lire_centimes']) {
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

test('EG-3 : deux achats en même temps sur les mêmes catégories et marques, dans un ordre différent, ne se bloquent pas', { skip }, async () => {
  // Trouvé à la mesure de volume : chaque achat verrouillait toutes ses catégories et marques jusqu'à la fin ;
  // deux achats qui les prennent dans l'ordre inverse s'attendaient l'un l'autre (erreur 40P01 « deadlock »).
  const lignes = [['Livres', 'Nathan'], ['Puzzles', 'Djeco'], ['Jeux éducatifs', 'Nathan'], ['Jeux de construction', 'Lego'],
    ['Gros jouets', 'Smoby'], ['Éveil bébé', 'Djeco'], ['Jeux de cartes et de société', 'Djeco']]
    .map(([categorie, marque]) => ({ categorie, marque, quantite: 1 }));
  const echecs = [];
  for (let tour = 0; tour < 3; tour++) {
    const envois = [];
    for (let i = 0; i < 10; i++) {
      const a = achat({ articles: i % 2 ? [...lignes].reverse() : lignes });
      envois.push(rpc(i % 4 < 2 ? lys.jeton : lea.jeton, 'enregistrer_achat', { p: a }));
    }
    for (const r of await Promise.all(envois)) if (r.status !== 200) echecs.push(`${r.status} ${r.data && r.data.code}`);
  }
  assert.deepStrictEqual(echecs, [], 'achats refusés');
});

test('Listes : une catégorie, sous-catégorie ou marque masquée redevient visible quand un achat la réutilise', { skip }, async () => {
  const poster = async (table, corps) => {
    const r = await appel(cfg, `/rest/v1/${table}`, { qui: 'secret', methode: 'POST', corps, entetes: { Prefer: 'return=representation' } });
    assert.ok(r.status < 300, `${table} : ${r.status} ${JSON.stringify(r.data)}`);
    return r.data[0].id;
  };
  const c = await poster('categories', { nom: `Masquée ${S}`, masque: true });
  crees.noms.push(c);
  const sc = await poster('sous_categories', { categorie_id: c, nom: `Sous masquée ${S}`, masque: true });
  const m = await poster('marques', { nom: `Marque masquée ${S}`, masque: true });
  crees.marques.push(m);
  const a = achat({ articles: [{ categorie: `Masquée ${S}`, sous_categorie: `Sous masquée ${S}`, marque: `Marque masquée ${S}`, quantite: 1 }] });
  assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: a })).status, 200);
  const [x] = (await lire('secret', `articles?select=categorie_id,sous_categorie_id,marque_id&achat_id=eq.${a.id}`)).data;
  assert.deepStrictEqual([x.categorie_id, x.sous_categorie_id, x.marque_id], [c, sc, m], 'les lignes existantes sont réutilisées');
  for (const [t, i] of [['categories', c], ['sous_categories', sc], ['marques', m]]) {
    assert.strictEqual((await lire('secret', `${t}?select=masque&id=eq.${i}`)).data[0].masque, false, `${t} encore masquée`);
  }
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

// ---------- Tranche 2 : ventes et sorties (DC-27 à DC-32, preuves DC-38) ----------
const jour = (n = 0) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10); // date UTC, comme current_date du serveur
const sortiesDe = async (articleId) => (await lire('secret', `sorties?select=*&article_id=eq.${articleId}`)).data;
const vente = (articleId, sur = {}) => ({ id: id(), article_id: articleId, motif: 'vendu', date_sortie: jour(), prix_centimes: 1250, frais_centimes: 200, encaisse_par: lys.id, ...sur });
const sortir = (qui, p) => rpc(qui, 'enregistrer_sortie', { p });
async function lotEnStock(quantite = 1, sur = {}) {
  const a = achat({ date_achat: jour(-3), articles: [{ categorie: 'Livres', detail: `Vente ${S}`, quantite }], ...sur });
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: a });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return { a, arts: await articlesDe(a.id) };
}

test('US-6.2 / EG-8 : un compte sans profil ne vend ni ne sort rien', { skip }, async () => {
  const { arts } = await lotEnStock();
  const r = await sortir(intrus.jeton, vente(arts[0].id, { encaisse_par: lys.id }));
  assert.ok(r.status >= 400 && r.status < 500 && r.status !== 404, `intrus vend : ${r.status}`);
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 0);
});

test('US-3.2 / US-6.1 / US-3.3 : Lys vend, Léa ne voit plus l\'article en stock ; « qui » ne se falsifie pas ; le coût rendu est celui de la vue', { skip }, async () => {
  const { arts } = await lotEnStock(2); // 10,00 € pour 2 : 500 chacun
  const etat = async () => (await lire(lea.jeton, `articles_etat?select=id,en_stock,cout_centimes&id=in.(${arts.map((x) => x.id).join(',')})`)).data;
  assert.ok((await etat()).every((x) => x.en_stock === true));
  const v = vente(arts[0].id, { encaisse_par: lea.id, cree_par: lea.id, cree_le: '2000-01-01T00:00:00Z' });
  const r = await sortir(lys.jeton, v);
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.strictEqual(r.data.id, v.id);
  assert.strictEqual(r.data.motif, 'vendu');
  assert.strictEqual(r.data.prix_centimes, 1250);
  assert.strictEqual(r.data.frais_centimes, 200);
  assert.strictEqual(r.data.encaisse_par, lea.id);
  assert.strictEqual(r.data.cree_par, lys.id, 'cree_par doit être l\'appelant');
  assert.ok(r.data.cree_le > '2026', 'cree_le doit être l\'heure de la base');
  const apres = await etat();
  assert.strictEqual(apres.find((x) => x.id === arts[0].id).en_stock, false);
  assert.strictEqual(apres.find((x) => x.id === arts[1].id).en_stock, true);
  assert.strictEqual(r.data.cout_centimes, apres.find((x) => x.id === arts[0].id).cout_centimes);
  assert.strictEqual(r.data.cout_centimes, 500);
  const lu = (await lire(lea.jeton, `sorties?select=*&article_id=eq.${arts[0].id}`)).data;
  assert.strictEqual(lu.length, 1);
  assert.strictEqual(lu[0].cree_par, lys.id);
});

test('US-3.4 : un article déjà vendu ne se vend ni ne se sort une seconde fois, même en même temps', { skip }, async () => {
  const { arts } = await lotEnStock(2);
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200);
  for (const p of [vente(arts[0].id), vente(arts[0].id, { motif: 'donne', prix_centimes: null, frais_centimes: null, encaisse_par: null })]) {
    const r = await sortir(lea.jeton, p);
    assert.strictEqual(r.status, 409, JSON.stringify(r.data));
    assert.strictEqual(r.data.message, 'Cet article n\'est plus en stock');
  }
  const [r1, r2] = await Promise.all([sortir(lys.jeton, vente(arts[1].id)), sortir(lea.jeton, vente(arts[1].id, { encaisse_par: lea.id }))]);
  assert.deepStrictEqual([r1.status, r2.status].sort(), [200, 409], `${r1.status} ${r2.status}`);
  assert.strictEqual([r1, r2].find((x) => x.status === 409).data.message, 'Cet article n\'est plus en stock');
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 1);
  assert.strictEqual((await sortiesDe(arts[1].id)).length, 1);
});

test('US-3.4 : la base refuse une seconde sortie même insérée directement avec la clé secrète', { skip }, async () => {
  const { arts } = await lotEnStock();
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200);
  const r = await appel(cfg, '/rest/v1/sorties', { qui: 'secret', methode: 'POST', corps: { id: id(), article_id: arts[0].id, motif: 'perdu', date_sortie: jour(), cree_par: lys.id } });
  assert.strictEqual(r.status, 409, JSON.stringify(r.data));
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 1);
});

test('US-3.2 : la table refuse « vendu » sans prix et un prix sur une sortie sans vente, même avec la clé secrète', { skip }, async () => {
  const { arts } = await lotEnStock();
  const base = { article_id: arts[0].id, date_sortie: jour(), cree_par: lys.id };
  for (const [nom, corps] of Object.entries({
    'vendu sans prix': { motif: 'vendu', frais_centimes: 0, encaisse_par: lys.id },
    'donné avec prix': { motif: 'donne', prix_centimes: 100 },
    'motif inconnu': { motif: 'vole' },
    'prix > 100 000 €': { motif: 'vendu', prix_centimes: 10000001, frais_centimes: 0, encaisse_par: lys.id },
  })) {
    const r = await appel(cfg, '/rest/v1/sorties', { qui: 'secret', methode: 'POST', corps: { id: id(), ...base, ...corps } });
    assert.ok(r.status >= 400, `${nom} accepté (${r.status})`);
  }
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 0);
});

test('EG-3 : rejouer une vente (même id), même en même temps, n\'écrit qu\'une ligne ; la première version gagne', { skip }, async () => {
  const { arts } = await lotEnStock();
  const v = vente(arts[0].id);
  const [r1, r2] = await Promise.all([sortir(lys.jeton, v), sortir(lea.jeton, v)]);
  assert.strictEqual(r1.status, 200, JSON.stringify(r1.data));
  assert.strictEqual(r2.status, 200, JSON.stringify(r2.data));
  assert.deepStrictEqual(r2.data, r1.data);
  const r3 = await sortir(lys.jeton, { ...v, motif: 'donne', prix_centimes: 9999 });
  assert.strictEqual(r3.status, 200);
  assert.deepStrictEqual(r3.data, r1.data, 'la première version gagne et la réponse la montre');
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 1);
});

test('EG-3 : un id déjà utilisé sur un autre article est refusé', { skip }, async () => {
  const { arts } = await lotEnStock(2);
  const v = vente(arts[0].id);
  assert.strictEqual((await sortir(lys.jeton, v)).status, 200);
  const r = await sortir(lys.jeton, { ...v, article_id: arts[1].id });
  assert.ok(r.status >= 400 && r.status < 500, `${r.status}`);
  assert.strictEqual(r.data.message, 'Identifiant déjà utilisé');
  assert.strictEqual((await sortiesDe(arts[1].id)).length, 0);
});

test('US-3.2 : la base refuse prix et frais hors bornes, prix manquant, motif inconnu, date avant l\'achat ou à J+2, article inconnu ; accepte J+1', { skip }, async () => {
  const { a, arts } = await lotEnStock();
  const art = arts[0].id;
  const cas = {
    'prix -1': [{ prix_centimes: -1 }],
    'prix 10 000 001': [{ prix_centimes: 10000001 }],
    'frais -1': [{ frais_centimes: -1 }],
    'frais 10 000 001': [{ frais_centimes: 10000001 }],
    'prix manquant': [{ prix_centimes: null }, 'Indique le prix de vente'],
    'encaissé par manquant': [{ encaisse_par: null }],
    'encaissé par un inconnu': [{ encaisse_par: intrus.id }],
    'motif inconnu': [{ motif: 'vole' }],
    'sans date': [{ date_sortie: null }],
    'date avant l\'achat': [{ date_sortie: jour(-4) }, 'La date ne peut pas être avant l\'achat'],
    'date à J+2': [{ date_sortie: jour(2) }, 'La date ne peut pas être dans le futur'],
    'article inconnu': [{ article_id: id() }, 'Article inconnu'],
  };
  for (const [nom, [sur, message]] of Object.entries(cas)) {
    const r = await sortir(lys.jeton, vente(art, sur));
    assert.ok(r.status >= 400 && r.status < 500, `${nom} accepté (${r.status})`);
    if (message) assert.strictEqual(r.data.message, message, nom);
  }
  assert.strictEqual((await sortiesDe(art)).length, 0, 'rien d\'écrit');
  assert.strictEqual(a.date_achat, jour(-3));
  const ok = await sortir(lys.jeton, vente(art, { date_sortie: jour(1), frais_centimes: null }));
  assert.strictEqual(ok.status, 200, `J+1 refusé : ${JSON.stringify(ok.data)}`);
  assert.strictEqual(ok.data.frais_centimes, 0, 'frais absents = 0');
});

test('US-4.4 : une sortie « donné » n\'a ni prix, ni frais, ni encaissé par, même si la page en envoie', { skip }, async () => {
  const { arts } = await lotEnStock();
  const r = await sortir(lea.jeton, vente(arts[0].id, { motif: 'donne', prix_centimes: 500, frais_centimes: 100, encaisse_par: lea.id }));
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.strictEqual(r.data.motif, 'donne');
  assert.strictEqual(r.data.prix_centimes, null);
  assert.strictEqual(r.data.frais_centimes, null);
  assert.strictEqual(r.data.encaisse_par, null);
  assert.strictEqual(r.data.cout_centimes, 1000);
  for (const motif of ['perdu', 'garde']) {
    const { arts: autres } = await lotEnStock();
    assert.strictEqual((await sortir(lys.jeton, vente(autres[0].id, { motif }))).status, 200, motif);
  }
});

test('US-3.2 : prix, date ou identifiants mal formés donnent un message clair, jamais l\'erreur technique', { skip }, async () => {
  const { arts } = await lotEnStock();
  const art = arts[0].id;
  const cas = {
    'prix texte': [{ prix_centimes: 'abc' }, 'Montant invalide'],
    'prix à virgule': [{ prix_centimes: 12.5 }, 'Montant invalide'],
    'frais texte': [{ frais_centimes: 'abc' }, 'Montant invalide'],
    'date impossible': [{ date_sortie: '2026-13-45' }, 'Date invalide'],
    'id non uuid': [{ id: 'pas-un-uuid' }, 'Identifiant invalide'],
    'article non uuid': [{ article_id: 'x' }, 'Identifiant invalide'],
    'encaissé par non uuid': [{ encaisse_par: 'x' }, 'Identifiant invalide'],
    'id manquant': [{ id: null }, 'Identifiant manquant'],
  };
  for (const [nom, [sur, message]] of Object.entries(cas)) {
    const r = await sortir(lys.jeton, vente(art, sur));
    assert.strictEqual(r.status, 400, `${nom} : ${r.status} ${JSON.stringify(r.data)}`);
    assert.strictEqual(r.data.message, message, nom);
  }
  assert.strictEqual((await sortiesDe(art)).length, 0);
});

test('DC-32 : la base refuse un achat daté à J+2 et accepte J+1', { skip }, async () => {
  const a = achat({ date_achat: jour(2) });
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: a });
  assert.ok(r.status >= 400 && r.status < 500, `${r.status}`);
  assert.strictEqual(r.data.message, 'La date d\'achat ne peut pas être dans le futur');
  assert.strictEqual((await lire('secret', `achats?id=eq.${a.id}`)).data.length, 0);
  assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: achat({ date_achat: jour(1) }) })).status, 200);
});

// Compare, lot par lot, le coût de la vue à coutsDesArticles (DC-28 : la règle est écrite deux fois).
async function comparerCouts(a) {
  const arts = await articlesDe(a.id);
  const vue = (await lire(lys.jeton, `articles_etat?select=*&achat_id=eq.${a.id}`)).data;
  assert.strictEqual(vue.length, arts.length, 'chaque article est dans la vue, une seule fois');
  const attendu = coutsDesArticles(a.prix_centimes, arts);
  assert.deepStrictEqual(Object.fromEntries(vue.map((x) => [x.id, x.cout_centimes])), attendu);
  assert.strictEqual(vue.reduce((s, x) => s + x.cout_centimes, 0), a.prix_centimes, 'somme des coûts = prix du lot');
  return vue;
}

test('US-2.5 / DC-28 : le coût de articles_etat égale celui de coutsDesArticles', { skip }, async () => {
  // 10,00 € pour 3, dont un sans sous-catégorie ni marque, et un vendu (toujours compté).
  const a1 = achat({ prix_centimes: 1000, articles: [{ categorie: 'Puzzles', sous_categorie: 'Cadre', marque: 'Djeco', quantite: 2 }, { categorie: 'Livres' }] });
  assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: a1 })).status, 200);
  const [premier] = await articlesDe(a1.id);
  assert.strictEqual((await sortir(lys.jeton, vente(premier.id, { date_sortie: a1.date_achat }))).status, 200);
  const vue = await comparerCouts(a1);
  const nu = vue.find((x) => x.categorie_nom === 'Livres');
  assert.strictEqual(nu.sous_categorie_nom, null);
  assert.strictEqual(nu.marque_nom, null);
  assert.strictEqual(vue.find((x) => x.id === premier.id).en_stock, false);
  const plein = vue.find((x) => x.id !== premier.id && x.categorie_nom === 'Puzzles');
  assert.deepStrictEqual([plein.sous_categorie_nom, plein.marque_nom, plein.date_achat], ['Cadre', 'Djeco', a1.date_achat]);
  // 0 € pour 2, 0,01 € pour 3.
  for (const [prix, quantite] of [[0, 2], [1, 3]]) {
    const a = achat({ prix_centimes: prix, articles: [{ categorie: 'Livres', quantite }] });
    assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: a })).status, 200);
    await comparerCouts(a);
  }
  // Rangs à trous, même rang avec cree_le différents, même rang et même cree_le (départage par id) : posés avec la clé secrète.
  const a4 = achat({ prix_centimes: 1003 });
  assert.strictEqual((await rpc(lys.jeton, 'enregistrer_achat', { p: a4 })).status, 200);
  const ligne = (rang, cree_le) => ({ id: id(), achat_id: a4.id, envoi_id: a4.id, categorie_id: plein.categorie_id, rang, cree_par: lys.id, cree_le });
  const lignes = [ligne(7, '2026-12-01T08:00:00Z'), ligne(3, '2026-12-01T10:00:00Z'), ligne(3, '2026-12-01T09:00:00Z'),
    ligne(1, '2026-12-01T11:00:00Z'), ligne(5, '2026-12-01T09:30:00Z'), ligne(5, '2026-12-01T09:30:00Z')];
  const r = await appel(cfg, '/rest/v1/articles', { qui: 'secret', methode: 'POST', corps: lignes });
  assert.ok(r.status < 300, JSON.stringify(r.data));
  await comparerCouts(a4);
});

// Charge un jeu figé (donnees-vN.json) dans la base de dev, noms suffixés pour ne rien heurter ; rend les ids créés.
async function chargerJeu(fichier, prefixe) {
  const v1 = JSON.parse(fs.readFileSync(path.join(__dirname, 'jeux', fichier), 'utf8'));
  const poster = async (table, corps) => {
    const r = await appel(cfg, `/rest/v1/${table}`, { qui: 'secret', methode: 'POST', corps, entetes: { Prefer: 'return=representation' } });
    assert.ok(r.status < 300, `${table} : ${r.status} ${JSON.stringify(r.data)}`);
    return r.data;
  };
  const profil = Object.fromEntries(v1.profils.map((p) => [p.id, p.prenom === 'Lys' ? lys.id : lea.id]));
  const cat = {}; const sc = {}; const mq = {}; const ach = {}; const art = {};
  for (const c of v1.categories) {
    [{ id: cat[c.id] }] = await poster('categories', { nom: `${prefixe} ${c.nom}`, masque: c.masque, ordre: 5000 + c.ordre });
    crees.noms.push(cat[c.id]);
  }
  for (const s of v1.sous_categories) [{ id: sc[s.id] }] = await poster('sous_categories', { categorie_id: cat[s.categorie_id], nom: `${prefixe} ${s.nom}`, masque: s.masque, ordre: s.ordre });
  for (const m of v1.marques) {
    [{ id: mq[m.id] }] = await poster('marques', { nom: `${prefixe} ${m.nom}`, masque: m.masque });
    crees.marques.push(mq[m.id]);
  }
  await poster('marques_categories', v1.marques_categories.map((x) => ({ marque_id: mq[x.marque_id], categorie_id: cat[x.categorie_id], ordre: x.ordre })));
  for (const a of v1.achats) { ach[a.id] = id(); crees.achats.push(ach[a.id]); }
  for (const x of v1.articles) art[x.id] = id();
  await poster('achats', v1.achats.map((a) => ({ ...a, id: ach[a.id], paye_par: profil[a.paye_par], cree_par: profil[a.cree_par] })));
  await poster('envois', v1.envois.map((e) => ({ ...e, id: ach[e.id], achat_id: ach[e.achat_id], cree_par: profil[e.cree_par] })));
  await poster('articles', v1.articles.map((x) => ({ ...x, id: art[x.id], achat_id: ach[x.achat_id], envoi_id: ach[x.envoi_id],
    categorie_id: cat[x.categorie_id], sous_categorie_id: x.sous_categorie_id && sc[x.sous_categorie_id], marque_id: x.marque_id && mq[x.marque_id], cree_par: profil[x.cree_par] })));
  if (v1.sorties) {
    await poster('sorties', v1.sorties.map((x) => ({ ...x, id: id(), article_id: art[x.article_id],
      encaisse_par: x.encaisse_par && profil[x.encaisse_par], cree_par: profil[x.cree_par] })));
  }
  return { jeu: v1, achats: v1.achats.map((a) => ach[a.id]) };
}

test('DC-32 : les achats et articles de la forme v1, sans sortie, sont tous en stock avec leur coût juste', { skip }, async () => {
  const { jeu: v1, achats: [a1, a2] } = await chargerJeu('donnees-v1.json', `V1 ${S}`);
  const vue = (await lire(lea.jeton, `articles_etat?select=*&achat_id=in.(${a1},${a2})&order=rang`)).data;
  assert.strictEqual(vue.length, v1.articles.length);
  assert.ok(vue.every((x) => x.en_stock === true && x.achat_id === a1));
  assert.deepStrictEqual(vue.map((x) => x.cout_centimes), v1.attendu.couts_achat_1);
  assert.deepStrictEqual(vue.map((x) => [x.categorie_nom, x.sous_categorie_nom, x.marque_nom, x.detail, x.date_achat]), [
    [`V1 ${S} Puzzles`, `V1 ${S} Cadre`, `V1 ${S} Djeco`, null, '2026-11-28'],
    [`V1 ${S} Livres`, null, `V1 ${S} L'École des loisirs`, 'tome 2', '2026-11-28'],
  ]);
});

test('DC-32 : la forme v2 (une vente, un don) se relit à l\'identique : stock, coûts, sorties et bénéfice', { skip }, async () => {
  const { jeu: v2, achats: [a1, a2] } = await chargerJeu('donnees-v2.json', `V2 ${S}`);
  const vue = (await lire(lea.jeton, `articles_etat?select=*&achat_id=in.(${a1},${a2})&order=rang`)).data;
  assert.strictEqual(vue.length, v2.articles.length);
  assert.deepStrictEqual(vue.map((x) => x.cout_centimes), v2.attendu.couts_achat_1);
  assert.deepStrictEqual(vue.map((x) => x.en_stock), v2.attendu.en_stock_achat_1);
  const sorties = (await lire(lea.jeton, `sorties?select=*&article_id=in.(${vue.map((x) => x.id).join(',')})`)).data;
  const vente = sorties.find((x) => x.motif === 'vendu');
  const don = sorties.find((x) => x.motif === 'donne');
  assert.deepStrictEqual([vente.date_sortie, vente.prix_centimes, vente.frais_centimes, vente.encaisse_par], ['2026-12-05', 1250, 200, lea.id]);
  assert.deepStrictEqual([don.date_sortie, don.prix_centimes, don.frais_centimes, don.encaisse_par], ['2026-12-06', null, null, null]);
  const cout = vue.find((x) => x.id === vente.article_id).cout_centimes;
  assert.strictEqual(benefice(vente.prix_centimes, vente.frais_centimes, cout), v2.attendu.benefice_vente_centimes);
});

test.after(async () => {
  if (skip) return;
  for (const g of crees.reglements) await appel(cfg, `/rest/v1/reglements?id=eq.${g}`, { qui: 'secret', methode: 'DELETE' });
  if (!crees.achats.length) return;
  const liste = crees.achats.join(',');
  // Sorties d'abord : leur clé étrangère refuse la suppression des articles (DC-27).
  const arts = (await lire('secret', `articles?select=id&achat_id=in.(${liste})`)).data.map((x) => x.id);
  if (arts.length) await appel(cfg, `/rest/v1/sorties?article_id=in.(${arts.join(',')})`, { qui: 'secret', methode: 'DELETE' });
  for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  for (const c of crees.noms) {
    await appel(cfg, `/rest/v1/marques_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/sous_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/categories?id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  }
  for (const m of crees.marques) await appel(cfg, `/rest/v1/marques?id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
});


// ---------- Tranche 3a : corriger et supprimer (DC-40, DC-41, DC-48) ----------
const SUPPRIMEE = 'Cette saisie a été supprimée sur l\'autre téléphone';
const etatsDe = async (achatId) => (await lire('secret', `articles_etat?select=*&achat_id=eq.${achatId}&order=rang,cree_le,id`)).data;
async function lotDeLea(quantite) {
  const a = achat({ date_achat: jour(-3), articles: [{ categorie: 'Livres', detail: `Corr ${S}`, quantite }] });
  const r = await rpc(lea.jeton, 'enregistrer_achat', { p: a });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return { a, arts: await articlesDe(a.id) };
}

test('US-5.1 / US-5.5 : Lys modifie l\'achat de Léa ; « modifié par » est l\'appelante, « saisi par » ne change pas ; coûts recalculés', { skip }, async () => {
  const { a } = await lotDeLea(3);
  const r = await rpc(lys.jeton, 'modifier_achat', { p: { id: a.id, date_achat: jour(-4), lieu: `Marché ${S}`, prix_centimes: 900, paye_par: lys.id, detail: 'corrigé', modifie_par: lea.id, cree_par: lys.id } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  const [lu] = (await lire(lea.jeton, `achats_resume?select=*&id=eq.${a.id}`)).data;
  assert.deepStrictEqual([lu.date_achat, lu.lieu, lu.prix_centimes, lu.paye_par, lu.detail], [jour(-4), `Marché ${S}`, 900, lys.id, 'corrigé']);
  assert.strictEqual(lu.cree_par, lea.id, 'cree_par inchangé');
  assert.strictEqual(lu.modifie_par, lys.id, 'modifie_par = appelante');
  assert.ok(lu.modifie_le > '2026');
  assert.deepStrictEqual((await etatsDe(a.id)).map((x) => x.cout_centimes), [300, 300, 300]);
  // Rejouer la même modification ne change rien d'autre (EG-3) ; lieu vide = effacé.
  const r2 = await rpc(lea.jeton, 'modifier_achat', { p: { id: a.id, date_achat: jour(-4), lieu: '  ', prix_centimes: 900, paye_par: lys.id, detail: '' } });
  assert.strictEqual(r2.status, 200, JSON.stringify(r2.data));
  const [lu2] = (await lire(lea.jeton, `achats_resume?select=*&id=eq.${a.id}`)).data;
  assert.deepStrictEqual([lu2.lieu, lu2.detail, lu2.modifie_par], [null, null, lea.id], 'la dernière sauvegarde gagne');
  crees.achats.push(a.id);
});

test('US-5.1 : la correction d\'un achat garde les contrôles de la saisie, et refuse une date après une vente du lot', { skip }, async () => {
  const { a, arts } = await lotDeLea(1);
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id, { date_sortie: jour(-2) }))).status, 200);
  const base = { id: a.id, date_achat: a.date_achat, prix_centimes: 1000, paye_par: lea.id };
  const cas = [
    [{ prix_centimes: -1 }, null], [{ prix_centimes: 10000001 }, null], [{ date_achat: jour(2) }, 'La date d\'achat ne peut pas être dans le futur'],
    [{ date_achat: jour(-1) }, 'La date d\'achat ne peut pas être après une vente ou sortie de ce lot'], [{ paye_par: id() }, null], [{ date_achat: null }, null],
  ];
  for (const [sur, message] of cas) {
    const r = await rpc(lys.jeton, 'modifier_achat', { p: { ...base, ...sur } });
    assert.ok(r.status >= 400 && r.status < 500, `${JSON.stringify(sur)} : ${r.status}`);
    if (message) assert.strictEqual(r.data.message, message);
  }
  const [lu] = (await lire('secret', `achats?select=*&id=eq.${a.id}`)).data;
  assert.deepStrictEqual([lu.date_achat, lu.prix_centimes, lu.modifie_par], [a.date_achat, 1000, null], 'rien n\'a changé');
  const r = await rpc(lys.jeton, 'modifier_achat', { p: { ...base, id: id() } });
  assert.strictEqual(r.data.message, SUPPRIMEE);
});

test('US-5.1 : modifier un article (catégorie, marque tapée, détail), « modifié par » posé', { skip }, async () => {
  const { a, arts } = await lotDeLea(2);
  const r = await rpc(lys.jeton, 'modifier_article', { p: { id: arts[1].id, categorie: 'Puzzles', sous_categorie: null, marque: 'djeco', detail: '<b>Neuf</b>' } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  const e = (await etatsDe(a.id))[1];
  assert.deepStrictEqual([e.categorie_nom, e.marque_nom, e.detail, e.sous_categorie_id], ['Puzzles', 'Djeco', '<b>Neuf</b>', null]);
  const [lu] = (await lire('secret', `articles?select=*&id=eq.${arts[1].id}`)).data;
  assert.deepStrictEqual([lu.cree_par, lu.modifie_par], [lea.id, lys.id]);
  const vide = await rpc(lys.jeton, 'modifier_article', { p: { id: arts[1].id, categorie: '  ' } });
  assert.ok(vide.status >= 400 && vide.status < 500, `catégorie vide : ${vide.status}`);
  assert.strictEqual((await rpc(lys.jeton, 'modifier_article', { p: { id: id(), categorie: 'Livres' } })).data.message, SUPPRIMEE);
});

test('US-5.1 : modifier une vente (prix), puis la changer en don : prix, frais et encaissé par sont vidés', { skip }, async () => {
  const { arts } = await lotDeLea(1);
  const v = vente(arts[0].id, { encaisse_par: lea.id });
  assert.strictEqual((await sortir(lea.jeton, v)).status, 200);
  let r = await rpc(lys.jeton, 'modifier_sortie', { p: { id: v.id, motif: 'vendu', date_sortie: v.date_sortie, prix_centimes: 1500, frais_centimes: 0, encaisse_par: lys.id } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.deepStrictEqual([r.data.prix_centimes, r.data.frais_centimes, r.data.encaisse_par, r.data.cree_par, r.data.modifie_par], [1500, 0, lys.id, lea.id, lys.id]);
  assert.strictEqual(typeof r.data.cout_centimes, 'number');
  r = await rpc(lys.jeton, 'modifier_sortie', { p: { id: v.id, motif: 'donne', date_sortie: v.date_sortie, prix_centimes: 1500, frais_centimes: 10, encaisse_par: lys.id } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.deepStrictEqual([r.data.motif, r.data.prix_centimes, r.data.frais_centimes, r.data.encaisse_par], ['donne', null, null, null]);
  for (const sur of [{ motif: 'vendu', prix_centimes: -1, encaisse_par: lys.id }, { motif: 'vendu', encaisse_par: lys.id }, { motif: 'x' }, { date_sortie: jour(-10) }, { date_sortie: jour(2) }]) {
    const x = await rpc(lys.jeton, 'modifier_sortie', { p: { id: v.id, motif: 'donne', date_sortie: v.date_sortie, ...sur } });
    assert.ok(x.status >= 400 && x.status < 500, `${JSON.stringify(sur)} : ${x.status}`);
  }
  assert.strictEqual((await sortiesDe(arts[0].id))[0].motif, 'donne', 'les refus n\'ont rien écrit');
  assert.strictEqual((await rpc(lys.jeton, 'modifier_sortie', { p: { id: id(), motif: 'donne', date_sortie: jour() } })).data.message, SUPPRIMEE);
});

test('US-5.4 / EG-3 : annuler une vente remet l\'article en stock ; rejouer l\'annulation réussit sans rien faire', { skip }, async () => {
  const { a, arts } = await lotDeLea(1);
  const v = vente(arts[0].id);
  assert.strictEqual((await sortir(lys.jeton, v)).status, 200);
  const r = await rpc(lea.jeton, 'annuler_sortie', { p_id: v.id });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.strictEqual((await etatsDe(a.id))[0].en_stock, true);
  const r2 = await rpc(lea.jeton, 'annuler_sortie', { p_id: v.id });
  assert.strictEqual(r2.status, 200, JSON.stringify(r2.data));
  assert.strictEqual(r2.data.deja, true);
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200, 'l\'article se revend');
});

test('US-2.6 / US-5.2 : supprimer un article vendu supprime sa vente ; les coûts du lot sont recalculés ; nombre attendu faux = rien supprimé', { skip }, async () => {
  const { a, arts } = await lotDeLea(3); // 10,00 € : 334, 333, 333
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200);
  const faux = await rpc(lys.jeton, 'supprimer_article', { p_id: arts[0].id, p_sorties: 0 });
  assert.ok(faux.status >= 400 && faux.status < 500, `${faux.status}`);
  assert.strictEqual(faux.data.code, 'RR001');
  assert.strictEqual(faux.data.message, 'Ce lot a changé sur l\'autre téléphone : relis avant de supprimer');
  assert.strictEqual(await nbArticles(a.id), 3);
  const r = await rpc(lys.jeton, 'supprimer_article', { p_id: arts[0].id, p_sorties: 1 });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.deepStrictEqual([r.data.articles, r.data.sorties], [1, 1]);
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 0);
  const restants = await etatsDe(a.id);
  assert.deepStrictEqual(restants.map((x) => x.cout_centimes), [500, 500]);
  assert.strictEqual((await rpc(lys.jeton, 'supprimer_article', { p_id: arts[0].id, p_sorties: 1 })).data.deja, true);
});

test('US-5.3 / EG-3 : supprimer un achat supprime ses articles et leurs ventes, avec les nombres confirmés ; sinon rien', { skip }, async () => {
  const { a, arts } = await lotDeLea(3);
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200);
  assert.strictEqual((await sortir(lys.jeton, vente(arts[1].id, { motif: 'perdu', prix_centimes: null, frais_centimes: null, encaisse_par: null }))).status, 200);
  for (const [na, ns] of [[3, 1], [2, 2]]) {
    const r = await rpc(lys.jeton, 'supprimer_achat', { p_id: a.id, p_articles: na, p_sorties: ns });
    assert.strictEqual(r.data.code, 'RR001', `${na}/${ns} : ${JSON.stringify(r.data)}`);
  }
  assert.strictEqual(await nbArticles(a.id), 3, 'rien supprimé');
  const r = await rpc(lys.jeton, 'supprimer_achat', { p_id: a.id, p_articles: 3, p_sorties: 2 });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  assert.deepStrictEqual([r.data.articles, r.data.sorties], [3, 2]);
  assert.strictEqual((await lire('secret', `achats?select=id&id=eq.${a.id}`)).data.length, 0);
  assert.strictEqual(await nbArticles(a.id), 0);
  assert.strictEqual((await lire('secret', `envois?select=id&achat_id=eq.${a.id}`)).data.length, 0);
  for (const x of arts) assert.strictEqual((await sortiesDe(x.id)).length, 0);
  const r2 = await rpc(lys.jeton, 'supprimer_achat', { p_id: a.id, p_articles: 3, p_sorties: 2 });
  assert.strictEqual(r2.status, 200);
  assert.strictEqual(r2.data.deja, true);
});

test('EG-8 : Intrus ne corrige ni ne supprime rien', { skip }, async () => {
  const { a, arts } = await lotDeLea(1);
  const v = vente(arts[0].id);
  assert.strictEqual((await sortir(lys.jeton, v)).status, 200);
  for (const [f, corps] of [
    ['modifier_achat', { p: { id: a.id, date_achat: a.date_achat, prix_centimes: 1, paye_par: lys.id } }],
    ['modifier_article', { p: { id: arts[0].id, categorie: 'Puzzles' } }],
    ['modifier_sortie', { p: { id: v.id, motif: 'donne', date_sortie: v.date_sortie } }],
    ['annuler_sortie', { p_id: v.id }], ['supprimer_article', { p_id: arts[0].id, p_sorties: 1 }], ['supprimer_achat', { p_id: a.id, p_articles: 1, p_sorties: 1 }],
  ]) {
    const r = await rpc(intrus.jeton, f, corps);
    assert.ok(r.status >= 400 && r.status < 500 && r.status !== 404, `${f} : ${r.status}`);
  }
  assert.strictEqual((await sortiesDe(arts[0].id))[0].motif, 'vendu');
  assert.strictEqual((await lire('secret', `achats?select=prix_centimes&id=eq.${a.id}`)).data[0].prix_centimes, 1000);
  assert.strictEqual((await etatsDe(a.id))[0].categorie_nom, 'Livres', 'catégorie inchangée');
  for (const [f, corps] of [['_lire_id', { p_texte: id() }], ['_valeurs_sortie', { p: {}, p_date_achat: '2026-12-11' }]]) {
    assert.ok(refuse(await rpc(intrus.jeton, f, corps)), `intrus appelle ${f}`);
    assert.ok(refuse(await rpc(lys.jeton, f, corps)), `membre appelle ${f}`);
  }
});

// Revue de sécurité tranche 3 : un renvoi tardif (brouillon, « Réessayer ») ne recrée pas ce qui a été supprimé.
test('RD-1 : achat supprimé sur l\'autre téléphone, puis renvoyé avec le même identifiant : refusé, rien recréé', { skip }, async () => {
  const a = achat({ articles: [{ categorie: 'Livres', quantite: 2 }] });
  assert.strictEqual((await rpc(lea.jeton, 'enregistrer_achat', { p: a })).status, 200);
  assert.strictEqual((await rpc(lys.jeton, 'supprimer_achat', { p_id: a.id, p_articles: 2, p_sorties: 0 })).status, 200);
  const r = await rpc(lea.jeton, 'enregistrer_achat', { p: a });
  assert.strictEqual(r.data.code, 'P0002', `${r.status} ${JSON.stringify(r.data)}`); // PostgREST rend P0002 en 500, comme pour modifier_*
  assert.strictEqual(r.data.message, 'Cette saisie a été supprimée sur l\'autre téléphone');
  assert.strictEqual((await lire('secret', `achats?select=id&id=eq.${a.id}`)).data.length, 0);
  assert.strictEqual(await nbArticles(a.id), 0);
});

test('RD-1 : vente annulée, puis renvoyée avec le même identifiant : refusée ; une nouvelle vente passe', { skip }, async () => {
  const { arts } = await lotDeLea(1);
  const v = vente(arts[0].id);
  assert.strictEqual((await sortir(lys.jeton, v)).status, 200);
  assert.strictEqual((await rpc(lea.jeton, 'annuler_sortie', { p_id: v.id })).status, 200);
  const r = await sortir(lys.jeton, v);
  assert.strictEqual(r.data.code, 'P0002', `${r.status} ${JSON.stringify(r.data)}`);
  assert.strictEqual((await sortiesDe(arts[0].id)).length, 0, 'l\'article reste en stock');
  assert.strictEqual((await sortir(lys.jeton, vente(arts[0].id))).status, 200, 'nouvelle vente, nouvel identifiant');
});

test('US-5.1 : corriger un achat sans date ou sans prix donne un message clair, rien ne change', { skip }, async () => {
  const { a } = await lotDeLea(1);
  for (const [manque, message] of [['date_achat', 'Indique la date d\'achat'], ['prix_centimes', 'Indique le prix payé']]) {
    const p = { id: a.id, date_achat: a.date_achat, prix_centimes: 700, paye_par: lys.id };
    delete p[manque];
    const r = await rpc(lys.jeton, 'modifier_achat', { p });
    assert.strictEqual(r.data.message, message, `${manque} : ${r.status} ${JSON.stringify(r.data)}`);
  }
  assert.strictEqual((await lire('secret', `achats?select=prix_centimes&id=eq.${a.id}`)).data[0].prix_centimes, 1000);
});

// S-2 : le marqueur de l'instance ne se lit ni ne s'écrit par l'API, pas même par un membre (seule la clé secrète le voit).
test('S-2 : table instance : anonyme, intrus et membre lisent zéro ligne et ne peuvent rien y écrire', { skip }, async () => {
  for (const [qui, jeton] of [['anonyme', 'anonyme'], ['intrus', intrus.jeton], ['membre', lys.jeton]]) {
    zeroLigne(await lire(jeton, 'instance?select=*'), `${qui} lit instance`);
    const w = await appel(cfg, '/rest/v1/instance', { qui: jeton, methode: 'POST', corps: { nature: 'reel' } });
    assert.ok(refuse(w), `${qui} écrit dans instance : ${w.status}`);
  }
  const s = await lire('secret', 'instance?select=nature');
  assert.deepStrictEqual(s.data, [{ nature: 'dev' }], 'le dev porte une seule ligne, « dev »');
});
