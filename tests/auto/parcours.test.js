// Tranches 1 à 3 : parcours dans la vraie page (Chromium et WebKit), contre le projet Supabase de DEV (DC-24).
// Page servie par tests/serveur.js sur 3223. Sans .env complet, chaque test s'annonce « ignoré ».
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { demarrer } = require('../serveur.js');
const { configDev, appel, connecter } = require('../supabase-dev.js');

const cfg = configDev();
let pw = null;
try {
  pw = require(path.join(path.dirname(process.execPath), 'node_modules/@playwright/cli/node_modules/playwright'));
} catch { /* Playwright absent : tests ignorés */ }
const skip = cfg.raison ? `ignoré : ${cfg.raison}` : (pw ? false : 'ignoré : Playwright absent');
const S = Date.now().toString(36);
const BASE = 'http://127.0.0.1:3223/';
const MOBILE = { viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true };

let serveur;
const navigateurs = {};
test.before(async () => {
  if (skip) return;
  serveur = await demarrer(3223);
  for (const n of ['chromium', 'webkit']) navigateurs[n] = await pw[n].launch();
});
test.after(async () => {
  if (skip) return;
  for (const b of Object.values(navigateurs)) await b.close();
  serveur.close();
  // Nettoyage : achats de cette exécution (lieu marqué du suffixe S).
  const r = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${S}*`, { qui: 'secret' });
  const ids = (r.data || []).map((a) => a.id);
  if (ids.length) {
    const liste = ids.join(',');
    // Sorties d'abord : leur clé étrangère refuse la suppression des articles (DC-27).
    const arts = ((await appel(cfg, `/rest/v1/articles?select=id&achat_id=in.(${liste})`, { qui: 'secret' })).data || []).map((x) => x.id);
    if (arts.length) await appel(cfg, `/rest/v1/sorties?article_id=in.(${arts.join(',')})`, { qui: 'secret', methode: 'DELETE' });
    for (const a of arts) { // photos (US-15) : fichiers de chaque article
      const noms = await fichiersPhoto(a);
      if (noms.length) await appel(cfg, '/storage/v1/object/photos', { qui: 'secret', methode: 'DELETE', corps: { prefixes: noms }, entetes: { Authorization: `Bearer ${cfg.secrete}` } });
    }
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
});
// Fichiers photo d'un article dans le stockage (clé secrète), triés.
async function fichiersPhoto(article) {
  const r = await appel(cfg, '/storage/v1/object/list/photos', { qui: 'secret', methode: 'POST', corps: { prefix: `${article}/`, limit: 100 },
    entetes: { Authorization: `Bearer ${cfg.secrete}` } });
  return Array.isArray(r.data) ? r.data.map((f) => `${article}/${f.name}`).sort() : [];
}
// L'écran efface les anciens fichiers en arrière-plan : on attend jusqu'à 5 s que la liste soit celle attendue.
async function fichiersPhotoAttendus(article, attendus) {
  let l = await fichiersPhoto(article);
  for (let i = 0; i < 20 && l.join() !== [...attendus].sort().join(); i += 1) {
    await new Promise((ok) => setTimeout(ok, 250));
    l = await fichiersPhoto(article);
  }
  return l;
}
// Image PNG unie de l x h (US-15.3) : assez grande pour vérifier la réduction, sans fichier joint au dépôt.
function imagePng(l, h) {
  const zlib = require('node:zlib');
  const morceau = (type, donnees) => {
    const t = Buffer.concat([Buffer.from(type), donnees]);
    const lg = Buffer.alloc(4); lg.writeUInt32BE(donnees.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(zlib.crc32(t));
    return Buffer.concat([lg, t, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const ligne = Buffer.alloc(1 + 3 * l);
  for (let x = 0; x < l; x += 1) ligne.set([200, 80 + (x % 100), 120], 1 + 3 * x);
  const brut = Buffer.concat(Array.from({ length: h }, () => ligne));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), morceau('IHDR', ihdr), morceau('IDAT', zlib.deflateSync(brut)), morceau('IEND', Buffer.alloc(0))]);
}

// Une connexion par l'écran par compte et par navigateur, puis session réutilisée :
// Supabase limite le nombre de connexions par minute (réponse 429).
const sessions = {};
const refusCSP = [];
async function ouvrir(nav, compte) {
  const cle = compte && `${nav} ${compte.mail}`;
  const ctx = await navigateurs[nav].newContext(cle && sessions[cle] ? { ...MOBILE, storageState: sessions[cle] } : MOBILE);
  const page = await ctx.newPage();
  // Diagnostic : toute réponse en erreur et toute erreur de page sont journalisées.
  page.on('response', (r) => { if (r.status() >= 400) console.error(`[${nav}] ${r.status()} ${r.url().split('?')[0]}`); });
  page.on('pageerror', (x) => console.error(`[${nav}] erreur de page : ${x.message}`));
  // S-1 : tout refus de la règle CSP pendant un parcours est relevé ; le dernier test exige zéro refus.
  page.on('console', (m) => { if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) refusCSP.push(`[${nav}] ${m.text()}`); });
  await page.goto(BASE);
  if (compte) {
    if (!sessions[cle]) {
      await seConnecter(page, compte);
      await page.locator('#prenom').filter({ hasText: /\S/ }).waitFor();
      sessions[cle] = await ctx.storageState();
    }
    await page.locator('#stock-resume').waitFor(); // l'appli s'ouvre sur le stock (choix 18)
  }
  return { ctx, page };
}
// Tranche 1 : ses écrans sont sous l'onglet « Achats » (DC-37).
async function ouvrirAchats(nav, compte) {
  const o = await ouvrir(nav, compte);
  await o.page.getByRole('button', { name: 'Achats', exact: true }).click();
  await o.page.getByRole('button', { name: 'Nouvel achat' }).waitFor();
  return o;
}
async function seConnecter(page, compte) {
  await page.getByLabel('Mail').fill(compte.mail);
  await page.getByLabel('Mot de passe').fill(compte.mdp);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}
const lysCompte = () => cfg.comptes.lys;
const net = (t) => t.replace(/\s+/g, ' '); // espaces insécables des montants ramenées à des espaces
const textes = async (loc) => (await loc.allInnerTexts()).map(net);
// Session API de Lys gardée : chaque connexion compte dans la limite de Supabase (429).
let sessionApi;
const lysApi = async () => (sessionApi = sessionApi || await connecter(cfg, lysCompte()));
// Achat créé par l'API au nom de Lys (pour préparer un écran sans passer par la saisie).
async function enregistrerParApi(sur, qui) {
  const moi = qui || await lysApi();
  const p = { id: require('node:crypto').randomUUID(), date_achat: jourLocal(), paye_par: moi.id, articles: [], ...sur };
  const r = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: moi.jeton, methode: 'POST', corps: { p } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
}
// Éléments visibles trop petits : cibles de moins de 44 px, textes de moins de 16 px (EG-5, EG-6).
const mesurer = (p) => p.evaluate(() => [...document.querySelectorAll('button, input, select, textarea, .achat, .article, p, label, span')]
  .filter((e) => e.offsetParent !== null)
  .map((e) => { const r = e.getBoundingClientRect(); const cible = e.matches('button, input, select, textarea, .achat');
    return { quoi: e.outerHTML.slice(0, 60), h: r.height, w: r.width, f: parseFloat(getComputedStyle(e).fontSize), cible }; })
  .filter((m) => (m.cible && (m.h < 44 || m.w < 44)) || m.f < 16));
// Dates locales (comme la page) : AAAA-MM-JJ décalé de n jours, et JJ/MM/AAAA.
const jourLocal = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
const fr = (iso) => iso.split('-').reverse().join('/');
// Choisit dans une liste déroulante l'option dont le nom (sans « (nombre) ») est donné ; '' = toutes.
async function choisir(p, label, nom) {
  const sel = p.getByLabel(label, { exact: true });
  const valeur = nom ? await sel.evaluate((s, n) => { const o = [...s.options].find((x) => x.text.replace(/ \(\d+\)$/, '') === n); return o ? o.value : null; }, nom) : '';
  assert.notStrictEqual(valeur, null, `${label} : « ${nom} » absent de la liste`);
  await sel.selectOption(valeur);
}
const articlesDuMarqueur = async (m) =>
  (await appel(cfg, `/rest/v1/articles?select=id&detail=like.*${encodeURIComponent(m)}*`, { qui: 'secret' })).data;
async function sortiesDuMarqueur(m) {
  const ids = (await articlesDuMarqueur(m)).map((x) => x.id);
  return (await appel(cfg, `/rest/v1/sorties?select=*&article_id=in.(${ids.join(',')})`, { qui: 'secret' })).data;
}
const achatsDuLieu = async (lieu) =>
  (await appel(cfg, `/rest/v1/achats_resume?select=id,nb_articles&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' })).data;

// Tranche 3 : ouvre le détail d'un achat de la liste ; vend par l'API le premier article d'un marqueur.
async function ouvrirLot(p, lieu) {
  await p.locator('.achat', { hasText: lieu }).click();
  await p.getByRole('button', { name: 'Modifier l\'achat' }).waitFor();
}
async function vendreParApi(m, sur = {}) {
  const lys = await lysApi();
  const [art] = await articlesDuMarqueur(m);
  const r = await appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: lys.jeton, methode: 'POST', corps: { p: {
    id: require('node:crypto').randomUUID(), article_id: art.id, motif: 'vendu', date_sortie: jourLocal(0),
    prix_centimes: 1250, frais_centimes: 0, encaisse_par: lys.id, ...sur } } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
}
const dialogue = (p) => p.getByRole('alertdialog');

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-1.3 : mauvais mot de passe ou mail inconnu, un seul message`, { skip }, async () => {
    const { ctx, page } = await ouvrir(nav);
    try {
      await seConnecter(page, { mail: lysCompte().mail, mdp: 'faux-mot-de-passe' });
      await page.getByText('Mail ou mot de passe incorrect').waitFor();
      await seConnecter(page, { mail: `inconnu.${S}@example.com`, mdp: 'nimporte-quoi-123' });
      await page.getByText('Mail ou mot de passe incorrect').waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-1.3 : trop d'essais de connexion (réponse 429), message distinct`, { skip }, async () => {
    const { ctx, page } = await ouvrir(nav);
    try {
      await page.route('**/auth/v1/token**', (r) => r.fulfill({ status: 429, contentType: 'application/json',
        body: JSON.stringify({ code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' }) }));
      await seConnecter(page, lysCompte());
      await page.getByText('Trop d\'essais, attends quelques minutes').waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-6.2 : un compte sans profil voit « pas accès » et peut se déconnecter`, { skip }, async () => {
    const { ctx, page } = await ouvrir(nav);
    try {
      await seConnecter(page, cfg.comptes.intrus);
      await page.getByText('Ce compte n\'a pas accès à l\'appli').waitFor();
      assert.strictEqual(await page.getByRole('button', { name: 'Nouvel achat' }).count(), 0);
      await page.getByRole('button', { name: 'Se déconnecter' }).click();
      await page.getByRole('button', { name: 'Se connecter' }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-1.6 / US-2 : achat de 3 articles à « 12,50 », coûts dans le détail, vu par Léa après Rafraîchir`, { skip }, async () => {
    const lieu = `Vide-grenier ${nav} ${S}`;
    const lys = await ouvrirAchats(nav, lysCompte());
    const lea = await ouvrirAchats(nav, cfg.comptes.lea);
    try {
      await lys.page.locator('#prenom').getByText('Lys').waitFor();
      await lea.page.locator('#prenom').getByText('Léa').waitFor();

      await lys.page.getByRole('button', { name: 'Nouvel achat' }).click();
      const p = lys.page;
      assert.match(await p.getByLabel('Date').inputValue(), /^\d{4}-\d{2}-\d{2}$/);
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('12,50');
      assert.strictEqual(await p.getByLabel('Prix payé').getAttribute('inputmode'), 'decimal');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Puzzles');
      await p.getByLabel('Marque').fill('Djeco');
      await p.getByLabel('Quantité').fill('3');
      await p.getByRole('button', { name: 'Enregistrer' }).click();

      const ligne = p.locator('.achat', { hasText: lieu });
      await ligne.waitFor();
      assert.match(net(await ligne.innerText()), /12,50 €/);
      assert.match(await ligne.innerText(), /3 articles/);
      await ligne.click();
      await p.locator('.article .cout').first().waitFor();
      const couts = await textes(p.locator('.article .cout'));
      assert.deepStrictEqual(couts, ['4,17 €', '4,17 €', '4,16 €']);

      // Léa : rien avant Rafraîchir n'est exigé ; après Rafraîchir, l'achat est là.
      await lea.page.getByRole('button', { name: 'Rafraîchir' }).click();
      await lea.page.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
    } finally { await lys.ctx.close(); await lea.ctx.close(); }
  });

  test(`[${nav}] US-2.6 / US-2.7 : achat sans article « à trier », puis trié depuis le détail`, { skip }, async () => {
    const lieu = `Braderie ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('5');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      const ligne = p.locator('.achat', { hasText: lieu });
      await ligne.getByText('à trier').waitFor();
      await ligne.click();
      await p.getByRole('button', { name: 'Ajouter des articles' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Livres');
      await p.getByLabel('Quantité').fill('2');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.article .cout').first().waitFor();
      assert.deepStrictEqual(await textes(p.locator('.article .cout')), ['2,50 €', '2,50 €']);
      await p.getByRole('button', { name: 'Retour' }).click();
      await p.locator('.achat', { hasText: lieu }).getByText('2 articles').waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-3 / DC-23 : réseau coupé à l'envoi, saisie gardée, renvoi sans doublon`, { skip }, async () => {
    const lieu = `Hors réseau ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('7');
      await ctx.setOffline(true);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Pas de réseau, réessaie').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      await ctx.setOffline(false);
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
    } finally { await ctx.close(); }
  });

  // Bug trouvé à la tranche 7 : deux rechargements croisés ; l'ancien finit d'abord, le récent était jeté (liste périmée).
  test(`[${nav}] DC-19 : un rechargement plus ancien qui finit d'abord n'efface pas le plus récent`, { skip }, async () => {
    const lieu = `Croisé ${nav} ${S}`;
    const { ctx, page: p } = await ouvrir(nav, cfg.comptes.lea);
    try {
      await p.locator('#onglets').waitFor();
      let n = 0, premierLu;
      const lu = new Promise((r) => { premierLu = r; });
      // La réponse est lue tout de suite au serveur, puis rendue en retard : 1re après 800 ms, 2e après 1 600 ms.
      await p.route('**/rest/v1/achats_resume*', async (route) => {
        const k = ++n;
        const rep = await route.fetch();
        if (k === 1) premierLu();
        await new Promise((r) => setTimeout(r, k === 1 ? 800 : k === 2 ? 1600 : 0));
        await route.fulfill({ response: rep });
      });
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await lu; // la 1re lecture est faite au serveur, sans le nouvel achat
      await enregistrerParApi({ lieu, prix_centimes: 300 });
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await p.locator('.achat', { hasText: lieu }).waitFor({ timeout: 8000 });
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : retour dans l'appli recharge la liste ; texte piégé affiché tel quel`, { skip }, async () => {
    const lieu = `<b>piège</b> "${nav}" ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, cfg.comptes.lea);
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      const lys = await lysApi();
      const r = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: lys.jeton, methode: 'POST',
        corps: { p: { id: require('node:crypto').randomUUID(), date_achat: jourLocal(), lieu, prix_centimes: 300, paye_par: lys.id, articles: [] } } });
      assert.strictEqual(r.status, 200);
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      const ligne = p.locator('.achat', { hasText: lieu });
      await ligne.waitFor();
      assert.strictEqual(await ligne.locator('b').count(), 0, 'balise interprétée au lieu d\'être affichée');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-5 / EG-6 : cibles d'au moins 44 px, textes d'au moins 16 px, sur chaque écran`, { skip }, async () => {
    const lieu = `Mesures ${nav} ${S}`;
    await enregistrerParApi({ lieu, prix_centimes: 900, articles: [{ categorie: 'Puzzles', quantite: 2 }] });
    const anonyme = await ouvrir(nav);
    try { assert.deepStrictEqual(await mesurer(anonyme.page), [], 'écran de connexion'); } finally { await anonyme.ctx.close(); }
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.deepStrictEqual(await mesurer(p), [], 'liste des achats');
      await p.locator('.achat', { hasText: lieu }).click();
      await p.locator('.article').first().waitFor();
      assert.deepStrictEqual(await mesurer(p), [], 'détail');
      await p.getByRole('button', { name: 'Retour' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'écran de saisie');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-2 : le détail de l'achat est gardé même avec des lignes d'articles`, { skip }, async () => {
    const lieu = `Avec détail ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('4');
      await p.getByLabel('Détail', { exact: true }).fill('lot de 30 livres, carton abîmé');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Livres');
      await p.getByLabel('Détail de l\'article').fill('tome 1');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      const r = await appel(cfg, `/rest/v1/achats?select=detail&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' });
      assert.deepStrictEqual(r.data, [{ detail: 'lot de 30 livres, carton abîmé' }]);
      // SPEC choix 17 : le détail s'affiche dans l'écran de l'achat.
      await p.locator('.achat', { hasText: lieu }).click();
      await p.getByText('lot de 30 livres, carton abîmé').waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : un rechargement lent n'efface pas une saisie commencée`, { skip }, async () => {
    const lieu = `Saisie lente ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.route('**/rest/v1/achats_resume**', async (r) => { await new Promise((ok) => setTimeout(ok, 2000)); await r.continue(); });
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.waitForTimeout(3000);
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : session perdue pendant la saisie, « Reconnecte-toi » et saisie gardée`, { skip }, async () => {
    const lieu = `Session perdue ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.route('**/rest/v1/rpc/enregistrer_achat', (r) => r.fulfill({ status: 401, contentType: 'application/json',
        body: JSON.stringify({ code: '42501', message: 'permission denied for function enregistrer_achat' }) }));
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('3');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Reconnecte-toi').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-2 : Entrée dans un champ n'envoie pas l'achat`, { skip }, async () => {
    const lieu = `Touche Entrée ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('2');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Puzzles');
      await p.getByLabel('Catégorie', { exact: true }).press('Enter');
      await p.waitForTimeout(1500);
      assert.strictEqual((await achatsDuLieu(lieu)).length, 0, 'achat envoyé par la touche Entrée');
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] ANO-2 / choix 13 : texte trop long refusé avec un message, jamais coupé ; 200 caractères acceptés`, { skip }, async () => {
    const debut = `Trop long ${nav} ${S} `;
    const lieu = debut + 'x'.repeat(201 - debut.length);
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('2');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Puzzles');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('#msg', { hasText: 'Le lieu ne peut pas dépasser 200 caractères (il en a 201)' }).waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu, 'lieu coupé en silence');
      await p.getByLabel('Lieu').fill(lieu.slice(0, 200));
      await p.getByLabel('Détail de l\'article').fill('d'.repeat(201));
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('#msg', { hasText: 'Le détail de l\'article ne peut pas dépasser 200 caractères (il en a 201)' }).waitFor();
      await p.waitForTimeout(1000);
      assert.strictEqual((await achatsDuLieu(lieu.slice(0, 200))).length, 0, 'achat envoyé malgré le refus');
      await p.getByLabel('Détail de l\'article').fill('d'.repeat(200));
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu.slice(0, 200))).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : « Voir plus » affiche les 50 achats suivants`, { skip }, async () => {
    const lys = await lysApi();
    const marque = `Pagination ${nav} ${S}`;
    await Promise.all(Array.from({ length: 51 }, (_, k) => enregistrerParApi({ lieu: `${marque} n${k}`, prix_centimes: 100, date_achat: '2000-01-01' }, lys)));
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.locator('.achat').first().waitFor();
      assert.strictEqual(await p.locator('.achat').count(), 50);
      await p.getByRole('button', { name: 'Voir plus' }).click();
      await p.locator('.achat').nth(50).waitFor();
      assert.ok(await p.locator('.achat').count() >= 51);
    } finally { await ctx.close(); }
  });
  // ---------- Tranche 2 : stock et vente (DC-33, DC-34, DC-36, preuves DC-38) ----------
  test(`[${nav}] US-4.1 / US-4.3 : l'appli s'ouvre sur le stock avec nombre, valeur, coût et jours`, { skip }, async () => {
    const m = `ouverture${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-12), prix_centimes: 1000,
      articles: [{ categorie: 'Puzzles', sous_categorie: 'Cadre', marque: 'Djeco', detail: `Puzzle ${m}`, quantite: 2 }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      assert.strictEqual(await p.getByRole('button', { name: 'Stock', exact: true }).getAttribute('aria-current'), 'page');
      assert.match(net(await p.locator('#stock-resume').innerText()), /^\d+ articles? en stock, valeur [\d ]+,\d\d €$/);
      await p.getByLabel('Rechercher').fill(m);
      assert.strictEqual(net(await p.locator('#stock-filtre').innerText()), '2 affichés, valeur 10,00 €');
      const lignes = await textes(p.locator('.stock-article'));
      assert.strictEqual(lignes.length, 2);
      for (const l of lignes) {
        assert.match(l, /Puzzles › Cadre · Djeco/);
        assert.ok(l.includes(`Acheté le ${fr(jourLocal(-12))} · 12 jours · coût 5,00 €`), l);
      }
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-4.2 / US-3.1 : filtres par catégorie, sous-catégorie et mots, tri par catégorie, effacer`, { skip }, async () => {
    const m = `filtre${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 900, articles: [
      { categorie: 'Puzzles', sous_categorie: 'Cadre', marque: 'Djeco', detail: `alpha ${m}` },
      { categorie: 'Livres', detail: `beta ${m}` },
      { categorie: 'Puzzles', detail: `gamma ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    const details = async () => (await textes(p.locator('.stock-article .detail'))).map((t) => t.split(' ')[0]);
    try {
      await p.getByLabel('Rechercher').fill(m);
      assert.deepStrictEqual((await details()).sort(), ['alpha', 'beta', 'gamma']);
      assert.ok(await p.getByLabel('Sous-catégorie', { exact: true }).isDisabled(), 'sous-catégorie active sans catégorie');
      await choisir(p, 'Catégorie', 'Puzzles');
      assert.deepStrictEqual((await details()).sort(), ['alpha', 'gamma']);
      await choisir(p, 'Sous-catégorie', 'Cadre');
      assert.deepStrictEqual(await details(), ['alpha']);
      await choisir(p, 'Catégorie', 'Livres');
      assert.strictEqual(await p.getByLabel('Sous-catégorie', { exact: true }).inputValue(), '', 'changer de catégorie remet « toutes »');
      assert.deepStrictEqual(await details(), ['beta']);
      await choisir(p, 'Catégorie', '');
      await p.getByLabel('Rechercher').fill(`${m.toUpperCase()}  ÂLPHA`);
      assert.deepStrictEqual(await details(), ['alpha']);
      await p.getByLabel('Rechercher').fill(`(${m}*`);
      assert.strictEqual(await p.locator('.stock-article').count(), 0);
      await p.getByText('Aucun article ne correspond').waitFor();
      await p.getByLabel('Rechercher').fill(m);
      await p.getByLabel('Trier').selectOption('categorie');
      assert.deepStrictEqual(await details(), ['beta', 'alpha', 'gamma']);
      await p.getByRole('button', { name: 'Effacer les filtres' }).click();
      assert.strictEqual(await p.getByLabel('Rechercher').inputValue(), '');
      assert.strictEqual(await p.locator('#stock-filtre').count(), 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-3.2 / US-3.3 / EG-5 / choix 21 : vente, bandeau du bénéfice, article sorti, filtre gardé, bandeau gardé après Rafraîchir`, { skip }, async () => {
    const m = `vente${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 1000, articles: [{ categorie: 'Livres', detail: `Livre ${m}`, quantite: 2 }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      assert.strictEqual(await p.getByRole('button', { name: 'Vendu', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.strictEqual(await p.getByLabel('Date').inputValue(), jourLocal(0));
      assert.strictEqual(await p.getByLabel('Encaissé par').evaluate((s) => s.options[s.selectedIndex].text), 'Lys');
      assert.strictEqual(await p.getByLabel('Prix de vente').getAttribute('inputmode'), 'decimal');
      assert.strictEqual(await p.getByLabel('Frais').getAttribute('inputmode'), 'decimal');
      // 3 touchers : prix, frais, enregistrer.
      await p.getByLabel('Prix de vente').fill('12,50');
      await p.getByLabel('Frais').fill('2');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      const bandeau = p.getByRole('status');
      await bandeau.filter({ hasText: 'Vendu' }).waitFor();
      assert.strictEqual(net(await bandeau.innerText()), 'Vendu 12,50 € − 2,00 € de frais − 5,00 € de coût = 5,50 € de bénéfice');
      assert.strictEqual(await p.getByLabel('Rechercher').inputValue(), m, 'le filtre reste après la vente');
      assert.strictEqual(await p.locator('.stock-article').count(), 1);
      assert.strictEqual(net(await p.locator('#stock-filtre').innerText()), '1 affiché, valeur 5,00 €');
      const s = await sortiesDuMarqueur(m);
      assert.strictEqual(s.length, 1);
      const lys = await lysApi();
      assert.deepStrictEqual([s[0].motif, s[0].prix_centimes, s[0].frais_centimes, s[0].encaisse_par, s[0].cree_par], ['vendu', 1250, 200, lys.id, lys.id]);
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.waitForTimeout(1500);
      assert.match(net(await bandeau.innerText()), /5,50 € de bénéfice/, 'bandeau gardé après Rafraîchir');
      assert.strictEqual(await p.getByLabel('Rechercher').inputValue(), m);
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByRole('status').filter({ hasText: /\S/ }).count(), 0, 'bandeau vidé au changement d\'onglet');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-4.4 : sortie « Donné » sans prix`, { skip }, async () => {
    const m = `donne${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByRole('button', { name: 'Donné', exact: true }).click();
      assert.strictEqual(await p.getByLabel('Prix de vente').isVisible(), false);
      await p.getByRole('button', { name: 'Sortir du stock' }).click();
      await p.getByRole('status').filter({ hasText: 'Sorti' }).waitFor();
      assert.strictEqual(net(await p.getByRole('status').innerText()), 'Sorti du stock (donné), coût 5,00 €');
      const s = await sortiesDuMarqueur(m);
      assert.deepStrictEqual(s.map((x) => [x.motif, x.prix_centimes]), [['donne', null]]);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-3.4 / US-6.1 : vente sur un stock périmé refusée avec le bon message, puis l'article disparaît`, { skip }, async () => {
    const m = `perime${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, cfg.comptes.lea);
    try {
      await p.getByLabel('Rechercher').fill(m);
      assert.strictEqual(await p.locator('.stock-article').count(), 1);
      const lys = await lysApi();
      const [art] = await articlesDuMarqueur(m);
      const r = await appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: lys.jeton, methode: 'POST',
        corps: { p: { id: require('node:crypto').randomUUID(), article_id: art.id, motif: 'garde', date_sortie: jourLocal(-1) } } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('3');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByText('Cet article n\'est plus en stock : il a été vendu ou sorti sur l\'autre téléphone').waitFor();
      await p.getByRole('button', { name: 'Retour au stock' }).click();
      await p.getByText('Aucun article ne correspond').waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-34 : Rafraîchir pendant une vente garde la saisie ; Annuler revient au stock`, { skip }, async () => {
    const m = `rafraichir${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('4');
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.getByText('Enregistre ou annule d\'abord, puis rafraîchis').waitFor();
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await p.waitForTimeout(1500);
      assert.strictEqual(await p.getByLabel('Prix de vente').inputValue(), '4');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner' }).click(); // saisie tapée : « Abandonner la saisie ? » (US-16.2)
      await p.locator('.stock-article', { hasText: m }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] Relecture : envoi lent, Annuler inactif ; rechargement lent, Annuler quitte la vente tout de suite`, { skip }, async () => {
    const m = `lent${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }, { categorie: 'Livres', detail: `Autre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      // Envoi lent : Annuler est inactif tant que la réponse n'est pas revenue.
      await p.route('**/rest/v1/rpc/enregistrer_sortie', async (r) => { await new Promise((ok) => setTimeout(ok, 2000)); await r.continue(); });
      await p.locator('.stock-article', { hasText: `Livre ${m}` }).click();
      await p.getByLabel('Prix de vente').fill('3');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      assert.ok(await p.getByRole('button', { name: 'Annuler' }).isDisabled(), 'Annuler actif pendant l\'envoi');
      await p.getByRole('status').filter({ hasText: 'Vendu' }).waitFor();
      // Rechargement lent : Annuler revient au stock sans attendre la réponse.
      await p.route('**/rest/v1/articles_etat**', async (r) => { await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
      await p.locator('.stock-article', { hasText: `Autre ${m}` }).click();
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.locator('#stock-resume').waitFor({ timeout: 1000 });
      assert.strictEqual(await p.getByLabel('Prix de vente').count(), 0, 'formulaire de vente encore affiché');
      // Rechargement lent après une vente : le stock et le bandeau s'affichent tout de suite, sans l'article vendu (ANO-1 du re-test).
      await p.unroute('**/rest/v1/rpc/enregistrer_sortie');
      await p.locator('.stock-article', { hasText: `Autre ${m}` }).click();
      await p.getByLabel('Prix de vente').fill('4');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByRole('status').filter({ hasText: 'Vendu 4,00 €' }).waitFor({ timeout: 2500 }); // bien avant la fin du rechargement ralenti (2 pages de 3 s)
      assert.strictEqual(await p.getByLabel('Prix de vente').count(), 0, 'écran de vente encore affiché après la vente');
      assert.strictEqual(await p.locator('.stock-article', { hasText: `Autre ${m}` }).count(), 0, 'article vendu encore dans le stock');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-3 : réponse perdue à la vente, nouvel envoi, une seule vente`, { skip }, async () => {
    const m = `perdue${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      let couper = true;
      await p.route('**/rest/v1/rpc/enregistrer_sortie', async (r) => {
        if (!couper) return r.continue();
        couper = false;
        await r.fetch(); // la requête passe, la réponse est perdue
        return r.abort('failed');
      });
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('6');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByText('Pas de réseau, réessaie').waitFor();
      assert.strictEqual(await p.getByLabel('Prix de vente').inputValue(), '6');
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1, 'la première requête est bien passée');
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.getByRole('status').filter({ hasText: 'Vendu' }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-36 : détail piégé affiché tel quel dans le stock et la vente`, { skip }, async () => {
    const m = `piege${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `<b>gras</b> "${m}"` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      const ligne = p.locator('.stock-article').first();
      assert.match(await ligne.innerText(), /<b>gras<\/b>/);
      assert.strictEqual(await p.locator('#ecran b').count(), 0);
      await ligne.click();
      await p.getByText('<b>gras</b>', { exact: false }).waitFor();
      assert.strictEqual(await p.locator('#ecran b').count(), 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-5 / EG-6 : cibles d'au moins 44 px et textes d'au moins 16 px sur le stock et la vente`, { skip }, async () => {
    const m = `mesure${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 500, articles: [{ categorie: 'Puzzles', sous_categorie: 'Cadre', marque: 'Djeco', detail: `Puzzle ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await choisir(p, 'Catégorie', 'Puzzles');
      assert.deepStrictEqual(await mesurer(p), [], 'stock');
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').waitFor();
      assert.deepStrictEqual(await mesurer(p), [], 'vente');
    } finally { await ctx.close(); }
  });
  // ---------- Tranche 3a : corriger, supprimer (US-5, US-2.6) ----------
  test(`[${nav}] US-5.1 / US-5.5 / US-2.6 : Léa corrige le prix d'un achat de Lys ; coûts recalculés, « modifié par Léa »`, { skip }, async () => {
    const lieu = `Corrige ${nav} ${S}`;
    const d = fr(jourLocal(0));
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 1000, articles: [{ categorie: 'Livres', quantite: 2 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, cfg.comptes.lea);
    try {
      await ouvrirLot(p, lieu);
      assert.match(net(await p.locator('#qui').innerText()), new RegExp(`^Saisi par Lys le ${d} à \\d{1,2} h \\d{2}$`));
      await p.getByRole('button', { name: 'Modifier l\'achat' }).click();
      assert.strictEqual(await p.getByLabel('Prix payé').inputValue(), '10,00');
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      assert.strictEqual(await p.getByLabel('Payé par').evaluate((x) => x.options[x.selectedIndex].text), 'Lys');
      await p.getByLabel('Prix payé').fill('9');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('#qui', { hasText: 'modifié par Léa' }).waitFor();
      assert.match(net(await p.locator('#qui').innerText()), new RegExp(`^Saisi par Lys le ${d} à \\d{1,2} h \\d{2} · modifié par Léa le ${d} à \\d{1,2} h \\d{2}$`));
      assert.deepStrictEqual(await textes(p.locator('.article .cout')), ['4,50 €', '4,50 €']);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-5.1 / US-5.4 : fiche d'un article vendu ; modifier la vente, l'article, puis annuler la vente ; texte piégé tel quel`, { skip }, async () => {
    const m = `fiche${nav}${S}`;
    const d = fr(jourLocal(0));
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(0), prix_centimes: 1000, articles: [{ categorie: 'Livres', detail: `<b>x</b> ${m}` }] });
    await vendreParApi(m, { frais_centimes: 200 });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, `Lot ${m}`);
      await p.locator('.article button', { hasText: m }).click();
      const etatArt = p.locator('#etat-article');
      await etatArt.waitFor();
      assert.strictEqual(net(await etatArt.innerText()), `Vendu le ${d} : 12,50 € − 2,00 € de frais, encaissé par Lys · bénéfice 0,50 €`); // ANO-4
      assert.match(await p.locator('#ecran').innerText(), /<b>x<\/b>/);
      assert.strictEqual(await p.locator('#ecran b').count(), 0, 'balise interprétée');
      // Modifier la vente : formulaire prérempli.
      await p.getByRole('button', { name: 'Modifier la vente' }).click();
      assert.strictEqual(await p.getByLabel('Prix de vente').inputValue(), '12,50');
      assert.strictEqual(await p.getByLabel('Frais').inputValue(), '2,00');
      await p.getByLabel('Prix de vente').fill('15');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await etatArt.filter({ hasText: '15,00 €' }).waitFor();
      assert.match(net(await p.locator('#qui-sortie').innerText()), /^Vente : saisi par Lys le .* · modifié par Lys le /);
      // Modifier l'article.
      await p.getByRole('button', { name: 'Modifier l\'article' }).click();
      assert.strictEqual(await p.getByLabel('Catégorie', { exact: true }).inputValue(), 'Livres');
      await p.getByLabel('Détail de l\'article').fill(`Nouveau ${m}`);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText(`Nouveau ${m}`).waitFor();
      // Annuler la vente : confirmation, puis l'article est en stock.
      await p.getByRole('button', { name: 'Annuler la vente' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Annuler la vente de cet article ? Il revient en stock.');
      await dialogue(p).getByRole('button', { name: 'Oui, remettre en stock' }).click();
      await etatArt.filter({ hasText: 'En stock' }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-2.6 / US-5.2 : supprimer un article après confirmation ; coûts du lot recalculés`, { skip }, async () => {
    const m = `retire${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(0), prix_centimes: 900, articles: [{ categorie: 'Livres', detail: `Livre ${m}`, quantite: 3 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, `Lot ${m}`);
      assert.deepStrictEqual(await textes(p.locator('.article .cout')), ['3,00 €', '3,00 €', '3,00 €']);
      await p.locator('.article button').first().click();
      await p.getByRole('button', { name: 'Supprimer l\'article' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Supprimer cet article ? C\'est définitif.');
      await dialogue(p).getByRole('button', { name: 'Oui, supprimer' }).click();
      await p.getByRole('heading', { name: '2 articles' }).waitFor();
      assert.deepStrictEqual(await textes(p.locator('.article .cout')), ['4,50 €', '4,50 €']);
      assert.strictEqual((await articlesDuMarqueur(m)).length, 2);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-5.4 : « Annuler cette vente » depuis le bandeau remet l'article en stock`, { skip }, async () => {
    const m = `oups${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-1), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('8');
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByRole('status').filter({ hasText: 'Vendu' }).waitFor();
      await p.getByRole('button', { name: 'Annuler cette vente' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Annuler la vente de cet article ? Il revient en stock.');
      await dialogue(p).getByRole('button', { name: 'Oui, remettre en stock' }).click();
      await p.locator('.stock-article', { hasText: m }).waitFor();
      assert.strictEqual(await p.getByRole('button', { name: 'Annuler cette vente' }).count(), 0);
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-5.3 : supprimer un achat, texte exact de la confirmation ; « Non » ne supprime rien`, { skip }, async () => {
    const m = `suppr${nav}${S}`;
    const lieu = `Lot ${m}`;
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 800, articles: [{ categorie: 'Livres', detail: `Livre ${m}`, quantite: 2 }] });
    await vendreParApi(m);
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(),
        `Supprimer cet achat du ${fr(jourLocal(0))}, ses 2 articles et 1 vente ou sortie ? C'est définitif.`);
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      assert.strictEqual(await dialogue(p).count(), 0);
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      await dialogue(p).getByRole('button', { name: 'Oui, supprimer' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      assert.strictEqual(await p.locator('.achat', { hasText: lieu }).count(), 0);
      assert.strictEqual((await achatsDuLieu(lieu)).length, 0);
      assert.strictEqual((await articlesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-47 : vente sur l'autre téléphone pendant la confirmation ; rien supprimé, message, détail relu`, { skip }, async () => {
    const m = `course${nav}${S}`;
    const lieu = `Lot ${m}`;
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 800, articles: [{ categorie: 'Livres', detail: `Livre ${m}`, quantite: 2 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      await dialogue(p).waitFor();
      await vendreParApi(m);
      await dialogue(p).getByRole('button', { name: 'Oui, supprimer' }).click();
      await p.getByText('Ce lot a changé sur l\'autre téléphone : relis avant de supprimer').waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      assert.match(await dialogue(p).locator('p').innerText(), /ses 2 articles et 1 vente ou sortie/);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-42 : correction d'une saisie supprimée sur l'autre téléphone, message et retour à la liste`, { skip }, async () => {
    const m = `disparu${nav}${S}`;
    const lieu = `Lot ${m}`;
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 800, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.locator('.article button').first().click();
      await p.getByRole('button', { name: 'Modifier l\'article' }).click();
      const [a] = await achatsDuLieu(lieu);
      const lys = await lysApi();
      const r = await appel(cfg, '/rest/v1/rpc/supprimer_achat', { qui: lys.jeton, methode: 'POST', corps: { p_id: a.id, p_articles: 1, p_sorties: 0 } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      await p.getByLabel('Détail de l\'article').fill('trop tard');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Cette saisie a été supprimée sur l\'autre téléphone').waitFor();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-5 / EG-6 : cibles d'au moins 44 px et textes d'au moins 16 px sur le détail, la fiche, la confirmation et les corrections`, { skip }, async () => {
    const m = `mesure3${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(0), prix_centimes: 800, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    await vendreParApi(m);
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, `Lot ${m}`);
      assert.deepStrictEqual(await mesurer(p), [], 'détail');
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'confirmation');
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      await p.getByRole('button', { name: 'Modifier l\'achat' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'modifier l\'achat');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.locator('.article button').first().click();
      await p.locator('#etat-article').waitFor();
      assert.deepStrictEqual(await mesurer(p), [], 'fiche');
      await p.getByRole('button', { name: 'Modifier l\'article' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'modifier l\'article');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Modifier la vente' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'modifier la vente');
    } finally { await ctx.close(); }
  });
  // ---------- Tranche 3b : ne jamais perdre une saisie (US-9) ----------
  test(`[${nav}] US-9.2 / US-9.3 : achat commencé, réponse perdue, appli rechargée ; brouillon retrouvé, enregistré une seule fois`, { skip }, async () => {
    const lieu = `Brouillon ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('6,40');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Livres');
      await p.getByLabel('Quantité').fill('2');
      await p.route('**/rest/v1/rpc/enregistrer_achat', async (r) => { await r.fetch(); return r.abort('failed'); });
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByRole('button', { name: 'Réessayer' }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1, 'la première requête est bien passée');
      await p.unroute('**/rest/v1/rpc/enregistrer_achat');
      await p.reload();
      await p.getByText('Brouillon retrouvé : vérifie puis enregistre').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      assert.strictEqual(await p.getByLabel('Prix payé').inputValue(), '6,40');
      assert.strictEqual(await p.getByLabel('Catégorie', { exact: true }).inputValue(), 'Livres');
      assert.strictEqual(await p.getByLabel('Quantité').inputValue(), '2');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      const a = await achatsDuLieu(lieu);
      assert.deepStrictEqual(a.map((x) => x.nb_articles), [2], 'un seul achat, sans articles en double');
      await p.reload();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByText('Brouillon retrouvé').count(), 0, 'brouillon effacé au succès');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] RD-1 : réponse perdue, achat supprimé sur l'autre téléphone, puis « Réessayer » : rien recréé, brouillon oublié`, { skip }, async () => {
    const lieu = `Supprimé ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('3');
      await p.route('**/rest/v1/rpc/enregistrer_achat', async (r) => { await r.fetch(); return r.abort('failed'); });
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByRole('button', { name: 'Réessayer' }).waitFor();
      await p.unroute('**/rest/v1/rpc/enregistrer_achat');
      const [a] = await achatsDuLieu(lieu);
      const lys = await lysApi();
      const r = await appel(cfg, '/rest/v1/rpc/supprimer_achat', { qui: lys.jeton, methode: 'POST', corps: { p_id: a.id, p_articles: 0, p_sorties: 0 } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.getByText('Cette saisie a été supprimée sur l\'autre téléphone').waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 0, 'achat non recréé');
      await p.reload();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByText('Brouillon retrouvé').count(), 0, 'brouillon oublié');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] Relecture R-2 : ajouter des articles à un achat supprimé sur l'autre téléphone, message et retour à la liste`, { skip }, async () => {
    const lieu = `Lot R2 ${nav} ${S}`;
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 500, articles: [] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Ajouter des articles' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Livres');
      const [a] = await achatsDuLieu(lieu);
      const lys = await lysApi();
      const r = await appel(cfg, '/rest/v1/rpc/supprimer_achat', { qui: lys.jeton, methode: 'POST', corps: { p_id: a.id, p_articles: 0, p_sorties: 0 } });
      assert.strictEqual(r.status, 200, JSON.stringify(r.data));
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Cette saisie a été supprimée sur l\'autre téléphone').waitFor();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] Relecture R-1 : vente enregistrée mais stock pas relu, le message le dit`, { skip }, async () => {
    const m = `r1${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-3), prix_centimes: 1000, articles: [{ categorie: 'Livres', detail: `Livre ${m}`, quantite: 2 }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('6');
      await p.route('**/rest/v1/articles_etat**', (r) => r.abort('failed'));
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByText('Enregistré, mais le stock n\'a pas pu être rechargé : touche Rafraîchir').waitFor();
      await p.unroute('**/rest/v1/articles_etat**');
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] Relecture R-1 : le stock relu après une vente ne ferme pas la confirmation « Annuler cette vente » déjà ouverte`, { skip }, async () => {
    const m = `r1b${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-1), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('8');
      await p.route('**/rest/v1/articles_etat**', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByRole('button', { name: 'Annuler cette vente' }).click();
      await dialogue(p).waitFor();
      await p.waitForLoadState('networkidle'); // le stock se relit par pages : attendre la dernière
      await p.unroute('**/rest/v1/articles_etat**');
      assert.strictEqual(await dialogue(p).count(), 1, 'la confirmation doit rester ouverte');
      await dialogue(p).getByRole('button', { name: 'Oui, remettre en stock' }).click();
      await p.locator('.stock-article', { hasText: m }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-9.2 : pendant l'envoi d'un achat, Annuler est bloqué (sinon la réponse effacerait une nouvelle saisie)`, { skip }, async () => {
    const lieu = `Envoi lent ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('1');
      let lacher;
      const retenue = new Promise((r) => { lacher = r; });
      await p.route('**/rest/v1/rpc/enregistrer_achat', async (r) => { await retenue; await r.continue(); });
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      assert.strictEqual(await p.getByRole('button', { name: 'Annuler' }).isDisabled(), true);
      lacher();
      await p.locator('.achat', { hasText: lieu }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-9.2 : vente commencée, appli rechargée ; brouillon retrouvé ; Annuler l'efface`, { skip }, async () => {
    const m = `brvente${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-2), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('7,30');
      await p.getByLabel('Frais').fill('1');
      await p.reload();
      await p.getByText('Brouillon retrouvé : vérifie puis enregistre').waitFor();
      assert.strictEqual(await p.getByLabel('Prix de vente').inputValue(), '7,30');
      assert.strictEqual(await p.getByLabel('Frais').inputValue(), '1');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner' }).click(); // saisie tapée : « Abandonner la saisie ? » (US-16.2)
      await p.locator('#stock-resume').waitFor();
      await p.reload();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByText('Brouillon retrouvé').count(), 0, 'brouillon effacé par Annuler');
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] CD-65 / S-3 : « Se déconnecter » garde le brouillon ; il revient à Lys, jamais à Léa`, { skip }, async () => {
    const m = `brsortie${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-2), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('6,40');
      await p.locator('#btn-deconnexion').click();
      await p.getByRole('button', { name: 'Se connecter' }).waitFor();
      await seConnecter(p, cfg.comptes.lea);
      await p.locator('#prenom').getByText('Léa').waitFor();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByText('Brouillon retrouvé').count(), 0, 'le brouillon de Lys ne va jamais à Léa');
      await p.locator('#btn-deconnexion').click();
      await p.getByRole('button', { name: 'Se connecter' }).waitFor();
      await seConnecter(p, lysCompte());
      await p.getByText('Brouillon retrouvé : vérifie puis enregistre').waitFor();
      assert.strictEqual(await p.getByLabel('Prix de vente').inputValue(), '6,40');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner' }).click(); // saisie tapée : « Abandonner la saisie ? » (US-16.2)
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-9.3 (M26) : vente envoyée, réponse perdue, appli rechargée ; brouillon repris, vente enregistrée une seule fois`, { skip }, async () => {
    const m = `brv2${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-2), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('9');
      await p.route('**/rest/v1/rpc/enregistrer_sortie', async (r) => { await r.fetch(); return r.abort('failed'); });
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
      await p.getByRole('button', { name: /Réessayer/ }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1, 'la première requête est bien passée');
      await p.unroute('**/rest/v1/rpc/enregistrer_sortie');
      await p.reload();
      await p.getByText('Brouillon retrouvé : vérifie puis enregistre').waitFor();
      await p.getByRole('button', { name: /Enregistrer la vente|Réessayer/ }).click();
      await p.getByRole('status').filter({ hasText: 'Vendu' }).waitFor();
      assert.strictEqual((await sortiesDuMarqueur(m)).length, 1, 'une seule vente');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] RD-3 : brouillon de vente d'un article vendu entre-temps sur l'autre téléphone ; abandon proposé`, { skip }, async () => {
    const m = `brvendu${nav}${S}`;
    await enregistrerParApi({ lieu: `Lot ${m}`, date_achat: jourLocal(-2), prix_centimes: 500, articles: [{ categorie: 'Livres', detail: `Livre ${m}` }] });
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByLabel('Rechercher').fill(m);
      await p.locator('.stock-article').first().click();
      await p.getByLabel('Prix de vente').fill('4');
      await vendreParApi(m);
      await p.reload();
      await p.getByText('Ce brouillon visait une saisie supprimée ou déjà vendue').waitFor();
      await p.getByRole('button', { name: 'Abandonner le brouillon' }).click();
      await p.locator('#stock-resume').waitFor();
      await p.reload();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.getByText('Ce brouillon visait').count(), 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] RD-9 : brouillon piégé ou abîmé ; textes remis tels quels, forme fausse ignorée`, { skip }, async () => {
    const lys = await lysApi();
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      const cle = `rr-brouillon-${lys.id}`;
      await p.evaluate(([k]) => localStorage.setItem(k, JSON.stringify({ type: 'achat', id: 'pas-un-uuid', champs: { lieu: 12 } })), [cle]);
      await p.reload();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await p.evaluate(([k]) => localStorage.getItem(k), [cle]), null, 'brouillon abîmé effacé');
      const piege = `<img src=x onerror="document.title='pirate'"><b>gras</b>`;
      await p.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify({ type: 'achat', id: crypto.randomUUID(),
        champs: { lieu: l, prix: '1', lignes: [{ categorie: l, quantite: '1' }] } })), [cle, piege]);
      await p.reload();
      await p.getByText('Brouillon retrouvé').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), piege);
      assert.strictEqual(await p.getByLabel('Catégorie', { exact: true }).inputValue(), piege);
      assert.strictEqual(await p.locator('#ecran b, #ecran img[src=x]').count(), 0);
      assert.notStrictEqual(await p.title(), 'pirate');
      await p.getByRole('button', { name: 'Annuler' }).click();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-9.4 : base en pause (réponse 540) au chargement puis à l'envoi ; message de sommeil, saisie gardée`, { skip }, async () => {
    const lieu = `Sommeil ${nav} ${S}`;
    const sommeil = (r) => r.fulfill({ status: 540, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: 'Project paused' });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.route('**/rest/v1/**', sommeil);
      await p.reload();
      await p.getByText('La base est en sommeil : demande à l\'administratrice de la réveiller').waitFor();
      await p.unroute('**/rest/v1/**');
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.locator('#stock-resume').waitFor();
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('2');
      await p.route('**/rest/v1/rpc/enregistrer_achat', sommeil);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('La base est en sommeil : demande à l\'administratrice de la réveiller').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      await p.unroute('**/rest/v1/rpc/enregistrer_achat');
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-9.1 / US-9.3 : réseau coupé pendant une correction ; « Réessayer », corrigé une fois`, { skip }, async () => {
    const lieu = `Corrige hors réseau ${nav} ${S}`;
    await enregistrerParApi({ lieu, date_achat: jourLocal(0), prix_centimes: 1000, articles: [] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Modifier l\'achat' }).click();
      await p.getByLabel('Prix payé').fill('11');
      await ctx.setOffline(true);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Pas de réseau, réessaie').waitFor();
      await ctx.setOffline(false);
      await p.getByRole('button', { name: 'Réessayer' }).click();
      await p.getByRole('heading', { name: /Achat du/ }).waitFor();
      assert.match(net(await p.locator('#ecran').innerText()), /11,00 €/);
    } finally { await ctx.close(); }
  });
}

// ---------- Tranche 4 : écran « Listes » (DC-55, DC-56, choix 33 à 39) ----------
// Noms créés par ces tests : tous suffixés de S, supprimés à la fin (jamais ceux de l'annexe A, RD-5).
test.after(async () => {
  if (skip) return;
  const marques = ((await appel(cfg, `/rest/v1/marques?select=id&nom=like.*${S}*`, { qui: 'secret' })).data || []).map((x) => x.id);
  const cats = ((await appel(cfg, `/rest/v1/categories?select=id&nom=like.*${S}*`, { qui: 'secret' })).data || []).map((x) => x.id);
  for (const m of marques) await appel(cfg, `/rest/v1/marques_categories?marque_id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
  for (const c of cats) {
    for (const t of ['marques_categories', 'sous_categories']) await appel(cfg, `/rest/v1/${t}?categorie_id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  }
  await appel(cfg, `/rest/v1/sous_categories?nom=like.*${S}*`, { qui: 'secret', methode: 'DELETE' }); // dans une catégorie de départ
  for (const c of cats) await appel(cfg, `/rest/v1/categories?id=eq.${c}`, { qui: 'secret', methode: 'DELETE' });
  for (const m of marques) await appel(cfg, `/rest/v1/marques?id=eq.${m}`, { qui: 'secret', methode: 'DELETE' });
});
async function ajouterParApi(liste, nom, categorie = null) {
  const r = await appel(cfg, '/rest/v1/rpc/ajouter_element', { qui: (await lysApi()).jeton, methode: 'POST', corps: { p_liste: liste, p_nom: nom, p_categorie: categorie } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
async function ouvrirListes(nav, liste) {
  const o = await ouvrir(nav, lysCompte());
  await o.page.getByRole('button', { name: 'Listes', exact: true }).click();
  await o.page.getByRole('heading', { name: 'Listes' }).waitFor();
  if (liste) await o.page.getByRole('button', { name: liste, exact: true }).click();
  return o;
}
const element = (p, nom) => p.locator('li.element', { hasText: nom });
const suggestion = (p, nom) => p.locator(`datalist option[value="${nom.replace(/"/g, '\\"')}"]`);

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-7.4 / choix 33 / 36 : ajouter une marque depuis « Listes », proposée à la saisie ; « Déjà dans la liste »`, { skip }, async () => {
    const nom = `Marque ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirListes(nav, 'Marques');
    try {
      await p.getByLabel('Nouveau nom').fill(nom);
      await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await element(p, nom).waitFor();
      assert.strictEqual(await p.getByLabel('Nouveau nom').inputValue(), '', 'champ vidé après l\'ajout');
      await p.getByLabel('Nouveau nom').fill(nom.toUpperCase());
      await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await p.locator('#msg', { hasText: 'Déjà dans la liste' }).waitFor();
      assert.strictEqual(await element(p, nom).count(), 1);
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      assert.strictEqual(await suggestion(p, nom).count() > 0, true, 'marque absente des suggestions de saisie');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-7.4 : renommer une catégorie, le nouveau nom s'affiche sur les articles ; choix 34 : nom pris refusé`, { skip }, async () => {
    const nom = `Cat ${nav} ${S}`;
    const nouveau = `Catégorie renommée ${nav} ${S}`;
    const lieu = `Renomme ${nav} ${S}`;
    await ajouterParApi('categorie', nom);
    await enregistrerParApi({ lieu, prix_centimes: 500, articles: [{ categorie: nom, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirListes(nav, 'Catégories');
    try {
      await element(p, nom).getByRole('button', { name: 'Renommer' }).click();
      assert.strictEqual(await p.getByLabel('Renommer en').inputValue(), nom, 'champ prérempli');
      await p.getByLabel('Renommer en').fill('Livres');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('#msg', { hasText: 'Ce nom existe déjà dans la liste' }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), 'Ce nom existe déjà dans la liste');
      await p.getByLabel('Renommer en').fill(nouveau);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await element(p, nouveau).waitFor();
      assert.strictEqual(await element(p, nom).count(), 0);
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: nouveau }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-7.4 / choix 39 : masquer une marque, plus proposée, toujours sur l'article ; renommer vers elle refusé ; réafficher`, { skip }, async () => {
    const nom = `Masquée ${nav} ${S}`;
    const autre = `Autre ${nav} ${S}`;
    const lieu = `Masque ${nav} ${S}`;
    await ajouterParApi('marque', nom);
    await ajouterParApi('marque', autre);
    await enregistrerParApi({ lieu, prix_centimes: 500, articles: [{ categorie: 'Livres', marque: nom, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirListes(nav, 'Marques');
    try {
      await element(p, nom).getByRole('button', { name: 'Masquer' }).click();
      await element(p, nom).getByRole('button', { name: 'Réafficher' }).waitFor();
      assert.ok(await p.locator('#masques li.element', { hasText: nom }).count() === 1, 'rangée sous « Masqués »');
      await element(p, autre).getByRole('button', { name: 'Renommer' }).click();
      await p.getByLabel('Renommer en').fill(nom);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('#msg', { hasText: 'parmi les masqués' }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), 'Ce nom existe déjà parmi les masqués : réaffiche-le plutôt');
      // Après un refus, le renommage reste ouvert : le reste de l'écran reste bloqué (sinon, changer de liste perdrait « Annuler »).
      assert.ok(await p.getByRole('button', { name: 'Catégories', exact: true }).isDisabled(), 'choix de liste réactivé');
      assert.ok(await element(p, nom).getByRole('button', { name: 'Réafficher' }).isDisabled(), 'autre ligne réactivée');
      assert.ok(await p.getByLabel('Renommer en').isEnabled(), 'champ du renommage bloqué');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: nom }).waitFor();
      await p.getByRole('button', { name: 'Retour' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await suggestion(p, autre).first().waitFor({ state: 'attached' }); // la preuve d'absence suppose la liste remplie
      assert.strictEqual(await suggestion(p, nom).count(), 0, 'marque masquée encore proposée');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Listes', exact: true }).click();
      await p.getByRole('button', { name: 'Marques', exact: true }).click();
      await element(p, nom).getByRole('button', { name: 'Réafficher' }).click();
      await element(p, nom).getByRole('button', { name: 'Masquer' }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] choix 35 / 38 : masquer une catégorie retire ses sous-catégories de la saisie ; elles restent gérables sous « (masquée) »`, { skip }, async () => {
    const nom = `Cachée ${nav} ${S}`;
    const sous = `Sous ${nav} ${S}`;
    const c = await ajouterParApi('categorie', nom);
    await ajouterParApi('sous_categorie', sous, c.id);
    // Depuis la V1.2 (US-7.6), l'écran ne masque plus une catégorie : masquée par la base, comme un ancien téléphone.
    const lys = await lysApi();
    const r = await appel(cfg, '/rest/v1/rpc/masquer_element', { qui: lys.jeton, methode: 'POST', corps: { p_liste: 'categorie', p_id: c.id, p_masque: true } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
    const { ctx, page: p } = await ouvrirListes(nav, 'Catégories');
    try {
      await element(p, nom).getByRole('button', { name: 'Réafficher' }).waitFor();
      await element(p, nom).getByRole('button', { name: 'Supprimer' }).waitFor(); // US-7.6 : une catégorie masquée se supprime pareil
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.locator('fieldset.ligne [name=categorie]').first().fill(nom);
      assert.strictEqual(await suggestion(p, sous).count(), 0, 'sous-catégorie d\'une catégorie masquée encore proposée');
      assert.strictEqual(await suggestion(p, nom).count(), 0, 'catégorie masquée encore proposée');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Listes', exact: true }).click();
      await p.getByRole('button', { name: 'Sous-catégories', exact: true }).click();
      await p.locator('#l-cat').selectOption({ label: `${nom} (masquée)` }); // le nom accessible d'un select inclut l'option choisie
      await element(p, sous).getByRole('button', { name: 'Supprimer' }).waitFor(); // US-7.7
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-7.6 / choix 71 : « Supprimer » remplace « Masquer » sur les catégories, après confirmation ; refusée si un article l'utilise`, { skip }, async () => {
    const vide = `Jetable ${nav} ${S}`;
    const pleine = `Pleine ${nav} ${S}`;
    const marque = `Gardée ${nav} ${S}`;
    const c = await ajouterParApi('categorie', vide);
    await ajouterParApi('sous_categorie', `Sous jetable ${nav} ${S}`, c.id);
    await ajouterParApi('categorie', pleine);
    await ajouterParApi('marque', marque);
    await enregistrerParApi({ lieu: `Suppr ${nav} ${S}`, prix_centimes: 300, articles: [{ categorie: pleine, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirListes(nav, 'Catégories');
    try {
      assert.strictEqual(await element(p, vide).getByRole('button', { name: 'Masquer' }).count(), 0, 'plus de « Masquer » sur une catégorie');
      await element(p, vide).getByRole('button', { name: 'Supprimer' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), `Supprimer la catégorie ${vide} ? Ses sous-catégories seront supprimées aussi.`);
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      assert.strictEqual(await dialogue(p).count(), 0);
      assert.strictEqual(await element(p, vide).count(), 1, '« Non » ne supprime rien');
      await element(p, vide).getByRole('button', { name: 'Supprimer' }).click();
      await dialogue(p).getByRole('button', { name: 'Supprimer' }).click();
      await element(p, vide).waitFor({ state: 'detached' });

      await element(p, pleine).getByRole('button', { name: 'Supprimer' }).click();
      await dialogue(p).getByRole('button', { name: 'Supprimer' }).click();
      await p.locator('#msg', { hasText: 'utilise' }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), '1 article utilise cette catégorie : change d\'abord sa catégorie');
      assert.strictEqual(await element(p, pleine).count(), 1, 'catégorie utilisée gardée');

      await p.getByRole('button', { name: 'Marques', exact: true }).click();
      await element(p, marque).getByRole('button', { name: 'Masquer' }).waitFor();
      assert.strictEqual(await element(p, marque).getByRole('button', { name: 'Supprimer' }).count(), 0, 'les marques gardent « Masquer »');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-7.7 / choix 74 : « Supprimer » remplace « Masquer » sur les sous-catégories, sans liste « Masqués » ; refusée si un article l'utilise`, { skip }, async () => {
    const cat = `Mère sous ${nav} ${S}`;
    const vide = `Sous jetable ${nav} ${S}`;
    const pleine = `Sous pleine ${nav} ${S}`;
    const restauree = `Sous restaurée ${nav} ${S}`;
    const c = await ajouterParApi('categorie', cat);
    await ajouterParApi('sous_categorie', vide, c.id);
    const r = await ajouterParApi('sous_categorie', restauree, c.id);
    await enregistrerParApi({ lieu: `SupprSous ${nav} ${S}`, prix_centimes: 300, articles: [{ categorie: cat, sous_categorie: pleine, quantite: 1 }] });
    // Masquée comme par une restauration de sauvegarde (choix 74) : l'écran la montre comme les autres.
    assert.ok((await appel(cfg, `/rest/v1/sous_categories?id=eq.${r.id}`, { qui: 'secret', methode: 'PATCH', corps: { masque: true } })).status < 300);
    const { ctx, page: p } = await ouvrirListes(nav, 'Sous-catégories');
    try {
      await p.locator('#l-cat').selectOption({ label: cat });
      await element(p, restauree).getByRole('button', { name: 'Supprimer' }).waitFor();
      assert.strictEqual(await p.locator('#masques').count(), 0, 'plus de liste « Masqués »');
      assert.strictEqual(await p.getByRole('heading', { name: 'Masqués' }).count(), 0);
      for (const n of [vide, pleine, restauree]) {
        assert.strictEqual(await element(p, n).getByRole('button', { name: 'Masquer' }).count(), 0, `plus de « Masquer » : ${n}`);
        assert.strictEqual(await element(p, n).getByRole('button', { name: 'Réafficher' }).count(), 0, `pas de « Réafficher » : ${n}`);
      }
      await element(p, vide).getByRole('button', { name: 'Supprimer' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), `Supprimer la sous-catégorie ${vide} ?`);
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      assert.strictEqual(await element(p, vide).count(), 1, '« Non » ne supprime rien');
      await element(p, vide).getByRole('button', { name: 'Supprimer' }).click();
      await dialogue(p).getByRole('button', { name: 'Supprimer' }).click();
      await element(p, vide).waitFor({ state: 'detached' });
      await element(p, pleine).getByRole('button', { name: 'Supprimer' }).click();
      await dialogue(p).getByRole('button', { name: 'Supprimer' }).click();
      await p.locator('#msg', { hasText: 'utilise' }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), '1 article utilise cette sous-catégorie : change d\'abord sa sous-catégorie');
      assert.strictEqual(await element(p, pleine).count(), 1, 'sous-catégorie utilisée gardée');
      await element(p, restauree).getByRole('button', { name: 'Supprimer' }).click();
      await dialogue(p).getByRole('button', { name: 'Supprimer' }).click();
      await element(p, restauree).waitFor({ state: 'detached' });
      await p.getByRole('button', { name: 'Catégories', exact: true }).click();
      await element(p, cat).waitFor(); // la catégorie reste
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 / RD-2 : rechargement pendant un renommage, texte gardé ; onglet bloqué ; « Listes » rechargé reste sur « Listes »`, { skip }, async () => {
    const nom = `Recharge ${nav} ${S}`;
    await ajouterParApi('marque', nom);
    const { ctx, page: p } = await ouvrirListes(nav, 'Marques');
    try {
      await element(p, nom).getByRole('button', { name: 'Renommer' }).click();
      await p.getByLabel('Renommer en').fill(`En cours ${S}`);
      await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.waitForTimeout(1500);
      assert.strictEqual(await p.getByLabel('Renommer en').inputValue(), `En cours ${S}`);
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.waitForTimeout(1500);
      await p.getByRole('heading', { name: 'Listes' }).waitFor();
      await element(p, nom).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : un rechargement lent de « Listes » n'efface pas un nouveau nom commencé`, { skip }, async () => {
    const nom = `Lente ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirListes(nav, 'Marques');
    try {
      await p.route('**/rest/v1/marques**', async (r) => { await new Promise((ok) => setTimeout(ok, 2000)); await r.continue(); });
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.getByLabel('Nouveau nom').fill(nom);
      await p.waitForTimeout(3000); // le rechargement se termine pendant la saisie
      assert.strictEqual(await p.getByLabel('Nouveau nom').inputValue(), nom, 'texte tapé effacé');
      await p.unroute('**/rest/v1/marques**');
      await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await element(p, nom).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-56 / EG-5 / EG-6 : nom piégé affiché tel quel ; cibles d'au moins 44 px et textes d'au moins 16 px sur « Listes »`, { skip }, async () => {
    const nom = `<img src=x onerror="window.piege=1"> ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirListes(nav, 'Marques');
    try {
      await p.getByLabel('Nouveau nom').fill(nom);
      await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
      await element(p, nom).waitFor();
      assert.strictEqual(await element(p, nom).locator('img').count(), 0, 'balise interprétée');
      assert.strictEqual(await p.evaluate(() => window.piege), undefined);
      assert.deepStrictEqual(await mesurer(p), [], 'écran « Listes »');
      await element(p, nom).getByRole('button', { name: 'Renommer' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'renommage ouvert');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.getByRole('button', { name: 'Sous-catégories', exact: true }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'sous-catégories');
    } finally { await ctx.close(); }
  });
}

// ---------- Tranche 5 : écran « Comptes » (US-8, US-6.1, choix 42 à 45, DC-66, DC-70) ----------
// Les autres fichiers de tests écrivent des achats en même temps : la dette du dev bouge. La phrase attendue est
// relue par l'API juste avant la comparaison, et un essai qui tombe sur un changement est rejoué.
const Calc = require('../../docs/js/calculs.js');
const CHANGE = 'Les comptes ont changé, regarde le nouveau montant';
const reglementsCrees = [];
test.after(async () => {
  if (skip) return;
  for (const g of reglementsCrees) await appel(cfg, `/rest/v1/reglements?id=eq.${g}`, { qui: 'secret', methode: 'DELETE' });
  await appel(cfg, `/rest/v1/reglements?date_reglement=eq.2001-01-01`, { qui: 'secret', methode: 'DELETE' }); // lot du test « Voir plus »
});
async function etatComptes() {
  const moi = await lysApi();
  const [t, pr] = await Promise.all([
    appel(cfg, '/rest/v1/comptes_totaux?select=*&order=profil', { qui: moi.jeton }),
    appel(cfg, '/rest/v1/profils?select=id,prenom', { qui: moi.jeton }),
  ]);
  const d = Calc.dette(t.data);
  return { d, phrase: Calc.phraseDette(d, pr.data), profils: pr.data };
}
const prenom = (profils, id) => profils.find((x) => x.id === id).prenom;
async function ouvrirComptes(nav) {
  const o = await ouvrir(nav, lysCompte());
  await o.page.getByRole('button', { name: 'Comptes', exact: true }).click();
  await o.page.locator('#phrase-dette').filter({ hasText: /\S/ }).waitFor();
  return o;
}
// La phrase de la page égale celle calculée par l'API ; sinon « Rafraîchir » et nouvel essai (autres tests).
async function phraseAJour(p) {
  for (let essai = 0; essai < 8; essai += 1) {
    const { phrase } = await etatComptes();
    if (net(await p.locator('#phrase-dette').innerText()) === net(phrase)) return phrase;
    await p.getByRole('button', { name: 'Rafraîchir' }).click();
    await p.waitForTimeout(400);
  }
  assert.fail(`phrase jamais égale à celle de l'API : « ${await p.locator('#phrase-dette').innerText()} » / « ${(await etatComptes()).phrase} »`);
}
async function detteNonNulle() {
  if (!(await etatComptes()).d) await enregistrerParApi({ lieu: `Comptes ${S}`, prix_centimes: 2000 });
}

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-8.1 / 8.2 / 8.3 / choix 42 à 44 : phrase, « On a fait les comptes », « Vous êtes quittes », historique, suppression`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirComptes(nav);
    try {
      await p.getByRole('heading', { name: 'Comptes entre nous', exact: true }).waitFor({ timeout: 3000 }); // US-8.2 : titre de l'écran
      for (let essai = 0; essai < 8; essai += 1) {
        await detteNonNulle();
        await p.getByRole('button', { name: 'Rafraîchir' }).click();
        await phraseAJour(p);
        const { d, profils } = await etatComptes();
        if (!d) continue;
        const somme = Calc.formatMontant(d.centimes);
        await p.getByRole('button', { name: 'On a fait les comptes' }).click();
        assert.strictEqual(net(await p.locator('#conf-texte').innerText()), net(`${prenom(profils, d.de)} a donné ${somme} à ${prenom(profils, d.a)} ?`));
        await p.locator('#conf-oui').click();
        await p.locator('#confirmation').waitFor({ state: 'detached' });
        const msg = net(await p.locator('#msg').innerText());
        if (msg === CHANGE) continue; // un autre test a changé la dette entre-temps
        assert.strictEqual(msg, '');
        const ligne = p.locator('li.reglement').first();
        assert.deepStrictEqual(await textes(ligne.locator('span')), [fr(jourLocal()), net(somme), `de ${prenom(profils, d.de)} à ${prenom(profils, d.a)}`]);
        const ids = [{ id: await ligne.getAttribute('data-id') }]; // le règlement affiché en premier est le nôtre (le plus récent)
        reglementsCrees.push(ids[0].id);
        await phraseAJour(p); // « Vous êtes quittes » sauf si un autre test a écrit
        // Suppression : texte exact ; « Non » ne supprime rien ; « Oui » retire la ligne.
        await ligne.getByRole('button', { name: 'Supprimer' }).click();
        assert.strictEqual(net(await p.locator('#conf-texte').innerText()), net(`Supprimer ce règlement de ${somme} ?`));
        await p.locator('#conf-non').click();
        assert.strictEqual((await appel(cfg, `/rest/v1/reglements?id=eq.${ids[0].id}`, { qui: 'secret' })).data.length, 1);
        await ligne.getByRole('button', { name: 'Supprimer' }).click();
        await p.locator('#conf-oui').click();
        await p.locator('#confirmation').waitFor({ state: 'detached' });
        await p.waitForFunction((id) => !document.querySelector(`[data-id="${id}"]`), ids[0].id);
        assert.strictEqual((await appel(cfg, `/rest/v1/reglements?id=eq.${ids[0].id}`, { qui: 'secret' })).data.length, 0);
        await phraseAJour(p); // la dette revient
        return;
      }
      assert.fail('dette jamais stable en 8 essais');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] choix 42 / RD-3 : la dette change pendant la confirmation ; refus au texte exact, phrase relue`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirComptes(nav);
    try {
      await detteNonNulle();
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await phraseAJour(p);
      await p.getByRole('button', { name: 'On a fait les comptes' }).click();
      const lea = await connecter(cfg, cfg.comptes.lea);
      await enregistrerParApi({ lieu: `Comptes ${S}`, prix_centimes: 1234, paye_par: lea.id }, lea);
      await p.locator('#conf-oui').click();
      await p.locator('#msg', { hasText: CHANGE }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), CHANGE, 'texte exact, sans préfixe');
      await phraseAJour(p);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-6.1 : un achat saisi sur l'autre téléphone change la phrase après « Rafraîchir »`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirComptes(nav);
    try {
      await phraseAJour(p);
      await enregistrerParApi({ lieu: `Comptes ${S}`, prix_centimes: 777 });
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await phraseAJour(p);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] RD-8 : totaux illisibles (moins de deux lignes) ; message d'erreur, jamais « Vous êtes quittes »`, { skip }, async () => {
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.route('**/rest/v1/comptes_totaux**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
      await p.getByRole('button', { name: 'Comptes', exact: true }).click();
      await p.locator('.erreur', { hasText: 'Chargement impossible' }).waitFor();
      assert.strictEqual(await p.getByText('Vous êtes quittes').count(), 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] choix 43 / EG-5 / EG-6 : tri par date décroissante, « Voir plus » après 50 ; cibles de 44 px, textes de 16 px`, { skip }, async () => {
    const [lys, lea] = [await lysApi(), await connecter(cfg, cfg.comptes.lea)];
    // 52 règlements anciens, moitié dans chaque sens : la dette ne bouge pas. Un seul envoi, donc d'un coup.
    const lot = Array.from({ length: 52 }, (_, i) => ({ id: require('node:crypto').randomUUID(), date_reglement: '2001-01-01', montant_centimes: 1,
      de: i % 2 ? lys.id : lea.id, a: i % 2 ? lea.id : lys.id }));
    if (nav === 'chromium') {
      const r = await appel(cfg, '/rest/v1/reglements', { qui: 'secret', methode: 'POST', corps: lot });
      assert.ok(r.status < 300, JSON.stringify(r.data));
    } else {
      const n = (await appel(cfg, '/rest/v1/reglements?select=id&date_reglement=eq.2001-01-01', { qui: 'secret' })).data.length;
      if (n < 52) assert.ok((await appel(cfg, '/rest/v1/reglements', { qui: 'secret', methode: 'POST', corps: lot })).status < 300);
    }
    const { ctx, page: p } = await ouvrirComptes(nav);
    try {
      await p.locator('li.reglement').first().waitFor();
      assert.strictEqual(await p.locator('li.reglement').count(), 50);
      await p.getByRole('button', { name: 'Voir plus' }).click();
      await p.waitForFunction(() => document.querySelectorAll('li.reglement').length > 50);
      const dates = (await textes(p.locator('li.reglement span.date'))).map((t) => t.split('/').reverse().join('-'));
      assert.deepStrictEqual(dates, [...dates].sort().reverse(), 'dates décroissantes');
      assert.deepStrictEqual(await mesurer(p), [], 'écran « Comptes »');
      await detteNonNulle();
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await phraseAJour(p);
      await p.getByRole('button', { name: 'On a fait les comptes' }).click();
      assert.deepStrictEqual(await mesurer(p), [], 'confirmation');
      await p.locator('#conf-non').click();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] EG-5 / choix 46 : les cinq onglets tiennent sur un écran étroit (360 px), sans débordement`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirComptes(nav);
    try {
      await p.setViewportSize({ width: 360, height: 740 });
      const r = await p.evaluate(() => ({
        page: document.documentElement.scrollWidth, large: innerWidth,
        hors: [...document.querySelectorAll('#onglets button')]
          .filter((b) => b.getBoundingClientRect().right > innerWidth || b.scrollWidth > b.clientWidth).map((b) => b.textContent),
      }));
      assert.strictEqual(await p.locator('#onglets button').count(), 5, 'cinq onglets (choix 46)');
      assert.deepStrictEqual(r.hors, [], 'onglets coupés ou hors écran');
      assert.ok(r.page <= r.large, `page plus large que l'écran : ${r.page} > ${r.large}`);
      assert.deepStrictEqual(await mesurer(p), [], 'cibles de 44 px, textes de 16 px');
    } finally { await ctx.close(); }
  });
}

// Tranche 6 : « Bilan » (US-10, US-11, choix 28, 46 à 49). Année inventée 2002 : seuls les tests y écrivent ;
// les attendus sont recalculés depuis la base (clé d'administration) avec les fonctions pures, car les exécutions s'additionnent.
const C = require('../../docs/js/calculs.js');
const AN = 2002;
const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
async function toutLireSecret(chemin) {
  const tous = [];
  for (let i = 0; ; i += 1000) {
    const r = await appel(cfg, `${chemin}&order=id&offset=${i}&limit=1000`, { qui: 'secret' });
    assert.ok(r.status < 300, JSON.stringify(r.data));
    tous.push(...r.data);
    if (r.data.length < 1000) return tous;
  }
}
async function attendusBilan(periode) {
  const [achats, sorties, arts] = await Promise.all([
    toutLireSecret('/rest/v1/achats_resume?select=id,date_achat,prix_centimes'),
    toutLireSecret('/rest/v1/sorties?select=id,article_id,motif,date_sortie,prix_centimes,frais_centimes'),
    toutLireSecret('/rest/v1/articles_etat?select=id,categorie_nom,cout_centimes&en_stock=eq.false'),
  ]);
  const couts = Object.fromEntries(arts.map((a) => [a.id, a.cout_centimes]));
  const cats = Object.fromEntries(arts.map((a) => [a.id, a.categorie_nom]));
  const bilan = C.bilanMensuel(AN, achats, sorties, couts);
  return { bilan, cumul: C.beneficeCumule(bilan, 12), barres: C.ventesParCategorie(sorties, cats, periode) };
}
// Un lot de deux articles en mars 2002 ; l'un vendu en mai (frais), l'autre donné en mai. Catégorie au nom piégé.
async function preparerBilan(m) {
  const cat = `<img src=x onerror=alert(1)> ${m}`;
  await enregistrerParApi({ lieu: `Bilan ${m}`, date_achat: `${AN}-03-10`, prix_centimes: 1000,
    articles: [{ categorie: cat, detail: `Bilan ${m}`, quantite: 2 }] });
  const lys = await lysApi();
  const arts = (await articlesDuMarqueur(m)).map((a) => a.id).sort();
  const sortir = (article_id, sur) => appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: lys.jeton, methode: 'POST',
    corps: { p: { id: require('node:crypto').randomUUID(), article_id, ...sur } } });
  for (const r of [await sortir(arts[0], { motif: 'vendu', date_sortie: `${AN}-05-20`, prix_centimes: 1500, frais_centimes: 200, encaisse_par: lys.id }),
    await sortir(arts[1], { motif: 'donne', date_sortie: `${AN}-05-21` })]) assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  return cat;
}
async function ouvrirBilan(nav) {
  const o = await ouvrir(nav, lysCompte());
  await o.page.getByRole('button', { name: 'Bilan', exact: true }).click();
  await o.page.locator('#bilan-mois[data-lu] .mois').first().waitFor(); // données lues, pas seulement l'écran en mémoire
  return o;
}
async function choisirAnnee(p, an) {
  await p.getByLabel('Année', { exact: true }).selectOption(String(an));
  await p.locator(`#bilan-mois[data-annee="${an}"]`).waitFor();
}
const fmt = (c) => net(C.formatMontant(c));
const moisAffiche = async (p, k) => {
  const l = p.locator(`#bilan-mois .mois[data-mois="${k}"]`);
  return { depense: net(await l.locator('.depense').innerText()), encaisse: net(await l.locator('.encaisse').innerText()),
    benefice: net(await l.locator('.benefice').innerText()), sansVente: net((await l.locator('.sans-vente').allInnerTexts()).join('')) };
};
const moisAttendu = (m) => ({ depense: `Dépensé ${fmt(m.depense)}`, encaisse: `Encaissé ${fmt(m.encaisse)}`,
  benefice: `Bénéfice ${fmt(m.benefice)}`, sansVente: m.sansVente ? `dont sorti sans vente : ${fmt(m.sansVente)}` : '' });

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-10.1 / 10.2 / 10.3 / choix 28 / 47 : mois de l'année choisie, mois vides à 0 €, total, sorti sans vente à part`, { skip }, async () => {
    await preparerBilan(`B${S}${nav[0]}`);
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      const annees = await p.getByLabel('Année', { exact: true }).evaluate((s) => [...s.options].map((o) => o.value));
      assert.strictEqual(annees[0], String(new Date().getFullYear()), 'année en cours proposée d\'abord (choix 47)');
      assert.ok(annees.includes(String(AN)), `${AN} proposée`);
      await choisirAnnee(p, AN);
      const { bilan } = await attendusBilan(null);
      assert.strictEqual(await p.locator('#bilan-mois .mois').count(), 12);
      for (let k = 1; k <= 12; k += 1) {
        assert.deepStrictEqual(await moisAffiche(p, k), moisAttendu(bilan.mois[k - 1]), `mois ${k}`);
        assert.ok(net(await p.locator(`#bilan-mois .mois[data-mois="${k}"] .nom`).innerText()).toLowerCase().startsWith(NOMS_MOIS[k - 1]));
      }
      assert.ok(bilan.mois[1].depense === 0 && bilan.mois[1].encaisse === 0, 'février 2002 vide (jeu de test)');
      assert.ok(bilan.mois[4].sansVente > 0, 'mai : un article donné');
      const t = p.locator('#bilan-total');
      assert.strictEqual(net(await t.locator('.depense').innerText()), `Dépensé ${fmt(bilan.total.depense)}`);
      assert.strictEqual(net(await t.locator('.encaisse').innerText()), `Encaissé ${fmt(bilan.total.encaisse)}`);
      assert.strictEqual(net(await t.locator('.benefice').innerText()), `Bénéfice ${fmt(bilan.total.benefice)}`);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-11.1 / 11.2 / 11.3 / choix 48 / 49 / DC-56 : barres par catégorie et période, courbe cumulée, nom piégé tel quel`, { skip }, async () => {
    const cat = await preparerBilan(`G${S}${nav[0]}`);
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      let alerte = false;
      p.on('dialog', async (d) => { alerte = true; await d.dismiss(); });
      await choisirAnnee(p, AN);
      // Période : « Année » à l'ouverture, puis mai, puis tout.
      for (const [valeur, periode] of [['annee', { annee: AN }], ['5', { annee: AN, mois: 5 }], ['tout', null]]) {
        await p.getByLabel('Période', { exact: true }).selectOption(valeur);
        await p.locator(`#barres[data-periode="${valeur}"]`).waitFor();
        const { barres } = await attendusBilan(periode);
        const vus = [];
        for (const b of await p.locator('#barres .barre').all()) vus.push({ categorie: await b.locator('.nom').innerText(), n: Number(await b.locator('.valeur').innerText()) });
        assert.deepStrictEqual(vus, barres, `barres, période ${valeur}`);
        // La barre la plus longue occupe au moins la moitié de sa zone de dessin (sinon le graphique ne dit rien).
        if (barres.length) assert.ok(await p.locator('#barres .barre').first().evaluate((b) => b.querySelector('.plein').getBoundingClientRect().width >= b.querySelector('.trait').getBoundingClientRect().width / 2), 'barre la plus longue trop courte');
      }
      assert.ok(await p.locator('#barres .barre .nom', { hasText: cat }).count() > 0, 'nom piégé affiché en texte');
      // Courbe : 12 points pour une année passée ; toucher mars et mai.
      const { cumul } = await attendusBilan(null);
      assert.strictEqual(await p.locator('#courbe .point').count(), 12);
      assert.strictEqual(net(await p.locator('#courbe-valeur').innerText()), `décembre : ${fmt(cumul[11].cumul)}`, 'dernier mois montré à l\'ouverture');
      for (const k of [3, 5]) {
        await p.locator(`#courbe .point[data-mois="${k}"]`).click();
        assert.strictEqual(net(await p.locator('#courbe-valeur').innerText()), `${NOMS_MOIS[k - 1]} : ${fmt(cumul[k - 1].cumul)}`);
      }
      // Année en cours : de janvier au mois en cours (choix 49).
      await choisirAnnee(p, new Date().getFullYear());
      assert.strictEqual(await p.locator('#courbe .point').count(), new Date().getMonth() + 1);
      assert.deepStrictEqual(await mesurer(p), [], 'cibles de 44 px, textes de 16 px');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas plus large que l\'écran');
      assert.strictEqual(alerte, false, 'aucun script du nom piégé exécuté');
    } finally { await ctx.close(); }
  });
}

// Tranche 7 : statistiques (US-12, choix 50 à 58). Année inventée 2003 ; catégorie et lieu propres à l'exécution :
// le filtre de catégorie isole le jeu de test. Attendus recalculés depuis la base avec les fonctions pures.
const AN7 = 2003;
async function donneesStats() {
  const [achats, sorties, articles] = await Promise.all([
    toutLireSecret('/rest/v1/achats_resume?select=id,date_achat,lieu,prix_centimes'),
    toutLireSecret('/rest/v1/sorties?select=id,article_id,motif,date_sortie,prix_centimes,frais_centimes'),
    toutLireSecret('/rest/v1/articles_etat?select=id,achat_id,date_achat,categorie_nom,sous_categorie_nom,marque_nom,detail,cout_centimes,en_stock'),
  ]);
  return { achats, sorties, articles, ventes: C.ventesDetaillees(sorties, articles, achats) };
}
// Un lot de 4 articles en mars 2003 (coût 5,00 € chacun) ; 3 vendus en mai et juin, 1 reste en stock.
async function preparerStats(m) {
  const cat = `<img src=x onerror=alert(1)> ${m}`;
  await enregistrerParApi({ lieu: `Stats ${m}`, date_achat: `${AN7}-03-10`, prix_centimes: 2000, articles: [
    { categorie: cat, sous_categorie: `Sc ${m}`, marque: `Mq ${m}`, detail: `Stat ${m}`, quantite: 3 },
    { categorie: cat, detail: `Stat ${m} seul` }] });
  const lys = await lysApi();
  // L'article « seul » (sans sous-catégorie ni marque) est toujours vendu : « Sans marque » apparaît à coup sûr.
  const lus = (await appel(cfg, `/rest/v1/articles?select=id,detail&detail=like.*${encodeURIComponent(`Stat ${m}`)}*`, { qui: 'secret' })).data;
  const arts = lus.sort((x, y) => (x.detail.endsWith('seul') ? -1 : y.detail.endsWith('seul') ? 1 : x.id < y.id ? -1 : 1)).map((a) => a.id);
  assert.strictEqual(arts.length, 4);
  const ventes = [['05-02', 1500, 200], ['05-20', 300, 0], ['06-11', 900, 100]];
  for (let k = 0; k < 3; k += 1) {
    const [j, prix, frais] = ventes[k];
    const r = await appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: lys.jeton, methode: 'POST', corps: { p: { id: require('node:crypto').randomUUID(),
      article_id: arts[k], motif: 'vendu', date_sortie: `${AN7}-${j}`, prix_centimes: prix, frais_centimes: frais, encaisse_par: lys.id } } });
    assert.strictEqual(r.status, 200, JSON.stringify(r.data));
  }
  return cat;
}
const lignesStat = async (p, cle) => {
  const vus = [];
  for (const l of await p.locator(`[data-stat="${cle}"] .ligne-stat`).all()) vus.push([net(await l.locator('.nom').innerText()), net(await l.locator('.valeurs').innerText())]);
  return vus;
};
const attenduLignes = (l, type, nom = (x) => x.nom) => l.map((x) => [net(nom(x)), net(C.texteStat(type, x))]);
const PAS_ASSEZ = 'Pas encore assez de ventes';

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-12.1 à 12.7 / choix 50 à 58 : statistiques par période et catégorie, seuil de 3 ventes, stock qui dort réglable`, { skip }, async () => {
    const cat = await preparerStats(`T${S}${nav[0]}`);
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      let alerte = false;
      p.on('dialog', async (d) => { alerte = true; await d.dismiss(); });
      await p.getByRole('button', { name: 'Statistiques', exact: true }).click();
      assert.strictEqual(await p.getByRole('button', { name: 'Statistiques', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.strictEqual(await p.getByLabel('Période', { exact: true }).inputValue(), 'tout', 'période « Tout » à l\'ouverture (choix 51)');
      await p.getByLabel('Année', { exact: true }).selectOption(String(AN7));
      await p.getByLabel('Catégorie', { exact: true }).selectOption({ label: cat });
      await p.waitForFunction((c) => document.getElementById('stats')?.dataset.categorie === c, cat);
      const d = await donneesStats();
      const v = C.filtrerVentes(d.ventes, null, cat);
      assert.strictEqual(v.length, 3, 'jeu de test : 3 ventes');
      for (const champ of ['categorie', 'sous_categorie', 'marque']) {
        assert.deepStrictEqual(await lignesStat(p, `rentables-${champ}`), attenduLignes(C.rentables(v, champ), 'rentables'), `rentables ${champ}`);
      }
      assert.ok((await lignesStat(p, 'rentables-marque')).some(([n]) => n === 'Sans marque'));
      assert.deepStrictEqual(await lignesStat(p, 'delais'), attenduLignes(C.delaisDeVente(v), 'delais'));
      assert.deepStrictEqual(await lignesStat(p, 'prix'), attenduLignes(C.prixMoyens(v), 'prix'));
      assert.deepStrictEqual(await lignesStat(p, 'lieux'), attenduLignes(C.meilleursLieux(d.ventes, d.articles, d.achats, null, cat), 'lieux'));
      assert.deepStrictEqual(await lignesStat(p, 'saison'), attenduLignes(C.saisonnalite(v), 'saison', (x) => NOMS_MOIS[x.mois - 1].replace(/^./, (c) => c.toUpperCase())));
      const dort = C.stockQuiDort(d.articles, 90, C.dateDuJour(), cat);
      assert.strictEqual(dort.n, 1, 'jeu de test : 1 article qui dort');
      assert.strictEqual(net(await p.locator('[data-stat="dort"] .total-dort').innerText()), net(C.texteStat('dort-total', dort)));
      assert.deepStrictEqual(await lignesStat(p, 'dort'), attenduLignes(dort.articles, 'dort', C.nomArticleDort));
      assert.ok(await p.locator('[data-stat="rentables-categorie"] .nom', { hasText: cat }).count() === 1, 'nom piégé affiché en texte');
      // Avril 2003 : aucune vente, chaque statistique de vente dit « pas assez » ; le stock qui dort reste.
      await p.getByLabel('Période', { exact: true }).selectOption('4');
      await p.waitForFunction(() => document.getElementById('stats')?.dataset.periode === '4');
      for (const cle of ['rentables-categorie', 'rentables-sous_categorie', 'rentables-marque', 'delais', 'lieux', 'prix']) {
        assert.strictEqual(net(await p.locator(`[data-stat="${cle}"] .pas-assez`).innerText()), PAS_ASSEZ, cle);
      }
      assert.strictEqual(await p.locator('[data-stat="saison"] .ligne-stat').count(), 12, 'saisonnalité : toutes années, la période est ignorée (choix 57)');
      assert.strictEqual(await p.locator('[data-stat="dort"] .ligne-stat').count(), 1);
      // N réglable : refusé hors de 1 à 3 650 (ancien N gardé), accepté sinon.
      const jours = p.getByLabel('Stock qui dort depuis plus de (jours)', { exact: true });
      await jours.fill('0'); await jours.press('Tab');
      assert.strictEqual(net(await p.locator('#msg-jours').innerText()), 'Indique un nombre de jours entre 1 et 3 650');
      assert.strictEqual(await jours.inputValue(), '0', 'la saisie refusée reste visible pour être corrigée');
      assert.strictEqual(await p.locator('[data-stat="dort"]').getAttribute('data-jours'), '90', 'ancien N gardé');
      await jours.fill('3650'); await jours.press('Tab');
      await p.locator('[data-stat="dort"][data-jours="3650"]').waitFor();
      const dort2 = C.stockQuiDort(d.articles, 3650, C.dateDuJour(), cat);
      assert.strictEqual(await p.locator('[data-stat="dort"] .ligne-stat').count(), Math.min(50, dort2.n));
      assert.strictEqual(net(await p.locator('#msg-jours').innerText()), '');
      // Retour à « Mois » : la page mensuelle est là ; le choix reste au rechargement de l'écran.
      await p.getByRole('button', { name: 'Mois', exact: true }).click();
      await p.locator('#bilan-mois').waitFor();
      await p.getByRole('button', { name: 'Statistiques', exact: true }).click();
      assert.strictEqual(await p.getByLabel('Catégorie', { exact: true }).inputValue(), cat, 'catégorie gardée');
      assert.deepStrictEqual(await mesurer(p), [], 'cibles de 44 px, textes de 16 px');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'pas plus large que l\'écran');
      assert.strictEqual(alerte, false, 'aucun script du nom piégé exécuté');
    } finally { await ctx.close(); }
  });
}

// Tranche 8 : « Exporter » dans « Bilan » (US-13.1, choix 59 à 61, DC-89, DC-93) et page « Comment installer » (US-1.2, choix 64).
const FICHIERS_EXPORT = [
  ['achats', 'Achats', () => C.csvAchats([], [])],
  ['articles', 'Articles', () => C.csvArticles([], [], [])],
  ['ventes', 'Ventes', () => C.csvVentes([], [], [], [])],
  ['reglements', 'Règlements', () => C.csvReglements([], [])],
  ['listes', 'Listes', () => C.csvListes([], [], [])],
];
const lienHaut = (p, nom) => p.getByRole('link', { name: nom, exact: true }).evaluate((a) => a.getBoundingClientRect().height);
for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-13.1 / choix 59 à 61 : « Exporter » dans « Bilan », un fichier CSV par bouton, au bon nom, BOM et titres, avec l'achat de test`, { skip }, async () => {
    const m = `E${S}${nav[0]}`;
    const cat = await preparerBilan(m);
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      await p.getByRole('button', { name: 'Exporter', exact: true }).click();
      assert.strictEqual(await p.getByRole('button', { name: 'Exporter', exact: true }).getAttribute('aria-pressed'), 'true');
      assert.strictEqual(await p.getByLabel('Année', { exact: true }).count(), 0, "pas de choix d'année : l'export prend tout (RD-9)");
      assert.deepStrictEqual(await mesurer(p), [], 'cibles de 44 px, textes de 16 px');
      for (const [quoi, titre, vide] of FICHIERS_EXPORT) {
        const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#export').getByRole('button', { name: titre, exact: true }).click()]);
        assert.strictEqual(dl.suggestedFilename(), C.nomFichierCsv(quoi, new Date()), quoi);
        const texte = require('node:fs').readFileSync(await dl.path(), 'utf8');
        assert.ok(texte.startsWith(vide()), `${quoi} : BOM et ligne de titres`);
        if (quoi === 'achats' || quoi === 'articles') assert.ok(texte.includes(`Bilan ${m}`), `${quoi} : l'achat de test`);
        if (quoi === 'ventes') assert.ok(texte.includes('15,00;2,00;5,00;8,00'), 'ventes : prix, frais, coût, bénéfice de la vente de test');
        if (quoi === 'listes') assert.ok(texte.includes(cat), 'listes : la catégorie de test');
        await p.locator('#export').getByRole('button', { name: titre, exact: true }).waitFor(); // bouton revenu après « Préparation… »
      }
      assert.strictEqual(net(await p.locator('#msg').innerText()), '');
      // Retour à « Mois » puis « Exporter » : la vue est gardée, le choix d'année revient sur « Mois ».
      await p.getByRole('button', { name: 'Mois', exact: true }).click();
      await p.getByLabel('Année', { exact: true }).waitFor();
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-13.1 / DC-91 : réseau coupé pendant l'export, message et rien de téléchargé ; bouton désactivé pendant la préparation`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      await p.getByRole('button', { name: 'Exporter', exact: true }).click();
      let telecharge = false;
      p.on('download', () => { telecharge = true; });
      let lacher;
      const retenu = new Promise((r) => { lacher = r; });
      await p.route('**/rest/v1/reglements*', async (route) => { await retenu; await route.abort('internetdisconnected'); });
      await p.locator('#export').getByRole('button', { name: 'Règlements', exact: true }).click();
      const prep = p.locator('#export').getByRole('button', { name: 'Préparation…', exact: true });
      await prep.waitFor();
      assert.ok(await prep.isDisabled(), 'bouton désactivé pendant la préparation');
      assert.ok(await p.locator('#export').getByRole('button', { name: 'Achats', exact: true }).isDisabled(), 'les autres aussi');
      lacher();
      await p.locator('#msg').filter({ hasText: /\S/ }).waitFor();
      await p.locator('#export').getByRole('button', { name: 'Règlements', exact: true }).waitFor();
      assert.ok(!(await p.locator('#export').getByRole('button', { name: 'Règlements', exact: true }).isDisabled()));
      await p.waitForTimeout(300);
      assert.strictEqual(telecharge, false, 'aucun fichier');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-13.1 / relecture m4 : on quitte « Exporter » pendant la préparation, le message d'erreur attend au retour`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      await p.getByRole('button', { name: 'Exporter', exact: true }).click();
      let lacher;
      const retenu = new Promise((r) => { lacher = r; });
      // Réponse 400 : la bibliothèque ne la réessaie pas (une coupure réseau, elle la réessaie avec un délai croissant).
      let refuse;
      const servi = new Promise((r) => { refuse = r; });
      await p.route('**/rest/v1/reglements*', async (route) => {
        await retenu;
        await route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"panne simulée"}' });
        refuse();
      });
      await p.locator('#export').getByRole('button', { name: 'Règlements', exact: true }).click();
      await p.locator('#export').getByRole('button', { name: 'Préparation…', exact: true }).waitFor();
      await p.getByRole('button', { name: 'Mois', exact: true }).click();
      lacher();
      await servi;
      await p.waitForTimeout(300); // l'erreur arrive pendant qu'on est sur « Mois »
      await p.getByRole('button', { name: 'Exporter', exact: true }).click();
      await p.locator('#msg').filter({ hasText: /\S/ }).waitFor({ timeout: 3000 });
      assert.ok(!(await p.locator('#export').getByRole('button', { name: 'Règlements', exact: true }).isDisabled()), 'boutons rendus');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-1.2 / choix 64 : lien « Comment installer l'appli ? » depuis la connexion, page Android et iPhone, retour`, { skip }, async () => {
    const { ctx, page: p } = await ouvrir(nav);
    try {
      await p.locator('#f-connexion').waitFor();
      assert.ok(await lienHaut(p, "Comment installer l'appli ?") >= 44, 'lien de 44 px');
      await p.getByRole('link', { name: "Comment installer l'appli ?", exact: true }).click();
      await p.waitForURL(/installer\.html$/);
      await p.getByRole('heading', { name: 'Sur Android (Chrome)', exact: true }).waitFor();
      await p.getByRole('heading', { name: 'Sur iPhone (Safari)', exact: true }).waitFor();
      assert.ok(await p.locator('ol li').count() >= 6, 'étapes numérotées');
      assert.ok(await p.locator('svg').count() >= 2, 'schémas des boutons');
      assert.deepStrictEqual(await mesurer(p), [], 'textes de 16 px');
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "pas plus large que l'écran");
      assert.ok(await lienHaut(p, "Retour à l'appli") >= 44, 'lien retour de 44 px');
      await p.getByRole('link', { name: "Retour à l'appli", exact: true }).click();
      await p.locator('#f-connexion').waitFor();
    } finally { await ctx.close(); }
  });
}

// S-1 (relecture de sécurité V1) : seconde barrière si un échappement manquait un jour.
for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] S-1 : la page déclare sa règle CSP ; les barres du Bilan gardent leur largeur sans style en ligne`, { skip }, async () => {
    const { ctx, page: p } = await ouvrirBilan(nav);
    try {
      const regle = await p.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
      for (const morceau of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "object-src 'none'", "base-uri 'none'", 'https://*.supabase.co']) {
        assert.ok(regle.includes(morceau), `règle CSP sans « ${morceau} »`);
      }
      assert.ok(!regle.includes('unsafe'), 'aucune exception « unsafe »');
      const avant = refusCSP.length;
      const injecte = await p.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__injecte = 1'; document.body.append(s); return window.__injecte === 1; });
      assert.strictEqual(injecte, false, 'un script en ligne injecté ne doit pas tourner');
      await p.waitForTimeout(200);
      assert.ok(refusCSP.length > avant, 'détecteur de refus CSP sourd');
      refusCSP.splice(avant); // refus provoqué exprès
      const plein = p.locator('#barres .plein').first();
      if (await plein.count()) assert.ok(await plein.evaluate((b) => b.getBoundingClientRect().width > 0), 'barre sans largeur');
    } finally { await ctx.close(); }
  });
}

test('S-1 : aucun refus de la règle CSP pendant tous les parcours', { skip }, () => {
  assert.deepStrictEqual(refusCSP, []);
});

// ---------- V1.1 (demandes du 12/12/2026) ----------
for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] EG-10 / choix 68 : bandeau du haut sur une ligne, boutons-icônes dessinés de 44 px nommés`, { skip }, async () => {
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      const barre = await p.locator('#barre').boundingBox();
      assert.ok(barre.height <= 60, `bandeau sur une ligne (hauteur ${barre.height})`);
      for (const nom of ['Rafraîchir', 'Se déconnecter']) {
        const b = p.getByRole('button', { name: nom, exact: true });
        const r = await b.boundingBox();
        assert.ok(r.width >= 44 && r.height >= 44, `${nom} : zone de 44 px (${r.width}×${r.height})`);
        assert.strictEqual(await b.getAttribute('title'), nom, `${nom} : bulle d'aide`);
        assert.strictEqual((await b.innerText()).trim(), '', `${nom} : icône dessinée, aucun caractère (choix 68)`);
        assert.strictEqual(await b.locator('svg').count(), 1, `${nom} : icône en SVG, indépendante des polices`);
        const ic = await b.locator('svg').boundingBox();
        assert.ok(ic.width >= 20 && ic.height >= 20, `${nom} : icône visible (${ic.width}×${ic.height})`);
      }
      assert.strictEqual(await p.locator('#prenom').innerText(), 'Lys');
    } finally { await ctx.close(); }
  });
}

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-15.1 / US-15.2 / US-15.3 : ajouter une photo depuis la fiche (réduite), vignette dans le stock ; la changer ; la retirer`, { skip }, async () => {
    const lieu = `Photo ${nav} ${S}`;
    const detail = `Robe à pois ${nav} ${S}`;
    await enregistrerParApi({ lieu, prix_centimes: 700, articles: [{ categorie: 'Vêtements', detail, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: detail }).click();
      await p.getByRole('button', { name: 'Ajouter une photo' }).waitFor();
      assert.strictEqual(await p.locator('#choix-photo').getAttribute('accept'), 'image/*');
      assert.strictEqual(await p.locator('#choix-photo').getAttribute('capture'), null, 'appareil photo ou galerie, au choix');
      await p.locator('#choix-photo').setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: imagePng(3000, 2000) });
      await p.getByRole('button', { name: 'Changer la photo' }).waitFor();
      const grande = p.locator('#photo-article');
      await p.waitForFunction(() => { const i = document.getElementById('photo-article'); return i && i.complete && i.naturalWidth > 0; });
      assert.deepStrictEqual(await grande.evaluate((i) => [i.naturalWidth, i.naturalHeight]), [1200, 800], 'grande réduite à 1 200 px');
      const art = (await appel(cfg, `/rest/v1/articles?select=id,photo&detail=eq.${encodeURIComponent(detail)}`, { qui: 'secret' })).data[0];
      const premiere = art.photo;
      assert.deepStrictEqual(await fichiersPhoto(art.id), [`${premiere}-v.jpg`, `${premiere}.jpg`].sort(), 'deux fichiers');

      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.getByLabel('Rechercher').fill(detail);
      const vignette = p.locator('.stock-article', { hasText: detail }).locator('img.vignette');
      await vignette.scrollIntoViewIfNeeded();
      await p.waitForFunction(() => { const i = document.querySelector('.stock-article img.vignette'); return i && i.complete && i.naturalWidth > 0; });
      assert.deepStrictEqual(await vignette.evaluate((i) => [i.naturalWidth, i.naturalHeight]), [200, 133], 'vignette de 200 px');

      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: detail }).click();
      await p.getByRole('button', { name: 'Changer la photo' }).waitFor();
      await p.locator('#choix-photo').setInputFiles({ name: 'haute.png', mimeType: 'image/png', buffer: imagePng(1000, 2500) });
      await p.waitForFunction(() => { const i = document.getElementById('photo-article'); return i && i.complete && i.naturalHeight === 1200; });
      const seconde = (await appel(cfg, `/rest/v1/articles?select=photo&id=eq.${art.id}`, { qui: 'secret' })).data[0].photo;
      assert.notStrictEqual(seconde, premiere);
      assert.deepStrictEqual(await fichiersPhotoAttendus(art.id, [`${seconde}-v.jpg`, `${seconde}.jpg`]), [`${seconde}-v.jpg`, `${seconde}.jpg`].sort(), 'anciens fichiers effacés');

      await p.getByRole('button', { name: 'Retirer la photo' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Retirer la photo ?');
      await dialogue(p).getByRole('button', { name: 'Retirer' }).click();
      await p.getByRole('button', { name: 'Ajouter une photo' }).waitFor();
      assert.strictEqual(await p.locator('#photo-article').count(), 0);
      assert.deepStrictEqual(await fichiersPhotoAttendus(art.id, []), [], 'fichiers effacés');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-15.6 / US-15.5 : envoi raté, message et article inchangé ; supprimer l'article efface sa photo`, { skip }, async () => {
    const lieu = `Photo ratée ${nav} ${S}`;
    const detail = `Gilet ${nav} ${S}`;
    const detail2 = `Bonnet ${nav} ${S}`;
    await enregistrerParApi({ lieu, prix_centimes: 400, articles: [{ categorie: 'Vêtements', detail, quantite: 1 }, { categorie: 'Vêtements', detail: detail2, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: detail }).click();
      await p.getByRole('button', { name: 'Ajouter une photo' }).waitFor();
      const art = (await appel(cfg, `/rest/v1/articles?select=id&detail=eq.${encodeURIComponent(detail)}`, { qui: 'secret' })).data[0];
      await p.route('**/storage/v1/object/photos/**', (r) => r.abort());
      await p.locator('#choix-photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: imagePng(800, 600) });
      await p.locator('#msg', { hasText: 'Photo non enregistrée' }).waitFor();
      assert.strictEqual(net(await p.locator('#msg').innerText()), 'Photo non enregistrée, réessaie');
      assert.ok(await p.getByRole('button', { name: 'Ajouter une photo' }).isEnabled(), 'on peut réessayer');
      assert.strictEqual((await appel(cfg, `/rest/v1/articles?select=photo&id=eq.${art.id}`, { qui: 'secret' })).data[0].photo, null);
      await p.unroute('**/storage/v1/object/photos/**');

      await p.locator('#choix-photo').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: imagePng(800, 600) });
      await p.getByRole('button', { name: 'Changer la photo' }).waitFor();
      assert.strictEqual((await fichiersPhoto(art.id)).length, 2);
      await p.getByRole('button', { name: 'Supprimer l\'article' }).click();
      await dialogue(p).getByRole('button', { name: 'Oui, supprimer' }).click();
      await p.getByRole('button', { name: 'Modifier l\'achat' }).waitFor();
      for (let i = 0; i < 20 && (await fichiersPhoto(art.id)).length; i += 1) await new Promise((ok) => setTimeout(ok, 250));
      assert.deepStrictEqual(await fichiersPhoto(art.id), [], 'photo effacée avec l\'article');

      // Supprimer l'achat efface les photos de ses articles (dossier de chaque article, RD-2).
      await p.locator('.article', { hasText: detail2 }).click();
      await p.locator('#choix-photo').setInputFiles({ name: 'c.png', mimeType: 'image/png', buffer: imagePng(800, 600) });
      await p.getByRole('button', { name: 'Changer la photo' }).waitFor();
      const art2 = (await appel(cfg, `/rest/v1/articles?select=id&detail=eq.${encodeURIComponent(detail2)}`, { qui: 'secret' })).data[0];
      assert.strictEqual((await fichiersPhoto(art2.id)).length, 2);
      await p.getByRole('button', { name: 'Retour' }).click();
      await p.getByRole('button', { name: 'Supprimer l\'achat' }).click();
      await dialogue(p).getByRole('button', { name: 'Oui, supprimer' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      for (let i = 0; i < 20 && (await fichiersPhoto(art2.id)).length; i += 1) await new Promise((ok) => setTimeout(ok, 250));
      assert.deepStrictEqual(await fichiersPhoto(art2.id), [], 'photo effacée avec l\'achat');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-15.6 / DC-106 RD-1 : réponse perdue après l'enregistrement de la photo, la photo est gardée`, { skip }, async () => {
    const lieu = `Photo perdue ${nav} ${S}`;
    const detail = `Écharpe ${nav} ${S}`;
    await enregistrerParApi({ lieu, prix_centimes: 400, articles: [{ categorie: 'Vêtements', detail, quantite: 1 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: detail }).click();
      await p.getByRole('button', { name: 'Ajouter une photo' }).waitFor();
      const art = (await appel(cfg, `/rest/v1/articles?select=id&detail=eq.${encodeURIComponent(detail)}`, { qui: 'secret' })).data[0];
      // La base enregistre, puis la réponse se perd (4G coupée).
      await p.route('**/rest/v1/rpc/poser_photo', async (r) => { await r.fetch(); await r.abort(); });
      await p.locator('#choix-photo').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: imagePng(800, 600) });
      await p.getByRole('button', { name: 'Changer la photo' }).waitFor();
      const photo = (await appel(cfg, `/rest/v1/articles?select=photo&id=eq.${art.id}`, { qui: 'secret' })).data[0].photo;
      assert.ok(photo, 'photo enregistrée');
      assert.deepStrictEqual(await fichiersPhoto(art.id), [`${photo}-v.jpg`, `${photo}.jpg`].sort(), 'ses fichiers sont gardés');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-2.12 / choix 70 : emplacement saisi sur la ligne, vu dans le stock et la fiche, proposé ensuite, corrigé`, { skip }, async () => {
    const lieu = `Grange emplacement ${nav} ${S}`;
    const detail = `Pull rayé ${nav} ${S}`;
    const place = `Carton 7 ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('4');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      const l1 = p.locator('.ligne').nth(0);
      await l1.getByLabel('Catégorie', { exact: true }).fill('Vêtements');
      await l1.getByLabel('Détail de l\'article').fill(detail);
      const champ = l1.getByLabel('Emplacement');
      assert.ok(await champ.getAttribute('list'), 'propose les emplacements déjà saisis');
      await champ.fill(place);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();

      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.getByLabel('Rechercher').fill(place);
      const ligne = p.locator('.stock-article', { hasText: detail });
      await ligne.waitFor();
      assert.match(net(await ligne.innerText()), new RegExp(`Emplacement : ${place}`));
      await ligne.click();
      await p.getByRole('button', { name: 'Enregistrer la vente' }).waitFor();
      assert.match(net(await p.locator('.rappel').innerText()), new RegExp(`Emplacement : ${place}`), 'vu au moment de vendre');
      await p.getByRole('button', { name: 'Annuler' }).click();
      await p.locator('#stock-resume').waitFor();

      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await ouvrirLot(p, lieu);
      await p.locator('.article', { hasText: detail }).click();
      await p.getByRole('button', { name: 'Modifier l\'article' }).waitFor();
      assert.match(net(await p.locator('#ecran').innerText()), new RegExp(`Emplacement : ${place}`), 'fiche');

      await p.getByRole('button', { name: 'Modifier l\'article' }).click();
      assert.strictEqual(await p.getByLabel('Emplacement').inputValue(), place);
      await p.getByLabel('Emplacement').fill(`Cave ${nav} ${S}`);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByRole('button', { name: 'Modifier l\'article' }).waitFor();
      assert.match(net(await p.locator('#ecran').innerText()), new RegExp(`Emplacement : Cave ${nav} ${S}`));

      // Proposé à la saisie suivante (après Rafraîchir, les listes sont relues).
      await p.getByRole('button', { name: 'Rafraîchir' }).click();
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      const dl = await p.locator('.ligne').nth(0).getByLabel('Emplacement').getAttribute('list');
      const proposes = await p.locator(`#${dl} option`).evaluateAll((o) => o.map((x) => x.value));
      assert.ok(proposes.includes(`Cave ${nav} ${S}`), 'emplacement proposé');
    } finally { await ctx.close(); }
  });
}

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-2.9 / US-2.10 / choix 66 : prix sur chaque ligne, prix payé calculé seul, prix d'un article modifiable`, { skip }, async () => {
    const lieu = `Ressourcerie ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      const l1 = p.locator('.ligne').nth(0);
      await l1.getByLabel('Catégorie', { exact: true }).fill('Vêtements');
      await l1.getByLabel('Quantité').fill('2');
      assert.strictEqual(await l1.getByLabel('Prix de l\'article').getAttribute('inputmode'), 'decimal');
      await l1.getByLabel('Prix de l\'article').fill('2,50');
      const prix = p.getByLabel('Prix payé');
      assert.strictEqual(net(await prix.inputValue()), '5,00', 'une ligne à prix : prix payé = 2 × 2,50');
      assert.ok(await prix.evaluate((x) => x.readOnly), 'prix payé calculé : pas à taper');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      const l2 = p.locator('.ligne').nth(1);
      await l2.getByLabel('Catégorie', { exact: true }).fill('Livres');
      assert.ok(!(await prix.evaluate((x) => x.readOnly)), 'une ligne sans prix : le prix payé se tape');
      await l2.getByLabel('Prix de l\'article').fill('2');
      assert.strictEqual(await prix.inputValue(), '7,00');
      await p.getByRole('button', { name: 'Enregistrer' }).click();

      const ligne = p.locator('.achat', { hasText: lieu });
      await ligne.waitFor();
      assert.match(net(await ligne.innerText()), /7,00 €/);
      await ligne.click();
      await p.locator('.article .cout').first().waitFor();
      assert.deepStrictEqual(await textes(p.locator('.article .cout')), ['2,50 €', '2,50 €', '2,00 €']);

      // US-2.10 : changer le prix du livre recalcule le lot.
      await p.locator('.article', { hasText: 'Livres' }).click();
      await p.getByRole('button', { name: 'Modifier l\'article' }).click();
      assert.strictEqual(await p.getByLabel('Prix de l\'article').inputValue(), '2,00');
      await p.getByLabel('Prix de l\'article').fill('9');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByRole('button', { name: 'Modifier l\'article' }).waitFor();
      assert.match(net(await p.locator('#ecran').innerText()), /coût 9,00 €/);
      const [a] = (await appel(cfg, `/rest/v1/achats?select=prix_centimes&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' })).data;
      assert.strictEqual(a.prix_centimes, 1400);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-2.10 / US-2.11 (CT-109 L2) : prix payé tapé avant les prix d'articles, repris dès qu'une ligne est sans prix ; dépassement refusé à l'écran`, { skip }, async () => {
    const lieu = `Depassement ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      const prix = p.getByLabel('Prix payé');
      await prix.fill('2');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      const l1 = p.locator('.ligne').nth(0);
      await l1.getByLabel('Catégorie', { exact: true }).fill('Vêtements');
      await l1.getByLabel('Prix de l\'article').fill('3');
      assert.strictEqual(net(await prix.inputValue()), '3,00', 'toutes les lignes à prix : somme');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.locator('.ligne').nth(1).getByLabel('Catégorie', { exact: true }).fill('Livres');
      assert.ok(!(await prix.evaluate((x) => x.readOnly)), 'une ligne sans prix : le prix payé se tape');
      assert.strictEqual(await prix.inputValue(), '2', 'le prix tapé revient, pas la somme calculée');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Les prix des articles dépassent le prix payé pour le lot').waitFor();
      const r = await appel(cfg, `/rest/v1/achats?select=id&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' });
      assert.deepStrictEqual(r.data, [], 'rien n\'est enregistré');
    } finally { await ctx.close(); }
  });
}

for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-14.1 / 14.3 / 14.5 / choix 69 : case « Consommables », lignes cachées et non envoyées, brouillon gardé, « consommables » dans la liste, pas d'ajout d'articles`, { skip }, async () => {
    const lieu = `Action ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      const caseC = p.getByLabel('Consommables (scotch, cartons, stylos…)');
      assert.strictEqual(await caseC.isChecked(), false, 'décochée au départ');
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('8,40');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Livres');
      await p.getByLabel('Prix de l\'article').fill('3');
      await caseC.check();
      assert.strictEqual(await p.locator('.ligne').isVisible(), false, 'lignes cachées');
      assert.strictEqual(await p.getByRole('button', { name: 'Ajouter une ligne' }).isVisible(), false);
      const prix = p.getByLabel('Prix payé');
      assert.ok(!(await prix.evaluate((x) => x.readOnly)), 'prix payé à taper');
      assert.strictEqual(await prix.inputValue(), '8,40', 'le prix tapé revient, pas la somme des lignes');
      // US-14.5 : le brouillon garde la case.
      await p.reload();
      await p.getByText('Brouillon retrouvé : vérifie puis enregistre').waitFor();
      assert.strictEqual(await p.getByLabel('Consommables (scotch, cartons, stylos…)').isChecked(), true, 'case gardée');
      assert.strictEqual(await p.locator('.ligne').isVisible(), false, 'lignes toujours cachées');
      assert.strictEqual(await p.getByLabel('Prix payé').inputValue(), '8,40');
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      const ligne = p.locator('.achat', { hasText: lieu });
      await ligne.locator('.consommables').waitFor();
      assert.strictEqual(await ligne.getByText('à trier').count(), 0);
      const [a] = (await appel(cfg, `/rest/v1/achats_resume?select=consommable,nb_articles,prix_centimes&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' })).data;
      assert.deepStrictEqual(a, { consommable: true, nb_articles: 0, prix_centimes: 840 }, 'lignes non envoyées');
      await ligne.click();
      await p.getByRole('button', { name: 'Modifier l\'achat' }).waitFor();
      assert.strictEqual(await p.getByRole('button', { name: 'Ajouter des articles' }).count(), 0, 'pas d\'ajout d\'articles');
      assert.strictEqual(await p.getByText('à trier').count(), 0);
    } finally { await ctx.close(); }
  });
}

// ---------- V1.2 : quitter une saisie sans la perdre (US-16, choix 75, DC-108) ----------
const bandeauSaisie = (p) => p.locator('#bandeau-saisie');
async function enHaut(p, form) {
  const a = await p.locator('#btn-annuler').boundingBox();
  const premier = await p.locator(`${form} input, ${form} select`).first().boundingBox();
  const enr = await p.locator(`${form} [type=submit]`).boundingBox();
  return a.y < premier.y && a.y < enr.y;
}
for (const nav of ['chromium', 'webkit']) {
  test(`[${nav}] US-16.1 / US-16.2 : « Annuler » en haut ; sans rien tapé il ferme, sinon « Abandonner la saisie ? »`, { skip }, async () => {
    const lieu = `Annuler ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').waitFor();
      assert.ok(await enHaut(p, '#f-saisie'), '« Annuler » au-dessus des champs et d\'« Enregistrer »');
      assert.strictEqual(await p.getByRole('button', { name: 'Annuler', exact: true }).count(), 1, 'un seul « Annuler »');
      await p.getByRole('button', { name: 'Annuler', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      assert.strictEqual(await dialogue(p).count(), 0, 'rien tapé : pas de question');

      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByRole('button', { name: 'Annuler', exact: true }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Abandonner la saisie ?');
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu, '« Non » garde la saisie');
      await p.getByRole('button', { name: 'Annuler', exact: true }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner' }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      assert.strictEqual(await bandeauSaisie(p).isVisible(), false, 'pas de bandeau après abandon');
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), '', 'brouillon effacé');
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-16.3 / US-16.4 / US-16.6 : changer d'onglet garde la saisie ; « Reprendre » ; une seule saisie à la fois`, { skip }, async () => {
    const lieu = `Onglet ${nav} ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('4');
      await p.getByRole('button', { name: 'Ajouter une ligne' }).click();
      await p.getByLabel('Catégorie', { exact: true }).fill('Puzzles');
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.locator('#stock-resume').waitFor();
      await bandeauSaisie(p).getByText('Saisie en cours').waitFor();
      await p.getByRole('button', { name: 'Listes', exact: true }).click();
      await bandeauSaisie(p).getByRole('button', { name: 'Reprendre' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu, 'saisie reprise telle quelle');
      assert.strictEqual(await p.getByLabel('Catégorie', { exact: true }).inputValue(), 'Puzzles');
      assert.strictEqual(await bandeauSaisie(p).isVisible(), false, 'pas de bandeau pendant la saisie');

      await p.getByRole('button', { name: 'Achats', exact: true }).click(); // on quitte la saisie par l'onglet
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Une saisie est déjà en cours : la reprendre ?');
      await dialogue(p).getByRole('button', { name: 'Reprendre' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual(await bandeauSaisie(p).isVisible(), false, 'bandeau parti après l\'enregistrement');
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1, 'enregistré une seule fois');

      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(`${lieu} bis`);
      await p.getByRole('button', { name: 'Comptes', exact: true }).click();
      await bandeauSaisie(p).getByText('Saisie en cours').waitFor();
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner et commencer' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), '', 'nouvelle saisie vide');
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await bandeauSaisie(p).isVisible(), false, 'rien tapé : pas de bandeau');
      assert.strictEqual((await achatsDuLieu(`${lieu} bis`)).length, 0);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] US-16.1 / US-16.5 : correction, « Annuler » en haut ; un onglet demande « Abandonner la correction ? »`, { skip }, async () => {
    const lieu = `Correction onglet ${nav} ${S}`;
    await enregistrerParApi({ lieu, prix_centimes: 300, articles: [{ categorie: 'Livres', quantite: 1 }] });
    const { ctx, page: p } = await ouvrirAchats(nav, lysCompte());
    try {
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Modifier l\'achat' }).click();
      await p.getByLabel('Lieu').waitFor();
      assert.ok(await enHaut(p, '#f-saisie'), '« Annuler » en haut aussi en correction');
      await p.getByRole('button', { name: 'Stock', exact: true }).click(); // rien changé : l'onglet s'ouvre
      await p.locator('#stock-resume').waitFor();
      await p.getByRole('button', { name: 'Achats', exact: true }).click();
      await ouvrirLot(p, lieu);
      await p.getByRole('button', { name: 'Modifier l\'achat' }).click();
      await p.getByLabel('Lieu').fill(`${lieu} changé`);
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      assert.strictEqual(await dialogue(p).locator('p').innerText(), 'Abandonner la correction ?');
      await dialogue(p).getByRole('button', { name: 'Non' }).click();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), `${lieu} changé`, '« Non » reste sur la correction');
      await p.getByRole('button', { name: 'Stock', exact: true }).click();
      await dialogue(p).getByRole('button', { name: 'Abandonner' }).click();
      await p.locator('#stock-resume').waitFor();
      assert.strictEqual(await bandeauSaisie(p).isVisible(), false, 'pas de brouillon pour une correction');
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1, 'rien enregistré');
    } finally { await ctx.close(); }
  });
}
