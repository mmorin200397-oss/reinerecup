'use strict';
// Lot 13a : CT-93 (volume EG-1) et CT-94 (temps, réseau émulé). Script jetable du testeur (H-25) ; base de DEV seulement.
// Phases : charger | ct93 | ct94 | nettoyer   (node tests/outils/lot13a-vol.js <phase>)
const path = require('node:path');
const crypto = require('node:crypto');
const K = require('./lot13a-lib.js');
const { r, cfg, S, ecran, attendre, aller, nouvel, remplir, achatsBase, restaurer, exporter, nbLignesCsv, fs, etape } = K;
const { appel, connecter } = r;
const DOSSIER = path.join(r.RACINE, '_local', '2026-12-14-recette'); fs.mkdirSync(DOSSIER, { recursive: true });
const FICHIER = path.join(DOSSIER, 'volume-marque.json');
const phase = process.argv[2];
setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 1500000);
const hasard = (n) => Math.floor(Math.random() * n);
const jour = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
const ecartJ = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
async function parLots(el, taille, f) { for (let i = 0; i < el.length; i += taille) await Promise.all(el.slice(i, i + taille).map(f)); }
async function rpc(nom, p, jeton) {
  for (let essai = 0; ; essai++) { const x = await appel(cfg, `/rest/v1/rpc/${nom}`, { qui: jeton, methode: 'POST', corps: { p } }); if (x.status === 200) return x.data;
    if (essai >= 6) throw new Error(`${nom} : ${x.status} ${JSON.stringify(x.data)}`); await new Promise((ok) => setTimeout(ok, 200 * (essai + 1))); }
}
const tx = async (p) => (await ecran(p)).map((l) => l.replace(/[  ]/g, ' ').trim());
const sans = (s) => String(s).replace(/[\s  ]/g, '').replace(/[−–]/g, '-');
const fr = (c) => (c / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cts = (s) => (s === '' || s === undefined ? 0 : Math.round(parseFloat(String(s).replace(/[\s  ]/g, '').replace(',', '.')) * 100));
const annee = (d) => d.slice(6, 10);
const csv = (t) => { t = t.replace(/^﻿/, ''); const rows = []; let row = [], f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ';') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; rows.push(row); row = []; } else f += c; } if (f.length || row.length) { row.push(f); rows.push(row); } const h = rows.shift(); return rows.filter((x) => x.length > 1).map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const dateISO = (d) => `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)}`;

async function nettoyer(M) {
  const x = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${M}*`, { qui: 'secret' }); const ids = (x.data || []).map((a) => a.id);
  for (let i = 0; i < ids.length; i += 40) { const liste = ids.slice(i, i + 40).join(',');
    const arts = ((await appel(cfg, `/rest/v1/articles?select=id&achat_id=in.(${liste})`, { qui: 'secret' })).data || []).map((y) => y.id);
    for (let j = 0; j < arts.length; j += 200) await appel(cfg, `/rest/v1/sorties?article_id=in.(${arts.slice(j, j + 200).join(',')})`, { qui: 'secret', methode: 'DELETE' });
    for (const t of ['articles', 'envois']) await appel(cfg, `/rest/v1/${t}?achat_id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' });
    await appel(cfg, `/rest/v1/achats?id=in.(${liste})`, { qui: 'secret', methode: 'DELETE' }); }
  const reste = await appel(cfg, `/rest/v1/achats?select=id&lieu=like.*${M}*`, { qui: 'secret' });
  return { supprimes: ids.length, restants: (reste.data || []).length };
}
async function ouvrirVolume(opts) { const o = await r.ouvrir(opts); await o.page.locator('#stock-resume').waitFor({ timeout: 90000 }); await attendre(o.page, 800); return o; }

(async () => {
  if (phase === 'charger') {
    const t0 = Date.now(); const M = `VOL-${Date.now().toString(36)}`; const R = { marque: M, depart: (await restaurer('JRF-lot13a-vol-depart-b0.json', 'S-B0')).slice(0, 60) };
    const lys = await connecter(cfg, cfg.comptes.lys); const cats = ((await appel(cfg, '/rest/v1/categories?select=nom', { qui: 'secret' })).data || []).map((c) => c.nom);
    const mots = ['Éveil', 'puzzle', 'Café', 'œuvre', 'jeu', 'livre', 'peluche', 'ç', 'ñ'];
    const achats = Array.from({ length: 500 }, (_, i) => ({ id: crypto.randomUUID(), date_achat: jour(hasard(3 * 365)), lieu: `Lot ${i % 40} ${mots[i % 9]} ${M}`, prix_centimes: 1000 + hasard(9000), paye_par: lys.id,
      articles: Array.from({ length: 10 }, (_, k) => ({ categorie: cats[hasard(cats.length)], detail: `Article ${i}-${k} ${mots[(i + k) % 9]} ${M}` })) }));
    await parLots(achats, 4, (p) => rpc('enregistrer_achat', p, lys.jeton));
    const dateDe = new Map(achats.map((a) => [a.id, a.date_achat])); const arts = [];
    for (let i = 0; i < achats.length; i += 40) arts.push(...((await appel(cfg, `/rest/v1/articles?select=id,achat_id&achat_id=in.(${achats.slice(i, i + 40).map((a) => a.id).join(',')})`, { qui: 'secret' })).data || []));
    arts.sort(() => Math.random() - 0.5);
    const ventes = arts.slice(0, 3000).map((a) => ({ id: crypto.randomUUID(), article_id: a.id, motif: 'vendu', date_sortie: jour(hasard(ecartJ(dateDe.get(a.achat_id), jour(0)) + 1)), prix_centimes: 100 + hasard(4000), frais_centimes: hasard(3) ? 0 : hasard(500), encaisse_par: lys.id }));
    await parLots(ventes, 4, (p) => rpc('enregistrer_sortie', p, lys.jeton));
    R.genere = { achats: achats.length, articles: arts.length, ventes: ventes.length, depenseCentimes: achats.reduce((s, a) => s + a.prix_centimes, 0), encaisseNetCentimes: ventes.reduce((s, v) => s + v.prix_centimes - v.frais_centimes, 0), secondes: Math.round((Date.now() - t0) / 1000) };
    fs.writeFileSync(FICHIER, JSON.stringify(R)); r.ecrire('CT-93-chargement.json', R); console.log(JSON.stringify(R)); process.exit(0);
  }
  if (phase === 'ct93') {
    const G = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); const R = { genere: G.genere }; const t = Date.now();
    const o = await ouvrirVolume({ compte: 'lys' }); const p = o.page; R.navigateur = o.navigateur; R.ouvertureMs = Date.now() - t;
    // L6 d'abord : les 5 exports servent aux recalculs
    const noms = await (async () => { await aller(p, 'Bilan'); await p.getByRole('button', { name: 'Exporter', exact: true }).click(); await attendre(p, 600); return p.evaluate(() => [...document.querySelectorAll('#export button')].map((b) => b.innerText.trim())); })();
    R.boutonsExport = noms; R.exports = {}; const E = {};
    for (const n of noms) { await etape(R.exports, n, async () => { const t1 = Date.now(); const e = await exporter(p, n); fs.writeFileSync(path.join(DOSSIER, `CT-93-export-${n.replace(/\W/g, '')}.csv`), e.texte); E[n] = e.texte;
      return { fichier: e.nomFichier, lignes: nbLignesCsv(e.texte), octets: e.octets, ms: Date.now() - t1, tete: e.texte.split(/\r?\n/).slice(0, 2).join(' || ').slice(0, 300) }; }); }
    const ART = csv(E['Articles'] || ''), VEN = csv(E['Ventes'] || ''), ACH = csv(E['Achats'] || '');
    // L1 stock
    await etape(R, 'L1', async () => {
      const stock = ART.filter((a) => a['État'] === 'en stock'); const somme = stock.reduce((s, a) => s + cts(a['Coût']), 0);
      await aller(p, 'Stock'); await attendre(p, 800); const haut = (await tx(p))[0]; const attendu = `${stock.length} articles en stock, valeur ${fr(somme)} €`;
      const res = { haut, attendu, hautOK: sans(haut) === sans(attendu), cartesAffichees: await p.locator('.stock-article').count() };
      // tri par catégorie
      res.tri = await (async () => { await p.getByLabel('Trier').selectOption({ label: 'Par catégorie' }); await attendre(p, 800); const a = (await p.locator('.stock-article').first().innerText()).replace(/\s+/g, ' '); await p.getByLabel('Trier').selectOption({ label: "Plus ancien d'abord" }); await attendre(p, 800); return { premierParCategorie: a, premierAncien: (await p.locator('.stock-article').first().innerText()).replace(/\s+/g, ' ') }; })();
      // filtre catégorie
      res.filtre = await (async () => { const cat = 'Livres'; const attenduF = stock.filter((a) => a['Catégorie'] === cat); const sF = attenduF.reduce((s, a) => s + cts(a['Coût']), 0);
        await (async () => { const lab = await p.getByLabel('Catégorie').first().evaluate((s, c) => [...s.options].map((o) => o.text).find((t) => t.startsWith(c)), cat); await p.getByLabel('Catégorie').first().selectOption({ label: lab }); })().catch(async () => { const ops = await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.id + ':' + [...s.options].map((o) => o.text).join('|'))); throw new Error('filtre ' + JSON.stringify(ops).slice(0, 300)); });
        await attendre(p, 800); const l = (await tx(p)).slice(0, 3); return { lignesHaut: l, attendu: `${attenduF.length} articles, ${fr(sF)} €`, ok: sans(l.join('')).includes(sans(`${attenduF.length}articles`)) && sans(l.join('')).includes(sans(fr(sF))) }; })();
      await p.getByLabel('Catégorie').first().selectOption({ index: 0 });
      await attendre(p, 600);
      // Voir plus jusqu'au bout
      let n = await p.locator('.stock-article').count(), clics = 0; const t2 = Date.now();
      while (clics < 140) { const b = p.getByRole('button', { name: /Voir plus/ }); if (!(await b.count())) break; await b.first().click(); clics++; await attendre(p, 120); }
      const fin = await p.locator('.stock-article').count(); res.voirPlus = { clics, premierePage: n, cartesFin: fin, attendu: stock.length, ok: fin === stock.length, ms: Date.now() - t2 };
      return res; });
    // L2 achats
    await etape(R, 'L2', async () => { await aller(p, 'Achats'); await attendre(p, 800); let clics = 0; while (clics < 30) { const b = p.getByRole('button', { name: /Voir plus/ }); if (!(await b.count())) break; await b.first().click(); clics++; await attendre(p, 200); }
      const e = await tx(p); const nbDates = e.filter((l) => /^\d{2}\/\d{2}\/\d{4}$/.test(l)).length; return { clics, lignesDate: nbDates, attendu: ACH.length, ok: nbDates === ACH.length }; });
    // L3 bilan mois 2026
    await etape(R, 'L3', async () => { await K.bilanMois(p); const m = await K.moisPage(p); const tot = (m['Total 2026'] || []).join(' | '); const dep = ACH.filter((a) => annee(a['Date']) === '2026').reduce((s, a) => s + cts(a['Prix payé']), 0);
      const enc = VEN.filter((v) => annee(v['Date de vente']) === '2026').reduce((s, v) => s + cts(v['Prix']) - cts(v['Frais']), 0); const att = [fr(dep), fr(enc), fr(enc - dep)]; const bloc = sans(tot);
      const c = await K.courbe(p); return { total2026: tot, attendu: att, ok: att.every((x) => bloc.includes(sans(x))), pointsCourbe: c.points, moisAffiches: Object.keys(m).length }; });
    // L4 statistiques
    await etape(R, 'L4', async () => { await K.bilanStats(p); const sel = await p.evaluate(() => [...document.querySelectorAll('select')].map((s) => s.id + ':' + [...s.options].map((o) => o.text).join('|')));
      const lire = async () => { const s = await K.stats(p); return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.slice(0, 14)])); }; const res = { selects: sel.map((x) => x.slice(0, 160)) };
      const tout = await K.stats(p); res.toutBlocs = Object.fromEntries(Object.entries(tout).map(([k, v]) => [k, v.length])); res.toutExtrait = Object.fromEntries(Object.entries(tout).map(([k, v]) => [k, v.slice(0, 8)]));
      const parCat = {}; for (const v of VEN) { const c = v['Catégorie']; const x = parCat[c] || (parCat[c] = { n: 0, b: 0, prix: 0, j: 0 }); x.n++; x.b += cts(v['Bénéfice']); x.prix += cts(v['Prix']); x.j += ecartJ(dateISO(v["Date d'achat"]), dateISO(v['Date de vente'])); }
      const verif = (bloc, tokensDe) => Object.entries(parCat).map(([c, x]) => { const s = sans((bloc || []).join('')); const i = s.indexOf(sans(c)); const seg = i < 0 ? '' : s.slice(i, i + 90); const tk = tokensDe(x).map(sans); return { c, trouve: i >= 0, ok: i >= 0 && tk.every((y) => seg.includes(y)), tokens: tokensDe(x), segment: seg.slice(0, 90) }; });
      res.rentables = verif(tout['Catégories rentables'], (x) => [fr(x.b), String(x.n), fr(Math.round(x.b / x.n))]);
      res.prixMoyen = verif(tout['Prix de vente moyen'], (x) => [fr(Math.round(x.prix / x.n))]);
      res.delai = verif(tout['Délai de vente'], (x) => [`${Math.round(x.j / x.n)}j`]);
      res.estOK = { rentables: res.rentables.every((x) => x.ok), prixMoyen: res.prixMoyen.every((x) => x.ok), delai: res.delai.every((x) => x.ok) };
      // période Année
      const opts = await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find((e) => [...e.options].some((o) => /Année/.test(o.text))); return s ? { id: s.id, options: [...s.options].map((o) => o.text) } : null; }); res.periode = opts;
      if (opts) { await p.selectOption('#' + opts.id, { label: opts.options.find((x) => /Année/.test(x)) }); await attendre(p, 1500); const an = await K.stats(p); res.anneeBlocs = Object.fromEntries(Object.entries(an).map(([k, v]) => [k, v.length])); res.anneeExtrait = Object.fromEntries(Object.entries(an).map(([k, v]) => [k, v.slice(0, 4)])); }
      return res; });
    // L5 comptes
    await etape(R, 'L5', async () => { await K.allerComptes(p); const e = await tx(p); const phrase = K.phrase(e); const net = G.genere.encaisseNetCentimes - G.genere.depenseCentimes; const dette = Math.abs(net) / 2;
      const att = [fr(Math.floor(dette)), fr(Math.ceil(dette))]; return { ecran: e.slice(0, 6), phrase, netCentimes: net, sensAttendu: net > 0 ? 'Lys doit à Léa' : 'Léa doit à Lys', attendu: att, ok: !!phrase && att.some((x) => sans(phrase).includes(sans(x))) && (net > 0 ? /^Lys/.test(phrase) : /^Léa/.test(phrase)) }; });
    // L7 vrai achat de 3 articles ; L8 une vente
    await etape(R, 'L7', async () => { await aller(p, 'Stock'); const avant = (await tx(p))[0]; await nouvel(p);
      await remplir(p, { date: '2026-12-14', lieu: 'Lieu CT93 L7', prix: '9,00', lignes: [{ categorie: 'Livres', prix: '3,00', detail: 'CT93 a' }, { categorie: 'Puzzles', prix: '3,00', detail: 'CT93 b' }, { categorie: 'Éveil bébé', prix: '3,00', detail: 'CT93 c' }] });
      const t3 = Date.now(); await p.locator('form button[type=submit]').click(); await p.getByText('Lieu CT93 L7').first().waitFor({ timeout: 30000 }); const ms = Date.now() - t3;
      await aller(p, 'Stock'); await attendre(p, 1200); return { avant, apres: (await tx(p))[0], ms, enBase: (await achatsBase()).filter((a) => a.lieu === 'Lieu CT93 L7').length }; });
    await etape(R, 'L8', async () => { const avant = (await tx(p))[0]; await p.locator('.stock-article').first().click(); await attendre(p, 700); await p.getByLabel('Prix de vente').fill('7,00');
      const t3 = Date.now(); await p.getByRole('button', { name: 'Enregistrer la vente' }).click(); await p.getByRole('status').filter({ hasText: 'Vendu' }).waitFor({ timeout: 30000 }); const ms = Date.now() - t3; await attendre(p, 1500); return { avant, apres: (await tx(p))[0], ms }; });
    R.erreurs = o.erreurs.slice(-10); await r.preuve(p, 'CT-93-fin'); await o.fermer();
    r.ecrire('CT-93-resultats.json', R); console.log(JSON.stringify(R).slice(0, 5000)); process.exit(0);
  }
  if (phase === 'ct94') {
    const R = {}; const pw = r.playwright(); const nav = await pw.chromium.launch(); R.navigateur = 'chromium ' + nav.version();
    const MOBILE = { viewport: { width: 390, height: 844 }, locale: 'fr-FR', hasTouch: true };
    const c0 = await nav.newContext(MOBILE); const p0 = await c0.newPage(); await p0.goto('http://localhost:3225/'); await r.seConnecter(p0, 'lys'); await p0.locator('.stock-article').first().waitFor({ timeout: 90000 }); const session = await c0.storageState(); await c0.close();
    const RES = { '4G': { latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 9e6 / 8 }, '4G lente': { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 } };
    for (const [nom, rs] of Object.entries(RES)) {
      const T = R[nom] = { reseau: rs, ouvertures: [], enregistrements: [] }; let dernier;
      for (let i = -1; i < 5; i++) {
        const ctx = await nav.newContext({ ...MOBILE, storageState: session }); const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
        await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Network.emulateNetworkConditions', { offline: false, ...rs });
        const t0 = Date.now(); await page.goto('http://localhost:3225/'); await page.locator('.stock-article').first().waitFor({ timeout: 90000 }); const ms = Date.now() - t0;
        if (i >= 0) T.ouvertures.push(ms); else T.chauffeEcartee = ms;
        if (dernier) await dernier.ctx.close(); dernier = { ctx, page };
      }
      T.pireOuverture = Math.max(...T.ouvertures); const page = dernier.page;
      for (let k = 0; k < 5; k++) {
        await page.getByRole('button', { name: /^Achats$/ }).click(); await attendre(page, 900); await page.locator('#btn-nouvel').click(); await attendre(page, 500);
        const lieu = `CT94 ${nom} ${k}`; await remplir(page, { date: '2026-12-14', lieu, prix: '4,00', lignes: [{ categorie: 'Livres', prix: '4,00', detail: `CT94 ${k}` }] });
        const t0 = Date.now(); await page.locator('form button[type=submit]').click(); await page.getByText(lieu).first().waitFor({ timeout: 60000 }); T.enregistrements.push(Date.now() - t0);
      }
      T.pireEnregistrement = Math.max(...T.enregistrements); await dernier.ctx.close();
    }
    R.verdict = { ouverture4G: R['4G'].pireOuverture < 3000 ? 'OK' : 'KO', enregistrement4G: R['4G'].pireEnregistrement < 2000 ? 'OK' : 'KO' };
    await nav.close(); r.ecrire('CT-94-mesures.json', R); console.log(JSON.stringify(R)); process.exit(0);
  }
  if (phase === 'nettoyer') {
    const G = JSON.parse(fs.readFileSync(FICHIER, 'utf8')); const n = await nettoyer(G.marque); const R = { nettoyage: n, fin: await restaurer('JRF-fin-lot13a-vol.json') };
    r.ecrire('CT-93-nettoyage.json', R); console.log(JSON.stringify(R)); process.exit(0);
  }
})().catch((e) => { console.log('ERREUR', e.stack.split('\n').slice(0, 4).join(' | ')); process.exit(1); });
