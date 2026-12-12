// V1.1 : prix par article (US-2, choix 66 et 67, DC-101). Appels à la base de DEV au nom de Lys.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `P${Date.now().toString(36)}`;
const crees = [];
let lys;
test.before(async () => { if (!skip) lys = await connecter(cfg, cfg.comptes.lys); });
test.after(async () => {
  if (skip) return;
  // Achats de cette exécution, y compris ceux qu'un test rouge aurait laissés (lieu marqué du suffixe S).
  const r = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${S}*`, { qui: 'secret' });
  const ids = [...new Set([...crees, ...(r.data || []).map((a) => a.id)])];
  if (!ids.length) return;
  const liste = ids.join(',');
  for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
});

const rpc = (f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui: lys.jeton, methode: 'POST', corps });
const lire = (chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui: lys.jeton });
const hier = () => { const x = new Date(); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };
const ligne = (sur) => ({ categorie: 'Vêtements', quantite: 1, ...sur });
async function ok(r) { assert.strictEqual(r.status < 300, true, JSON.stringify(r.data)); return r.data; }

async function achat(prix, articles) {
  const id = crypto.randomUUID();
  crees.push(id);
  await ok(await rpc('enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Prix ${S}`, prix_centimes: prix, paye_par: lys.id, articles } }));
  return id;
}
const prixLot = async (id) => (await lire(`achats?select=prix_centimes&id=eq.${id}`)).data[0].prix_centimes;
const couts = async (id) => (await lire(`articles_etat?select=id,cout_centimes&achat_id=eq.${id}&order=rang,cree_le,id`)).data;
const valeurs = async (id) => (await couts(id)).map((a) => a.cout_centimes);

test('US-2.9 : toutes les lignes ont un prix : coût = prix de l\'article, prix du lot = somme (même si le téléphone envoie autre chose)', { skip }, async () => {
  const id = await achat(999, [ligne({ quantite: 2, prix_centimes: 250 }), ligne({ prix_centimes: 200 })]);
  assert.deepStrictEqual(await valeurs(id), [250, 250, 200]);
  assert.strictEqual(await prixLot(id), 700);
});

test('US-2.9 : lot mixte : les articles sans prix se partagent le reste du lot', { skip }, async () => {
  const id = await achat(1000, [ligne({ prix_centimes: 300 }), ligne({ quantite: 2 })]);
  assert.deepStrictEqual(await valeurs(id), [300, 350, 350]);
  assert.strictEqual(await prixLot(id), 1000);
});

test('US-2.9 / choix 66 : ancien téléphone (aucun prix envoyé) : partage égal comme avant', { skip }, async () => {
  const id = await achat(1000, [ligne({ quantite: 3 })]);
  assert.deepStrictEqual(await valeurs(id), [334, 333, 333]);
});

test('US-2.11 : lot mixte dont les prix d\'articles dépassent le prix du lot : refusé, rien n\'est écrit', { skip }, async () => {
  const id = crypto.randomUUID();
  const r = await rpc('enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Prix ${S}`, prix_centimes: 200, paye_par: lys.id,
    articles: [ligne({ prix_centimes: 300 }), ligne({})] } });
  assert.ok(r.status >= 400, JSON.stringify(r.data));
  assert.strictEqual(r.data.message, 'Les prix des articles dépassent le prix payé pour le lot');
  assert.strictEqual((await lire(`achats?select=id&id=eq.${id}`)).data.length, 0);
});

test('US-2.9 : prix d\'article négatif ou illisible refusé', { skip }, async () => {
  for (const p of [-1, 'abc']) {
    const r = await rpc('enregistrer_achat', { p: { id: crypto.randomUUID(), date_achat: hier(), lieu: `Prix ${S}`, prix_centimes: 100, paye_par: lys.id,
      articles: [ligne({ prix_centimes: p })] } });
    assert.ok(r.status >= 400, `${p} : ${JSON.stringify(r.data)}`);
  }
});

test('choix 67 : lot « à trier » de 30 € complété par des articles tous à prix (25 €) : le lot passe à 25 €', { skip }, async () => {
  const id = await achat(3000, []);
  await ok(await rpc('ajouter_articles', { p_achat: id, p_envoi: crypto.randomUUID(), p_lignes: [ligne({ quantite: 2, prix_centimes: 1000 }), ligne({ prix_centimes: 500 })] }));
  assert.strictEqual(await prixLot(id), 2500);
  assert.deepStrictEqual(await valeurs(id), [1000, 1000, 500]);
});

test('US-2.10 : changer le prix d\'un article ou en supprimer un recalcule le lot ; corriger le prix du lot n\'y change rien', { skip }, async () => {
  const id = await achat(0, [ligne({ prix_centimes: 400 }), ligne({ prix_centimes: 600 })]);
  const [a, b] = await couts(id);
  await ok(await rpc('modifier_article', { p: { id: a.id, categorie: 'Vêtements', prix_centimes: 900 } }));
  assert.strictEqual(await prixLot(id), 1500);
  assert.deepStrictEqual(await valeurs(id), [900, 600]);
  // modifier_article sans prix_centimes (ancien téléphone) : le prix de l'article ne bouge pas.
  await ok(await rpc('modifier_article', { p: { id: a.id, categorie: 'Vêtements', detail: 'sans prix envoyé' } }));
  assert.deepStrictEqual(await valeurs(id), [900, 600]);
  const ach = (await lire(`achats?select=*&id=eq.${id}`)).data[0];
  await ok(await rpc('modifier_achat', { p: { ...ach, prix_centimes: 5000 } }));
  assert.strictEqual(await prixLot(id), 1500, 'le prix du lot reste la somme des articles');
  await ok(await rpc('supprimer_article', { p_id: b.id, p_sorties: 0 }));
  assert.strictEqual(await prixLot(id), 900);
});
