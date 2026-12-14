// Lot 2, partie A : CT-13, CT-14, CT-16 / CC-1, CT-17 (Chromium, Léa pour CT-13, Lys sinon).
'use strict';
const B = require('./us2-base.js');
const { r } = B;
const S = {};
const resume = (x) => ({ enregistre: x.enregistre, articles: x.nbArticlesCrees, prix_base: x.achat && x.achat.prix, date_base: x.achat && x.achat.date_achat, message: x.message.filter((l) => !/^(Reines|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(l)).slice(0, 6), natif: x.invalideNatif });
const a200 = 'É' + 'é'.repeat(99) + 'ç' + 'à'.repeat(99);
const ch = (n) => 'Ôé'.repeat(Math.ceil(n / 2)).slice(0, n);

(async () => {
  const { cfg, lys } = await B.cfgEtJetons();
  // ---------- CT-13 (Léa)
  const o2 = await r.ouvrir({ compte: 'lea' });
  const q = o2.page; q.on('dialog', (d) => d.accept());
  const sug = async (txt) => {
    await B.ouvrirForm(q);
    const avant = B.lignesDe(await B.texte(q));
    await q.locator('form [name=lieu]').fill(''); await q.locator('form [name=lieu]').pressSequentially(txt);
    await q.waitForTimeout(500);
    const dl = await q.evaluate(() => [...document.querySelectorAll('datalist option')].map((o) => o.value));
    const vis = B.lignesDe(await B.texte(q)).filter((l) => !avant.includes(l));
    return { saisi: txt, datalist: dl, texteApparu: vis };
  };
  S['CT-13'] = {};
  S['CT-13'].etape2_vid = await sug('vid');
  S['CT-13'].etape4 = resume(await B.tente(q, cfg, { lieu: 'Brocante Annecy', prix: '5', lignes: [] }));
  S['CT-13'].suggestion_apres_etape4 = await sug('bro');
  S['CT-13'].etape5_sans_lieu = resume(await B.tente(q, cfg, { prix: '6', lignes: [] }));
  const e6 = await B.tente(q, cfg, { lieu: 'VIDE-GRENIERS  LYON', prix: '7', lignes: [] });
  S['CT-13'].etape6 = { ...resume(e6), lieu_en_base: e6.achat && e6.achat.lieu };
  S['CT-13'].suggestion_vid_final = await sug('vid');
  S['CT-13'].table_lieux = await B.lire(cfg, 'lieux');
  S['CT-13'].achats_lieux = (await B.lire(cfg, 'achats')).map((a) => a.lieu);
  await r.preuve(q, 'CT-13-fin');
  S['CT-13'].erreurs = o2.erreurs; await o2.fermer();

  // ---------- Lys
  const o = await r.ouvrir({ compte: 'lys' });
  const p = o.page; p.on('dialog', (d) => d.accept());
  // CT-14 + bords de forme de prix
  const prix = ['12,50', '12.50', '12,5', '0', '1 000', '100000', '-1', '12,505', '12 50', '100000,01', 'abc', ''];
  S['CT-14'] = {};
  for (let i = 0; i < prix.length; i++) S['CT-14']['L' + (i + 1) + ' [' + prix[i] + ']'] = resume(await B.tente(p, cfg, { prix: prix[i], lignes: [] }));
  const bords = { 'B-1000,50': '1 000,50', 'B-12 500': '12 500', 'B-nbsp 1 000': '1 000', 'B-nbsp 1 000,50': '1 000,50', 'B-fin 12,50 €': '12,50 €', 'B-1e3': '1e3', 'B-espaces autour': '  12,50  ', 'B-0,00': '0,00', 'B-virgule seule': ',', 'B-12,': '12,', 'B-99999,99': '99999,99' };
  S['bords-prix'] = {};
  for (const [k, v] of Object.entries(bords)) S['bords-prix'][k] = resume(await B.tente(p, cfg, { prix: v, lignes: [] }));

  // CT-16 / CC-1
  const demain = new Date(Date.now() + 86400e3).toISOString().slice(0, 10);
  const hier = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
  const auj = new Date().toISOString().slice(0, 10);
  const ok1 = [{ categorie: 'Livres', quantite: 1 }];
  S['CT-16'] = { dates: { auj, demain, hier } };
  S['CT-16'].L1_date_vide = resume(await B.tente(p, cfg, { date: '', prix: '10', lignes: ok1 }));
  S['CT-16'].L2_prix_vide = resume(await B.tente(p, cfg, { prix: '', lignes: ok1 }));
  S['CT-16'].L3_lieu_detail_vides = resume(await B.tente(p, cfg, { lieu: '', detail: '', prix: '10', lignes: ok1 }));
  S['CT-16'].L4_demain = resume(await B.tente(p, cfg, { date: demain, prix: '10', lignes: ok1 }));
  S['CT-16'].L5_aujourdhui = resume(await B.tente(p, cfg, { date: auj, prix: '10', lignes: ok1 }));
  S['CT-16'].L6_hier = resume(await B.tente(p, cfg, { date: hier, prix: '10', lignes: ok1 }));
  S['CT-16'].L7_article_sans_categorie = resume(await B.tente(p, cfg, { prix: '10', lignes: [{ quantite: 1 }] }));
  const forge = async (jours) => {
    const d = new Date(Date.now() + jours * 86400e3).toISOString().slice(0, 10);
    const x = await r.appel(cfg, '/rest/v1/achats', { qui: lys.jeton, methode: 'POST', corps: { date_achat: d, prix: 3, paye_par: lys.id }, entetes: { Prefer: 'return=representation' } });
    return { date: d, status: x.status, data: x.data };
  };
  S['CT-16'].L8_base_J1 = await forge(1);
  S['CT-16'].L9_base_J2 = await forge(2);
  S['bords-dates'] = { base_J3: await forge(3), base_J10: await forge(10) };
  S['CC-1'] = 'mêmes observations que CT-16 (même jeu), attendu L8 et L9 acceptés';
  r.ecrire('CT-14-16-CC-1-resultats.json', S);

  // CT-17
  const T = {};
  const un = (extra) => ({ prix: '10', ...extra });
  T.L1_detail_article_200 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 1, detail: a200 }] })));
  T.L2_detail_article_201 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 1, detail: a200 + 'x' }] })));
  T.L3_lieu_200 = resume(await B.tente(p, cfg, un({ lieu: a200, lignes: [] })));
  T.L4_lieu_201 = resume(await B.tente(p, cfg, un({ lieu: a200 + 'x', lignes: [] })));
  T.L5_detail_achat_1000 = resume(await B.tente(p, cfg, un({ detail: ch(1000), lignes: [] })));
  T.L6_detail_achat_1001 = resume(await B.tente(p, cfg, un({ detail: ch(1001), lignes: [] })));
  T.L7_qte_1 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 1 }] })));
  T.L8_qte_100 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 100 }] })));
  T.L9_qte_0 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 0 }] })));
  T.L10_qte_101 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 101 }] })));
  T.L11_150 = resume(await B.tente(p, cfg, un({ lignes: [{ categorie: 'Livres', quantite: 100 }, { categorie: 'Puzzles', quantite: 50 }] }), { attente: 3500 }));
  r.ecrire('CT-17-resultats.json', T);
  console.log(JSON.stringify({ S, T, erreursLys: o.erreurs }, null, 1));
  await o.fermer();
})().catch((e) => { console.error(e); process.exit(1); });
