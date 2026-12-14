// CT-56 : suite de CT-55 (B0 + séquence, dette « Léa doit 2,50 € à Lys »). Léa connectée.
'use strict';
const L = require('./lot6-lib.js');
const parisAujourdhui = () => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const essai = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
(async () => {
  const T = await L.jetons(); const R = { debut: L.iso(), jour_paris: parisAujourdhui() };
  R.depart = { reglements: (await L.reglements()).length, totaux: await L.totaux() };
  const o = await L.ouvrir('lea'); const p = o.page; const dialogues = []; p.on('dialog', (d) => { dialogues.push(d.type() + ': ' + d.message()); d.dismiss(); });
  await L.allerComptes(p); R.avant = await L.ecran(p);
  await essai(R, 'L1_L2_confirmation', async () => { await p.locator('#btn-regler').click(); await L.attendre(p, 600); return { ecran: await L.ecran(p), boutons: await L.boutons(p), preuve: await L.r.preuve(p, 'CT-56-confirmation'), champs_saisie: await p.evaluate(() => [...document.querySelectorAll('input,textarea,select')].filter((e) => e.offsetParent).map((e) => e.name || e.id || e.type)) }; });
  await essai(R, 'L3_non', async () => { await p.getByRole('button', { name: /^Non/ }).first().click(); await L.attendre(p, 700); return { ecran: await L.ecran(p), reglements: (await L.reglements()).length }; });
  await essai(R, 'L3_oui', async () => { await p.locator('#btn-regler').click(); await L.attendre(p, 600); await p.getByRole('button', { name: /^Oui/ }).first().click(); await L.attendre(p, 1500); return { ecran: await L.ecran(p), preuve: await L.r.preuve(p, 'CT-56-apres-oui'), reglements: await L.reglements(), qui: T.lea.id + ' = Léa ; ' + T.lys.id + ' = Lys' }; });
  await essai(R, 'L4_reload', async () => { await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); return await L.ecran(p); });
  await essai(R, 'L5_achat_lea_1eur', async () => { const a = await L.achat(T, 'lea', 100, { avecArticle: true }); await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); return { api: a.status, ecran: await L.ecran(p), preuve: await L.r.preuve(p, 'CT-56-etape5') }; });
  // étape 6 : corriger le prix de l'achat X (100,00 -> 90,00) par l'écran
  await essai(R, 'L6_correction', async () => {
    await L.aller(p, 'Achats'); const b = p.locator('button', { hasText: /100,00/ }).first(); const trouve = await b.count(); await b.click(); await L.attendre(p, 800);
    const fiche = await L.ecran(p); await p.locator('button', { hasText: /Modifier l.achat/ }).first().click(); await L.attendre(p, 600);
    await p.locator('form [name=prix]').first().fill('90,00'); await p.locator('form button[type=submit]').click(); await L.attendre(p, 1700);
    const apres = await L.ecran(p); await L.allerComptes(p); return { trouve, fiche, apres_enregistrement: apres, comptes: await L.ecran(p), preuve: await L.r.preuve(p, 'CT-56-etape6'), reglements: (await L.reglements()).length, totaux: await L.totaux() };
  });
  R.dialogues = dialogues; R.erreurs = o.erreurs; R.fin = L.iso(); await o.fermer();
  console.log(L.r.ecrire('CT-56-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 7000));
})().catch((e) => { console.error(e); process.exit(1); });
