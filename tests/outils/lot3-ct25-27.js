'use strict';
const L = require('./lot3-lib.js'); const { r } = L;
const jour = (j) => new Date(Date.now() + j * 86400e3).toISOString().slice(0, 10);
const cfg = r.configDev();
const bruit = /\(\d+\)|^Toutes$|^Catégorie|^Sous|^Marque|^Trier|^Plus ancien|^Par cat|^Rechercher|articles? en stock|Acheté le|Éveil|Livres|Puzzles/;
(async () => {
  const R = { ct: 'CT-25 et CT-27 + bords', jrf0: L.restaurerJRF() };
  const prof = (await L.S(cfg, '/rest/v1/profils?select=*')).data; const nom = (id) => (prof.find((x) => x.id === id) || {}).prenom || id;
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  const ferme = async () => { const b = p.locator('#btn-annuler'); if (await b.count() && await b.first().isVisible()) { await b.first().click(); await p.waitForTimeout(300); } };
  const essai = async (nomL, motifArt, champs) => { await ferme(); try { const x = await L.vendre(p, cfg, motifArt, champs);
    R[nomL] = { champs, invalideNatif: ['date', 'prix', 'frais'].map((k) => x.formulaire[k] && x.formulaire[k].invalide && `${k}: ${x.formulaire[k].invalide}`).filter(Boolean), messages: x.nouveauxTextes.filter((l) => !bruit.test(l)).slice(0, 4), base: x.dernieres.map((s) => ({ motif: s.motif, date: s.date_sortie, prix: s.prix_centimes, frais: s.frais_centimes, encaisse: nom(s.encaisse_par) })), ecritures: x.sortiesApres - x.sortiesAvant }; } catch (e) { R[nomL] = { erreurScript: e.message.slice(0, 150) }; } };
  await L.allerStock(p);
  const P5a = /petit ours brun/, P5b = /BD · Dupuis[\s\S]*15\/06\/2026/, P5c = /Cadre · Djeco/;
  await essai('L1_P5a_date_14-06', P5a, { date: '2026-06-14', prix: '5' });
  await essai('L2_P5a_date_15-06', P5a, { date: '2026-06-15', prix: '5' });
  await essai('L3_P5b_date_demain', P5b, { date: jour(1), prix: '5' });
  await essai('L7_P5c_prix_100000,01', P5c, { prix: '100000,01' });
  await essai('L8_P5c_frais_100000,01', P5c, { prix: '5', frais: '100000,01' });
  await essai('L9_P5c_prix_vide', P5c, {});
  await essai('L10_P5c_frais_-1', P5c, { prix: '5', frais: '-1' });
  await essai('L11_P5c_sortie_donne_14-06', P5c, { motif: 'Donné', date: '2026-06-14' });
  await essai('B_prix_400_chiffres', P5c, { prix: '9'.repeat(400) });
  await essai('B_prix_script_accents', P5c, { prix: '<script>alert(1)</script>é"\'😀' });
  await essai('B_frais_texte', P5c, { prix: '5', frais: 'abc' });
  // rechargement pendant la saisie
  await ferme(); await L.ouvrirArticle(p, P5c); await p.locator('form [name=prix]').fill('7,25'); await p.reload(); await p.waitForTimeout(2500);
  R.B_rechargement = { texte: L.lignes(await L.txt(p)).filter((l) => !bruit.test(l)).slice(0, 14), formulaireOuvert: await p.locator('form [name=prix]').count(), prixRestitue: await p.locator('form [name=prix]').count() ? await p.locator('form [name=prix]').inputValue() : null, sorties: (await L.sorties(cfg)).length };
  R.apresA = { sorties: (await L.sorties(cfg)).length, attendu: 9 };
  // L4 / L5 : appels directs
  const lys = await r.connecter(cfg, cfg.comptes.lys);
  const art = async (re) => (await L.articles(cfg));
  const idP5b = async () => (await L.articles(cfg)).find((a) => a.date_achat === '2026-06-15' && a.sous_categorie_nom === 'BD').id;
  const api = async (jeton, id, date, extra = {}) => { const x = await r.appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: jeton, methode: 'POST', corps: { p: { id: L.crypto.randomUUID(), article_id: id, motif: 'vendu', date_sortie: date, prix_centimes: 500, frais_centimes: 0, encaisse_par: lys.id, ...extra } } }); return { status: x.status, msg: x.status === 200 ? 'accepté' : (x.data && x.data.message) || x.data }; };
  L.restaurerJRF();
  R.L4_API_J1 = { date: jour(1), ...(await api(lys.jeton, await idP5b(), jour(1))) };
  L.restaurerJRF();
  R.L5_API_J2 = { date: jour(2), ...(await api(lys.jeton, await idP5b(), jour(2))), sorties: (await L.sorties(cfg)).length };
  // L6 : prix 100 000,00 par l'écran, double clic
  await p.goto(r.BASE); await p.waitForTimeout(1500); await L.allerStock(p);
  await essai('L6_P5b_prix_100000,00_double_clic', P5b, { prix: '100000,00', double: true });
  R.L6_haut = L.lignes(await L.txt(p)).filter((l) => /Vendu|bénéfice/.test(l));
  // CT-27 : donné / perdu / gardé
  L.restaurerJRF(); await p.goto(r.BASE); await p.waitForTimeout(1500); await L.allerStock(p);
  await ferme(); await L.ouvrirArticle(p, /Hochets/);
  R.CT27_choix_motifs = await L.etatForm(p);
  await p.getByRole('button', { name: /^Donné$/ }).click(); await p.waitForTimeout(300);
  R.CT27_champs_Donne = await L.etatForm(p); R.CT27_preuve_Donne = await r.preuve(p, 'CT-27-formulaire-donne');
  const sortie = async (re, motif, cle) => { await ferme(); const x = await L.vendre(p, cfg, re, { motif }); R[cle] = { champs: x.formulaire.champsVisibles, date: x.formulaire.date && x.formulaire.date.valeur, confirmation: x.nouveauxTextes.filter((l) => /confirm|sûr|vraiment/i.test(l)), messages: x.nouveauxTextes.filter((l) => !bruit.test(l)).slice(0, 4), base: x.dernieres.map((s) => ({ motif: s.motif, date: s.date_sortie, prix: s.prix_centimes, frais: s.frais_centimes })), ecritures: x.sortiesApres - x.sortiesAvant }; };
  await sortie(/Hochets/, 'Donné', 'CT27_P4d_donne'); await sortie(P5a, 'Perdu', 'CT27_P5a_perdu'); await sortie(P5c, 'Gardé', 'CT27_P5c_garde');
  R.CT27_fin_stock = L.lignes(await L.txt(p)).filter((l) => /articles? en stock|coût|Lucky|BD/.test(l));
  R.CT27_preuve_fin = await r.preuve(p, 'CT-27-fin');
  R.jrfFinal = L.restaurerJRF(); R.erreurs = o.erreurs.slice(0, 12); await o.fermer();
  console.log(r.ecrire('CT-25-27-resultats.json', R));
  const resume = {}; for (const [k, v] of Object.entries(R)) resume[k] = (v && v.champs !== undefined && v.ecritures !== undefined) ? { champ: JSON.stringify(v.champs), natif: v.invalideNatif, msg: v.messages, w: v.ecritures, base: v.base.map((b) => `${b.motif} ${b.date} ${b.prix}/${b.frais} ${b.encaisse}`) } : v;
  console.log(JSON.stringify(resume).slice(0, 7000));
})();
