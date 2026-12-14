'use strict';
// Lot 13b : CT-99 (zones touchables), CT-101 (tailles de texte), CT-102 (import), CT-111 L1-L2 (bandeau). Lecture seule sur JR-F.
// Usage : node tests/outils/lot13b-a.js <chromium|webkit> <largeur> <hauteur>
const r = require('./recette.js');
const [nav, W, H] = [process.argv[2] || 'chromium', Number(process.argv[3] || 390), Number(process.argv[4] || 844)];
const garde = setTimeout(() => { console.log('DELAI GLOBAL'); process.exit(2); }, 240000);
let P = null; const cliquerDom = (p, re) => p.evaluate((src) => { const R = new RegExp(src); const b = [...document.querySelectorAll('button')].filter((x) => !x.id && x.getClientRects().length && R.test(x.innerText) && !/^(Stock|Achats|Listes|Comptes|Bilan)$/.test(x.innerText.trim()))[0]; if (!b) throw new Error('aucun bouton pour ' + src); b.click(); return b.innerText.trim().slice(0, 30); }, re); let ARTICLE = ''; const att = (p, ms = 700) => p.waitForTimeout(ms);
const MESURE = () => {
  const vis = (e) => { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && e.getClientRects().length > 0; };
  const nom = (e) => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.getAttribute('name') ? '[' + e.getAttribute('name') + ']' : '') + ':' + ((e.innerText || e.value || e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('placeholder') || e.getAttribute('data-mois') || '').trim().replace(/\s+/g, ' ').slice(0, 28)));
  const SEL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [onclick], circle.point';
  const inter = [...document.querySelectorAll(SEL)].filter(vis).map((e) => {
    const b = e.getBoundingClientRect(); const o = { el: nom(e), w: Math.round(b.width * 10) / 10, h: Math.round(b.height * 10) / 10 };
    if (e.matches('input[type=checkbox],input[type=radio]')) { const l = e.closest('label'); if (l) { const lb = l.getBoundingClientRect(); o.label = { w: Math.round(lb.width * 10) / 10, h: Math.round(lb.height * 10) / 10 }; } }
    if (getComputedStyle(e).opacity === '0' || (b.width < 3 && b.height < 3)) o.masque_apparent = true;
    return o; });
  const sous44 = inter.filter((o) => (o.w < 43.95 || o.h < 43.95));
  const textes = []; const tous = [...document.body.querySelectorAll('*')];
  for (const e of tous) {
    const svg = e.closest('svg');
    if (svg ? !vis(svg) : !vis(e)) continue;
    const propre = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const champ = e.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea');
    if (!propre && !champ) continue;
    const px = parseFloat(getComputedStyle(e).fontSize); let echelle = 1;
    if (svg && e.getScreenCTM) { const m = e.getScreenCTM(); if (m) echelle = Math.abs(m.a); }
    textes.push({ el: nom(e), px: Math.round(px * echelle * 100) / 100, svg: !!svg });
  }
  const sous16 = textes.filter((t) => t.px < 15.995);
  const lignes = document.body.innerText.split('\n').map((l) => l.trim()).filter(Boolean);
  return { nb_interactifs: inter.length, sous44, nb_textes: textes.length, sous16, plus_petit_texte: textes.reduce((m, t) => Math.min(m, t.px), 999), import_dans_texte: lignes.filter((l) => /import/i.test(l)), libelles: [...new Set(inter.map((o) => o.el))], defilement: [document.documentElement.scrollWidth, innerWidth] };
};
const BANDEAU = () => {
  const b1 = document.querySelector('#btn-rafraichir'), b2 = document.querySelector('#btn-deconnexion'); if (!b1 || !b2) return { absent: true };
  const bandeau = b1.closest('header') || b1.parentElement; const bb = bandeau.getBoundingClientRect();
  const rect = (e) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y * 10) / 10, w: Math.round(b.width * 10) / 10, h: Math.round(b.height * 10) / 10 }; };
  const fils = [...bandeau.querySelectorAll('*')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !e.closest('button'));
  const lignesTexte = fils.map((e) => { const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.2; return { el: e.tagName.toLowerCase() + ':' + e.textContent.trim().slice(0, 30), lignes: Math.round(e.getBoundingClientRect().height / lh * 10) / 10, rect: rect(e) }; });
  const btn = (b) => ({ rect: rect(b), texte: b.innerText, textContent: b.textContent.trim(), aria_label: b.getAttribute('aria-label'), title: b.getAttribute('title'), svg: b.querySelectorAll('svg').length, caracteres_hors_svg_hex: [...b.textContent.trim()].map((c) => c.codePointAt(0).toString(16)), glyphes_interdits: /[⟳⏻↻⟲]/.test(b.textContent) });
  const tops = [b1, b2, ...fils].map((e) => e.getBoundingClientRect()); const centres = tops.map((t) => t.y + t.height / 2);
  return { bandeau: { tag: bandeau.tagName.toLowerCase(), rect: rect(bandeau), hauteur: bb.height }, textes: lignesTexte, rafraichir: btn(b1), deconnexion: btn(b2), ecart_vertical_max_des_centres: Math.round((Math.max(...centres) - Math.min(...centres)) * 10) / 10, texte_bandeau: bandeau.innerText.replace(/\s+/g, ' ').trim(), un_seul_rang: (Math.max(...centres) - Math.min(...centres)) < Math.min(...tops.map((t) => t.height)) / 2 };
};
(async () => {
  const R = { navigateur: null, viewport: [W, H], ecrans: {} }; const sortie = `CT-99-releve-${nav}-${W}.json`;
  const noter = async (p, nom) => { try { R.ecrans[nom] = await p.evaluate(MESURE); } catch (e) { R.ecrans[nom] = { erreur: String(e.message).slice(0, 200) }; } };
  const tenter = async (nom, f) => { try { await f(); } catch (e) { let etat = ''; try { etat = await P.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length).map((b) => (b.id || '') + ':' + b.innerText.trim().replace(/\s+/g, ' ').slice(0, 20)).join(' | ')); } catch {} R.ecrans[nom] = { non_atteint: String(e.message).split('\n').slice(0, 4).join(' / ').slice(0, 300), boutons_visibles: etat.slice(0, 700) }; } };
  const a = await r.ouvrir({ navigateur: nav, compte: null, viewport: { width: W, height: H } }); R.navigateur = a.navigateur; await att(a.page, 800);
  await noter(a.page, '01 connexion'); await a.page.goto(r.BASE + 'installer.html'); await att(a.page, 800); await noter(a.page, '02 installer.html'); R.erreurs_sans_connexion = a.erreurs.slice(0, 10); await a.fermer();
  const o = await r.ouvrir({ navigateur: nav, compte: 'lys', viewport: { width: W, height: H } }); const p = o.page; P = p; p.setDefaultTimeout(7000); await att(p, 1500);
  const onglet = async (n) => { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).first().click(); await att(p, 900); };
  const bandeaux = {};
  await tenter('03 Stock', async () => { await onglet('Stock'); await noter(p, '03 Stock'); bandeaux.Stock = await p.evaluate(BANDEAU); });
  await tenter('04 vente', async () => { await p.locator('button').filter({ hasText: /›/ }).first().click(); await p.waitForSelector('form [name=prix]', { timeout: 6000 }); await att(p, 400); await noter(p, '04 vente (fiche vendre ou sortir)'); });
  await tenter('05 sortie', async () => { await p.getByRole('button', { name: /^Donné$/ }).click(); await att(p, 500); await noter(p, '05 sortie (Donné)'); });
  await tenter('06 Achats', async () => { await onglet('Achats'); await noter(p, '06 Achats'); bandeaux.Achats = await p.evaluate(BANDEAU); });
  await tenter('07 Nouvel achat', async () => { await p.locator('#btn-nouvel').click(); await att(p, 700); if (await p.locator('#conf-non').count()) { await noter(p, '07a confirmation (Reprendre / Abandonner et commencer, brouillon laissé par la fiche de vente)'); await p.locator('#conf-non').click(); await att(p, 700); } await p.locator('#btn-ligne').click(); await att(p, 500); await noter(p, '07 Nouvel achat (une ligne ajoutée)'); await p.locator('#btn-annuler').click(); await att(p, 500); const ab = p.getByRole('button', { name: /^Abandonner$/ }); if (await ab.count()) { await noter(p, '07b confirmation Abandonner'); await ab.first().click(); await att(p, 500); } });
  await tenter('08 détail achat', async () => { await onglet('Achats'); await p.locator('button').filter({ hasText: /\d\d\/\d\d\/\d{4}/ }).first().click(); await att(p, 900); await noter(p, '08 détail d\'un achat'); });
  await tenter('09 fiche article', async () => { ARTICLE = await cliquerDom(p, '›|Puzzles|Livres'); await att(p, 900); await noter(p, '09 fiche d\'un article (premier de l\'achat)'); });
  await tenter('10 confirmation', async () => { await onglet('Achats'); await p.locator('button').filter({ hasText: /\d\d\/\d\d\/\d{4}/ }).first().click(); await att(p, 700); await p.locator('#btn-supprimer').click(); await att(p, 600); await noter(p, '10 confirmation (supprimer l\'achat, non confirmée)'); await p.reload(); await att(p, 1500); });
  await tenter('11 fiche article vendu', async () => { await onglet('Achats'); await p.getByText('10/11/2025').first().click(); await att(p, 800); await cliquerDom(p, 'Disney'); await att(p, 900); await noter(p, '11 fiche d\'un article vendu'); });
  await tenter('12 Listes', async () => { await onglet('Listes'); await noter(p, '12 Listes'); bandeaux.Listes = await p.evaluate(BANDEAU); });
  await tenter('13 Comptes', async () => { await onglet('Comptes'); await att(p, 800); await noter(p, '13 Comptes'); bandeaux.Comptes = await p.evaluate(BANDEAU); await p.locator('#btn-regler').click(); await att(p, 700); await noter(p, '13b confirmation (On a fait les comptes, non confirmée)'); await p.reload(); await att(p, 1500); });
  await tenter('14 Bilan', async () => { await onglet('Bilan'); await att(p, 800); bandeaux.Bilan = await p.evaluate(BANDEAU);
    for (const [k, n] of [['14 Bilan Mois', 'Mois'], ['15 Bilan Statistiques', 'Statistiques'], ['16 Bilan Exporter', 'Exporter']]) { await p.getByRole('button', { name: new RegExp('^' + n + '$') }).first().click(); await att(p, 1200); await noter(p, k); } });
  R.bandeaux = bandeaux; R.erreurs_console = o.erreurs.slice(0, 15); await o.fermer();
  const E = Object.entries(R.ecrans);
  R.resume = { ecrans: E.length, non_atteints: E.filter(([, v]) => v.non_atteint || v.erreur).map(([k, v]) => k + ' : ' + (v.non_atteint || v.erreur)), avec_sous44: E.filter(([, v]) => v.sous44 && v.sous44.length).map(([k, v]) => k + ' : ' + v.sous44.length + '/' + v.nb_interactifs), avec_sous16: E.filter(([, v]) => v.sous16 && v.sous16.length).map(([k, v]) => k + ' : ' + v.sous16.length + '/' + v.nb_textes), import: E.filter(([, v]) => v.import_dans_texte && v.import_dans_texte.length).map(([k, v]) => k + ' : ' + v.import_dans_texte.join(' / ')), console: R.erreurs_console };
  console.log(r.ecrire(sortie, R)); console.log(JSON.stringify(R.resume)); clearTimeout(garde);
})().catch((e) => { console.log('ERR', e.stack.slice(0, 500)); process.exit(1); });
