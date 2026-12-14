// CT-85 : erreurs et état vide de l'export ; bords : double appui, rechargement pendant l'export, intrus, anonyme.
'use strict';
const X = require('./lot7-lib.js');
const { execFileSync } = require('node:child_process');
const R = { debut: new Date().toISOString() };
const ess = async (nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
const b0 = () => execFileSync(process.execPath, [X.path.join(X.r.RACINE, 'outils', 'restauration.js'), X.path.join(X.r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
const etat = (p, t) => p.locator(`[data-export=${t}]`).evaluate((b) => ({ disabled: b.disabled, ariaDisabled: b.getAttribute('aria-disabled'), texte: b.innerText.trim() }));
(async () => {
  const o = await X.ouvrirExport('lys'); const p = o.page; R.navigateur = o.navigateur;
  // L1 : réseau coupé
  await ess('L1', async () => {
    const avant = await X.ecran(p);
    await o.ctx.setOffline(true);
    let dl = null; p.once('download', (d) => { dl = d.suggestedFilename(); });
    const dia0 = o.dialogues.length;
    await p.locator('[data-export=achats]').click(); await X.attendre(p, 3500);
    const apres = await X.ecran(p); const e1 = await etat(p, 'achats');
    const res = { telecharge: dl, dialogues: o.dialogues.slice(dia0), ecran_apres: apres, nouveau_texte: apres.filter((l) => !avant.includes(l)), bouton_apres_erreur: e1, preuve: await X.r.preuve(p, 'CT-85-L1-reseau-coupe') };
    await o.ctx.setOffline(false); await X.attendre(p, 500);
    try { const e = await X.exporter(p, 'achats', 'CT-85-L1-apres-retour-reseau'); res.apres_retour_reseau = { nom: e.nom, octets: e.buf.length }; } catch (x) { res.apres_retour_reseau = 'échec ' + String(x.message).slice(0, 120); }
    return res;
  });
  // L2 : double appui très vite (réseau ralenti pour voir l'état du bouton)
  await ess('L2', async () => {
    const res = {}; const noms = []; const h = (d) => { noms.push(d.suggestedFilename()); d.saveAs(X.path.join(X.PR, `CT-85-L2-double-${noms.length}.csv`)).catch(() => {}); };
    p.on('download', h);
    await p.route('**/rest/v1/**', async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.continue(); });
    const reqs = []; const hr = (rq) => { if (/rest\/v1\//.test(rq.url())) reqs.push(rq.url().split('?')[0].split('/').pop()); }; p.on('request', hr);
    await p.locator('[data-export=articles]').click({ noWaitAfter: true }); res.etat_apres_1er_appui = await etat(p, 'articles');
    await p.locator('[data-export=articles]').click({ noWaitAfter: true, force: true, timeout: 3000 }).catch((e) => { res.deuxieme_appui = 'refusé par le navigateur : ' + String(e.message).split('\n')[0].slice(0, 100); });
    await X.attendre(p, 5000); res.fichiers = noms; res.requetes_pendant = reqs; res.etat_final = await etat(p, 'articles');
    await p.unroute('**/rest/v1/**'); p.off('download', h); p.off('request', hr);
    const noms2 = []; const h2 = (d) => { noms2.push(d.suggestedFilename()); }; p.on('download', h2);
    await p.locator('[data-export=articles]').dblclick({ delay: 10 }); await X.attendre(p, 3500); res.dblclick_natif_fichiers = noms2; p.off('download', h2);
    return res;
  });
  // Bord : export pendant un rechargement
  await ess('bord_rechargement', async () => {
    const dls = []; p.on('download', (d) => dls.push(d.suggestedFilename()));
    await p.locator('[data-export=ventes]').click({ noWaitAfter: true }); await p.reload(); await X.attendre(p, 2500);
    const e = await X.ecran(p); await X.aller(p, 'Bilan'); await p.locator('[data-vue-bilan=export]').click(); await X.attendre(p, 600);
    const ok = await X.exporter(p, 'ventes', 'CT-85-bord-apres-rechargement');
    return { telechargements_pendant: dls, ecran_apres_rechargement: e.slice(0, 8), connecte: !/Se connecter/.test(e.join(' ')), export_apres: { nom: ok.nom, octets: ok.buf.length } };
  });
  R.erreurs_chromium = o.erreurs.slice(); await o.fermer();
  // Bords : sans jeton, intrus (API) et intrus (appli)
  await ess('intrus_api', async () => {
    const T = await X.jetons(); const res = {};
    for (const t of ['achats', 'articles', 'sorties', 'reglements', 'categories', 'sous_categories', 'marques', 'profils']) {
      const a = await X.appel(X.cfg, `/rest/v1/${t}?select=*&limit=5000`, { qui: 'anonyme' }); const i = await X.appel(X.cfg, `/rest/v1/${t}?select=*&limit=5000`, { qui: T.intrus.jeton }); const l = await X.appel(X.cfg, `/rest/v1/${t}?select=*&limit=5000`, { qui: T.lys.jeton });
      res[t] = { anonyme: Array.isArray(a.data) ? a.data.length : `HTTP ${a.status}`, intrus: Array.isArray(i.data) ? i.data.length : `HTTP ${i.status}`, lys: Array.isArray(l.data) ? l.data.length : `HTTP ${l.status}` };
    }
    return res;
  });
  await ess('intrus_appli', async () => {
    const oi = await X.ouvrir('intrus'); await X.attendre(oi.page, 1500); const e = await X.ecran(oi.page); const b = await X.boutons(oi.page);
    const res = { ecran: e.slice(0, 10), boutons: b, a_un_export: await oi.page.locator('[data-export]').count(), preuve: await X.r.preuve(oi.page, 'CT-85-bord-intrus-appli') }; await oi.fermer(); return res;
  });
  // L3 : état B0
  await ess('L3', async () => {
    b0(); const o3 = await X.ouvrirExport('lys'); const res = { fichiers: {} };
    for (const t of X.TYPES) { try { const e = await X.exporter(o3.page, t, 'CT-85-L3-' + t); const a = X.analyser(e.buf); res.fichiers[t] = { nom: e.nom, records: a.nbRecords, entete: a.entete, octets: a.octets, bom: a.bom }; if (t === 'listes') { res.listes_lignes = a.nbRecords - 1; res.listes_masque = [...new Set(a.recs.slice(1).map((r) => r[3]))]; } } catch (x) { res.fichiers[t] = 'échec ' + String(x.message).slice(0, 100); } }
    res.erreur_affichee = (await X.ecran(o3.page)).filter((l) => /erreur|impossible|échec/i.test(l)); res.dialogues = o3.dialogues; res.erreurs = o3.erreurs; await o3.fermer(); return res;
  });
  R.restauration_jrf = X.restaurer('JRF-lot7-ct85.json'); R.fin = new Date().toISOString();
  console.log(X.r.ecrire('CT-85-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 8000));
})().catch((e) => { console.error(e); process.exit(1); });
