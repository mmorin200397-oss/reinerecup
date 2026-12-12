// V1.1 : achats de consommables (US-14, choix 69, DC-102). Appels à la base de DEV au nom de Lys.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `K${Date.now().toString(36)}`;
const crees = [];
let lys;
test.before(async () => { if (!skip) lys = await connecter(cfg, cfg.comptes.lys); });
test.after(async () => {
  if (skip) return;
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
const ligne = { categorie: 'Vêtements', quantite: 1 };
const REFUS = 'Un achat de consommables n\'a pas d\'articles';
async function ok(r) { assert.strictEqual(r.status < 300, true, JSON.stringify(r.data)); return r.data; }
const corps = (id, sur) => ({ id, date_achat: hier(), lieu: `Action ${S}`, prix_centimes: 840, paye_par: lys.id, detail: 'scotch et cartons', ...sur });
async function consommable(sur) {
  const id = crypto.randomUUID();
  crees.push(id);
  await ok(await rpc('enregistrer_achat', { p: corps(id, { consommable: true, articles: [], ...sur }) }));
  return id;
}
const resume = async (id) => (await lire(`achats_resume?select=consommable,nb_articles,prix_centimes&id=eq.${id}`)).data[0];

test('US-14.1 / US-14.3 : un achat de consommables s\'enregistre sans article et se lit comme consommable', { skip }, async () => {
  const id = await consommable();
  assert.deepStrictEqual(await resume(id), { consommable: true, nb_articles: 0, prix_centimes: 840 });
});

test('US-14.2 : enregistrer un consommable avec des articles est refusé, rien n\'est écrit', { skip }, async () => {
  const id = crypto.randomUUID();
  const r = await rpc('enregistrer_achat', { p: corps(id, { consommable: true, articles: [ligne] }) });
  assert.ok(r.status >= 400);
  assert.strictEqual(r.data.message, REFUS);
  assert.deepStrictEqual((await lire(`achats?select=id&id=eq.${id}`)).data, []);
});

test('US-14.2 : ajouter des articles à un consommable (ancien téléphone) est refusé, rien n\'est écrit', { skip }, async () => {
  const id = await consommable();
  const r = await rpc('ajouter_articles', { p_achat: id, p_envoi: crypto.randomUUID(), p_lignes: [ligne] });
  assert.ok(r.status >= 400);
  assert.strictEqual(r.data.message, REFUS);
  assert.strictEqual((await resume(id)).nb_articles, 0);
});

test('US-14.1 / DC-102 : un ancien téléphone (sans le champ) enregistre un lot ordinaire, comme avant', { skip }, async () => {
  const id = crypto.randomUUID();
  crees.push(id);
  await ok(await rpc('enregistrer_achat', { p: corps(id, { articles: [ligne] }) }));
  assert.deepStrictEqual(await resume(id), { consommable: false, nb_articles: 1, prix_centimes: 840 });
});

test('US-14.4 : un consommable compte dans ce qu\'a payé la personne (comptes 50/50)', { skip }, async () => {
  // Les autres fichiers de tests écrivent en même temps : on refait la mesure si un autre achat s'est glissé entre les deux lectures.
  const paye = async () => Number((await lire(`comptes_totaux?select=paye_centimes&profil=eq.${lys.id}`)).data[0].paye_centimes);
  let ecart;
  for (let essai = 0; essai < 4; essai++) {
    const avant = await paye();
    await consommable({ prix_centimes: 1234 });
    ecart = (await paye()) - avant;
    if (ecart === 1234) break;
  }
  assert.strictEqual(ecart, 1234);
});

test('US-14.5 / choix 69 : un consommable se corrige (le marqueur reste), n\'est jamais enregistré deux fois, se supprime', { skip }, async () => {
  const id = await consommable();
  await ok(await rpc('enregistrer_achat', { p: corps(id, { consommable: true, articles: [] }) })); // « Réessayer » : même id
  assert.strictEqual((await lire(`achats?select=id&id=eq.${id}`)).data.length, 1);
  await ok(await rpc('modifier_achat', { p: { id, date_achat: hier(), lieu: `Action ${S}`, prix_centimes: 1000, paye_par: lys.id, detail: null, consommable: false } }));
  assert.deepStrictEqual(await resume(id), { consommable: true, nb_articles: 0, prix_centimes: 1000 });
  await ok(await rpc('supprimer_achat', { p_id: id, p_articles: 0, p_sorties: 0 }));
  assert.deepStrictEqual((await lire(`achats?select=id&id=eq.${id}`)).data, []);
});
