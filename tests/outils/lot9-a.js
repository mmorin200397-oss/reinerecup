// Lot 9, CT-43 et CT-44 (état JR-F). Boîte noire.
'use strict';
const crypto = require('node:crypto');
const L = require('./lot6-lib.js');
const { r, S, cfg, ecran, attendre, aller, appel } = L;
const sha = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 10);
async function saisir(p, lieu, prix) {
  await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700);
  await p.locator('form [name=lieu]').first().fill(lieu); await p.locator('form [name=prix]').first().fill(prix);
  await p.locator('form button[type=submit]').click(); await attendre(p, 1800);
}
(async () => {
  const R = {};
  // ------------------------------------------------ CT-44
  const t = (R['CT-44'] = {});
  const sw = (await S(cfg, '/rest/v1/')).data; const chemins = Object.keys(sw.paths || {});
  const tables = chemins.filter((c) => !c.startsWith('/rpc/') && c !== '/'); const rpcs = chemins.filter((c) => c.startsWith('/rpc/'));
  t.tables = tables; t.rpcs = rpcs;
  const J = await L.jetons();
  const instantane = async () => { const o = {}; for (const tb of tables) { const x = await S(cfg, `/rest/v1${tb}?select=*&limit=5000`); o[tb] = { n: Array.isArray(x.data) ? x.data.length : x.status, empreinte: sha(x.data) }; } return o; };
  t.avant = await instantane();
  const lire = async (qui) => { const o = {}; for (const tb of tables) { const x = await appel(cfg, `/rest/v1${tb}?select=*&limit=5000`, { qui }); o[tb] = { status: x.status, lignes: Array.isArray(x.data) ? x.data.length : null }; } return o; };
  t.L1_visiteur_lecture = await lire('anonyme'); t.L4_intrus_lecture = await lire(J.intrus.jeton); t.L6_lys_lecture = await lire(J.lys.jeton); t.L6_lea_lecture = await lire(J.lea.jeton);
  const ecrits = async (qui) => {
    const o = {};
    for (const tb of tables) {
      const lignes = (await S(cfg, `/rest/v1${tb}?select=*&limit=1`)).data; const l = Array.isArray(lignes) && lignes[0]; const e = {};
      e.ajout = (await appel(cfg, `/rest/v1${tb}`, { qui, methode: 'POST', corps: { id: crypto.randomUUID() }, entetes: { Prefer: 'return=representation' } })).status;
      if (l) { const col = Object.keys(l).find((k) => k !== 'id' && typeof l[k] === 'string'); const filtre = l.id ? `id=eq.${l.id}` : `${Object.keys(l)[0]}=eq.${encodeURIComponent(l[Object.keys(l)[0]])}`;
        const m = await appel(cfg, `/rest/v1${tb}?${filtre}`, { qui, methode: 'PATCH', corps: col ? { [col]: l[col] } : {}, entetes: { Prefer: 'return=representation' } }); e.modif = { status: m.status, lignes_touchees: Array.isArray(m.data) ? m.data.length : null };
        const d = await appel(cfg, `/rest/v1${tb}?${filtre}`, { qui, methode: 'DELETE', entetes: { Prefer: 'return=representation' } }); e.suppr = { status: d.status, lignes_touchees: Array.isArray(d.data) ? d.data.length : null }; }
      o[tb] = e;
    }
    o.rpc = {}; for (const c of rpcs) { const nom = c.replace('/rpc/', ''); const x = await appel(cfg, '/rest/v1' + c, { qui, methode: 'POST', corps: nom === 'enregistrer_achat' ? { p: { id: crypto.randomUUID(), date_achat: '2026-12-14', lieu: 'intrus', prix_centimes: 100, paye_par: J.lys.id, detail: null, articles: [] } } : { p: {} } }); o.rpc[nom] = { status: x.status, message: typeof x.data === 'object' && x.data ? String(x.data.message || x.data.code || '').slice(0, 90) : String(x.data).slice(0, 60) }; }
    return o;
  };
  t.L2_visiteur_ecriture = await ecrits('anonyme'); t.L5_intrus_ecriture = await ecrits(J.intrus.jeton);
  t.apres = await instantane(); t.identique = JSON.stringify(t.avant) === JSON.stringify(t.apres);
  { const o = await r.ouvrir({ compte: 'intrus' }); await attendre(o.page, 1500); t.L3_ecran = await ecran(o.page); t.L3_boutons = await L.boutons(o.page); t.L3_preuve = await r.preuve(o.page, 'CT-44-L3-intrus'); t.L3_erreurs = o.erreurs; await o.fermer(); }
  r.ecrire('CT-44-resultats.json', t);
  console.log('CT-44', JSON.stringify({ tables, nrpc: rpcs.length, identique: t.identique, L1: t.L1_visiteur_lecture, L4: t.L4_intrus_lecture, L6: t.L6_lys_lecture, L3: t.L3_ecran, b: t.L3_boutons }).slice(0, 2500));
  const w = { ajout_anon: Object.entries(t.L2_visiteur_ecriture).filter(([k, v]) => k !== 'rpc').map(([k, v]) => k + ':' + v.ajout + '/' + (v.modif && v.modif.status) + '/' + (v.modif && v.modif.lignes_touchees) + '/' + (v.suppr && v.suppr.status) + '/' + (v.suppr && v.suppr.lignes_touchees)), rpc_anon: t.L2_visiteur_ecriture.rpc, intrus: Object.entries(t.L5_intrus_ecriture).filter(([k]) => k !== 'rpc').map(([k, v]) => k + ':' + v.ajout + '/' + (v.modif && v.modif.status) + '/' + (v.modif && v.modif.lignes_touchees) + '/' + (v.suppr && v.suppr.status) + '/' + (v.suppr && v.suppr.lignes_touchees)), rpc_intrus: t.L5_intrus_ecriture.rpc };
  console.log(JSON.stringify(w).slice(0, 3500));
  // ------------------------------------------------ CT-43
  const c = (R['CT-43'] = {});
  const A = await r.ouvrir({ compte: 'lys' }); const B = await r.ouvrir({ compte: 'lea' });
  await aller(B.page, 'Achats'); c.B_depart = await ecran(B.page);
  await saisir(A.page, 'Test partage 1', '5,00'); c.A_apres_saisie1 = (await ecran(A.page)).slice(0, 8);
  c.B_avant_L1 = await ecran(B.page);
  const B2 = await B.ctx.newPage(); await B2.goto(r.BASE); await B2.getByRole('button', { name: /^Achats$/ }).waitFor({ timeout: 15000 }).catch(() => {}); await aller(B2, 'Achats');
  c.L1_B_rouvre = await ecran(B2); await B2.getByText('Test partage 1').first().click().catch(() => {}); await attendre(B2, 900); c.L1_fiche = await ecran(B2);
  await B2.close(); const Bp = B.page;
  await saisir(A.page, 'Test partage 2', '6,00');
  c.B_avant_L2 = await ecran(Bp);
  const autre = await B.ctx.newPage(); await autre.goto('about:blank'); c.visibilite_pendant = await Bp.evaluate(() => document.visibilityState); await attendre(autre, 5200); await autre.close(); await Bp.bringToFront(); await attendre(Bp, 2000);
  c.L2_B_retour = await ecran(Bp); c.L2_vu_sans_geste = c.L2_B_retour.some((l) => /Test partage 2/.test(l));
  if (!c.L2_vu_sans_geste) { await Bp.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); }); await attendre(Bp, 2000); c.L2_apres_evenement_emule = (await ecran(Bp)).some((l) => /Test partage 2/.test(l)); }
  await saisir(A.page, 'Test partage 3', '7,00'); c.B_avant_L3 = (await ecran(Bp)).filter((l) => /Test partage/.test(l));
  await Bp.locator('#btn-rafraichir').click(); await attendre(Bp, 2000); c.L3_B_apres = await ecran(Bp);
  await Bp.getByText('Test partage 3').first().click().catch(() => {}); await attendre(Bp, 900); c.L3_fiche = await ecran(Bp); c.preuve = await r.preuve(Bp, 'CT-43-L3-lea');
  c.erreurs = { A: A.erreurs, B: B.erreurs }; r.ecrire('CT-43-resultats.json', c);
  console.log('CT-43', JSON.stringify({ B_avant_L1: c.B_avant_L1.filter((l) => /partage/.test(l)), L1: c.L1_B_rouvre.filter((l) => /partage/.test(l)), fiche1: c.L1_fiche, vis: c.visibilite_pendant, B_avant_L2: c.B_avant_L2.filter((l) => /partage/.test(l)), L2: c.L2_vu_sans_geste, emule: c.L2_apres_evenement_emule, B_avant_L3: c.B_avant_L3, L3: c.L3_B_apres.filter((l) => /partage/.test(l)), fiche3: c.L3_fiche, err: c.erreurs }).slice(0, 3000));
  await A.fermer(); await B.fermer();
  console.log('RESTAURATION', L.restaurer('JRF-lot9-ct43-44.json'));
})().catch((e) => { console.log('EXC', e.stack.slice(0, 900)); process.exit(1); });
