// V1.2 : suppression définitive d'une catégorie (US-7.6, choix 71, DC-105). Contre le projet Supabase de DEV.
// Les tests ne suppriment que des catégories qu'ils ont créées (suffixe unique).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `K${Date.now().toString(36)}`;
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
const supprimer = (qui, i) => rpc(qui, 'supprimer_categorie', { p_id: i });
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
  await ok(await rpc(lys.jeton, 'enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Suppr ${S}`, prix_centimes: 600, paye_par: lys.id, articles: lignes } }));
  return { id, articles: (await lire(`articles?select=*&achat_id=eq.${id}&order=rang`)).data };
}
const existe = async (table, i) => (await lire(`${table}?select=id&id=eq.${i}`)).data.length === 1;

test('US-7.6 / EG-8 : ni un visiteur ni un compte sans profil ne suppriment une catégorie', { skip }, async () => {
  const c = await categorie(`Gardée ${S}`);
  const a = await supprimer('anonyme', c.id);
  assert.ok(a.status === 401 || a.status === 403, `anonyme : ${a.status} ${JSON.stringify(a.data)}`);
  refus(await supprimer(intrus.jeton, c.id), '42501');
  assert.ok(await existe('categories', c.id), 'toujours là');
});

test('US-7.6 : une catégorie vide disparaît avec ses sous-catégories et ses liens ; la marque reste', { skip }, async () => {
  const c = await categorie(`Vide ${S}`);
  const sc = await ok(await rpc(lys.jeton, 'ajouter_element', { p_liste: 'sous_categorie', p_nom: `Sous ${S}`, p_categorie: c.id }));
  const m = await ok(await rpc(lys.jeton, 'ajouter_element', { p_liste: 'marque', p_nom: `Marque ${S}`, p_categorie: null }));
  crees.marques.push(m.id);
  await ok(await appel(cfg, '/rest/v1/marques_categories', { qui: 'secret', methode: 'POST', corps: { marque_id: m.id, categorie_id: c.id } }));
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, c.id)), { supprime: true });
  assert.strictEqual(await existe('categories', c.id), false, 'catégorie');
  assert.strictEqual(await existe('sous_categories', sc.id), false, 'sous-catégorie');
  assert.strictEqual((await lire(`marques_categories?select=marque_id&categorie_id=eq.${c.id}`)).data.length, 0, 'liens');
  assert.ok(await existe('marques', m.id), 'la marque reste');
});

test('US-7.6 / EG-3 : une catégorie déjà supprimée (autre téléphone) répond sans erreur', { skip }, async () => {
  const c = await categorie(`Deux fois ${S}`);
  await ok(await supprimer(lys.jeton, c.id));
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, c.id)), { supprime: false });
});

test('US-7.6 : une catégorie masquée se supprime pareil', { skip }, async () => {
  const c = await categorie(`Masquée ${S}`);
  await ok(await rpc(lys.jeton, 'masquer_element', { p_liste: 'categorie', p_id: c.id, p_masque: true }));
  assert.deepStrictEqual(await ok(await supprimer(lys.jeton, c.id)), { supprime: true });
  assert.strictEqual(await existe('categories', c.id), false);
});

test('US-7.6 / choix 71 : refusée si un article l\'utilise (au singulier), puis au pluriel, article vendu compris ; rien ne change', { skip }, async () => {
  const nom = `Utilisée ${S}`;
  const c = await categorie(nom);
  const a1 = await achat([{ categorie: nom, sous_categorie: `Sous utilisée ${S}`, quantite: 1 }]);
  refus(await supprimer(lys.jeton, c.id), '22023', '1 article utilise cette catégorie : change d\'abord sa catégorie');
  const a2 = await achat([{ categorie: nom, quantite: 1 }]);
  await ok(await rpc(lys.jeton, 'enregistrer_sortie', { p: {
    id: crypto.randomUUID(), article_id: a2.articles[0].id, motif: 'vendu', date_sortie: hier(),
    prix_centimes: 500, frais_centimes: 0, encaisse_par: lys.id } }));
  refus(await supprimer(lys.jeton, c.id), '22023', '2 articles utilisent cette catégorie : change d\'abord leur catégorie');
  assert.ok(await existe('categories', c.id), 'catégorie gardée');
  assert.ok(await existe('sous_categories', a1.articles[0].sous_categorie_id), 'sous-catégorie gardée');
  assert.ok(await existe('articles', a1.articles[0].id) && await existe('articles', a2.articles[0].id), 'articles gardés');
});

test('US-7.6 / choix 71 : un article rattaché par sa seule sous-catégorie compte aussi', { skip }, async () => {
  const c = await categorie(`Par sous ${S}`);
  const sc = await ok(await rpc(lys.jeton, 'ajouter_element', { p_liste: 'sous_categorie', p_nom: `Sous seule ${S}`, p_categorie: c.id }));
  const a = await achat([{ categorie: `Autre ${S}`, quantite: 1 }]);
  await ok(await appel(cfg, `/rest/v1/articles?id=eq.${a.articles[0].id}`, { qui: 'secret', methode: 'PATCH', corps: { sous_categorie_id: sc.id } }));
  refus(await supprimer(lys.jeton, c.id), '22023', '1 article utilise cette catégorie : change d\'abord sa catégorie');
  assert.ok(await existe('sous_categories', sc.id));
});

test('US-7.6 / DC-105 : garde de fond, même un effacement direct d\'une catégorie utilisée est refusé par la base', { skip }, async () => {
  const nom = `Fond ${S}`;
  const c = await categorie(nom);
  const a = await achat([{ categorie: nom, quantite: 1 }]);
  const r = await appel(cfg, `/rest/v1/categories?id=eq.${c.id}`, { qui: 'secret', methode: 'DELETE' });
  refus(r, '23503');
  assert.ok(await existe('articles', a.articles[0].id));
});

test('US-7.6 / choix 71 : une catégorie supprimée est recréée par son nom (brouillon, ajout à un lot existant)', { skip }, async () => {
  const nom = `Revenante ${S}`;
  const c = await categorie(nom);
  const a = await achat([{ categorie: `Autre lot ${S}`, quantite: 1 }]);
  await ok(await supprimer(lys.jeton, c.id));
  await ok(await rpc(lys.jeton, 'ajouter_articles', { p_achat: a.id, p_envoi: crypto.randomUUID(), p_lignes: [{ categorie: nom, quantite: 1 }] }));
  const arts = (await lire(`articles?select=categorie_id&achat_id=eq.${a.id}&order=rang`)).data;
  assert.strictEqual(arts.length, 2, 'article ajouté');
  const nouvelle = (await lire(`categories?select=id,nom&id=eq.${arts[1].categorie_id}`)).data[0];
  assert.strictEqual(nouvelle.nom, nom);
  assert.notStrictEqual(nouvelle.id, c.id, 'nouvel identifiant');
});
