'use strict';
// WebKit : suppression d'une catégorie libre, refus d'une catégorie utilisée, suppression d'une sous-catégorie, double appui.
const X = require('./lot8a-lib.js');
const { r, attendre, aller, lignes, txt } = X;
const ecran = async (p) => lignes(await txt(p)).filter((l) => !/^(Reines Récup|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(l));
const confirmer = (p) => p.locator('#confirmation button', { hasText: /^Supprimer/ }).first();
(async () => {
  const R = {}; R.restaure = X.restaurerBase('S-B0').split('\n').slice(-2)[0];
  const T = await X.jetons();
  for (const n of ['WLibre', 'WUtil']) await X.ajouter(T, 'categorie', n);
  const WL = (await X.idCat('WLibre')).id, WU = (await X.idCat('WUtil')).id;
  await X.ajouter(T, 'sous_categorie', 'WSousLibre', WU); await X.ajouter(T, 'sous_categorie', 'WSousUtil', WU);
  await X.achat(T, [{ categorie: 'WUtil', sous_categorie: 'WSousUtil' }]);
  const o = await r.ouvrir({ navigateur: 'webkit', compte: 'lys' }); const p = o.page; p.on('dialog', (d) => d.accept());
  R.navigateur = o.navigateur;
  await aller(p, 'Listes'); await p.locator('button[data-liste=categorie]').click(); await attendre(p, 700);
  await p.locator(`button[data-act=supprimer][data-id="${WL}"]`).click(); await attendre(p, 500); R.question = (await ecran(p)).filter((l) => /Supprimer la cat/.test(l));
  await confirmer(p).dblclick(); await attendre(p, 1800); R.libre_supprimee = !(await X.idCat('WLibre')); R.apres_dbl = (await ecran(p)).filter((l) => /Déjà|WLibre/.test(l));
  await p.locator(`button[data-act=supprimer][data-id="${WU}"]`).click(); await attendre(p, 500); await confirmer(p).click(); await attendre(p, 1500);
  R.utilisee = { message: (await ecran(p)).filter((l) => /article/.test(l)), en_base: !!(await X.idCat('WUtil')) }; R.preuve_refus = await r.preuve(p, 'CT-116-webkit-refus');
  await p.locator('button[data-liste=sous_categorie]').click(); await attendre(p, 500); await p.locator('select').first().selectOption({ label: 'WUtil' }); await attendre(p, 600);
  const sl = (await X.sous()).find((s) => s.nom === 'WSousLibre').id;
  await p.locator(`button[data-act=supprimer][data-id="${sl}"]`).click(); await attendre(p, 500); R.question_sous = (await ecran(p)).filter((l) => /Supprimer la sous/.test(l));
  await confirmer(p).click(); await attendre(p, 1500); R.sous_supprimee = !(await X.sous()).some((s) => s.nom === 'WSousLibre');
  const sx = (await X.sous()).find((s) => s.nom === 'WSousUtil').id;
  await p.locator(`button[data-act=supprimer][data-id="${sx}"]`).click(); await attendre(p, 500); await confirmer(p).click(); await attendre(p, 1500);
  R.sous_utilisee = { message: (await ecran(p)).filter((l) => /article/.test(l)), en_base: (await X.sous()).some((s) => s.nom === 'WSousUtil') }; R.preuve_sous = await r.preuve(p, 'CT-120-webkit-refus');
  R.erreurs = o.erreurs; await o.fermer(); r.ecrire('CT-116-120-webkit-resultats.json', R);
  // Fin de lot : remise à JR-F.
  R.jrf_restauration = X.restaurerBase('S-JRF').split('\n').slice(-2)[0]; R.jrf_verification = X.verifierJRF('JRF-fin-lot8a.json');
  r.ecrire('CT-116-120-webkit-resultats.json', R); console.log(JSON.stringify(R));
})().catch((e) => { console.error(e); process.exit(1); });
