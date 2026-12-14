// CT-85 L1 approfondi : réseau coupé, observation de l'écran pendant 30 s, puis retour du réseau.
'use strict';
const X = require('./lot7-lib.js');
(async () => {
  const o = await X.ouvrirExport('lys'); const p = o.page; const R = { journal: [] };
  const dls = []; p.on('download', (d) => dls.push({ nom: d.suggestedFilename(), t: Date.now() - t0 }));
  const t0 = Date.now(); const reqs = []; p.on('requestfailed', (r) => reqs.push({ url: r.url().split('?')[0].split('/').pop(), t: Date.now() - t0, raison: r.failure() && r.failure().errorText }));
  await o.ctx.setOffline(true);
  await p.locator('[data-export=achats]').click({ noWaitAfter: true });
  for (let i = 0; i < 12; i++) { await X.attendre(p, 2500); R.journal.push({ t: Date.now() - t0, bouton: await p.locator('[data-export=achats]').evaluate((b) => ({ disabled: b.disabled, texte: b.innerText.trim() })), texte: (await X.ecran(p)).filter((l) => /Préparation|erreur|impossible|réseau|connexion|échec|Réessaie/i.test(l)) }); }
  R.fichiers_pendant_coupure = dls.slice(); R.requetes_echouees = reqs; R.dialogues = o.dialogues.slice(); R.preuve30s = await X.r.preuve(p, 'CT-85-L1-apres-30s');
  await o.ctx.setOffline(false); await X.attendre(p, 6000);
  R.apres_retour_reseau = { fichiers_spontanes: dls.slice(R.fichiers_pendant_coupure.length), bouton: await p.locator('[data-export=achats]').evaluate((b) => ({ disabled: b.disabled, texte: b.innerText.trim() })), texte: (await X.ecran(p)).slice(3) };
  R.erreurs = o.erreurs; await o.fermer();
  console.log(X.r.ecrire('CT-85-L1-observation-30s.json', R)); console.log(JSON.stringify({ ...R, journal: R.journal.filter((_, i) => i % 3 === 2 || i === 0) }, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
