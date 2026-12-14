// Lot 2, partie C : appel forgé de la fonction d'enregistrement (capturée dans l'interface), CT-18 et CT-19 relus, stock de CT-22.
'use strict';
const B = require('./us2-base.js');
const { r } = B;
const S = {};
const amounts = (lignes) => lignes.filter((l) => /^[\d\s]*\d,\d\d\s€$/.test(l)).map((l) => l.replace(/\s/g, ''));
const cents = (v) => Math.round(parseFloat(v.replace(',', '.').replace('€', '')) * 100);
const ent = /^(Reines|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/;
const ecran = async (p) => B.lignesDe(await B.texte(p)).filter((l) => !ent.test(l));
const ouvrirRecent = async (p) => { await B.allerAchats(p); await p.getByText(/^(\d+ articles?|à trier)$/).first().click(); await p.waitForTimeout(800); };
const ouvrirParLieu = async (p, lieu) => { await B.allerAchats(p); await p.getByText(lieu, { exact: true }).first().click(); await p.waitForTimeout(800); };
const entete = async (p) => (B.lignesDe(await B.texte(p)).find((l) => /articles? en stock/.test(l)) || '');
const suppr = async (p) => { await p.locator('#btn-supprimer').click(); await p.waitForTimeout(500); const c = p.locator('button:has-text("Oui")'); if (await c.count()) await c.first().click(); await p.waitForTimeout(1200); };
const modif = (obj, re, valeur, profondeur) => {
  const c = JSON.parse(JSON.stringify(obj));
  const rec = (o, d) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (re.test(k) && typeof o[k] !== 'object' && (profondeur === undefined || (profondeur === 0 ? d === 0 : d > 0))) o[k] = valeur; else rec(o[k], d + 1); } };
  rec(c, 0); return c;
};

(async () => {
  const { cfg, lys } = await B.cfgEtJetons();
  const o = await r.ouvrir({ compte: 'lys' });
  const p = o.page; p.on('dialog', (d) => d.accept());
  // capture
  const caps = [];
  p.on('request', (q) => { if (q.method() === 'POST' && /\/rest\/v1\//.test(q.url())) caps.push({ url: q.url().replace(/^https:\/\/[^/]+/, ''), body: q.postData() }); });
  await B.tente(p, cfg, { lieu: 'CT-rpc', prix: '3', lignes: [{ categorie: 'Livres', quantite: 2, detail: 'dd' }] });
  S.capture = caps.map((c) => ({ url: c.url, corps: c.body && c.body.slice(0, 600) }));
  const cible = caps.find((c) => /rpc/.test(c.url)) || caps[0];
  const corps = JSON.parse(cible.body);
  const jour = (j) => new Date(Date.now() + j * 86400e3).toISOString().slice(0, 10);
  const envoyer = async (c) => { const x = await r.appel(cfg, cible.url, { qui: lys.jeton, methode: 'POST', corps: c }); return { status: x.status, msg: x.data && (x.data.message || x.data.hint || (typeof x.data === 'string' ? x.data : 'ok')) }; };
  S.forge = {};
  S.forge.rejeu_identique_lieu_CT_rpc2 = await envoyer(modif(corps, /^lieu$/, 'CT-rpc-rejeu'));
  for (const j of [1, 2, 3, 10]) S.forge['date_J+' + j + '_' + jour(j)] = await envoyer(modif(modif(corps, /^lieu$/, 'FORGE-J' + j), /date/, jour(j)));
  S.forge.lieu_201 = await envoyer(modif(corps, /^lieu$/, 'F' + 'é'.repeat(200)));
  S.forge.detail_achat_1001 = await envoyer(modif(modif(corps, /^lieu$/, 'FORGE-d1001'), /^detail$/, 'é'.repeat(1001), 0));
  S.forge.detail_article_201 = await envoyer(modif(modif(corps, /^lieu$/, 'FORGE-a201'), /^detail$/, 'é'.repeat(201), 1));
  S.forge.prix_negatif = await envoyer(modif(modif(corps, /^lieu$/, 'FORGE-neg'), /prix/, -100));
  S.forge.prix_trop_grand = await envoyer(modif(modif(corps, /^lieu$/, 'FORGE-grand'), /prix/, 10000001));
  S.forge.anonyme = (await r.appel(cfg, cible.url, { qui: 'anonyme', methode: 'POST', corps })).status;
  const A = await B.lire(cfg, 'achats');
  S.forge.relus = A.filter((a) => /^(FORGE|F[é]|CT-rpc)/.test(a.lieu || '')).map((a) => ({ lieu: (a.lieu || '').slice(0, 14), long_lieu: (a.lieu || '').length, long_detail: (a.detail || '').length, date: a.date_achat }));
  const R = await B.lire(cfg, 'articles');
  S.forge.articles_detail_longs = R.filter((x) => (x.detail || '').length > 200).length;
  r.ecrire('CT-16-CC-1-L8-L9-CT-17-forge.json', S.forge);

  // CT-18 relu
  S['CT-18'] = {};
  const t18 = [['12,50', 3], ['10,00', 3], ['10,00', 4], ['0,01', 3], ['0,00', 2], ['99,99', 100], ['100000,00', 100], ['10,00', 1]];
  for (let i = 0; i < t18.length; i++) {
    const [px, n] = t18[i];
    const x = await B.tente(p, cfg, { prix: px, lignes: [{ categorie: 'Livres', quantite: n }] }, { attente: n > 50 ? 3500 : 1800 });
    await ouvrirRecent(p);
    const c = amounts(await ecran(p));
    const d = {}; c.forEach((v) => { d[v] = (d[v] || 0) + 1; });
    S['CT-18']['L' + (i + 1) + ' (' + px + ' ; ' + n + ')'] = { enregistre: x.enregistre, couts_dans_l_ordre: n > 10 ? d : c, nb: c.length, somme_centimes: c.reduce((s, v) => s + cents(v), 0) };
  }
  r.ecrire('CT-18-resultats-relus.json', S['CT-18']);

  // CT-19 relu
  S['CT-19'] = {};
  await B.tente(p, cfg, { lieu: 'CT-19b', prix: '10,00', lignes: [{ categorie: 'Livres', quantite: 3 }] });
  await ouvrirParLieu(p, 'CT-19b'); S['CT-19'].depart = amounts(await ecran(p));
  await p.locator('#btn-ajouter').click(); await p.waitForTimeout(400);
  await p.locator('#btn-ligne').click(); await p.locator('form [name=categorie]').first().fill('Livres'); await p.locator('form [name=quantite]').first().fill('1');
  await p.locator('form button[type=submit]').click(); await p.waitForTimeout(1500);
  await ouvrirParLieu(p, 'CT-19b'); S['CT-19'].etape1_apres_ajout = amounts(await ecran(p));
  await B.allerStock(p); await p.getByLabel(/rechercher/i).fill('').catch(() => {});
  for (let k = 0; k < 2; k++) { await ouvrirParLieu(p, 'CT-19b'); await p.locator('button:has-text("Livres")').first().click(); await p.waitForTimeout(500); await suppr(p); }
  await ouvrirParLieu(p, 'CT-19b'); S['CT-19'].etape2_apres_retrait_de_2 = amounts(await ecran(p));
  for (let k = 0; k < 2; k++) { await ouvrirParLieu(p, 'CT-19b'); await p.locator('button:has-text("Livres")').first().click(); await p.waitForTimeout(500); await suppr(p); }
  await ouvrirParLieu(p, 'CT-19b'); S['CT-19'].etape3_ecran = (await ecran(p)).join(' | ');
  await B.allerAchats(p); S['CT-19'].etape4_liste = (await ecran(p)).slice(0, 8).join(' | ');
  r.ecrire('CT-19-resultats-relus.json', S['CT-19']);

  // CT-22 : stock (recherche)
  await B.allerStock(p);
  const champ = p.getByRole('searchbox').or(p.locator('input[type=search]')).or(p.getByLabel(/rechercher/i)).first();
  const trouve = {};
  if (await champ.count()) { await champ.fill('œuf'); await p.waitForTimeout(800); trouve.recherche_oeuf = (await ecran(p)).filter((l) => !/^(Catégorie|Sous-catégorie|Marque|Trier|Toutes)/.test(l)).slice(0, 8).join(' | '); await r.preuve(p, 'CT-22-stock-recherche'); }
  else trouve.recherche = 'champ introuvable';
  const el = await p.evaluate(() => ({ b: document.querySelectorAll('b').length, script: document.querySelectorAll('body script:not([src])').length }));
  S['CT-22-stock'] = { ...trouve, dom: el };
  r.ecrire('CT-22-stock.json', S['CT-22-stock']);
  S.erreurs = o.erreurs;
  console.log(JSON.stringify(S, null, 1));
  await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
