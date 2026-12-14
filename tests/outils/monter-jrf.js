#!/usr/bin/env node
// Monte le jeu financier de référence JR-F (tests/PLAN-DE-TESTS-V1.md §4.2) sur le DEV, à partir de B0.
// Usage : node tests/outils/monter-jrf.js              restaure S-B0, saisit les 5 achats et 8 sorties, vérifie
//         node tests/outils/monter-jrf.js --verifier [nom-preuve]   compare seulement le dev au tableau (attendu écrit ici à la main)
// Sans dépendance. Saisie par les fonctions de la base (comme l'appli), jetons de Lys et de Léa. Dev seulement.
'use strict';
const crypto = require('node:crypto');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const r = require('./recette.js');
const { configDev, appel, connecter } = require('../supabase-dev.js');
const cfg = configDev();
if (cfg.raison) throw new Error(cfg.raison);
const S = (c, o = {}) => appel(cfg, c, { qui: 'secret', ...o });
const c = (euros) => Math.round(euros * 100);
const eur = (x) => (x / 100).toFixed(2).replace('.', ',');

// Tableau 4.2 recopié du cahier : article = [nom, catégorie, sous, marque, détail, coût attendu en euros]
const ACHATS = [
  { n: 'P1', date: '2025-11-10', par: 'lys', prix: 30.00, lieu: 'Vide-greniers Lyon', art: [['P1a', 'Livres', 'Albums / histoires', 'Disney', null, 10.00], ['P1b', 'Livres', 'BD', 'Dupuis', null, 10.00], ['P1c', 'Puzzles', '100 à 500 pièces', 'Ravensburger', null, 10.00]] },
  { n: 'P2', date: '2026-01-12', par: 'lea', prix: 20.01, lieu: 'vide-greniers lyon', art: [['P2a', 'Puzzles', 'Cadre', 'Djeco', null, 10.01], ['P2b', 'Livres', null, null, null, 10.00]] },
  { n: 'P3', date: '2026-03-05', par: 'lys', prix: 15.00, lieu: null, art: [['P3a', 'Jeux de construction', 'Briques', 'Lego', null, 15.00]] },
  { n: 'P4', date: '2026-03-20', par: 'lea', prix: 40.00, lieu: 'Brocante Annecy', art: [['P4a', 'Livres', 'Albums / histoires', 'Disney', null, 10.00], ['P4b', 'Livres', 'BD', 'Dupuis', 'Lucky Luke n° 3', 10.00], ['P4c', 'Puzzles', '100 à 500 pièces', 'Ravensburger', null, 10.00], ['P4d', 'Éveil bébé', 'Hochets', 'Haba', null, 10.00]] },
  { n: 'P5', date: '2026-06-15', par: 'lys', prix: 9.98, lieu: 'Brocante Annecy', art: [['P5a', 'Livres', 'Albums / histoires', 'Nathan', 'Le petit ours brun', 3.33], ['P5b', 'Livres', 'BD', 'Dupuis', null, 3.33], ['P5c', 'Puzzles', 'Cadre', 'Djeco', null, 3.32]] },
];
// [vente, article, date, prix, frais, encaissé par, bénéfice attendu]
const VENTES = [
  ['V1', 'P1a', '2026-01-20', 12.00, 2.00, 'lys', 0.00], ['V2', 'P1b', '2026-03-10', 25.00, 0, 'lea', 15.00],
  ['V3', 'P1c', '2026-03-25', 18.00, 1.50, 'lys', 6.50], ['V4', 'P2a', '2026-03-28', 14.00, 0, 'lea', 3.99],
  ['V5', 'P4a', '2026-04-05', 9.00, 0, 'lea', -1.00], ['V6', 'P4c', '2026-04-10', 20.00, 3.00, 'lys', 7.00],
  ['V7', 'P2b', '2026-05-05', 11.00, 0, 'lys', 1.00],
];
const STOCK_ATTENDU = ['P4b', 'P4d', 'P5a', 'P5b', 'P5c'];

async function monter() {
  execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'inherit' });
  const T = { lys: await connecter(cfg, cfg.comptes.lys), lea: await connecter(cfg, cfg.comptes.lea) };
  const idArt = {};
  for (const a of ACHATS) {
    const id = crypto.randomUUID();
    const p = { id, date_achat: a.date, lieu: a.lieu, prix_centimes: c(a.prix), paye_par: T[a.par].id, detail: null,
      articles: a.art.map((x) => ({ categorie: x[1], sous_categorie: x[2], marque: x[3], quantite: 1, detail: x[4] })) };
    const x = await appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: T[a.par].jeton, methode: 'POST', corps: { p } });
    if (x.status !== 200) throw new Error(`achat ${a.n} : ${x.status} ${JSON.stringify(x.data)}`);
    const arts = (await S(`/rest/v1/articles?achat_id=eq.${id}&select=id,rang&order=rang`)).data;
    a.art.forEach((y, i) => { idArt[y[0]] = arts[i].id; });
  }
  const sortie = async (art, motif, date, prix, frais, par) => {
    const p = { id: crypto.randomUUID(), article_id: idArt[art], motif, date_sortie: date, prix_centimes: prix, frais_centimes: frais, encaisse_par: par ? T[par].id : null };
    const x = await appel(cfg, '/rest/v1/rpc/enregistrer_sortie', { qui: T.lys.jeton, methode: 'POST', corps: { p } });
    if (x.status !== 200) throw new Error(`sortie ${art} ${motif} : ${x.status} ${JSON.stringify(x.data)}`);
  };
  for (const v of VENTES) await sortie(v[1], 'vendu', v[2], c(v[3]), c(v[4]), v[5]);
  await sortie('P3a', 'donne', '2026-05-02', null, null, null);
}

async function verifier(nomPreuve) {
  const arts = (await S('/rest/v1/articles_etat?select=*&order=date_achat,rang&limit=1000')).data;
  const achats = (await S('/rest/v1/achats?select=*&limit=1000')).data;
  const sorties = (await S('/rest/v1/sorties?select=*&limit=1000')).data;
  const regl = (await S('/rest/v1/reglements?select=*&limit=1000')).data;
  const tot = await S('/rest/v1/comptes_totaux?select=*');
  const profils = (await S('/rest/v1/profils?select=*')).data;
  const nomDe = new Map(); for (const k of ['lys', 'lea']) { const t = await connecter(cfg, cfg.comptes[k]); nomDe.set(t.id, k); }
  const res = []; const ok = (nom, attendu, obtenu) => res.push({ controle: nom, attendu, obtenu, ok: JSON.stringify(attendu) === JSON.stringify(obtenu) });
  ok('nombre d\'achats', 5, achats.length); ok('nombre d\'articles', 13, arts.length); ok('nombre de sorties', 8, sorties.length);
  ok('nombre de ventes', 7, sorties.filter((s) => s.motif === 'vendu').length); ok('règlements', 0, regl.length);
  const parNom = {}; // nom P1a... = achat par date, rang
  for (const a of ACHATS) { const ach = achats.find((x) => x.date_achat === a.date); ok(`${a.n} : prix, payeur, lieu`, [c(a.prix), a.par, a.lieu], ach ? [ach.prix_centimes, nomDe.get(ach.paye_par), ach.lieu] : null);
    const lignes = arts.filter((x) => x.date_achat === a.date).sort((x, y) => x.rang - y.rang);
    ok(`${a.n} : nombre d'articles`, a.art.length, lignes.length);
    a.art.forEach((y, i) => { const l = lignes[i]; if (!l) return; parNom[y[0]] = l;
      ok(`${y[0]} : catégorie/sous/marque/détail/coût`, [y[1], y[2], y[3], y[4], c(y[5])], [l.categorie_nom, l.sous_categorie_nom, l.marque_nom, l.detail, l.cout_centimes]); }); }
  for (const v of VENTES) { const l = parNom[v[1]] || {}; const s = sorties.find((x) => x.article_id === l.id) || {};
    ok(`${v[0]} (${v[1]}) : date, prix, frais, encaissé, bénéfice`, [v[2], c(v[3]), c(v[4]), v[5], c(v[6])], [s.date_sortie, s.prix_centimes, s.frais_centimes, nomDe.get(s.encaisse_par), s.prix_centimes - s.frais_centimes - (l.cout_centimes)]); }
  const sp3 = sorties.find((x) => x.article_id === (parNom.P3a || {}).id) || {}; ok('P3a : donné le 02/05/2026', ['donne', '2026-05-02'], [sp3.motif, sp3.date_sortie]);
  const stock = arts.filter((x) => x.en_stock); ok('stock restant (articles)', STOCK_ATTENDU, Object.keys(parNom).filter((k) => parNom[k].en_stock));
  ok('stock restant : total des coûts', 2998, stock.reduce((t, x) => t + x.cout_centimes, 0));
  // dette (calcul indépendant : moitié de l'écart des soldes nets : encaissé net - payé)
  const net = { lys: 0, lea: 0 }; for (const a of achats) net[nomDe.get(a.paye_par)] -= a.prix_centimes;
  for (const s of sorties.filter((x) => x.motif === 'vendu')) net[nomDe.get(s.encaisse_par)] += s.prix_centimes - s.frais_centimes;
  res.push({ controle: 'dette recalculée à part (soldes nets, centimes)', attendu: 'Lys doit 5,76 € à Léa (576)', obtenu: { net, ecart_moitie: (net.lys - net.lea) / 2 }, ok: Math.abs((net.lys - net.lea) / 2 - 576) <= 1 });
  const rapport = { date: new Date().toISOString(), tout_ok: res.every((x) => x.ok), nb_controles: res.length, ko: res.filter((x) => !x.ok), comptes_totaux_vue: { status: tot.status, data: tot.data }, profils: profils.map((p) => p.prenom), controles: res };
  const f = r.ecrire(nomPreuve, rapport);
  console.log(`${res.filter((x) => x.ok).length}/${res.length} contrôles OK ; preuve : ${f}`);
  for (const k of rapport.ko) console.log('KO', JSON.stringify(k));
  console.log('comptes_totaux', JSON.stringify(tot.data).slice(0, 400));
  if (!rapport.tout_ok) process.exitCode = 1;
}

(async () => {
  const i = process.argv.indexOf('--verifier');
  if (i >= 0) return verifier(process.argv[i + 1] || 'JRF-verification.json');
  await monter();
  await verifier('JRF-verification.json');
})().catch((e) => { console.error(e.message); process.exit(1); });
