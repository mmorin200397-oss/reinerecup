// Tranches 1 et 2 : parcours dans la vraie page (Chromium et WebKit), contre le projet Supabase de DEV (DC-24).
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
  const p = { id: require('node:crypto').randomUUID(), date_achat: '2026-12-11', paye_par: moi.id, articles: [], ...sur };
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
      await p.getByRole('button', { name: 'Enregistrer' }).click();
      await p.locator('.achat', { hasText: lieu }).waitFor();
      assert.strictEqual((await achatsDuLieu(lieu)).length, 1);
    } finally { await ctx.close(); }
  });

  test(`[${nav}] DC-19 : retour dans l'appli recharge la liste ; texte piégé affiché tel quel`, { skip }, async () => {
    const lieu = `<b>piège</b> "${nav}" ${S}`;
    const { ctx, page: p } = await ouvrirAchats(nav, cfg.comptes.lea);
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
      await p.getByRole('button', { name: 'Enregistrer la vente' }).click();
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
}
