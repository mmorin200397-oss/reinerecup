'use strict';
const L = require('./lot3-lib.js'); const { r } = L;
(async () => {
  const cfg = r.configDev(); const R = { ct: 'CT-23', jrf_ok: L.restaurerJRF() };
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  await L.allerStock(p);
  const choisir = async (sel, debut) => { const v = await p.evaluate(([s, d]) => { const e = document.querySelector('#' + s); const x = [...e.options].find((q) => q.text.startsWith(d)); return x ? x.value : null; }, [sel, debut]); await p.locator('#' + sel).selectOption(v); await p.waitForTimeout(250); };
  R.etape1 = { avant: (await L.txt(p)).match(/\d+ articles? en stock[^\n]*/)[0] };
  await choisir('f-categorie', 'Livres'); await choisir('f-sous', 'BD'); await choisir('f-marque', 'Dupuis');
  R.etape1.apresFiltres = L.lignes(await L.txt(p)).filter((l) => /Dupuis|Lucky|Acheté|articles? en stock/.test(l));
  await p.locator('#f-texte').fill('lucky'); await p.waitForTimeout(400);
  R.etape1.apresMot = L.lignes(await L.txt(p)).filter((l) => /Dupuis|Lucky|Acheté|articles? en stock|Rien/.test(l));
  R.preuveStock = await r.preuve(p, 'CT-23-stock-filtre');
  await L.ouvrirArticle(p, /Lucky/);
  R.etape3_formulaire_avant_saisie = await L.etatForm(p);
  R.preuveForm = await r.preuve(p, 'CT-23-formulaire');
  const avant = L.lignes(await L.txt(p));
  await p.locator('form [name=prix]').fill('12,50');
  await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1800);
  const apres = L.lignes(await L.txt(p));
  R.etape5_haut_du_stock = apres.slice(0, 14); R.nouveauxTextes = apres.filter((l) => !avant.includes(l));
  R.etape6_compte_stock = (apres.join('\n').match(/\d+ articles? en stock[^\n]*/) || [])[0];
  R.liste_apres = apres.filter((l) => /Acheté|·/.test(l));
  R.sorties = (await L.sorties(cfg)).map((s) => ({ motif: s.motif, date: s.date_sortie, prix: s.prix_centimes, frais: s.frais_centimes, encaisse: s.encaisse_par }));
  R.sorties_cout = (await L.S(cfg, '/rest/v1/articles_etat?select=cout_centimes,detail,en_stock&detail=ilike.*lucky*')).data;
  R.preuveApres = await r.preuve(p, 'CT-23-apres-vente');
  // lecture seule : écran de l'achat P5 (pour CT-24 L4)
  await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(1500);
  R.achats_texte = L.lignes(await L.txt(p)).slice(0, 40);
  R.erreurs = o.erreurs; await o.fermer();
  console.log(r.ecrire('CT-23-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 5200));
})();
let _id; async function await0() { return _id; }
