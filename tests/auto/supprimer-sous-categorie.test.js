// V1.2 : suppression définitive d'une sous-catégorie (US-7.7, choix 74, DC-107). Contre le projet Supabase de DEV.
// Les tests ne suppriment que des sous-catégories qu'ils ont créées (suffixe unique).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `Q${Date.now().toString(36)}`;
const crees = { achats: [], categories: [], marques: [] };

let lys, intrus;
test.before(async () => {
  if (skip) return;
  [lys, intrus] = await Promise.all(['lys', 'intrus'].map((c) => connecter(cfg, cfg.comptes[c])));
});
test.after(async () => {
  if (skip) return;
  if (crees.achats.length) {
    const liste = crees.achats.join(',');
    const arts = (await appel(cfg, `/rest/v1/articles?select=id&achat_id=in.(${liste})`, { qui: 'secret' })).data.map((a) => a.id);
    if (arts.length) await appel(cfg, `/rest/v1/sorties?article_id=in.(${arts.join(',')})`, { qui: 'secret', methode: 'DELETE' });
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
  // Catégories créées, y compris celles recréées par leur nom.
  const cats = (await appel(cfg, `/rest/v1/categories?select=id&nom=like.*${S}*`, { qui: 'secret' })).data.map((c) => c.id);
  for (const c of [...new Set([...crees.categories, ...cats])]) {
    await appel(cfg, `/rest/v1/marques_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/sous_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/categories?id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  }
  for (const m of crees.marques) {
    await appel(cfg, `/rest/v1/marques_categories?marque_id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/marques?id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
  }
});

const rpc = (qui, f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui, methode: 'POST', corps });
const lire = (chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui: 'secret' });
const supprimer = (qui, i) => rpc(qui, 'supprimer_sous_categorie', { p_id: i });
const hier = () => { const x = new Date(); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };
async function ok(r) { assert.ok(r.status < 300, `${r.status} ${JSON.stringify(r.data)}`); return r.data; }
function refus(r, code, message) {
  assert.ok(r.status >= 400 && r.status < 500, `attendu un refus, reçu ${r.status} ${JSON.stringify(r.data)}`);
  assert.strictEqual(r.data.code, code);
  if (message) assert.strictEqual(r.data.message, message);
}
async function categorie(nom) {
  const c = await ok(await rpc(lys.jeton, 'ajouter_element', { p_liste: 'categorie', p_nom: nom, p_categorie: null }));
  crees.categories.push(c.id);
  return c;
}
async function achat(lignes) {
  const id = crypto.randomUUID();
  crees.achats.push(id);
  await ok(await rpc(lys.jeton, 'enregistrer_achat', { p: { id, date_achat: hier(), lieu: `SupprSous ${S}`, prix_centimes: 600, paye_par: lys.id, articles: lignes } }));
  return { id, articles: (await lire(`articles?select=*&achat_id=eq.${id}&order=rang`)).data };
}
const existe = async (table, i) => (await lire(`${table}?select=id&id=eq.${i}`)).data.length === 1;

async function sousCat(c, nom) { return ok(await rpc(lys.jeton, 'ajouter_element', { p_liste: 'sous_categorie', p_nom: nom, p_categorie: c.id })); }

test('US-7.7 / EG-8 : ni un visiteur ni un compte sans profil ne suppriment une sous-catégorie', { skip }, async () => {
  const sc = await sousCat(await categorie(`Mère ${S}`), `Gardée ${S}`);
  const a = await supprimer('anonyme', sc.id);
  assert.ok(a.status === 401 || a.status === 403, `anonyme : ${a.status} ${JSON.stringify(a.data)}`);
  refus(await supprimer(intrus.jeton, sc.id), '42501');
  assert.ok(await existe('sous_categories', sc.id), 'toujours là');
});

test('US-7.7 : une sous-catégorie vide disparaît ; sa catégorie et ses sœurs restent ; rejouer répond sans erreur (EG-3)', { skip }, async () => {
  const c = await categorie(`Mère vide ${S}`);
  const sc = await sousCat(c, `Vide ${S}`);
  const soeur = await sousCat(c, `Sœur ${S}`);
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, sc.id)), { supprime: true });
  assert.strictEqual(await existe('sous_categories', sc.id), false, 'supprimée');
  assert.ok(await existe('sous_categories', soeur.id), 'la sœur reste');
  assert.ok(await existe('categories', c.id), 'la catégorie reste');
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, sc.id)), { supprime: false });
});

test('US-7.7 / choix 74 : refusée si un article l\'utilise (au singulier), puis au pluriel, article vendu compris ; rien ne change', { skip }, async () => {
  const nom = `Mère utilisée ${S}`;
  const c = await categorie(nom);
  const a1 = await achat([{ categorie: nom, sous_categorie: `Utilisée ${S}`, quantite: 1 }]);
  const sc = a1.articles[0].sous_categorie_id;
  refus(await supprimer(lys.jeton, sc), '22023', '1 article utilise cette sous-catégorie : change d\'abord sa sous-catégorie');
  const a2 = await achat([{ categorie: nom, sous_categorie: `Utilisée ${S}`, quantite: 1 }]);
  await ok(await rpc(lys.jeton, 'enregistrer_sortie', { p: {
    id: crypto.randomUUID(), article_id: a2.articles[0].id, motif: 'vendu', date_sortie: hier(),
    prix_centimes: 500, frais_centimes: 0, encaisse_par: lys.id } }));
  refus(await supprimer(lys.jeton, sc), '22023', '2 articles utilisent cette sous-catégorie : change d\'abord leur sous-catégorie');
  assert.ok(await existe('sous_categories', sc), 'gardée');
  assert.ok(await existe('categories', c.id));
  const lus = (await lire(`articles?select=sous_categorie_id&id=in.(${a1.articles[0].id},${a2.articles[0].id})`)).data;
  assert.deepStrictEqual(lus.map((x) => x.sous_categorie_id), [sc, sc], 'articles intacts');
});

test('US-7.7 / choix 74 : une sous-catégorie masquée (restauration) se supprime pareil', { skip }, async () => {
  const sc = await sousCat(await categorie(`Mère masquée ${S}`), `Masquée ${S}`);
  await ok(await appel(cfg, `/rest/v1/sous_categories?id=eq.${sc.id}`, { qui: 'secret', methode: 'PATCH', corps: { masque: true } }));
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, sc.id)), { supprime: true });
});

test('Choix 74 / DC-107 : un ancien téléphone ne peut plus masquer une sous-catégorie ; réafficher et masquer une catégorie marchent', { skip }, async () => {
  const c = await categorie(`Mère ancien ${S}`);
  const sc = await sousCat(c, `Ancien ${S}`);
  refus(await rpc(lys.jeton, 'masquer_element', { p_liste: 'sous_categorie', p_id: sc.id, p_masque: true }), '22023',
    'Les sous-catégories se suppriment maintenant : rafraîchis l\'appli');
  assert.strictEqual((await lire(`sous_categories?select=masque&id=eq.${sc.id}`)).data[0].masque, false);
  await ok(await appel(cfg, `/rest/v1/sous_categories?id=eq.${sc.id}`, { qui: 'secret', methode: 'PATCH', corps: { masque: true } }));
  await ok(await rpc(lys.jeton, 'masquer_element', { p_liste: 'sous_categorie', p_id: sc.id, p_masque: false }));
  assert.strictEqual((await lire(`sous_categories?select=masque&id=eq.${sc.id}`)).data[0].masque, false, 'réaffichée');
  await ok(await rpc(lys.jeton, 'masquer_element', { p_liste: 'categorie', p_id: c.id, p_masque: true }));
});

test('US-7.7 / choix 74 : une sous-catégorie supprimée est recréée par son nom (brouillon, ajout à un lot existant)', { skip }, async () => {
  const nom = `Mère revenante ${S}`;
  const c = await categorie(nom);
  const sc = await sousCat(c, `Revenante ${S}`);
  const a = await achat([{ categorie: nom, quantite: 1 }]);
  await ok(await supprimer(lys.jeton, sc.id));
  await ok(await rpc(lys.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: nom, sous_categorie: `Revenante ${S}`, quantite: 1 }] }));
  const arts = (await lire(`articles?select=sous_categorie_id&achat_id=eq.${a.id}&order=rang`)).data;
  assert.strictEqual(arts.length, 2, 'article ajouté');
  const nouvelle = (await lire(`sous_categories?select=id,nom,categorie_id&id=eq.${arts[1].sous_categorie_id}`)).data[0];
  assert.deepStrictEqual([nouvelle.nom, nouvelle.categorie_id], [`Revenante ${S}`, c.id]);
  assert.notStrictEqual(nouvelle.id, sc.id, 'nouvel identifiant');
});

test('DC-107 RD-4 : masquer une sous-catégorie sans dire « réafficher » (défaut, null) est refusé aussi', { skip }, async () => {
  const sc = await sousCat(await categorie(`Mère défaut ${S}`), `Défaut ${S}`);
  for (const corps of [{ p_liste: 'sous_categorie', p_id: sc.id }, { p_liste: 'sous_categorie', p_id: sc.id, p_masque: null }]) {
    refus(await rpc(lys.jeton, 'masquer_element', corps), '22023', 'Les sous-catégories se suppriment maintenant : rafraîchis l\'appli');
  }
  assert.strictEqual((await lire(`sous_categories?select=masque&id=eq.${sc.id}`)).data[0].masque, false);
});

test('US-7.7 / DC-107 : garde de fond, même un effacement direct d\'une sous-catégorie utilisée est refusé par la base', { skip }, async () => {
  const nom = `Mère fond ${S}`;
  await categorie(nom);
  const a = await achat([{ categorie: nom, sous_categorie: `Fond ${S}`, quantite: 1 }]);
  refus(await appel(cfg, `/rest/v1/sous_categories?id=eq.${a.articles[0].sous_categorie_id}`, { qui: 'secret', methode: 'DELETE' }), '23503');
  assert.ok(await existe('articles', a.articles[0].id));
});

test('DC-107 RD-3 : renommer vers le nom d\'une sous-catégorie masquée (restauration) répond « déjà dans la liste »', { skip }, async () => {
  const c = await categorie(`Mère renom ${S}`);
  const cachee = await sousCat(c, `Cachée ${S}`);
  const autre = await sousCat(c, `Autre ${S}`);
  assert.ok((await appel(cfg, `/rest/v1/sous_categories?id=eq.${cachee.id}`, { qui: 'secret', methode: 'PATCH', corps: { masque: true } })).status < 300);
  refus(await rpc(lys.jeton, 'renommer_element', { p_liste: 'sous_categorie', p_id: autre.id, p_nom: `cachée ${S}` }), '23505', 'Ce nom existe déjà dans la liste');
});
