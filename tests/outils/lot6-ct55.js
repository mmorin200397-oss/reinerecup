// CC-2 puis CT-55 (même séquence, B0 restauré avant chacune). L'état de fin de CT-55 sert de départ à CT-56.
'use strict';
const L = require('./lot6-lib.js');
const { execFileSync } = require('node:child_process'); const path = require('node:path');
const b0 = () => { execFileSync(process.execPath, [path.join(L.r.RACINE, 'outils', 'restauration.js'), path.join(L.r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' }); };
const lire = async (p) => { await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); return L.phrase(await L.ecran(p)); };
async function sequence(nom, o, T) {
  const R = { debut: L.iso() }; const p = o.page; R.etats = [];
  b0(); R.depart = { achats: (await L.S(L.cfg, '/rest/v1/achats?select=id')).data.length, reglements: (await L.reglements()).length, totaux: await L.totaux() };
  const pas = async (ligne, f) => { const rep = await f(); R.etats.push({ ligne, api: rep, ecran_lea: await lire(p) }); };
  let X, Y, Z;
  await pas('L1 Lys achète 100,00 (X)', async () => { const a = await L.achat(T, 'lys', 10000, { avecArticle: true }); X = (await L.articleDe(a.id))[0].id; return a.status; });
  await pas('L2 Léa achète 40,00 (Y)', async () => { const a = await L.achat(T, 'lea', 4000, { avecArticle: true }); Y = (await L.articleDe(a.id))[0].id; return a.status; });
  await pas('L3 vente X 30,00 frais 5,00 par Lys', async () => (await L.vente(T, X, 'lys', 3000, 500)).status);
  R.encaisse_net_lys_apres_L3 = (await L.totaux()).find((t) => t.profil === T.lys.id).encaisse_centimes;
  await pas('L4 vente Y 20,00 frais 0 par Lys', async () => (await L.vente(T, Y, 'lys', 2000, 0)).status);
  await pas('L5 Léa achète 10,00 (Z)', async () => { const a = await L.achat(T, 'lea', 1000, { avecArticle: true }); Z = (await L.articleDe(a.id))[0].id; return a.status; });
  await pas('L6 sortie de Z Donné', async () => (await L.vente(T, Z, 'lys', 0, 0, 'donne')).status);
  R.totaux_fin = await L.totaux(); R.ecran_fin_lea = await L.ecran(p); R.preuve = await L.r.preuve(p, `${nom}-fin-ecran-lea`);
  R.ids = { X, Y, Z }; R.fin = L.iso(); return R;
}
(async () => {
  const T = await L.jetons(); const o = await L.ouvrir('lea');
  const cc2 = await sequence('CC-2', o, T); L.r.ecrire('CC-2-resultats.json', cc2);
  const ct55 = await sequence('CT-55', o, T); L.r.ecrire('CT-55-resultats.json', ct55);
  L.r.ecrire('lot6-ct55-erreurs-console.json', o.erreurs); await o.fermer();
  for (const R of [cc2, ct55]) console.log(R.etats.map((e) => `${e.ligne} [api ${e.api}] => ${e.ecran_lea}`).join('\n'), '\nnet Lys L3:', R.encaisse_net_lys_apres_L3, '\n');
  console.log('erreurs', o.erreurs.slice(0, 5));
})().catch((e) => { console.error(e); process.exit(1); });
