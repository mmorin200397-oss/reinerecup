'use strict';
const L = require('./lot6-lib.js');
(async () => {
  const R = { debut: L.iso() };
  R.verif_depart = L.restaurer('JRF-lot6-ct54.json');
  R.totaux = await L.totaux();
  for (const c of ['lys', 'lea']) {
    const o = await L.ouvrir(c); const p = o.page;
    R[c] = {};
    R[c].onglets = await p.evaluate(() => [...document.querySelectorAll('nav button, [role=tab], header button, footer button')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()));
    R[c].ordre_x = await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /^(Stock|Achats|Listes|Comptes|Bilan)$/.test(b.innerText.trim())).map((b) => [b.innerText.trim(), Math.round(b.getBoundingClientRect().x)]));
    await L.allerComptes(p);
    R[c].ecran = await L.ecran(p); R[c].phrase = L.phrase(R[c].ecran); R[c].boutons = await L.boutons(p);
    R[c].preuve = await L.r.preuve(p, `CT-54-${c}`);
    R[c].erreurs = o.erreurs; R[c].navigateur = o.navigateur; await o.fermer();
  }
  R.fin = L.iso();
  console.log(L.r.ecrire('CT-54-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 5000));
})().catch((e) => { console.error(e); process.exit(1); });
