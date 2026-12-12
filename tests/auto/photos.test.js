// V1.2 : photo d'un article (US-15, choix 72 et 73, DC-106). Fichiers (Supabase Storage) et poser_photo, contre le DEV.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : false;
const S = `P${Date.now().toString(36)}`;
const achats = [];
const fichiers = [];
let lys, intrus;

test.before(async () => {
  if (skip) return;
  [lys, intrus] = await Promise.all(['lys', 'intrus'].map((c) => connecter(cfg, cfg.comptes[c])));
});
test.after(async () => {
  if (skip) return;
  if (fichiers.length) await stockage('secret', 'DELETE', '/object/photos', JSON.stringify({ prefixes: fichiers }), 'application/json');
  if (achats.length) {
    const liste = achats.join(',');
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
});

// Appel brut au stockage : qui = 'anonyme', 'secret' ou un jeton de session.
async function stockage(qui, methode, chemin, corps, type = 'image/jpeg') {
  const h = { apikey: qui === 'secret' ? cfg.secrete : cfg.publique };
  if (qui === 'secret') h.Authorization = `Bearer ${cfg.secrete}`;
  else if (qui !== 'anonyme') h.Authorization = `Bearer ${qui}`;
  if (corps !== undefined) h['Content-Type'] = type;
  const r = await fetch(`${cfg.url}/storage/v1${chemin}`, { method: methode, headers: h, body: corps });
  const octets = Buffer.from(await r.arrayBuffer());
  return { status: r.status, octets };
}
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])]);
const envoyer = (qui, chemin, corps = JPEG, type) => {
  fichiers.push(chemin);
  return stockage(qui, 'POST', `/object/photos/${chemin}`, corps, type);
};
const lireFichier = (qui, chemin) => stockage(qui, 'GET', `/object/authenticated/photos/${chemin}`);
const effacer = (qui, chemin) => stockage(qui, 'DELETE', '/object/photos', JSON.stringify({ prefixes: [chemin] }), 'application/json');
// Présence réelle d'un fichier, lue par la clé secrète dans la liste du dossier (sans passer par le cache).
async function existe(chemin) {
  const [dossier, nom] = chemin.split('/');
  const r = await appel(cfg, '/storage/v1/object/list/photos', { qui: 'secret', methode: 'POST', corps: { prefix: `${dossier}/`, limit: 100 },
    entetes: { Authorization: `Bearer ${cfg.secrete}` } });
  assert.ok(Array.isArray(r.data), JSON.stringify(r.data));
  return r.data.some((f) => f.name === nom);
}
const refuse = (r, quoi) => assert.ok(r.status >= 400, `${quoi} : attendu un refus, reçu ${r.status} ${r.octets.toString().slice(0, 200)}`);
const accepte = (r, quoi) => assert.ok(r.status < 300, `${quoi} : ${r.status} ${r.octets.toString().slice(0, 200)}`);

const rpc = (qui, f, corps) => appel(cfg, `/rest/v1/rpc/${f}`, { qui, methode: 'POST', corps });
const hier = () => { const x = new Date(); x.setDate(x.getDate() - 1); return x.toISOString().slice(0, 10); };
async function article() {
  const id = crypto.randomUUID();
  achats.push(id);
  const r = await rpc(lys.jeton, 'enregistrer_achat', { p: { id, date_achat: hier(), lieu: `Photo ${S}`, prix_centimes: 300, paye_par: lys.id, articles: [{ categorie: 'Livres', quantite: 2 }] } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return (await appel(cfg, `/rest/v1/articles?select=id&achat_id=eq.${id}&order=rang`, { qui: 'secret' })).data.map((a) => a.id);
}
const poser = (qui, art, photo) => rpc(qui, 'poser_photo', { p_article: art, p_photo: photo });
function refusRpc(r, code, quoi) {
  assert.ok(r.status >= 400 && r.status < 500, `${quoi} : attendu un refus, reçu ${r.status} ${JSON.stringify(r.data)}`);
  if (code) assert.strictEqual(r.data.code, code, quoi);
}

test('US-15.4 / EG-8 : un inconnu ou un compte sans profil n\'envoie, ne lit ni n\'efface aucune photo, même avec son adresse', { skip }, async () => {
  const [art] = await article();
  const chemin = `${art}/${crypto.randomUUID()}.jpg`;
  refuse(await envoyer('anonyme', `${art}/${crypto.randomUUID()}.jpg`), 'envoi anonyme');
  refuse(await envoyer(intrus.jeton, `${art}/${crypto.randomUUID()}.jpg`), 'envoi sans profil');
  accepte(await envoyer(lys.jeton, chemin), 'envoi de Lys');
  refuse(await lireFichier('anonyme', chemin), 'lecture anonyme');
  refuse(await stockage('anonyme', 'GET', `/object/public/photos/${chemin}`), 'adresse publique');
  refuse(await lireFichier(intrus.jeton, chemin), 'lecture sans profil');
  const lu = await lireFichier(lys.jeton, chemin);
  accepte(lu, 'lu par Lys');
  assert.ok(lu.octets.equals(JPEG), 'même contenu');
  // Après une lecture de Lys, le cache du réseau a la photo : il ne doit la servir à personne d'autre.
  accepte(await lireFichier(lys.jeton, chemin), 'relu par Lys');
  refuse(await lireFichier('anonyme', chemin), 'lecture anonyme, cache chaud');
  refuse(await lireFichier(intrus.jeton, chemin), 'lecture sans profil, cache chaud');
  refuse(await stockage('anonyme', 'GET', `/object/public/photos/${chemin}`), 'adresse publique, cache chaud');
  await effacer('anonyme', chemin);
  await effacer(intrus.jeton, chemin);
  assert.ok(await existe(chemin), 'toujours là');
});

test('US-15.1 / US-15.5 : Lys envoie, lit puis efface une photo', { skip }, async () => {
  const [art] = await article();
  const chemin = `${art}/${crypto.randomUUID()}-v.jpg`;
  accepte(await envoyer(lys.jeton, chemin), 'envoi');
  accepte(await lireFichier(lys.jeton, chemin), 'lecture');
  accepte(await effacer(lys.jeton, chemin), 'effacement');
  assert.strictEqual(await existe(chemin), false, 'effacée (le cache du réseau peut la servir encore un moment à Lys seule)');
});

test('US-15.3 / EG-9 : un fichier qui n\'est pas un JPEG, ou de plus de 1 Mo, est refusé', { skip }, async () => {
  const [art] = await article();
  refuse(await envoyer(lys.jeton, `${art}/${crypto.randomUUID()}.png`, Buffer.from('png'), 'image/png'), 'PNG');
  refuse(await envoyer(lys.jeton, `${art}/${crypto.randomUUID()}.jpg`, Buffer.alloc(1024 * 1024 + 10, 1)), 'plus de 1 Mo');
});

test('US-15.1 : poser_photo pose, change et retire la photo, en rendant l\'ancienne ; la vue la montre', { skip }, async () => {
  const [art] = await article();
  const p1 = `${art}/${crypto.randomUUID()}`;
  const p2 = `${art}/${crypto.randomUUID()}`;
  assert.deepStrictEqual((await poser(lys.jeton, art, p1)).data, { ancienne: null });
  assert.deepStrictEqual((await poser(lys.jeton, art, p1)).data, { ancienne: null }, 'rejouer ne change rien et ne désigne rien à effacer (RD-6)');
  assert.deepStrictEqual((await poser(lys.jeton, art, p2)).data, { ancienne: p1 });
  const vue = await appel(cfg, `/rest/v1/articles_etat?select=photo&id=eq.${art}`, { qui: lys.jeton });
  assert.strictEqual(vue.data[0].photo, p2);
  assert.deepStrictEqual((await poser(lys.jeton, art, null)).data, { ancienne: p2 });
  assert.strictEqual((await appel(cfg, `/rest/v1/articles?select=photo&id=eq.${art}`, { qui: 'secret' })).data[0].photo, null);
});

test('US-15.1 / EG-8 : poser_photo refuse une forme fausse, le chemin d\'un autre article, un article inconnu, un inconnu', { skip }, async () => {
  const [a, b] = await article();
  refusRpc(await poser(lys.jeton, a, `${a}/pas-un-uuid`), '22023', 'forme');
  refusRpc(await poser(lys.jeton, a, `${a}/${crypto.randomUUID()}.jpg`), '22023', 'extension');
  refusRpc(await poser(lys.jeton, a, `${b}/${crypto.randomUUID()}`), '22023', 'autre article');
  refusRpc(await poser(lys.jeton, crypto.randomUUID(), null), '22023', 'article inconnu');
  const anonyme = await poser('anonyme', a, `${a}/${crypto.randomUUID()}`);
  assert.ok(anonyme.status === 401 || anonyme.status === 403, `anonyme : ${anonyme.status}`);
  refusRpc(await poser(intrus.jeton, a, `${a}/${crypto.randomUUID()}`), '42501', 'sans profil');
  assert.strictEqual((await appel(cfg, `/rest/v1/articles?select=photo&id=eq.${a}`, { qui: 'secret' })).data[0].photo, null, 'rien n\'a changé');
});
