// Mesure de volume EG-1 / EG-2 (CONCEPTION.md, tranche 2) sur le projet Supabase de DEV uniquement.
// Crée 500 achats, 5 000 articles, 3 000 ventes inventés (lieu marqué VOL-xxx), mesure dans Chromium
// en 4G lente simulée, puis nettoie tout ce qui porte la marque, même en cas d'erreur.
// Usage : node outils/mesure-volume.js   (environ 2 min ; nettoie tout à la fin, même en cas d'erreur)
//         node outils/mesure-volume.js --preuve-restauration   (tranche 8 : preuve de restauration et export au volume, seul sur le dev)
const path = require('node:path');
const crypto = require('node:crypto');
const racine = path.resolve(__dirname, '..');
const { demarrer } = require(path.join(racine, 'tests/serveur.js'));
const { configDev, appel, connecter } = require(path.join(racine, 'tests/supabase-dev.js'));
const pw = require(path.join(path.dirname(process.execPath), 'node_modules/@playwright/cli/node_modules/playwright'));

const cfg = configDev();
if (cfg.raison) { console.error('Config dev incomplète :', cfg.raison); process.exit(1); }
const M = `VOL-${Date.now().toString(36)}`;
const PORT = 3224;
// 4G « lente » de Lighthouse (mobile) : 150 ms d'aller-retour, 1,6 Mbit/s descendant, 750 kbit/s montant.
const RESEAU = { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 };
const N_ACHATS = 500, PAR_ACHAT = 10, N_VENTES = 3000, N_MESURES = 5;

let deadlocks = 0;
const hasard = (n) => Math.floor(Math.random() * n);
const jour = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const ecart = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
async function parLots(elements, taille, f) {
  for (let i = 0; i < elements.length; i += taille) await Promise.all(elements.slice(i, i + taille).map(f));
}
async function rpc(nom, p, jeton) {
  for (let essai = 0; ; essai++) {
    const r = await appel(cfg, `/rest/v1/rpc/${nom}`, { qui: jeton, methode: 'POST', corps: { p } });
    if (r.status === 200) return r.data;
    if (essai >= 6) throw new Error(`${nom} : ${r.status} ${JSON.stringify(r.data)}`);
    if (r.data && r.data.code === "40P01") deadlocks++;
    await new Promise((ok) => setTimeout(ok, 200 * (essai + 1)));
  }
}

async function nettoyer() {
  const r = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${M}*`, { qui: 'secret' });
  const ids = (r.data || []).map((a) => a.id);
  for (let i = 0; i < ids.length; i += 40) {
    const liste = ids.slice(i, i + 40).join(',');
    const arts = ((await appel(cfg, `/rest/v1/articles?select=id&achat_id=in.(${liste})`, { qui: 'secret' })).data || []).map((x) => x.id);
    for (let j = 0; j < arts.length; j += 200) {
      await appel(cfg, `/rest/v1/sorties?article_id=in.(${arts.slice(j, j + 200).join(',')})`, { qui: 'secret', methode: 'DELETE' });
    }
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
  }
  const reste = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${M}*`, { qui: 'secret' });
  return { supprimes: ids.length, restants: (reste.data || []).length };
}

async function main() {
  const t = Date.now();
  const lys = await connecter(cfg, cfg.comptes.lys);
  const cats = ((await appel(cfg, '/rest/v1/categories?select=nom', { qui: 'secret' })).data || []).map((c) => c.nom);
  if (!cats.length) throw new Error('aucune catégorie en base');

  // 1. Achats et articles, dates étalées sur 3 ans.
  const achats = Array.from({ length: N_ACHATS }, (_, i) => ({
    id: crypto.randomUUID(), date_achat: jour(hasard(3 * 365)), lieu: `Lot ${i} ${M}`, prix_centimes: 1000 + hasard(9000), paye_par: lys.id,
    articles: Array.from({ length: PAR_ACHAT }, (_, k) => ({ categorie: cats[hasard(cats.length)], detail: `Article ${i}-${k} ${M}` })),
  }));
  await parLots(achats, 4, (p) => rpc('enregistrer_achat', p, lys.jeton));
  console.log(`achats créés : ${N_ACHATS} (${N_ACHATS * PAR_ACHAT} articles) en ${Math.round((Date.now() - t) / 1000)} s`);

  // 2. Ventes sur 3 000 articles tirés au hasard, date entre l'achat et aujourd'hui.
  const dateDe = new Map(achats.map((a) => [a.id, a.date_achat]));
  const arts = [];
  for (let i = 0; i < achats.length; i += 40) {
    const liste = achats.slice(i, i + 40).map((a) => a.id).join(',');
    arts.push(...((await appel(cfg, `/rest/v1/articles?select=id,achat_id&achat_id=in.(${liste})`, { qui: 'secret' })).data || []));
  }
  arts.sort(() => Math.random() - 0.5);
  const ventes = arts.slice(0, N_VENTES).map((a) => ({
    id: crypto.randomUUID(), article_id: a.id, motif: 'vendu', date_sortie: jour(hasard(ecart(dateDe.get(a.achat_id), jour(0)) + 1)),
    prix_centimes: 100 + hasard(4000), frais_centimes: hasard(3) ? 0 : hasard(500), encaisse_par: lys.id,
  }));
  await parLots(ventes, 4, (p) => rpc('enregistrer_sortie', p, lys.jeton));
  console.log(`interblocages (deadlock) rencontrés puis réessayés : ${deadlocks}`);
  console.log(`ventes créées : ${ventes.length} en ${Math.round((Date.now() - t) / 1000)} s au total`);

  if (process.argv.includes('--preuve-restauration')) return preuveAuVolume();
  // 3. Mesures dans Chromium, 4G lente, cache vide à chaque ouverture.
  const serveur = await demarrer(PORT);
  const nav = await pw.chromium.launch();
  const MOBILE = { viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true };
  try {
    const c0 = await nav.newContext(MOBILE);
    const p0 = await c0.newPage();
    await p0.goto(`http://127.0.0.1:${PORT}/`);
    await p0.getByLabel('Mail').fill(cfg.comptes.lys.mail);
    await p0.getByLabel('Mot de passe').fill(cfg.comptes.lys.mdp);
    await p0.getByRole('button', { name: 'Se connecter' }).click();
    await p0.locator('.stock-article').first().waitFor({ timeout: 60000 });
    const session = await c0.storageState();
    await c0.close();

    const ouvertures = [];
    let dernier;
    for (let i = 0; i < N_MESURES; i++) {
      const ctx = await nav.newContext({ ...MOBILE, storageState: session });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Network.enable');
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
      await cdp.send('Network.emulateNetworkConditions', RESEAU);
      const detail = [];
      page.on('requestfinished', async (r) => {
        const tm = r.timing(); const s = await r.sizes().catch(() => ({}));
        detail.push({ url: r.url().replace(/\?.*/, '').replace(/^https?:\/\/[^/]+/, ''), debut: tm.startTime, fin: tm.startTime + tm.responseEnd,
          ko: Math.round(((s.responseBodySize || 0) + (s.responseHeadersSize || 0)) / 1024) });
      });
      const t0 = Date.now();
      await page.goto(`http://127.0.0.1:${PORT}/`);
      await page.locator('.stock-article').first().waitFor({ timeout: 60000 });
      ouvertures.push(Date.now() - t0);
      if (i === 0) {
        await page.waitForTimeout(500);
        const t00 = Math.min(...detail.map((d) => d.debut));
        for (const d of detail.sort((a, b) => a.debut - b.debut)) {
          console.log(`   ${String(Math.round(d.debut - t00)).padStart(5)} -> ${String(Math.round(d.fin - t00)).padStart(5)} ms  ${String(d.ko).padStart(4)} Ko  ${d.url}`);
        }
      }
      const resume = (await page.locator('#stock-resume').innerText()).replace(/\s+/g, ' ');
      const cartes = await page.locator('.stock-article').count();
      console.log(`ouverture ${i + 1} : ${ouvertures[i]} ms · « ${resume} » · ${cartes} cartes dessinées`);
      if (dernier) await dernier.ctx.close();
      dernier = { ctx, page };
    }

    // 4. Une vente dans la dernière page ouverte (toujours en 4G lente).
    const { page } = dernier;
    let rpcMs = null;
    page.on('requestfinished', (r) => {
      if (r.url().includes('/rpc/enregistrer_sortie')) { const tm = r.timing(); rpcMs = Math.round(tm.responseEnd - tm.requestStart); }
    });
    await page.locator('.stock-article').first().click();
    await page.getByLabel('Prix de vente').fill('5');
    const fin = page.waitForResponse((r) => r.url().includes('/articles_etat') && r.request().method() === 'GET', { timeout: 60000 });
    const tv = Date.now();
    await page.getByRole('button', { name: 'Enregistrer la vente' }).click();
    await page.getByRole('status').filter({ hasText: 'Vendu' }).waitFor({ timeout: 30000 });
    const bandeauMs = Date.now() - tv;
    await fin; await page.waitForLoadState('networkidle');
    const rechargeMs = Date.now() - tv;
    const pire = Math.max(...ouvertures);
    console.log('---');
    console.log(`EG-2 ouverture jusqu'à la liste du stock : ${ouvertures.join(', ')} ms ; pire ${pire} ms : ${pire < 3000 ? 'OK (< 3 s)' : 'KO (>= 3 s)'}`);
    console.log(`EG-2 enregistrement (appel enregistrer_sortie seul) : ${rpcMs} ms : ${rpcMs !== null && rpcMs < 2000 ? 'OK (< 2 s)' : 'KO'}`);
    console.log(`info : bandeau affiché ${bandeauMs} ms après le clic ; stock rechargé ${rechargeMs} ms après le clic`);
  } finally {
    await nav.close();
    serveur.close();
  }
}

// Tranche 8 (RD-7) : preuve de restauration et export « Articles » au volume EG-1, à la place des mesures EG-2.
async function preuveAuVolume() {
  const { execFileSync } = require('node:child_process');
  execFileSync(process.execPath, [path.join(racine, 'outils/preuve-restauration.js')], { stdio: 'inherit' });
  const serveur = await demarrer(PORT);
  const nav = await pw.chromium.launch();
  try {
    const p = await (await nav.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true })).newPage();
    await p.goto(`http://127.0.0.1:${PORT}/`);
    await p.getByLabel('Mail').fill(cfg.comptes.lys.mail);
    await p.getByLabel('Mot de passe').fill(cfg.comptes.lys.mdp);
    await p.getByRole('button', { name: 'Se connecter' }).click();
    await p.locator('#stock-resume').waitFor({ timeout: 60000 });
    await p.locator('#onglets').getByRole('button', { name: 'Bilan', exact: true }).click();
    await p.getByRole('button', { name: 'Exporter', exact: true }).click();
    const t0 = Date.now();
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.locator('#export').getByRole('button', { name: 'Articles', exact: true }).click()]);
    const taille = require('node:fs').statSync(await dl.path()).size;
    const lignes = require('node:fs').readFileSync(await dl.path(), 'utf8').split('\r\n').length - 2;
    console.log(`export « Articles » : ${lignes} lignes, ${(taille / 1e6).toFixed(2)} Mo, en ${Date.now() - t0} ms (réseau du PC, sans 4G simulée)`);
  } finally {
    await nav.close();
    serveur.close();
  }
}

main()
  .catch((e) => { console.error('ERREUR :', e.message); process.exitCode = 1; })
  .finally(async () => { const n = await nettoyer(); console.log(`nettoyage : ${n.supprimes} achats supprimés, ${n.restants} restants`); });
