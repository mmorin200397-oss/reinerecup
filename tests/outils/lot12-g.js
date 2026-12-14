'use strict';
// Lot 12 : CT-121 L6 « Vendre » (re-jeu), bords du bloc, WebKit minimal (JR-F)
const L = require('./lot12-lib2.js'); const { r, U, ecran, boutons, attendre, aller, lot } = L;
const g = L.garde(295000);
(async () => {
  const R = { restauration: L.restaurer('JRF-lot12-bords.json') };
  const o = await r.ouvrir({ compte: 'lys' }); let p = o.page; R.navigateur = o.navigateur; o.dialogues = []; p.on('dialog', (d) => { o.dialogues.push(d.type() + ': ' + d.message()); d.accept(); });
  const cliquerSi = async (nom) => { const b = p.getByRole('button', { name: nom }); if (await b.count()) { await b.first().click(); await attendre(p, 700); return true; } return false; };
  const question = async () => (await ecran(p)).filter((l) => /\?$/.test(l) && /Abandonner|saisie|correction|reprendre/i.test(l));
  const nbForm = async () => p.locator('form').count();
  const bandeau = async () => ({ saisie_en_cours: (await ecran(p)).some((l) => /Saisie en cours/i.test(l)), reprendre: (await p.getByRole('button', { name: /^Reprendre$/ }).count()) > 0 });
  // ---- CT-121 L6 Vendre
  await L.etape(R, 'CT121_L6_Vendre', async () => {
    await L.purge(p); await aller(p, 'Stock'); await attendre(p, 600); await p.locator('button', { hasText: /Livres/ }).first().click(); await attendre(p, 900);
    const bs = await boutons(p); const a = await p.getByRole('button', { name: /^Annuler$/ }).first().boundingBox(); const s = await p.locator('form button[type=submit]').boundingBox(); const tete = (await ecran(p)).slice(0, 3);
    await p.getByRole('button', { name: /^Annuler$/ }).first().click(); await attendre(p, 600); const sans = { question: await question(), formulaires: await nbForm() };
    await aller(p, 'Stock'); await p.locator('button', { hasText: /Livres/ }).first().click(); await attendre(p, 900); await U.form(p, 'prix', '5,00');
    await p.getByRole('button', { name: /^Annuler$/ }).first().click(); await attendre(p, 600); const q = await question(); const f1 = await nbForm(); await cliquerSi(/^Non$/); const prix = await U.form(p, 'prix', '5,00').then(() => null).catch(() => null); const f2 = await nbForm();
    await p.getByRole('button', { name: /^Annuler$/ }).first().click(); await attendre(p, 500); await cliquerSi(/^Abandonner$/);
    return { boutons: bs.slice(0, 8), annuler: a, enregistrer: s, tete, sans_changement: sans, question: q, formulaire_avant_non: f1, formulaire_apres_non: f2, apres_abandon: { formulaires: await nbForm(), bandeau: await bandeau() } };
  });
  // ---- Bords : prix d'article
  const essai = async (lieu, lignes, prix) => { await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu, prix, lignes }); const s = await L.soumettre(p); const b = await lot(lieu); if (s.enFormulaire) await L.abandonner(p); return { msg: s.nouveau.slice(0, 2), enregistre: !s.enFormulaire, base: b && { prix: b.prix, articles: b.articles.map((x) => [x.prix, x.cout, x.emplacement && x.emplacement.slice(0, 30)]) } }; };
  for (const [k, v] of [['0', '0'], ['negatif', '-1'], ['trois_decimales', '1,505'], ['max', '99999,99']]) await L.etape(R, 'bord_prix_article_' + k, () => essai('BordP' + k, [{ categorie: 'Livres', prix: v }], undefined));
  await L.etape(R, 'bord_prix_article_point', () => essai('BordPpoint', [{ categorie: 'Livres', prix: '4.50' }], undefined));
  // ---- Bords : emplacement
  await L.etape(R, 'bord_emplacement_200', () => essai('BordE200', [{ categorie: 'Livres', emplacement: 'x'.repeat(200) }], '5,00'));
  await L.etape(R, 'bord_emplacement_201', () => essai('BordE201', [{ categorie: 'Livres', emplacement: 'x'.repeat(201) }], '5,00'));
  await L.etape(R, 'bord_emplacement_script', async () => {
    const x = await essai('BordEscript', [{ categorie: 'Livres', emplacement: '<script>alert(1)</script>' }], '5,00'); await L.purge(p); await aller(p, 'Stock'); const st = await ecran(p); await r.preuve(p, 'CT-115-bord-script-stock');
    await L.ouvrirParLieu(p, 'BordEscript'); await p.locator('button', { hasText: /Livres/ }).first().click(); await attendre(p, 700); const fi = await ecran(p);
    return { ...x, texte_litteral_en_stock: st.filter((l) => /script/.test(l)).slice(0, 2), fiche: fi.filter((l) => /script|Emplacement/.test(l)), dialogues: o.dialogues.slice(-3) };
  });
  // ---- Bord : consommables cochée puis décochée
  await L.etape(R, 'bord_consommable_coche_decoche', async () => {
    await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'BordC', lignes: [{ categorie: 'Livres', prix: '2,00' }] }); const c = L.champ(p, 'consommable'); const l0 = await p.locator('form [name=categorie]').count(); await c.check(); await attendre(p, 400); const l1 = await p.locator('form [name=categorie]').count(); const prixChamp = await L.etatChamp(L.champ(p, 'prix', 0));
    await c.uncheck(); await attendre(p, 400); const l2 = await p.locator('form [name=categorie]').count(); const btn = await p.locator('#btn-ligne').isVisible(); const prixApres = await L.etatChamp(L.champ(p, 'prix', 0)); await L.abandonner(p); return { lignes_avant: l0, lignes_cochee: l1, prix_cochee: prixChamp, lignes_decochee: l2, bouton_ajouter_visible: btn, prix_decochee: prixApres };
  });
  // ---- Bord : double appui Annuler / Abandonner
  await L.etape(R, 'bord_double_annuler', async () => {
    await L.purge(p); await L.nouvel(p); await L.champ(p, 'lieu').fill('BordD'); const n0 = o.erreurs.length; await p.locator('#btn-annuler').dblclick(); await attendre(p, 700); const q = await question(); const f = await nbForm();
    const oui = p.locator('#conf-oui'); if (await oui.count()) await oui.dblclick(); await attendre(p, 900); return { question_apres_double_appui: q, formulaires_apres_double_appui: f, formulaires_final: await nbForm(), ecran: (await ecran(p)).slice(0, 3), bandeau: await bandeau(), nouvelles_erreurs: o.erreurs.slice(n0) };
  });
  // ---- Bord : changement d'onglet pendant l'enregistrement
  await L.etape(R, 'bord_onglet_pendant_enregistrement', async () => {
    await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'BordOnglet', prix: '3,00', lignes: [{ categorie: 'Livres' }] });
    await p.locator('form button[type=submit]').click(); await p.getByRole('button', { name: /^Stock$/ }).click(); await attendre(p, 3000);
    const n = (await L.achatsBase()).filter((a) => a.lieu === 'BordOnglet').length; return { achats_crees: n, ecran: (await ecran(p)).slice(0, 3), bandeau: await bandeau(), formulaires: await nbForm() };
  });
  // ---- Bord : rechargement avec saisie en cours
  await L.etape(R, 'bord_rechargement_saisie', async () => {
    await L.purge(p); await L.nouvel(p); await L.remplir(p, { lieu: 'BordRecharge', prix: '4,00', lignes: [{ categorie: 'Livres', quantite: 2, prix: '1,00' }] }); await p.reload(); await attendre(p, 2000);
    const f = await nbForm(); let v = null; if (!f) await cliquerSi(/^Reprendre$/); v = await p.evaluate(() => { const l = document.querySelector('form [name=lieu]'); return l ? { lieu: l.value, prix: document.querySelectorAll('form [name=prix]')[0].value, lignes: document.querySelectorAll('form [name=categorie]').length } : null; });
    await L.abandonner(p); return { formulaire_ouvert_seul: f > 0, valeurs: v };
  });
  R.erreurs = o.erreurs; R.dialogues = o.dialogues; await o.fermer();
  // ---- WebKit minimal (CT-121 L3/L4, CT-122 L2)
  await L.etape(R, 'webkit', async () => {
    const w = await r.ouvrir({ navigateur: 'webkit', compte: 'lys' }); const q = w.page; const t = { navigateur: w.navigateur };
    await q.getByRole('button', { name: /^Achats$/ }).click(); await attendre(q, 700); await q.locator('#btn-nouvel').click(); await attendre(q, 700); await q.locator('form [name=lieu]').first().fill('WK121');
    const a = await q.locator('#btn-annuler').boundingBox(); await q.locator('#btn-annuler').click(); await attendre(q, 600); const e1 = (await ecran(q)).filter((l) => /Abandonner la saisie/.test(l)); await q.getByRole('button', { name: /^Non$/ }).click(); await attendre(q, 500); const lieu = await q.locator('form [name=lieu]').first().inputValue();
    await q.getByRole('button', { name: /^Stock$/ }).click(); await attendre(q, 800); const b = (await ecran(q)).some((l) => /Saisie en cours/i.test(l)); const rep = await q.getByRole('button', { name: /^Reprendre$/ }).count(); await q.getByRole('button', { name: /^Reprendre$/ }).first().click(); await attendre(q, 700); const lieu2 = await q.locator('form [name=lieu]').first().inputValue();
    await q.locator('#btn-annuler').click(); await attendre(q, 500); await q.getByRole('button', { name: /^Abandonner$/ }).click(); await attendre(q, 600);
    Object.assign(t, { annuler: a, question: e1, lieu_apres_non: lieu, bandeau_stock: b, reprendre: rep, lieu_repris: lieu2, formulaires_fin: await q.locator('form').count(), erreurs: w.erreurs }); await w.fermer(); return t;
  });
  R.fin = L.restaurer('JRF-fin-lot12.json');
  L.sortie('CT-121-122-bords', R); clearTimeout(g); process.exit(0);
})().catch((e) => { console.log('ERR', e.stack); process.exit(1); });
