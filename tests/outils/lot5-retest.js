// Lot 5, re-test des corrections ANO-1 (heure), ANO-2 (texte trop long), ANO-4 (bénéfice sur la fiche). Boîte noire : tout passe par l'écran.
'use strict';
const B = require('./us2-base.js');
const L3 = require('./lot3-lib.js');
const { r } = B;
const ent = /^(Reines|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/;
const ecran = async (p) => B.lignesDe(await B.texte(p)).filter((l) => !ent.test(l));
const ouvrirParLieu = async (p, lieu) => { await B.allerAchats(p); await p.getByText(lieu, { exact: true }).first().click(); await p.waitForTimeout(900); };
const ch = (n) => 'Ôé'.repeat(Math.ceil(n / 2)).slice(0, n);
const paris = (iso) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));
const R = { lot: 'lot 5 re-test', date: new Date().toString() };

(async () => {
  const { cfg } = await B.cfgEtJetons();
  R.jrf_depart = L3.restaurerJRF();
  const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur;
  p.on('dialog', (d) => d.accept());

  // ---------- ANO-1 : CT-12
  const x12 = await B.tente(p, cfg, { lieu: 'Vide-greniers Lyon', prix: '12,50', detail: 'lot test', lignes: [{ categorie: 'Livres', quantite: 1 }, { categorie: 'Puzzles', quantite: 2 }] });
  R.CT12 = { enregistre: x12.enregistre, articles: x12.nbArticlesCrees, cree_le_base: x12.achat && x12.achat.cree_le, heure_paris_attendue: x12.achat && paris(x12.achat.cree_le) };
  await ouvrirParLieu(p, 'Vide-greniers Lyon');
  R.CT12.ecran_achat = await ecran(p);
  R.CT12.ligne_saisi_achat = R.CT12.ecran_achat.filter((l) => /[Ss]aisi/.test(l));
  await p.locator('button:has-text("Livres")').first().click(); await p.waitForTimeout(700);
  R.CT12.ecran_article = await ecran(p);
  R.CT12.ligne_saisi_article = R.CT12.ecran_article.filter((l) => /[Ss]aisi/.test(l));
  R.CT12.preuve = await r.preuve(p, 'CT-12-retest-article');
  // ---------- ANO-1 : CT-21 (Léa saisit, Lys consulte)
  const o2 = await r.ouvrir({ compte: 'lea' }); const q = o2.page; q.on('dialog', (d) => d.accept());
  const x21 = await B.tente(q, cfg, { lieu: 'CT-21-retest', prix: '3,00', lignes: [{ categorie: 'Puzzles', quantite: 1 }] });
  await o2.fermer();
  R.CT21 = { enregistre: x21.enregistre, cree_le_base: x21.achat && x21.achat.cree_le, heure_paris_attendue: x21.achat && paris(x21.achat.cree_le) };
  await ouvrirParLieu(p, 'CT-21-retest');
  R.CT21.ligne_saisi_achat = (await ecran(p)).filter((l) => /[Ss]aisi/.test(l));
  await p.locator('button:has-text("Puzzles")').first().click(); await p.waitForTimeout(700);
  R.CT21.ligne_saisi_article = (await ecran(p)).filter((l) => /[Ss]aisi/.test(l));
  R.CT21.preuve = await r.preuve(p, 'CT-21-retest-article-vu-par-lys');
  r.ecrire('CT-12-21-retest-ANO-1.json', { CT12: R.CT12, CT21: R.CT21 });

  // ---------- ANO-2 : textes trop longs (saisie réelle au clavier, puis collage)
  const T = {};
  const verif = async (nom, champs, lecture, longueur, mode) => {
    await B.ouvrirForm(p);
    const A0 = (await B.lire(cfg, 'achats')).length; const R0 = (await B.lire(cfg, 'articles')).length;
    await B.remplir(p, { prix: '10', ...(champs.base || {}), lignes: champs.lignes ? champs.lignes.map((l) => ({ ...l, detail: undefined })) : [] });
    const sel = lecture;
    const champ = p.locator(sel).first();
    const texte = champs.texte;
    if (mode === 'clavier') { await champ.click(); await champ.pressSequentially(texte, { delay: 0 }); } else await champ.fill(texte);
    const avant = B.lignesDe(await B.texte(p));
    await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1800);
    const apres = B.lignesDe(await B.texte(p));
    const A1 = (await B.lire(cfg, 'achats')).length; const R1 = (await B.lire(cfg, 'articles')).length;
    const valeur = await p.locator(sel).first().inputValue().catch(() => null);
    T[nom] = { mode, longueur_tapee: texte.length, longueur_restante_dans_le_champ: valeur && valeur.length, texte_intact: valeur === texte, formulaire_toujours_ouvert: (await p.locator('form [name=prix]').count()) > 0,
      message: apres.filter((l) => !avant.includes(l)).filter((l) => !ent.test(l)), achats_crees: A1 - A0, articles_crees: R1 - R0 };
  };
  const sd = 'form input[name=detail]'; const sl = 'form [name=lieu]'; const sa = 'form textarea[name=detail]';
  const ligne = { lignes: [{ categorie: 'Livres', quantite: 1 }] };
  for (const mode of ['clavier', 'collage']) {
    await verif(`L2_detail_article_201_${mode}`, { ...ligne, texte: ch(201) }, sd, 201, mode);
    await verif(`L4_lieu_201_${mode}`, { texte: ch(201) }, sl, 201, mode);
    await verif(`L6_detail_achat_1001_${mode}`, { texte: ch(1001) }, sa, 1001, mode);
  }
  await verif('bord_collage_5000_lieu', { texte: ch(5000) }, sl, 5000, 'collage');
  await verif('bord_collage_5000_detail_achat', { texte: ch(5000) }, sa, 5000, 'collage');
  await verif('bord_collage_5000_detail_article', { ...ligne, texte: ch(5000) }, sd, 5000, 'collage');
  // limites acceptées (non-régression L1, L3, L5)
  const x1 = await B.tente(p, cfg, { prix: '10', lignes: [{ categorie: 'Livres', quantite: 1, detail: ch(200) }] });
  const x3 = await B.tente(p, cfg, { prix: '10', lieu: ch(200), lignes: [] });
  const x5 = await B.tente(p, cfg, { prix: '10', detail: ch(1000), lignes: [] });
  T.L1_detail_article_200 = { enregistre: x1.enregistre, message: x1.message.filter((l) => !ent.test(l)).slice(0, 3) };
  T.L3_lieu_200 = { enregistre: x3.enregistre, lieu_longueur_base: x3.achat && x3.achat.lieu.length };
  T.L5_detail_achat_1000 = { enregistre: x5.enregistre, detail_longueur_base: x5.achat && x5.achat.detail.length };
  // 201 : espaces autour (comptage « resserré ») et émoji
  const xe = await B.tente(p, cfg, { prix: '10', lieu: ch(199) + '😀', lignes: [] });
  T.bord_199_plus_emoji = { enregistre: xe.enregistre, lieu_longueur_base: xe.achat && xe.achat.lieu.length, message: xe.message.filter((l) => !ent.test(l)).slice(0, 3) };
  // modification d'un article existant (détail 201) : la fiche d'un article en stock
  R.ANO2 = T;
  r.ecrire('CT-17-retest-ANO-2.json', T);
  R.erreurs_lys = o.erreurs;

  // ---------- ANO-4 : CT-24 L4 sur JR-F
  R.jrf_avant_ANO4 = L3.restaurerJRF();
  await L3.allerStock(p);
  const v = await L3.vendre(p, cfg, /petit ours brun/, { prix: '10,00' });
  const A4 = { banniere: v.nouveauxTextes.filter((l) => /^Vendu|bénéfice/i.test(l)) };
  await p.getByRole('button', { name: /^Achats$/ }).click(); await p.waitForTimeout(1000);
  await p.getByText('15/06/2026').first().click(); await p.waitForTimeout(900);
  await p.locator('#btn-ajouter').click(); await p.waitForTimeout(700);
  await p.locator('#btn-ligne').click(); await p.locator('form [name=categorie]').first().fill('Livres');
  await p.locator('form [name=quantite]').first().fill('1');
  await p.locator('form button[type=submit]').first().click(); await p.waitForTimeout(1800);
  A4.couts = (await L3.S(cfg, '/rest/v1/articles_etat?select=rang,detail,cout_centimes,en_stock&date_achat=eq.2026-06-15&order=rang')).data;
  await p.locator('button', { hasText: /petit ours brun/ }).first().click(); await p.waitForTimeout(1000);
  A4.fiche_depuis_achat = await ecran(p);
  A4.preuve1 = await r.preuve(p, 'CT-24-retest-fiche-P5a-depuis-achat');
  R.ANO4 = A4;
  r.ecrire('CT-24-retest-ANO-4.json', A4);
  R.erreurs_lys = o.erreurs;
  await o.fermer();
  r.ecrire('lot5-retest-sortie.json', R);
  console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
