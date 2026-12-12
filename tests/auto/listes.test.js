// Tranche 4 : écran « Listes », fonctions ajouter_element, renommer_element, masquer_element (DC-54 à DC-60),
// et correction d'un article qui garde un élément masqué (choix 37). Contre le projet Supabase de DEV.
// Règle (DC-60, RD-5) : les tests ne renomment ni ne masquent que des éléments qu'ils ont créés.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `L${Date.now().toString(36)}`; // suffixe unique par exécution
const id = () => crypto.randomUUID();
const crees = { achats: [], categories: [], marques: [] };
const EXISTE = 'Ce nom existe déjà dans la liste';
const MASQUE = 'Ce nom existe déjà parmi les masqués : réaffiche-le plutôt';
const FONCTIONS = ['ajouter_element', 'renommer_element', 'masquer_element'];

let lys, lea, intrus;
test.before(async () => {
  if (skip) return;
  [lys, lea, intrus] = await Promise.all(['lys', 'lea', 'intrus'].map((c) => connecter(cfg, cfg.comptes[c])));
});

const rpc = (qui, f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui, methode: 'POST', corps });
const lire = (qui, chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui });
const TABLE = { categorie: 'categories', sous_categorie: 'sous_categories', marque: 'marques' };
const ligne = async (liste, i) => (await lire('secret', `${TABLE[liste]}?select=*&id=eq.${i}`)).data[0];
const jour = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

async function ajouter(qui, liste, nom, categorie = null) {
  const r = await rpc(qui, 'ajouter_element', { p_liste: liste, p_nom: nom, p_categorie: categorie });
  if (r.status === 200) {
    if (liste === 'categorie' && !crees.categories.includes(r.data.id)) crees.categories.push(r.data.id);
    if (liste === 'marque' && !crees.marques.includes(r.data.id)) crees.marques.push(r.data.id);
  }
  return r;
}
async function ok(r) { assert.strictEqual(r.status, 200, JSON.stringify(r.data)); return r.data; }
const renommer = (qui, liste, i, nom) => rpc(qui, 'renommer_element', { p_liste: liste, p_id: i, p_nom: nom });
const masquer = (qui, liste, i, m = true) => rpc(qui, 'masquer_element', { p_liste: liste, p_id: i, p_masque: m });
function refusAvec(r, code, message, quoi) {
  assert.ok(r.status >= 400 && r.status < 500, `${quoi} : attendu un refus, reçu ${r.status} ${JSON.stringify(r.data)}`);
  assert.strictEqual(r.data.code, code, `${quoi} : code`);
  assert.strictEqual(r.data.message, message, `${quoi} : message`);
}
async function achatDeLea(articles) {
  const a = { id: id(), date_achat: jour(-2), lieu: `Listes ${S}`, prix_centimes: 1000, paye_par: lea.id, detail: null, articles };
  crees.achats.push(a.id);
  await ok(await rpc(lea.jeton, 'enregistrer_achat', { p: a }));
  return (await lire('secret', `articles?select=*&achat_id=eq.${a.id}&order=rang,cree_le,id`)).data;
}

test('US-6.2 / EG-8 : ni un visiteur ni un compte sans profil n\'appellent les fonctions de listes', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Gardée ${S}`));
  const args = {
    ajouter_element: { p_liste: 'marque', p_nom: `Intruse ${S}`, p_categorie: null },
    renommer_element: { p_liste: 'categorie', p_id: c.id, p_nom: `Volée ${S}` },
    masquer_element: { p_liste: 'categorie', p_id: c.id, p_masque: true },
  };
  for (const f of FONCTIONS) {
    const r = await rpc('anonyme', f, args[f]);
    assert.ok(r.status === 401 || r.status === 403, `anonyme appelle ${f} : ${r.status} ${JSON.stringify(r.data)}`);
    const i = await rpc(intrus.jeton, f, args[f]);
    assert.ok(i.status >= 400 && i.status < 500 && i.status !== 404, `intrus appelle ${f} : ${i.status} ${JSON.stringify(i.data)}`);
  }
  const lu = await ligne('categorie', c.id);
  assert.deepStrictEqual([lu.nom, lu.masque], [`Gardée ${S}`, false], 'rien n\'a changé');
  assert.strictEqual((await lire('secret', `marques?select=id&cle=eq.${encodeURIComponent(`intruse ${S.toLowerCase()}`)}`)).data.length, 0);
});

test('US-7.4 : Lys ajoute une catégorie, une sous-catégorie, une marque ; Léa les lit', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `  Jouets   anciens ${S} `));
  assert.deepStrictEqual([c.nom, c.masque, c.deja], [`Jouets anciens ${S}`, false, false]);
  const sc = await ok(await ajouter(lys.jeton, 'sous_categorie', `Toupies ${S}`, c.id));
  assert.strictEqual(sc.deja, false);
  const m = await ok(await ajouter(lys.jeton, 'marque', `Vilac ${S}`));
  assert.strictEqual(m.deja, false);
  assert.strictEqual((await lire(lea.jeton, `sous_categories?select=categorie_id&id=eq.${sc.id}`)).data[0].categorie_id, c.id);
  assert.strictEqual((await lire(lea.jeton, `marques?select=nom&id=eq.${m.id}`)).data[0].nom, `Vilac ${S}`);
  assert.strictEqual((await lire('secret', `marques_categories?select=marque_id&marque_id=eq.${m.id}`)).data.length, 0,
    'une marque ajoutée depuis « Listes » n\'a pas de lien de catégorie (choix 36)');
});

test('US-7.5 / choix 36 : ajouter un nom existant (majuscules, accents) répond « déjà » sans doublon ; un nom masqué est réaffiché', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Poupées ${S}`));
  const bis = await ok(await ajouter(lea.jeton, 'categorie', `POUPEES ${S}`));
  assert.deepStrictEqual([bis.id, bis.deja, bis.nom], [c.id, true, `Poupées ${S}`]);
  await ok(await masquer(lys.jeton, 'categorie', c.id));
  const re = await ok(await ajouter(lys.jeton, 'categorie', `poupées ${S}`));
  assert.deepStrictEqual([re.id, re.masque, re.deja], [c.id, false, false]);
  assert.strictEqual((await ligne('categorie', c.id)).masque, false);
});

test('EG-3 : rejouer chaque fonction donne le même résultat', { skip }, async () => {
  const m = await ok(await ajouter(lys.jeton, 'marque', `Rejeu ${S}`));
  assert.strictEqual((await ok(await ajouter(lys.jeton, 'marque', `Rejeu ${S}`))).deja, true);
  await ok(await renommer(lys.jeton, 'marque', m.id, `Rejouée ${S}`));
  assert.strictEqual((await ok(await renommer(lys.jeton, 'marque', m.id, `Rejouée ${S}`))).nom, `Rejouée ${S}`);
  await ok(await masquer(lys.jeton, 'marque', m.id));
  assert.strictEqual((await ok(await masquer(lys.jeton, 'marque', m.id))).masque, true);
  assert.strictEqual((await lire('secret', `marques?select=id&cle=like.*${S.toLowerCase()}*&nom=like.Rej*`)).data.length, 1);
});

test('EG-3 : Lys et Léa ajoutent en même temps le même nouveau nom : un seul élément, l\'une reçoit « déjà »', { skip }, async () => {
  const [a, b] = await Promise.all([ajouter(lys.jeton, 'marque', `Duo ${S}`), ajouter(lea.jeton, 'marque', `duo ${S}`)]);
  const [x, y] = [await ok(a), await ok(b)];
  assert.strictEqual(x.id, y.id);
  assert.deepStrictEqual([x.deja, y.deja].sort(), [false, true]);
});

test('US-7.4 : renommer change le nom partout sans réécrire l\'article ; changer seulement les majuscules est permis', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Disques ${S}`));
  const m = await ok(await ajouter(lys.jeton, 'marque', `Vinyle ${S}`));
  const [art] = await achatDeLea([{ categorie: `Disques ${S}`, marque: `Vinyle ${S}`, quantite: 1 }]);
  const avant = art.modifie_le;
  await ok(await renommer(lys.jeton, 'categorie', c.id, `Vinyles et disques ${S}`));
  await ok(await renommer(lys.jeton, 'marque', m.id, `VINYLE ${S}`));
  const [e] = (await lire(lea.jeton, `articles_etat?select=categorie_nom,marque_nom&id=eq.${art.id}`)).data;
  assert.deepStrictEqual([e.categorie_nom, e.marque_nom], [`Vinyles et disques ${S}`, `VINYLE ${S}`]);
  assert.strictEqual((await lire('secret', `articles?select=modifie_le&id=eq.${art.id}`)).data[0].modifie_le, avant, 'article non réécrit');
});

test('US-7.5 / choix 34 et 39 : renommer vers un nom pris est refusé, rien ne change', { skip }, async () => {
  const a = await ok(await ajouter(lys.jeton, 'marque', `Alpha ${S}`));
  const b = await ok(await ajouter(lys.jeton, 'marque', `Beta ${S}`));
  refusAvec(await renommer(lys.jeton, 'marque', b.id, `ALPHA ${S}`), '23505', EXISTE, 'vers un visible');
  await ok(await masquer(lys.jeton, 'marque', a.id));
  refusAvec(await renommer(lys.jeton, 'marque', b.id, `alpha ${S}`), '23505', MASQUE, 'vers un masqué');
  assert.strictEqual((await ligne('marque', b.id)).nom, `Beta ${S}`);
  assert.strictEqual((await ligne('marque', a.id)).masque, true);
});

test('US-7.5 : un même nom de sous-catégorie est permis dans deux catégories, refusé dans la même', { skip }, async () => {
  const c1 = await ok(await ajouter(lys.jeton, 'categorie', `Cat un ${S}`));
  const c2 = await ok(await ajouter(lys.jeton, 'categorie', `Cat deux ${S}`));
  const s1 = await ok(await ajouter(lys.jeton, 'sous_categorie', `Petits ${S}`, c1.id));
  const s2 = await ok(await ajouter(lys.jeton, 'sous_categorie', `Petits ${S}`, c2.id));
  assert.notStrictEqual(s1.id, s2.id);
  assert.strictEqual(s2.deja, false);
  const s3 = await ok(await ajouter(lys.jeton, 'sous_categorie', `Grands ${S}`, c1.id));
  refusAvec(await renommer(lys.jeton, 'sous_categorie', s3.id, `petits ${S}`), '23505', EXISTE, 'même catégorie');
});

test('US-7.4 / choix 35 : masquer retire de la lecture des choix sans toucher l\'article ; réafficher le rend', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Masquable ${S}`));
  const [art] = await achatDeLea([{ categorie: `Masquable ${S}`, quantite: 1 }]);
  const r = await ok(await masquer(lys.jeton, 'categorie', c.id));
  assert.strictEqual(r.masque, true);
  assert.strictEqual((await lire(lea.jeton, `categories?select=id&masque=eq.false&id=eq.${c.id}`)).data.length, 0);
  const [e] = (await lire(lea.jeton, `articles_etat?select=categorie_nom&id=eq.${art.id}`)).data;
  assert.strictEqual(e.categorie_nom, `Masquable ${S}`, 'l\'article garde son nom');
  await ok(await masquer(lys.jeton, 'categorie', c.id, false));
  assert.strictEqual((await lire(lea.jeton, `categories?select=id&masque=eq.false&id=eq.${c.id}`)).data.length, 1);
});

test('US-7.4 / choix 13 : liste inconnue, id inconnu, nom vide, 201 caractères, sous-catégorie sans catégorie : refusés avec leur message', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Erreurs ${S}`));
  refusAvec(await ajouter(lys.jeton, 'lieux', `X ${S}`), '22023', 'Liste inconnue', 'liste inconnue');
  refusAvec(await renommer(lys.jeton, 'categorie', -1, `X ${S}`), '22023', 'Élément inconnu', 'id inconnu (renommer)');
  refusAvec(await masquer(lys.jeton, 'marque', -1), '22023', 'Élément inconnu', 'id inconnu (masquer)');
  refusAvec(await ajouter(lys.jeton, 'marque', '   '), '23514', 'Indique un nom', 'nom vide (ajouter)');
  refusAvec(await renommer(lys.jeton, 'categorie', c.id, ' '), '23514', 'Indique un nom', 'nom vide (renommer)');
  refusAvec(await ajouter(lys.jeton, 'marque', 'x'.repeat(201)), '23514', '200 caractères au plus', '201 caractères');
  await ok(await renommer(lys.jeton, 'categorie', c.id, `  ${'y'.repeat(200 - S.length - 1)} ${S}  `)); // 200 après nettoyage
  refusAvec(await ajouter(lys.jeton, 'sous_categorie', `Orpheline ${S}`, null), '22023', 'Élément inconnu', 'sous-catégorie sans catégorie');
  refusAvec(await ajouter(lys.jeton, 'sous_categorie', `Orpheline ${S}`, -1), '22023', 'Élément inconnu', 'catégorie inconnue');
});

test('Choix 37 / RD-1 : corriger un article sans retaper ses noms garde catégorie, sous-catégorie et marque masquées', { skip }, async () => {
  const c = await ok(await ajouter(lys.jeton, 'categorie', `Cachée ${S}`));
  const sc = await ok(await ajouter(lys.jeton, 'sous_categorie', `Sous cachée ${S}`, c.id));
  const m = await ok(await ajouter(lys.jeton, 'marque', `Marque cachée ${S}`));
  const [art] = await achatDeLea([{ categorie: `Cachée ${S}`, sous_categorie: `Sous cachée ${S}`, marque: `Marque cachée ${S}`, quantite: 1 }]);
  for (const [l, x] of [['categorie', c], ['marque', m]]) await ok(await masquer(lys.jeton, l, x.id));
  // Une sous-catégorie ne se masque plus (choix 74) : masquée ici comme par une restauration de sauvegarde.
  assert.ok((await appel(cfg, `/rest/v1/sous_categories?id=eq.${sc.id}`, { qui: 'secret', methode: 'PATCH', corps: { masque: true } })).status < 300);
  // La page renvoie les noms préremplis, tels qu'affichés (DC-55).
  await ok(await rpc(lys.jeton, 'modifier_article', { p: { id: art.id, categorie: `Cachée ${S}`, sous_categorie: `Sous cachée ${S}`, marque: `marque cachée ${S}`, detail: 'Corrigé' } }));
  const [lu] = (await lire('secret', `articles?select=*&id=eq.${art.id}`)).data;
  assert.deepStrictEqual([lu.categorie_id, lu.sous_categorie_id, lu.marque_id, lu.detail], [c.id, sc.id, m.id, 'Corrigé']);
  for (const [l, x] of [['categorie', c], ['sous_categorie', sc], ['marque', m]]) {
    assert.strictEqual((await ligne(l, x.id)).masque, true, `${l} réaffichée par la correction`);
  }
  assert.strictEqual((await lire('secret', `marques_categories?select=marque_id&marque_id=eq.${m.id}&categorie_id=eq.${c.id}`)).data.length, 1,
    'le lien marque-catégorie reste posé');
});

test('Choix 37 / choix 14 : dans une correction, un autre nom masqué tapé est réaffiché ; une sous-catégorie ne suit pas une autre catégorie', { skip }, async () => {
  const c1 = await ok(await ajouter(lys.jeton, 'categorie', `Origine ${S}`));
  const sc = await ok(await ajouter(lys.jeton, 'sous_categorie', `Commune ${S}`, c1.id));
  const c2 = await ok(await ajouter(lys.jeton, 'categorie', `Arrivée ${S}`));
  const m2 = await ok(await ajouter(lys.jeton, 'marque', `Autre masquée ${S}`));
  await ok(await masquer(lys.jeton, 'marque', m2.id));
  const [art] = await achatDeLea([{ categorie: `Origine ${S}`, sous_categorie: `Commune ${S}`, quantite: 1 }]);
  await ok(await rpc(lys.jeton, 'modifier_article', { p: { id: art.id, categorie: `Arrivée ${S}`, sous_categorie: `Commune ${S}`, marque: `Autre masquée ${S}`, detail: null } }));
  const [lu] = (await lire('secret', `articles?select=*&id=eq.${art.id}`)).data;
  assert.strictEqual(lu.categorie_id, c2.id);
  assert.notStrictEqual(lu.sous_categorie_id, sc.id, 'la sous-catégorie d\'une autre catégorie n\'est pas gardée');
  assert.strictEqual((await ligne('sous_categorie', lu.sous_categorie_id)).categorie_id, c2.id);
  assert.strictEqual(lu.marque_id, m2.id);
  assert.strictEqual((await ligne('marque', m2.id)).masque, false, 'un nom masqué retapé est réaffiché (choix 14)');
});

test.after(async () => {
  if (skip) return;
  if (crees.achats.length) {
    const liste = crees.achats.join(',');
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
  for (const m of crees.marques) await appel(cfg, `/rest/v1/marques_categories?marque_id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
  for (const c of crees.categories) {
    await appel(cfg, `/rest/v1/marques_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/sous_categories?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/categories?id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  }
  for (const m of crees.marques) await appel(cfg, `/rest/v1/marques?id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
});
