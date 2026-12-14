'use strict';
// CT-60 : échec d'enregistrement, « Réessayer » une seule fois, six lignes. Départ JR-F. Hors ligne par context.setOffline.
const K = require('./lot10-lib.js'); const { r, ecran, boutons, attendre, aller, champs, compter, lignesMsg, restaurer } = K;
const R = {};
const sub = (p) => p.locator('form button[type=submit]').first();
async function cycle(o, nom, preparer) {
  const p = o.page; const t = { };
  await preparer(p); t.champsAvant = await champs(p); t.avant = await compter();
  await o.ctx.setOffline(true); await sub(p).click(); await attendre(p, 3000);
  t.msgEchec1 = await lignesMsg(p); t.boutonApresEchec = (await sub(p).innerText().catch(() => 'absent')).trim(); t.champsApresEchec = await champs(p); t.saisieIntacte = JSON.stringify(t.champsAvant) === JSON.stringify(t.champsApresEchec);
  for (let i = 0; i < 3; i++) { await sub(p).click().catch(() => {}); await attendre(p, 2500); }
  t.msgApres3 = await lignesMsg(p); t.boutonApres3 = (await sub(p).innerText().catch(() => 'absent')).trim(); t.champsApres3 = JSON.stringify(await champs(p)) === JSON.stringify(t.champsAvant); t.pendantCoupure = await compter().catch(() => 'illisible');
  await o.ctx.setOffline(false); await attendre(p, 500); await sub(p).dblclick().catch((e) => { t.dblErr = String(e.message).slice(0, 100); }); await attendre(p, 4000);
  t.apres = await compter(); t.ecranFin = (await ecran(p)).slice(0, 14); R[nom] = t;
  await K.vide(p);
}
(async () => {
  R.depart = restaurer('JRF-lot10-ct60-depart.json'); const o = await r.ouvrir({ compte: 'lys' }); o.dialogues = []; o.page.on('dialog', (d) => { o.dialogues.push(d.message()); d.accept(); }); const p = o.page;
  const vente = async (art, motif) => { await aller(p, 'Stock'); await p.locator('button', { hasText: art }).first().click(); await attendre(p, 900); if (motif === 'Donné') await p.getByRole('button', { name: 'Donné', exact: true }).click(); else await p.locator('input[name=prix]').fill('4,00'); await attendre(p, 300); };
  const lignes = {
    L1: async () => { await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); await p.locator('form [name=prix]').first().fill('10'); for (let i = 0; i < 2; i++) await p.locator('#btn-ligne').click(); await attendre(p, 400); const c = p.locator('form [name=categorie]'); await c.nth(0).fill('Livres'); await c.nth(1).fill('Puzzles'); },
    L2: async () => { await aller(p, 'Achats'); await p.getByText('12/01/2026').first().click(); await attendre(p, 900); await p.locator('#btn-ajouter').click(); await attendre(p, 800); R.L2form = await champs(p); const c = p.locator('form [name=categorie]'); await c.first().fill('Livres'); },
    L3: async () => { await vente('Le petit ours brun', 'vendu'); },
    L4: async () => { await aller(p, 'Stock'); await p.locator('button', { hasText: 'Livres › BD · Dupuis' }).filter({ hasText: '15 jours' }).first().click(); await attendre(p, 900); await p.getByRole('button', { name: 'Donné', exact: true }).click(); await attendre(p, 300); },
    L5: async () => { await aller(p, 'Achats'); await p.getByText('15/06/2026').first().click(); await attendre(p, 900); await p.locator('#btn-modifier').click(); await attendre(p, 800); await p.locator('form [name=prix]').first().fill('11'); },
    L6: async () => { await aller(p, 'Comptes'); await attendre(p, 800); await p.locator('#btn-regler').click(); await attendre(p, 800); R.L6form = await champs(p); R.L6boutons = await boutons(p); },
  };
  for (const [k, f] of Object.entries(lignes)) { try { await cycle(o, k, f); } catch (e) { R[k] = { exception: String(e.message).slice(0, 300), ecran: (await ecran(p).catch(() => [])).slice(0, 15) }; await o.ctx.setOffline(false); await K.vide(p).catch(() => {}); } }
  // graphiques du Bilan (CD-46)
  await aller(p, 'Bilan'); await attendre(p, 1000); R.graphiquesBilan = await p.evaluate(() => [...document.querySelectorAll('svg')].map((s) => { const b = s.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)}`; }));
  R.dialogues = o.dialogues; R.erreurs = o.erreurs; await r.preuve(p, 'CT-60-fin'); await o.fermer();
  R.fin = restaurer('JRF-lot10-ct60-fin.json'); console.log(r.ecrire('CT-60-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
