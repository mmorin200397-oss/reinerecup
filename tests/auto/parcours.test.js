// Tranche 1 : parcours dans la vraie page (Chromium et WebKit), contre le projet Supabase de DEV (DC-24).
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
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
});

// Une connexion par l'écran par compte et par navigateur, puis session réutilisée :
// Supabase limite le nombre de connexions par minute (réponse 429).
const sessions = {};
async function ouvrir(nav, compte) {
  const cle = compte && `${nav} ${compte.mail}`;
  const ctx = await navigateurs[nav].newContext(cle && sessions[cle] ? { ...MOBILE, storageState: sessions[cle] } : MOBILE);
  const page = await ctx.newPage();
  // Diagnostic : toute réponse en erreur et toute erreur de page sont journalisées.
  page.on('response', (r) => { if (r.status() >= 400) console.error(`[${nav}] ${r.status()} ${r.url().split('?')[0]}`); });
  page.on('pageerror', (x) => console.error(`[${nav}] erreur de page : ${x.message}`));
  await page.goto(BASE);
  if (compte) {
    if (!sessions[cle]) {
      await seConnecter(page, compte);
      await page.locator('#prenom').filter({ hasText: /\S/ }).waitFor();
      sessions[cle] = await ctx.storageState();
    }
    await page.getByRole('button', { name: 'Nouvel achat' }).waitFor();
  }
  return { ctx, page };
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
  const p = { id: require('node:crypto').randomUUID(), date_achat: '2026-12-11', paye_par: moi.id, articles: [], ...sur };
  const r = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: moi.jeton, methode: 'POST', corps: { p } });
  assert.strictEqual(r.status, 200, JSON.stringify(r.data));
}
const achatsDuLieu = async (lieu) =>
  (await appel(cfg, `/rest/v1/achats_resume?select=id,nb_articles&lieu=eq.${encodeURIComponent(lieu)}`, { qui: 'secret' })).data;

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
    const lys = await ouvrir(nav, lysCompte());
    const lea = await ouvrir(nav, cfg.comptes.lea);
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
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).click();
      await p.getByLabel('Lieu').fill(lieu);
      await p.getByLabel('Prix payé').fill('7');
      await ctx.setOffline(true);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.getByText('Pas de réseau, réessaie').waitFor();
      assert.strictEqual(await p.getByLabel('Lieu').inputValue(), lieu);
      await ctx.setOffline(false);
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : retour dans l'appli recharge la liste ; texte piégé affiché tel quel`, { skip }, async () => {
    const lieu = `<b>piège</b> "${nav}" ${S}`;
    const { ctx, page: p } = await ouvrir(nav, cfg.comptes.lea);
    try {
      await p.getByRole('button', { name: 'Nouvel achat' }).waitFor();
      const lys = await lysApi();
      const r = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: lys.jeton, methode: 'POST',
        corps: { p: { id: require('node:crypto').randomUUID(), date_achat: '2026-12-11', lieu, prix_centimes: 300, paye_par: lys.id, articles: [] } } });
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
    const mesurer = (p) => p.evaluate(() => [...document.querySelectorAll('button, input, select, textarea, .achat, .article, p, label')]
      .filter((e) => e.offsetParent !== null)
      .map((e) => { const r = e.getBoundingClientRect(); const cible = e.matches('button, input, select, textarea, .achat');
        return { quoi: e.outerHTML.slice(0, 60), h: r.height, w: r.width, f: parseFloat(getComputedStyle(e).fontSize), cible }; })
      .filter((m) => (m.cible && (m.h < 44 || m.w < 44)) || m.f < 16));
    const anonyme = await ouvrir(nav);
    try { assert.deepStrictEqual(await mesurer(anonyme.page), [], 'écran de connexion'); } finally { await anonyme.ctx.close(); }
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : un rechargement lent n'efface pas une saisie commencée`, { skip }, async () => {
    const lieu = `Saisie lente ${nav} ${S}`;
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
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

  test(`[${nav}] DC-19 : « Voir plus » affiche les 50 achats suivants`, { skip }, async () => {
    const lys = await lysApi();
    const marque = `Pagination ${nav} ${S}`;
    await Promise.all(Array.from({ length: 51 }, (_, k) => enregistrerParApi({ lieu: `${marque} n${k}`, prix_centimes: 100, date_achat: '2000-01-01' }, lys)));
    const { ctx, page: p } = await ouvrir(nav, lysCompte());
    try {
      await p.locator('.achat').first().waitFor();
      assert.strictEqual(await p.locator('.achat').count(), 50);
      await p.getByRole('button', { name: 'Voir plus' }).click();
      await p.locator('.achat').nth(50).waitFor();
      assert.ok(await p.locator('.achat').count() >= 51);
    } finally { await ctx.close(); }
  });
}
