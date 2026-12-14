'use strict';
// Lot 12, re-test CT-69 L7 : masquer « Puzzles » par la base (jeton de Lys), JR-F, D_sim 30/06/2026, Bilan > Mois, période Année.
const K = require('./lot11-lib.js'); const { r, attendre, bilanMois, barres, jetons, RPC, restaurer, S, cfg } = K;
const R = {};
const garde = setTimeout(() => { console.log('DELAI'); process.exit(2); }, 240000);
(async () => {
  R.depart = restaurer('JRF-lot12-ct69-l7.json');
  const T = await jetons();
  const pz = (await S(cfg, '/rest/v1/categories?select=*&nom=eq.Puzzles')).data[0];
  const x = await RPC('masquer_element', { p_id: pz.id, p_liste: 'categorie', p_masque: true }, T.lys.jeton);
  R.masquer = { status: x.status, data: JSON.stringify(x.data).slice(0, 150) };
  R.masque_en_base = (await S(cfg, '/rest/v1/categories?select=masque&nom=eq.Puzzles')).data;
  const o = await r.ouvrir({ compte: 'lys', dateSimulee: '2026-06-30T10:00:00' }); const p = o.page; R.navigateur = o.navigateur;
  await bilanMois(p);
  const per = await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.id).find((i) => /periode/.test(i)));
  R.periode_par_defaut = await p.inputValue('#' + per);
  R.barres_defaut = await barres(p);
  await p.selectOption('#' + per, { label: 'Année 2026' }).catch(() => {}); await attendre(p, 900);
  R.periode = await p.inputValue('#' + per); R.barres_annee = await barres(p);
  R.preuve = await r.preuve(p, 'CT-69-L7-retest-ecran');
  R.erreurs = o.erreurs; await o.fermer();
  await RPC('masquer_element', { p_id: pz.id, p_liste: 'categorie', p_masque: false }, T.lys.jeton);
  R.fin = restaurer('JRF-lot12-ct69-l7-fin.json');
  console.log(JSON.stringify(R)); r.ecrire('CT-69-L7-retest-resultats.json', R); clearTimeout(garde); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
