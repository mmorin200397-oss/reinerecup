// Lot 2, partie B : CT-16/CC-1 L8-L9 (base), CT-17 (saisie réelle et forgée), CT-18 à CT-22 et bords.
'use strict';
const B = require('./us2-base.js');
const { r } = B;
const S = {};
const amounts = (lignes) => lignes.filter((l) => /^[\d\s  ]*\d,\d\d €$/.test(l)).map((l) => l.replace(/[\s  ]/g, ''));
const ent = /^(Reines|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)/;
const ouvrirRecent = async (p) => { await B.allerAchats(p); await p.getByText(/^(\d+ articles?|à trier)$/).first().click(); await p.waitForTimeout(800); };
const ouvrirParLieu = async (p, lieu) => { await B.allerAchats(p); await p.getByText(lieu, { exact: true }).first().click(); await p.waitForTimeout(800); };
const ecran = async (p) => B.lignesDe(await B.texte(p)).filter((l) => !ent.test(l));
const entete = async (p) => (B.lignesDe(await B.texte(p)).find((l) => /articles? en stock/.test(l)) || '');
const stock = async (p) => { await B.allerStock(p); return entete(p); };
const suppr = async (p, quoi) => {
  await p.locator('#btn-supprimer').click(); await p.waitForTimeout(500);
  const conf = p.locator('button:has-text("Confirmer"), button:has-text("Oui")');
  const vu = (await ecran(p)).join(' | ');
  if (await conf.count()) await conf.first().click();
  await p.waitForTimeout(1200);
  return vu;
};

(async () => {
  const { cfg, lys, lea } = await B.cfgEtJetons();
  const o = await r.ouvrir({ compte: 'lys' });
  const p = o.page; const dial = []; p.on('dialog', (d) => { dial.push(d.message()); d.accept(); });

  // ---- Base : dates forgées (CT-16 L8, L9, CC-1) et bords
  const forge = async (corps, qui = lys.jeton) => { const x = await r.appel(cfg, '/rest/v1/achats', { qui, methode: 'POST', corps, entetes: { Prefer: 'return=representation' } }); return { status: x.status, msg: x.data && (x.data.message || (Array.isArray(x.data) ? 'créé ' + x.data[0].date_achat : null)) }; };
  const jour = (j) => new Date(Date.now() + j * 86400e3).toISOString().slice(0, 10);
  const ba = { prix_centimes: 300, paye_par: lys.id };
  S.base = {};
  for (const j of [1, 2, 3, 10]) S.base['J+' + j + ' (' + jour(j) + ')'] = await forge({ ...ba, date_achat: jour(j) });
  S.base.lieu_201 = await forge({ ...ba, date_achat: jour(0), lieu: 'x'.repeat(201) });
  S.base.detail_1001 = await forge({ ...ba, date_achat: jour(0), detail: 'x'.repeat(1001) });
  S.base.prix_negatif = await forge({ ...ba, date_achat: jour(0), prix_centimes: -100 });
  S.base.prix_10000001 = await forge({ ...ba, date_achat: jour(0), prix_centimes: 10000001 });
  S.base.sans_date = await forge({ ...ba });
  S.base.paye_par_inconnu = await forge({ ...ba, date_achat: jour(0), paye_par: '00000000-0000-0000-0000-000000000000' });
  const a = await r.appel(cfg, '/rest/v1/achats', { qui: lys.jeton, methode: 'POST', corps: { ...ba, date_achat: jour(0), lieu: 'CT-forge-article' }, entetes: { Prefer: 'return=representation' } });
  const aid = a.data && a.data[0] && a.data[0].id;
  const art = async (detail) => { const x = await r.appel(cfg, '/rest/v1/articles', { qui: lys.jeton, methode: 'POST', corps: { achat_id: aid, envoi_id: aid, categorie_id: 1, rang: 1, detail }, entetes: { Prefer: 'return=representation' } }); return { status: x.status, msg: x.data && (x.data.message || 'créé') }; };
  S.base.article_detail_200 = await art('x'.repeat(200));
  S.base.article_detail_201 = await art('x'.repeat(201));
  S.base.anonyme_achat = await forge({ ...ba, date_achat: jour(0) }, 'anonyme');
  r.ecrire('CT-16-CC-1-L8-L9-CT-17-base-forge.json', S.base);

  // ---- CT-17 : frappe réelle de 201 caractères (maxlength de la page)
  await B.ouvrirForm(p);
  await p.locator('form [name=prix]').fill('4');
  await p.locator('#btn-ligne').click();
  await p.locator('form [name=categorie]').first().fill('Livres');
  const frappe = { lieu: 'é'.repeat(201), detailAchat: 'é'.repeat(1001), detailArticle: 'é'.repeat(201) };
  await p.locator('form [name=lieu]').click(); await p.keyboard.insertText(frappe.lieu);
  await p.locator('form textarea[name=detail]').click(); await p.keyboard.insertText(frappe.detailAchat);
  await p.locator('form input[name=detail]').first().click(); await p.keyboard.insertText(frappe.detailArticle);
  S.frappe = await p.evaluate(() => ({ lieu: [document.querySelector('[name=lieu]').value.length, document.querySelector('[name=lieu]').maxLength], detailAchat: [document.querySelector('textarea[name=detail]').value.length, document.querySelector('textarea[name=detail]').maxLength], detailArticle: [document.querySelector('input[name=detail]').value.length, document.querySelector('input[name=detail]').maxLength] }));
  await p.screenshot({ path: r.PREUVES + '/CT-17-frappe-201.png', mask: [p.locator('input'), p.locator('textarea')] });
  const avant = B.lignesDe(await B.texte(p)); await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1800);
  S.frappe.messageApresEnregistrer = B.lignesDe(await B.texte(p)).filter((l) => !avant.includes(l)).slice(0, 4);
  r.ecrire('CT-17-frappe-201.json', S.frappe);

  // ---- CT-18
  const t18 = [['12,50', 3], ['10,00', 3], ['10,00', 4], ['0,01', 3], ['0,00', 2], ['99,99', 100], ['100000,00', 100], ['10,00', 1]];
  S['CT-18'] = {};
  for (let i = 0; i < t18.length; i++) {
    const [px, n] = t18[i];
    const x = await B.tente(p, cfg, { prix: px, lignes: [{ categorie: 'Livres', quantite: n }] }, { attente: n > 50 ? 3500 : 1800 });
    await ouvrirRecent(p);
    const c = amounts(await ecran(p));
    const somme = c.reduce((s, v) => s + Math.round(parseFloat(v.replace(',', '.').replace('€', '')) * 100), 0);
    const res = { prix: px, n, enregistre: x.enregistre, articles: x.nbArticlesCrees, couts_ecran: n > 10 ? { distincts: [...new Set(c)].map((v) => v + ' x' + c.filter((w) => w === v).length), total: c.length } : c, somme_centimes: somme };
    S['CT-18']['L' + (i + 1)] = res;
  }
  r.ecrire('CT-18-resultats.json', S['CT-18']);

  // ---- CT-19
  S['CT-19'] = {};
  await B.tente(p, cfg, { lieu: 'CT-19', prix: '10,00', lignes: [{ categorie: 'Livres', quantite: 3 }] });
  await ouvrirParLieu(p, 'CT-19'); S['CT-19'].depart = amounts(await ecran(p)); S['CT-19'].stock0 = await stock(p);
  await ouvrirParLieu(p, 'CT-19');
  await p.locator('#btn-ajouter').click(); await p.waitForTimeout(400);
  await p.locator('#btn-ligne').click(); await p.locator('form [name=categorie]').first().fill('Livres'); await p.locator('form [name=quantite]').first().fill('1');
  await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1500);
  await ouvrirParLieu(p, 'CT-19'); S['CT-19'].etape1_ajout = amounts(await ecran(p)); S['CT-19'].stock1 = await stock(p);
  for (const k of ['etape2_retrait_1', 'etape2_retrait_2']) {
    await ouvrirParLieu(p, 'CT-19');
    await p.locator('button:has-text("Livres")').first().click(); await p.waitForTimeout(600);
    S['CT-19'][k + '_confirmation'] = await suppr(p);
  }
  await ouvrirParLieu(p, 'CT-19'); S['CT-19'].etape2_apres = amounts(await ecran(p)); S['CT-19'].stock2 = await stock(p);
  for (const k of ['etape3_retrait_1', 'etape3_retrait_2']) {
    await ouvrirParLieu(p, 'CT-19');
    await p.locator('button:has-text("Livres")').first().click(); await p.waitForTimeout(600);
    await suppr(p);
  }
  await ouvrirParLieu(p, 'CT-19'); S['CT-19'].etape3_apres = (await ecran(p)).join(' | '); S['CT-19'].stock3 = await stock(p);
  await B.allerAchats(p); S['CT-19'].liste_achats = (await ecran(p)).join(' | ').slice(0, 400);
  await r.preuve(p, 'CT-19-liste-achats');
  r.ecrire('CT-19-resultats.json', S['CT-19']);

  // ---- CT-20
  S['CT-20'] = {};
  await B.tente(p, cfg, { lieu: 'CT-20', prix: '8,00', lignes: [] });
  await B.allerAchats(p); S['CT-20'].liste_etape2 = (await ecran(p)).join(' | ').slice(0, 300);
  await ouvrirParLieu(p, 'CT-20');
  await p.locator('#btn-ajouter').click(); await p.waitForTimeout(400);
  await p.locator('#btn-ligne').click(); await p.locator('form [name=categorie]').first().fill('Livres'); await p.locator('form [name=quantite]').first().fill('2');
  await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1500);
  await B.allerAchats(p); S['CT-20'].liste_apres = (await ecran(p)).join(' | ').slice(0, 300);
  await ouvrirParLieu(p, 'CT-20'); S['CT-20'].ecran_apres = (await ecran(p)).join(' | ');
  r.ecrire('CT-20-resultats.json', S['CT-20']);

  // ---- CT-21 (Léa saisit, Lys consulte)
  const o2 = await r.ouvrir({ compte: 'lea' }); const q = o2.page; q.on('dialog', (d) => d.accept());
  await B.tente(q, cfg, { lieu: 'CT-21', prix: '3,00', lignes: [{ categorie: 'Puzzles', quantite: 1 }] });
  await o2.fermer();
  await ouvrirParLieu(p, 'CT-21');
  S['CT-21'] = { ecran_achat: (await ecran(p)).join(' | ') };
  await p.locator('button:has-text("Puzzles")').first().click(); await p.waitForTimeout(600);
  S['CT-21'].ecran_article = (await ecran(p)).join(' | ');
  const ach = (await B.lire(cfg, 'achats')).find((x) => x.lieu === 'CT-21');
  S['CT-21'].base = { cree_le: ach.cree_le, cree_par_est_lea: ach.cree_par === lea.id };
  await r.preuve(p, 'CT-21-article-vu-par-lys');
  r.ecrire('CT-21-resultats.json', S['CT-21']);

  // ---- CT-22
  S['CT-22'] = {};
  const piege = '<b>Éco</b> & "L’École" <script>alert(1)</script>'; const det = 'œuf, ça, 😀 ; ligne';
  const x22 = await B.tente(p, cfg, { lieu: piege, prix: '2', detail: det, lignes: [{ categorie: 'Livres', quantite: 1, detail: det }] });
  S['CT-22'].enregistre = x22.enregistre; S['CT-22'].lieu_en_base = x22.achat && x22.achat.lieu;
  await B.allerAchats(p);
  const dom = () => p.evaluate(() => ({ b: document.querySelectorAll('main b, #app b, body b').length, script: document.querySelectorAll('body script:not([src])').length }));
  S['CT-22'].liste = (await ecran(p)).join(' | ').slice(0, 250); S['CT-22'].dom_liste = await dom();
  await p.getByText(/Éco/).first().click(); await p.waitForTimeout(700);
  S['CT-22'].ecran_achat = (await ecran(p)).join(' | '); S['CT-22'].dom_achat = await dom();
  await B.allerStock(p); S['CT-22'].stock_ligne = (await ecran(p)).filter((l) => /œuf|Éco/.test(l)).join(' | '); S['CT-22'].dom_stock = await dom();
  await B.ouvrirForm(p); await p.locator('form [name=lieu]').fill('');
  S['CT-22'].datalist_lieux = await p.evaluate(() => { const l = document.querySelector('[name=lieu]').getAttribute('list'); return l ? [...document.querySelectorAll('#' + l + ' option')].map((x) => x.value) : 'pas de datalist'; });
  const e1 = await B.tente(p, cfg, { lieu: 'L’École', prix: '1', lignes: [] });
  const e2 = await B.tente(p, cfg, { lieu: 'l\'ecole', prix: '1', lignes: [] });
  S['CT-22'].lieux_apres = (await B.lire(cfg, 'lieux')).map((x) => x.lieu);
  S['CT-22'].dialogues = dial.slice();
  await r.preuve(p, 'CT-22-liste');
  r.ecrire('CT-22-resultats.json', S['CT-22']);

  // ---- Bords : double clic, très long, vide, rechargement
  S.bords = {};
  const d = await B.tente(p, cfg, { lieu: 'CT-bord-double', prix: '9', lignes: [{ categorie: 'Livres', quantite: 1 }] }, { double: true });
  S.bords.double_clic = { achats_crees: d.nbAchatsCrees, articles_crees: d.nbArticlesCrees };
  const l5 = await B.tente(p, cfg, { lieu: 'é'.repeat(5000), prix: '9', detail: 'ç'.repeat(5000), lignes: [] });
  S.bords.tres_long_5000 = { enregistre: l5.enregistre, lieu_stocke: l5.achat && l5.achat.lieu.length, detail_stocke: l5.achat && l5.achat.detail.length, message: l5.message.slice(0, 3) };
  const v = await B.tente(p, cfg, { prix: '', lignes: [{ quantite: 1 }] });
  S.bords.tout_vide = { enregistre: v.enregistre, message: v.message.slice(0, 3) };
  const sc = await B.tente(p, cfg, { lieu: '<script>alert(1)</script>', prix: '1', detail: '"\'`', lignes: [] });
  S.bords.script = { enregistre: sc.enregistre };
  await B.ouvrirForm(p);
  await p.locator('form [name=lieu]').fill('CT-bord-reload'); await p.locator('form [name=prix]').fill('5'); await p.reload(); await p.waitForTimeout(1800);
  S.bords.rechargement = { formulaire_visible: (await p.locator('form [name=prix]').count()) > 0, valeurs: (await p.locator('form [name=prix]').count()) ? await p.locator('form [name=lieu]').inputValue() : null, connecte: (await p.getByRole('button', { name: /se déconnecter/i }).count()) > 0, texte: (await ecran(p)).join(' | ').slice(0, 150) };
  r.ecrire('lot2-bords.json', S.bords);
  S.erreurs = o.erreurs; S.dialogues = dial;
  r.ecrire('lot2-b-sortie.json', S);
  console.log(JSON.stringify(S, null, 1));
  await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
