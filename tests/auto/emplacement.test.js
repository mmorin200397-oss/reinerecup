// V1.2 : emplacement d'un article (US-2.12, choix 70). Appels à la base de DEV au nom de Lys.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `M${Date.now().toString(36)}`;
const crees = [];
let lys;
test.before(async () => { if (!skip) lys = await connecter(cfg, cfg.comptes.lys); });
test.after(async () => {
  if (skip || !crees.length) return;
  const liste = crees.join(',');
  for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
});

const rpc = (f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui: lys.jeton, methode: 'POST', corps });
const lire = (chemin) => appel(cfg, `/rest/v1/${chemin}`, { qui: lys.jeton });
const hier = () => { const x = new Date(); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };
async function ok(r) { assert.strictEqual(r.status < 300, true, JSON.stringify(r.data)); return r.data; }
async function achat(lignes) {
  const id = crypto.randomUUID();
  crees.push(id);
  await ok(await rpc('enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Grenier ${S}`, prix_centimes: 900, paye_par: lys.id, articles: lignes } }));
  return id;
}
const articles = async (id) => ok(await lire(`articles_etat?select=id,emplacement&achat_id=eq.${id}&order=rang`));

test('US-2.12 : une quantité de 2 donne le même emplacement aux deux articles ; espaces retirés', { skip }, async () => {
  const id = await achat([{ categorie: 'Vêtements', quantite: 2, emplacement: `  Carton 3 ${S} ` }, { categorie: 'Livres', quantite: 1 }]);
  const l = await articles(id);
  assert.deepStrictEqual(l.map((a) => a.emplacement), [`Carton 3 ${S}`, `Carton 3 ${S}`, null]);
});

test('US-2.12 / choix 70 : un ancien téléphone sans emplacement enregistre l\'article sans emplacement', { skip }, async () => {
  const id = await achat([{ categorie: 'Vêtements', quantite: 1 }]);
  assert.strictEqual((await articles(id))[0].emplacement, null);
});

test('US-2.12 : l\'emplacement se corrige ; une correction sans emplacement (ancien téléphone) le garde', { skip }, async () => {
  const id = await achat([{ categorie: 'Vêtements', quantite: 1, emplacement: `Garage ${S}` }]);
  const [a] = await articles(id);
  await ok(await rpc('modifier_article', { p: { id: a.id, categorie: 'Vêtements', emplacement: `Cave ${S}` } }));
  assert.strictEqual((await articles(id))[0].emplacement, `Cave ${S}`);
  await ok(await rpc('modifier_article', { p: { id: a.id, categorie: 'Vêtements' } }));
  assert.strictEqual((await articles(id))[0].emplacement, `Cave ${S}`, 'sans clé emplacement : inchangé');
  await ok(await rpc('modifier_article', { p: { id: a.id, categorie: 'Vêtements', emplacement: '' } }));
  assert.strictEqual((await articles(id))[0].emplacement, null, 'vide : effacé');
});

test('US-2.12 : les emplacements déjà saisis sont proposés, sans doublon de majuscules', { skip }, async () => {
  await achat([{ categorie: 'Vêtements', quantite: 1, emplacement: `Grenier haut ${S}` }, { categorie: 'Livres', quantite: 1, emplacement: `grenier HAUT ${S}` }]);
  const l = await ok(await lire(`emplacements?select=emplacement&emplacement=ilike.grenier*${S}`));
  assert.strictEqual(l.length, 1);
});

test('US-2.12 : un emplacement de plus de 200 caractères est refusé', { skip }, async () => {
  const id = crypto.randomUUID();
  crees.push(id);
  const r = await rpc('enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Grenier ${S}`, prix_centimes: 100, paye_par: lys.id, articles: [{ categorie: 'Vêtements', emplacement: 'x'.repeat(201) }] } });
  assert.ok(r.status >= 400, JSON.stringify(r.data));
});
