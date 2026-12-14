// CT-85 L2 (suite) : appuis rapprochés à 0, 30, 80, 150 ms d'intervalle (souris réelle) et deux clics JavaScript dans le même instant.
'use strict';
const X = require('./lot7-lib.js');
(async () => {
  const o = await X.ouvrirExport('lys'); const p = o.page; const R = { essais: {} };
  const dls = []; p.on('download', (d) => { dls.push(d.suggestedFilename()); });
  await p.route('**/rest/v1/**', async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
  const b = p.locator('[data-export=articles]');
  const pos = await b.boundingBox(); const x = pos.x + pos.width / 2, y = pos.y + pos.height / 2;
  for (const ecart of [0, 30, 80, 150, 300]) {
    dls.length = 0;
    await p.mouse.click(x, y); if (ecart) await p.waitForTimeout(ecart); await p.mouse.click(x, y);
    await X.attendre(p, 5000);
    R.essais[`souris_ecart_${ecart}ms`] = { fichiers: dls.length, bouton_final: await b.evaluate((e) => ({ disabled: e.disabled, texte: e.innerText.trim() })) };
  }
  dls.length = 0;
  R.essais.js_deux_clics_meme_instant = { retour: await b.evaluate((e) => { e.click(); const apres1 = e.disabled; e.click(); return { disabled_apres_1er_clic_synchrone: apres1 }; }) };
  await X.attendre(p, 5000); R.essais.js_deux_clics_meme_instant.fichiers = dls.length;
  dls.length = 0;
  await p.unroute('**/rest/v1/**');
  R.erreurs = o.erreurs; await o.fermer();
  console.log(X.r.ecrire('CT-85-L2-ecarts-resultats.json', R)); console.log(JSON.stringify(R, null, 1));
})().catch((e) => { console.error(e); process.exit(1); });
