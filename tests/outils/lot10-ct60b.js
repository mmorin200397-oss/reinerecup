'use strict';
// CT-60 L2, L4, L6 rejoués (la 1re passe avait mal ciblé l'écran) + capture complète du Bilan (CD-46). Départ JR-F.
const K = require('./lot10-lib.js'); const { r, ecran, boutons, attendre, aller, champs, compter, lignesMsg, restaurer } = K;
const R = {};
(async () => {
  R.depart = restaurer('JRF-lot10-ct60b-depart.json'); const o = await r.ouvrir({ compte: 'lys' }); const p = o.page;
  const cycle = async (nom, sel, preparer) => { const t = {}; await preparer(); t.champsAvant = await champs(p); t.avant = await compter();
    const s = () => p.locator(sel).first(); await o.ctx.setOffline(true); await s().click(); await attendre(p, 3000);
    t.msg1 = await lignesMsg(p); t.boutons1 = await boutons(p); t.ecran1 = (await ecran(p)).slice(0, 10);
    for (let i = 0; i < 3; i++) { await p.locator('button', { hasText: /Réessayer/ }).first().click().catch((e) => { t.err = String(e.message).slice(0, 80); }); await attendre(p, 2500); }
    t.champsIntacts = JSON.stringify(await champs(p)) === JSON.stringify(t.champsAvant); t.msg3 = await lignesMsg(p); t.pendant = await compter().catch(() => 'illisible');
    await o.ctx.setOffline(false); await attendre(p, 500); await p.locator('button', { hasText: /Réessayer/ }).first().dblclick().catch((e) => { t.errDbl = String(e.message).slice(0, 80); }); await attendre(p, 4000);
    t.apres = await compter(); t.ecranFin = (await ecran(p)).slice(0, 12); R[nom] = t; await K.vide(p); };
  const essais = {
    L2: ['form button[type=submit]', async () => { await aller(p, 'Achats'); await p.getByText('12/01/2026').first().click(); await attendre(p, 900); await p.locator('#btn-ajouter').click(); await attendre(p, 800); await p.locator('#btn-ligne').click(); await attendre(p, 500); await p.locator('form [name=categorie]').first().fill('Livres'); }],
    L4: ['form button[type=submit]', async () => { await aller(p, 'Stock'); await p.locator('button', { hasText: 'Livres › BD · Dupuis' }).filter({ hasText: '15/06/2026' }).first().click(); await attendre(p, 900); await p.getByRole('button', { name: 'Donné', exact: true }).click(); await attendre(p, 300); }],
    L6: ['#conf-oui', async () => { await aller(p, 'Comptes'); await attendre(p, 800); await p.locator('#btn-regler').click(); await attendre(p, 800); }],
  };
  for (const [k, [sel, prep]] of Object.entries(essais)) { try { await cycle(k, sel, prep); } catch (e) { R[k] = { exception: String(e.message).slice(0, 300), ecran: (await ecran(p).catch(() => [])).slice(0, 15) }; await o.ctx.setOffline(false); await K.vide(p).catch(() => {}); } }
  R.reglementsFin = (await K.S(K.cfg, '/rest/v1/reglements?select=montant_centimes,cree_le&limit=50')).data;
  // Bilan : écran complet
  await aller(p, 'Bilan'); await attendre(p, 1200); await p.screenshot({ path: require('node:path').join(r.PREUVES, 'CT-64-bilan-page-complete.png'), fullPage: true, mask: [p.locator('input')] });
  R.bilanBas = await p.evaluate(() => { const els = [...document.querySelectorAll('svg')].filter((s) => s.getBoundingClientRect().width > 100); return els.map((s) => ({ w: Math.round(s.getBoundingClientRect().width), h: Math.round(s.getBoundingClientRect().height), titre: (s.previousElementSibling && s.previousElementSibling.innerText || s.parentElement.innerText || '').slice(0, 80) })); });
  await p.getByRole('button', { name: /^Statistiques$/ }).click(); await attendre(p, 1500); R.statsSvg = await p.evaluate(() => [...document.querySelectorAll('svg')].map((s) => Math.round(s.getBoundingClientRect().width) + 'x' + Math.round(s.getBoundingClientRect().height))); R.statsBas = (await ecran(p)).slice(-12);
  R.erreurs = o.erreurs.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)); await o.fermer();
  R.fin = restaurer('JRF-lot10-ct60b-fin.json'); console.log(r.ecrire('CT-60b-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 6500));
})().catch((e) => { console.error(e); process.exit(1); });
