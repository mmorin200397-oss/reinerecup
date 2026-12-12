'use strict';
// Lot 4, CT-35 (B0 : stock vide) puis CT-34 (pages de 50 : 49, 50, 51, 101 achats d'un article). Données inventées, jetables ; la base est remise à B0 puis à JR-F.
const path = require('node:path'); const { execFileSync } = require('node:child_process'); const crypto = require('node:crypto');
const { L, r, lignes, txt } = require('./lot4-lib.js');
const cfg = r.configDev();
const restaurer = (s) => execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'restauration.js'), path.join(r.RACINE, 'sauvegardes', s), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
const jour = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const n3 = (i) => String(i).padStart(3, '0');
(async () => {
  restaurer('S-B0.json');
  const o35 = await r.ouvrir({ compte: 'lys' }); await o35.page.waitForTimeout(2500);
  const R35 = { ct: 'CT-35', navigateur: o35.navigateur, texte: lignes(await txt(o35.page)), erreurs: o35.erreurs, preuve: await r.preuve(o35.page, 'CT-35-stock-vide') };
  await o35.fermer(); console.log(r.ecrire('CT-35-resultats.json', R35));
  const lys = await r.connecter(cfg, cfg.comptes.lys);
  let n = 0; const R34 = { ct: 'CT-34', etats: {} };
  const ajouter = async (jusqua) => { while (n < jusqua) { n++; const p = { id: crypto.randomUUID(), date_achat: jour(n), lieu: 'Lieu-' + n3(n), prix_centimes: 100, paye_par: lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: 'BD', marque: 'Dupuis', quantite: 1, detail: 'ART-' + n3(n) }] };
    const x = await r.appel(cfg, '/rest/v1/rpc/enregistrer_achat', { qui: lys.jeton, methode: 'POST', corps: { p } }); if (x.status !== 200) throw new Error(`achat ${n} : ${x.status} ${JSON.stringify(x.data)}`); } };
  const compter = async (p, re) => { const t = await txt(p); const m = t.match(re) || []; return m; };
  const releve = async (p, onglet, re) => {
    await p.getByRole('button', { name: new RegExp('^' + onglet + '$') }).click(); await p.waitForTimeout(2000);
    const etapes = []; let m = await compter(p, re); etapes.push({ apres: 'ouverture', n: m.length, premier: m[0], dernier: m[m.length - 1], voirPlus: await p.getByRole('button', { name: /voir plus/i }).count() });
    for (let k = 0; k < 4; k++) { const b = p.getByRole('button', { name: /voir plus/i }); if (!(await b.count())) break; await b.first().click(); await p.waitForTimeout(1200); m = await compter(p, re); etapes.push({ apres: 'voir plus ' + (k + 1), n: m.length, premier: m[0], dernier: m[m.length - 1], voirPlus: await b.count() }); }
    const uniques = new Set(m).size; return { etapes, total_final: m.length, uniques, doublons: m.length - uniques, entete: lignes(await txt(p)).filter((l) => /en stock|affiché/.test(l)), libelle_bouton: await p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /plus/i.test(b.innerText)).map((b) => b.innerText.trim())) };
  };
  for (const [nom, cible] of [['L1 49', 49], ['L2 50', 50], ['L3 51', 51], ['L4 101', 101]]) {
    await ajouter(cible);
    const o = await r.ouvrir({ compte: 'lys' }); const p = o.page; await p.waitForTimeout(2500);
    const E = { stock_ouverture_entete: lignes(await txt(p)).filter((l) => /en stock/.test(l)) };
    E.achats = await releve(p, 'Achats', /Lieu-\d{3}/g);
    await p.getByRole('button', { name: /^Stock$/ }).click(); await p.waitForTimeout(1500);
    E.stock = await releve(p, 'Stock', /ART-\d{3}/g);
    if (cible === 101) { E.achats_liste_ids = null; await r.preuve(p, 'CT-34-stock-101'); }
    E.erreurs = o.erreurs; R34.etats[nom] = E; await o.fermer();
  }
  console.log(r.ecrire('CT-34-resultats.json', R34));
  for (const [k, e] of Object.entries(R34.etats)) console.log(k, 'ACHATS', JSON.stringify(e.achats.etapes), 'dbl', e.achats.doublons, e.achats.libelle_bouton, '| STOCK', JSON.stringify(e.stock.etapes), 'dbl', e.stock.doublons, JSON.stringify(e.stock.entete), JSON.stringify(e.stock_ouverture_entete), e.erreurs.length);
  console.log(JSON.stringify(R35.texte).slice(0, 700));
})().catch((e) => { console.error(e); process.exit(1); });
