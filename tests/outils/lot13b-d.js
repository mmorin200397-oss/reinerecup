'use strict';
// Lot 13b : CT-123 (look « verre »), un navigateur par exécution. Usage : node tests/outils/lot13b-d.js <chromium|webkit> [--sans-donnees]
// 3225 = version testée, 3226 = référence (commit 72f9c8f, sans l'essai). Même base de dev. Ne valide aucune saisie entre L0 et L7.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const L = require('./lot6-lib.js'); const { r, S, cfg, jetons, RPC } = L;
const nav = process.argv[2] || 'chromium'; const [W, H] = [360, 780];
const garde = setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 420000);
const att = (p, ms = 800) => p.waitForTimeout(ms);
const U3225 = 'http://127.0.0.1:3225/', U3226 = 'http://127.0.0.1:3226/';
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
const R = { cas: 'CT-123', navigateur_demande: nav, etapes: {} };
const etape = async (n, f) => { try { R.etapes[n] = await f(); } catch (e) { R.etapes[n] = { exception: String(e.message).split('\n').slice(0, 3).join(' / ').slice(0, 300) }; } };
const sauvegarder = () => { const avant = new Set(fs.readdirSync(path.join(r.RACINE, 'sauvegardes'))); execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'sauvegarde.js')], { stdio: 'pipe' }); const n = fs.readdirSync(path.join(r.RACINE, 'sauvegardes')).filter((f) => !avant.has(f) && f.endsWith('.json')); if (n.length !== 1) throw new Error('sauvegarde : ' + n.length + ' fichiers nouveaux'); return n[0]; };
const stockage = (p) => p.evaluate(async () => ({ localStorage: Object.keys(localStorage).sort(), sessionStorage: Object.keys(sessionStorage).sort(), cookies: document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter(Boolean).sort(), caches: (self.caches ? await caches.keys() : []).sort(), serviceWorkers: navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : null, indexedDB: indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name).sort() : null }));
const ecrans = ['Stock', 'Achats', 'Nouvel achat', 'Comptes', 'Bilan'];
async function allerEcran(p, e) {
  if (e === 'Nouvel achat') { await p.getByRole('button', { name: /^Achats$/ }).first().click(); await att(p, 700); await p.locator('#btn-nouvel').click(); await att(p, 800); return; }
  await p.getByRole('button', { name: new RegExp('^' + e + '$') }).first().click(); await att(p, e === 'Comptes' || e === 'Bilan' ? 1600 : 1200);
  if (e === 'Stock' || e === 'Achats') await p.evaluate(() => window.scrollTo(0, 0));
}
const capture = async (p) => p.screenshot({ animations: 'disabled', caret: 'hide' });
async function jeu(p) { const o = {}; for (const e of ecrans) { await allerEcran(p, e); o[e] = await capture(p); if (e === 'Nouvel achat') { await p.locator('#btn-annuler').click(); await att(p, 500); const ab = p.getByRole('button', { name: /^Abandonner$/ }); if (await ab.count()) await ab.first().click(); await att(p, 400); } } return o; }
// Comparaison pixel par pixel dans un navigateur neutre (canvas) : { differents, total, ecartMax }
async function diff(pn, a, b) {
  return pn.evaluate(async ([x, y]) => { const charge = (d) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = 'data:image/png;base64,' + d; });
    const [A, B] = [await charge(x), await charge(y)]; if (A.width !== B.width || A.height !== B.height) return { tailles: [A.width, A.height, B.width, B.height] };
    const px = (i) => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
    const [da, db] = [px(A), px(B)]; let n = 0, m = 0; for (let k = 0; k < da.length; k += 4) { const e = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2])); if (e) { n++; if (e > m) m = e; } } return { differents: n, total: da.length / 4, ecartMax: m }; }, [a.toString('base64'), b.toString('base64')]);
}
const rgba = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return { brut: s }; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
const BARRES = () => {
  const b1 = document.querySelector('#btn-rafraichir'); const header = b1.closest('header') || b1.parentElement;
  const onglet = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Stock'); const tabs = onglet.closest('nav') || onglet.parentElement;
  const info = (e) => { const s = getComputedStyle(e); const b = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), position: s.position, top_css: s.top, rect_top: Math.round(b.top * 10) / 10, rect_h: Math.round(b.height * 10) / 10, fond: s.backgroundColor, backdrop: s.backdropFilter || s.webkitBackdropFilter || 'none', webkitBackdrop: s.webkitBackdropFilter || null, z: s.zIndex }; };
  const pilules = [...tabs.querySelectorAll('button')].map((b) => { const s = getComputedStyle(b); const h = b.getBoundingClientRect().height; return { texte: b.innerText.trim(), rayon: s.borderTopLeftRadius, hauteur: Math.round(h), fond: s.backgroundColor, pilule: parseFloat(s.borderTopLeftRadius) >= h / 2 - 0.5 || /%/.test(s.borderTopLeftRadius) }; });
  return { bandeau: info(header), onglets: info(tabs), boutons_onglets: pilules, defilable: document.documentElement.scrollHeight - innerHeight, scrollY: Math.round(scrollY) };
};
const PLEIN = () => {
  const vis = (e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const b1 = document.querySelector('#btn-rafraichir'); const header = b1.closest('header') || b1.parentElement; const onglet = [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === 'Stock'); const tabs = onglet.closest('nav') || onglet.parentElement;
  const alpha = (e) => { let t = 1; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x).backgroundColor; const m = c.match(/rgba?\(([^)]+)\)/); if (m) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); const a = v.length > 3 ? v[3] : 1; t *= (1 - a); } if (t === 0) break; } return Math.round((1 - t) * 1000) / 1000; };
  const flou = [], translucides = []; let nb = 0;
  for (const e of document.body.querySelectorAll('*')) {
    if (header.contains(e) || tabs.contains(e) || e.contains(header) || e.contains(tabs) || !vis(e)) continue;
    const s = getComputedStyle(e); const bf = s.backdropFilter || s.webkitBackdropFilter; if (bf && bf !== 'none') flou.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).slice(0, 30));
    const porteTexte = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.matches('input,select,textarea,button');
    if (porteTexte) { nb++; const a = alpha(e); if (a < 0.999) translucides.push({ el: e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + ':' + (e.innerText || e.value || '').trim().slice(0, 20), alpha_effectif: a }); }
  }
  return { elements_avec_texte: nb, elements_avec_flou: flou.slice(0, 10), nb_flou: flou.length, nb_fond_non_plein: translucides.length, exemples_fond_non_plein: translucides.slice(0, 8) };
};
(async () => {
  const pw = r.playwright(); const T = Date.now();
  const nouveauCtx = async (b, storageState) => { const ctx = await b.newContext({ ...r.MOBILE, viewport: { width: W, height: H }, ...(storageState ? { storageState } : {}) }); const page = await ctx.newPage(); const err = []; page.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 150)); }); page.on('pageerror', (e) => err.push('pageerror ' + e.message.slice(0, 150))); return { ctx, page, err }; };
  const b = await pw[nav].launch(); R.navigateur = nav + ' ' + b.version();
  const { page: pn } = await nouveauCtx(b); await pn.setContent('<html><body></body></html>');
  // Préparation : stock d'au moins 20 articles (JR-F n'en a que 5 en stock)
  await etape('donnees_stock', async () => { const t = await jetons(); const stock0 = (await S(cfg, '/rest/v1/articles_etat?select=*&limit=2000')).data; R.cols_articles_etat = Object.keys(stock0[0] || {}).slice(0, 30);
    const o = await nouveauCtx(b); await o.page.goto(U3225); await L.ouvrir; await r.seConnecter(o.page, 'lys'); await att(o.page, 1500); const txt = await o.page.evaluate(() => document.body.innerText); const m = txt.match(/(\d+) articles? en stock/); const n0 = m ? Number(m[1]) : null;
    let ajoutes = 0; if (n0 !== null && n0 < 20 && !process.argv.includes('--sans-donnees')) { ajoutes = 20 - n0; const id = crypto.randomUUID(); const x = await RPC('enregistrer_achat', { p: { id, date_achat: new Date().toISOString().slice(0, 10), lieu: 'Essai verre', prix_centimes: ajoutes * 100, paye_par: t.lys.id, detail: null, articles: [{ categorie: 'Livres', sous_categorie: null, marque: null, quantite: ajoutes, detail: null }] } }, t.lys.jeton); R.ajout_status = x.status; }
    await o.page.reload(); await att(o.page, 1800); const txt2 = await o.page.evaluate(() => document.body.innerText); await o.ctx.close(); return { en_stock_avant: n0, ajoutes, en_stock_apres: (txt2.match(/(\d+) articles? en stock/) || [])[1] }; });
  await etape('L0_sauvegarde_1', async () => ({ fichier: sauvegarder() }));
  const S1 = R.etapes.L0_sauvegarde_1.fichier;
  // La référence est bien la version d'avant l'essai
  await etape('preuve_reference', async () => { const out = {}; for (const f of ['style.css', 'js/appli.js', 'index.html']) { const [a, c] = await Promise.all([fetch(U3225 + f).then((x) => x.text()), fetch(U3226 + f).then((x) => x.text())]); out[f] = { octets_3225: a.length, octets_3226: c.length, identiques: a === c, contient_verre_3225: /verre/i.test(a), contient_verre_3226: /verre/i.test(c) }; } return out; });
  // L1 : sans rien dans l'adresse, 3225 contre la référence 3226
  let base3225 = null, ref3226 = null, stock3225 = null, stock3226 = null;
  await etape('L1_comparaison', async () => {
    const A = await nouveauCtx(b); const C = await nouveauCtx(b);
    await A.page.goto(U3225); await r.seConnecter(A.page, 'lys'); await att(A.page, 1500); await C.page.goto(U3226); await r.seConnecter(C.page, 'lys'); await att(C.page, 1500);
    stock3225 = await stockage(A.page); stock3226 = await stockage(C.page);
    const j1 = await jeu(A.page), j1b = await jeu(A.page), j2 = await jeu(C.page); base3225 = A; ref3226 = C; const res = {};
    for (const e of ecrans) { res[e] = { bruit_meme_instance_3225: await diff(pn, j1[e], j1b[e]), versus_reference_3226: await diff(pn, j1[e], j2[e]), sha_3225: sha(j1[e]), sha_3226: sha(j2[e]) }; fs.writeFileSync(path.join(r.PREUVES, `CT-123-L1-${nav}-${e.replace(' ', '-')}-3225.png`), j1[e]); fs.writeFileSync(path.join(r.PREUVES, `CT-123-L1-${nav}-${e.replace(' ', '-')}-3226.png`), j2[e]); }
    return { stockage_3225: stock3225, stockage_3226: stock3226, stockage_identique: JSON.stringify(stock3225) === JSON.stringify(stock3226), ecrans: res };
  });
  // L2, L3, L4, L5 sur 3225 avec ?verre
  const A = base3225; const p = A && A.page;
  const mesBarres = async (url, nom) => { await p.goto(url); await att(p, 1800); await p.getByRole('button', { name: /^Stock$/ }).first().click(); await att(p, 1000); const o = {}; for (const y of [0, 300, 600]) { await p.evaluate((v) => window.scrollTo(0, v), y); await att(p, 300); o['defilement_' + y] = await p.evaluate(BARRES); } await p.evaluate(() => window.scrollTo(0, 400)); await att(p, 300); fs.writeFileSync(path.join(r.PREUVES, `CT-123-L3-${nav}-${nom}-stock-defile.png`), await capture(p)); await p.evaluate(() => window.scrollTo(0, 0)); return o; };
  await etape('L2_L3_sans_parametre_pour_comparaison', async () => mesBarres(U3225, 'sans'));
  await etape('L2_L3_verre', async () => mesBarres(U3225 + '?verre', 'verre'));
  await etape('L2_L3_v15_verre', async () => mesBarres(U3225 + '?v=15&verre', 'v15verre'));
  await etape('L2_fond_et_pilules_verre', async () => { await p.goto(U3225 + '?verre'); await att(p, 1800); const o = await p.evaluate(BARRES); return { fond_bandeau: rgba(o.bandeau.fond), fond_onglets: rgba(o.onglets.fond), backdrop_bandeau: o.bandeau.backdrop, backdrop_onglets: o.onglets.backdrop, pilules: o.boutons_onglets }; });
  // L4 : sans flou : le navigateur ne connaît pas backdrop-filter (la propriété est renommée dans la feuille de style servie : @supports devient faux)
  await etape('L4_sans_flou', async () => { const S2 = await nouveauCtx(b); await S2.page.route('**/*', async (route) => { const u = route.request().url(); if (/\.(css|html)(\?|$)|\/$|\?/.test(u) && u.startsWith('http://127.0.0.1:3225')) { const rep = await route.fetch(); const txt = await rep.text(); await route.fulfill({ response: rep, body: txt.replace(/backdrop-filter/g, 'xbackdrop-filter') }); } else await route.continue(); });
    await S2.page.goto(U3225 + '?verre'); await r.seConnecter(S2.page, 'lys'); await att(S2.page, 1800); const o = await S2.page.evaluate(BARRES); const sup = await S2.page.evaluate(() => CSS.supports('xbackdrop-filter', 'blur(4px)'));
    fs.writeFileSync(path.join(r.PREUVES, `CT-123-L4-${nav}-sans-flou.png`), await capture(S2.page)); await S2.ctx.close(); return { propriete_supportee: sup, fond_bandeau: rgba(o.bandeau.fond), fond_onglets: rgba(o.onglets.fond), backdrop_bandeau: o.bandeau.backdrop, backdrop_onglets: o.onglets.backdrop, note: 'flou neutralisé en renommant backdrop-filter dans la feuille servie (testeur) : @supports (backdrop-filter) devient faux' }; });
  // L5 : listes, montants, formulaires, comptes, bilan, listes (listes de saisie) sous ?verre : fond plein et aucun flou hors bandeau et onglets
  await etape('L5_contenu_sous_verre', async () => { await p.goto(U3225 + '?verre'); await att(p, 1800); const out = {}; const mes = async (n) => { out[n] = await p.evaluate(PLEIN); fs.writeFileSync(path.join(r.PREUVES, `CT-123-L5-${nav}-${n.replace(/[ ,]+/g, '-')}.png`), await capture(p)); };
    await p.getByRole('button', { name: /^Stock$/ }).first().click(); await att(p, 1200); await mes('Stock (liste)');
    await p.locator('button:not([id])').filter({ hasText: /Acheté/ }).first().click(); await p.waitForSelector('form [name=prix]'); await att(p, 500); await mes('vente (formulaire, non validé)');
    await p.getByRole('button', { name: /^Achats$/ }).first().click(); await att(p, 900); await mes('Achats (liste)');
    await p.locator('#btn-nouvel').click(); await att(p, 600); await p.locator('#btn-ligne').click(); await att(p, 400); await mes('Nouvel achat'); await p.locator('#btn-annuler').click(); await att(p, 400); const ab = p.getByRole('button', { name: /^Abandonner$/ }); if (await ab.count()) await ab.first().click(); await att(p, 400);
    await p.getByRole('button', { name: /^Achats$/ }).first().click(); await att(p, 800); await p.getByText('10/11/2025').first().click(); await att(p, 800); await p.locator('button:not([id])').filter({ hasText: /Disney/ }).first().click(); await att(p, 900); await p.getByRole('button', { name: /Modifier la vente/ }).first().click(); await att(p, 700); await mes('correction d\'une vente (non validée)');
    await p.getByRole('button', { name: /^Comptes$/ }).first().click(); await att(p, 1500); await mes('Comptes'); await p.getByRole('button', { name: /^Bilan$/ }).first().click(); await att(p, 1500); await mes('Bilan Mois'); await p.getByRole('button', { name: /^Statistiques$/ }).first().click(); await att(p, 1500); await mes('Bilan Statistiques');
    await p.getByRole('button', { name: /^Listes$/ }).first().click(); await att(p, 1200); await mes('Listes'); return out; });
  // L6 : sans « verre », puis fermer l'appli et la rouvrir (nouveau contexte, stockage repris)
  await etape('L6_retour_sans_verre', async () => { await p.goto(U3225); await att(p, 1800); const apres = await stockage(p); const j = await jeu(p); const res = {}; const j2 = await jeu(ref3226.page); for (const e of ecrans) res[e] = await diff(pn, j[e], j2[e]);
    const etat = await A.ctx.storageState(); const R2 = await nouveauCtx(b, etat); await R2.page.goto(U3225); await att(R2.page, 2000); const apres2 = await stockage(R2.page); const jr = await jeu(R2.page); const res2 = {}; for (const e of ecrans) res2[e] = await diff(pn, jr[e], j2[e]); await R2.ctx.close();
    return { stockage_apres_verre_et_retour: apres, identique_au_stockage_de_L1: JSON.stringify(apres) === JSON.stringify(stock3225), versus_reference_apres_retour: res, apres_fermeture_et_reouverture: { stockage_identique: JSON.stringify(apres2) === JSON.stringify(stock3225), versus_reference: res2 } }; });
  await etape('L7_sauvegarde_2', async () => { const f2 = sauvegarder(); const a = JSON.parse(fs.readFileSync(path.join(r.RACINE, 'sauvegardes', S1), 'utf8')); const c = JSON.parse(fs.readFileSync(path.join(r.RACINE, 'sauvegardes', f2), 'utf8')); const cles = [...new Set([...Object.keys(a), ...Object.keys(c)])]; const diffs = cles.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(c[k])); return { fichiers: [S1, f2], cles_du_fichier: cles, cles_differentes: diffs, valeurs_differentes_si_scalaires: Object.fromEntries(diffs.filter((k) => typeof a[k] !== 'object').map((k) => [k, [a[k], c[k]]])), nb_lignes_par_table_1: Object.fromEntries(Object.entries(a).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])), nb_lignes_par_table_2: Object.fromEntries(Object.entries(c).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])) }; });
  R.erreurs_console_3225 = base3225 ? base3225.err.slice(0, 10) : null; R.erreurs_console_3226 = ref3226 ? ref3226.err.slice(0, 10) : null; R.duree_s = Math.round((Date.now() - T) / 1000);
  await b.close(); console.log(r.ecrire(`CT-123-resultats-${nav}.json`, R)); console.log(JSON.stringify(R).slice(0, 7000)); clearTimeout(garde);
})().catch((e) => { console.log('ERR', e.stack.slice(0, 600)); process.exit(1); });
