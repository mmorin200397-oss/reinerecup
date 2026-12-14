'use strict';
const X = require('./lot8a-lib.js');
const { nouvelAchat } = require('./us2-lib.js');
const { r, attendre, aller, boutons, lignes, txt } = X;
const ecran = async (p) => lignes(await txt(p)).filter((l) => !/^(Reines Récup|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(l));
const confirmer = (p) => p.locator('#confirmation button', { hasText: /^Supprimer/ }).first();
const choisirCat = async (p, nom) => { await p.locator('button[data-liste=sous_categorie]').click(); await attendre(p, 500); await p.locator('select').first().selectOption({ label: nom }); await attendre(p, 500); };
(async () => {
  const R = { dialogues: [] }; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  R.restaure_b0 = X.restaurerBase('S-B0').split('\n').slice(-2)[0];
  const T = await X.jetons(); const intrus = T.intrus.jeton;
  const cat = async (n) => (await X.idCat(n));
  for (const n of ['Dbl', 'Course', 'Course2', 'Forge', 'Util']) await X.ajouter(T, 'categorie', n);
  const ID = {}; for (const n of ['Dbl', 'Course', 'Course2', 'Forge', 'Util']) ID[n] = (await cat(n)).id;
  await X.ajouter(T, 'sous_categorie', 'DblS', ID.Util); await X.ajouter(T, 'sous_categorie', 'ForgeS', ID.Forge); await X.ajouter(T, 'sous_categorie', 'UtilS', ID.Util);
  const au = await X.achat(T, [{ categorie: 'Util', sous_categorie: 'UtilS' }]); R.achat_util = au.status;
  const idSous = async (n) => (await X.sous()).find((s) => s.nom === n).id;
  const o = await X.ouvrir('lys'); const p = o.page; p.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
  await aller(p, 'Listes'); await p.locator('button[data-liste=categorie]').click(); await attendre(p, 600);
  // --- Bord 1 : double appui sur « Supprimer » de la confirmation
  await step('B1', async () => {
    await p.locator(`button[data-act=supprimer][data-id="${ID.Dbl}"]`).click(); await attendre(p, 400); await confirmer(p).dblclick(); await attendre(p, 1500);
    R.B1_cat = { en_base: !!(await cat('Dbl')), ecran: (await ecran(p)).filter((l) => /Dbl|Déjà|supprim/i.test(l)), preuve: await r.preuve(p, 'CT-116-bord-double-appui') };
    await choisirCat(p, 'Util'); const sid = await idSous('DblS'); await p.locator(`button[data-act=supprimer][data-id="${sid}"]`).click(); await attendre(p, 400); await confirmer(p).dblclick(); await attendre(p, 1500);
    R.B1_sous = { en_base: (await X.sous()).some((s) => s.nom === 'DblS'), ecran: (await ecran(p)).filter((l) => /DblS|Déjà|supprim/i.test(l)), preuve: await r.preuve(p, 'CT-120-bord-double-appui') };
  });
  // --- Bord 2 : Lys supprime pendant que Léa enregistre un article dans la catégorie
  await step('B2', async () => {
    const l = await X.ouvrir('lea'); const q = l.page; q.on('dialog', (d) => { R.dialogues.push('lea:' + d.message()); d.accept(); });
    const ouvrirSaisie = async (nom) => { await aller(q, 'Achats'); await nouvelAchat(q); await q.locator('form [name=prix]').fill('3'); await q.locator('#btn-ligne').click(); await q.locator('form [name=categorie]').first().fill(nom); await attendre(q, 300); };
    await p.locator('button[data-liste=categorie]').click(); await attendre(p, 600);
    // (a) en séquence : la suppression passe, puis Léa enregistre
    await ouvrirSaisie('Course');
    await p.locator(`button[data-act=supprimer][data-id="${ID.Course}"]`).click(); await attendre(p, 400); await confirmer(p).click(); await attendre(p, 1300);
    R.B2a = { supprimee: !(await cat('Course')) };
    await q.locator('form button[type=submit]').click(); await attendre(q, 1800);
    const c = await cat('Course'); R.B2a.apres_lea = { ecran_lea: (await ecran(q)).slice(0, 5), categorie_recreee: !!c, articles: c ? (await X.S(X.cfg, `/rest/v1/articles?categorie_id=eq.${c.id}&select=id`)).data.length : 0 };
    // (b) en parallèle
    await ouvrirSaisie('Course2');
    await p.locator(`button[data-act=supprimer][data-id="${ID.Course2}"]`).click(); await attendre(p, 400);
    await Promise.all([confirmer(p).click(), q.locator('form button[type=submit]').click()]); await attendre(p, 2500);
    const c2 = await cat('Course2'); R.B2b = { ecran_lys: (await ecran(p)).filter((x) => /Course2|article|Déjà/.test(x)), ecran_lea: (await ecran(q)).slice(0, 5), categorie: c2 ? c2.id : null, ancien_id: ID.Course2, articles: c2 ? (await X.S(X.cfg, `/rest/v1/articles?categorie_id=eq.${c2.id}&select=id`)).data.length : 0 };
    R.B2_achats_leaa = (await X.S(X.cfg, '/rest/v1/achats?select=id,prix_centimes&prix_centimes=eq.300')).data.length;
    R.B2_erreurs_lea = l.erreurs; await l.fermer();
  });
  // --- Bord 3 : noms piégés
  await step('B3', async () => {
    R.B3 = {}; const noms = { script: '<script>alert(1)</script>', accents: 'Café "ç" \'x\' 😀 & é', long200: 'é'.repeat(200), long201: 'é'.repeat(201) };
    await aller(p, 'Listes'); await p.locator('button[data-liste=categorie]').click(); await attendre(p, 600);
    for (const [k, v] of Object.entries(noms)) {
      const champ = p.getByLabel('Nouveau nom'); await champ.click(); await p.keyboard.insertText(v); await p.getByRole('button', { name: /^Ajouter$/ }).click(); await attendre(p, 1000);
      const c = (await X.cats()).find((x) => x.nom === v || x.nom === v.trim());
      const t = { cree: !!c, message: (await ecran(p)).filter((l) => /Trop|caract|200/.test(l)), affiche_litteral: (await txt(p)).includes(v), balises_script_dom: await p.evaluate(() => document.querySelectorAll('#ecran script, main script, body script:not([src])').length) };
      if (c) { await p.locator(`button[data-act=supprimer][data-id="${c.id}"]`).click(); await attendre(p, 400); t.question = (await ecran(p)).filter((l) => /Supprimer la cat/.test(l)).map((l) => l.slice(0, 80)); await confirmer(p).click(); await attendre(p, 1200); t.supprimee = !(await X.cats()).some((x) => x.id === c.id); }
      R.B3[k] = t;
    }
    R.B3_preuve = await r.preuve(p, 'CT-116-bord-noms-pieges');
  });
  // --- Bord 4 : requêtes forgées
  await step('B4', async () => {
    R.B4 = {}; const sU = await idSous('UtilS'); const sF = await idSous('ForgeS'); const f = async (nom, corps, qui) => { const x = await X.RPC(nom, corps, qui); return [x.status, x.data && (x.data.message || x.data.supprime !== undefined ? x.data : x.data)]; };
    const avant = { cats: (await X.cats()).length, sous: (await X.sous()).length };
    R.B4.categorie_utilisee_lys = await f('supprimer_categorie', { p_id: ID.Util }, T.lys.jeton);
    R.B4.sous_utilisee_lys = await f('supprimer_sous_categorie', { p_id: sU }, T.lys.jeton);
    R.B4.categorie_anonyme = await f('supprimer_categorie', { p_id: ID.Forge }, undefined);
    R.B4.sous_anonyme = await f('supprimer_sous_categorie', { p_id: sF }, undefined);
    R.B4.categorie_intrus = await f('supprimer_categorie', { p_id: ID.Forge }, intrus);
    R.B4.sous_intrus = await f('supprimer_sous_categorie', { p_id: sF }, intrus);
    R.B4.categorie_inexistante = await f('supprimer_categorie', { p_id: 999999 }, T.lys.jeton);
    R.B4.sous_inexistante = await f('supprimer_sous_categorie', { p_id: 999999 }, T.lys.jeton);
    R.B4.categorie_id_texte = await f('supprimer_categorie', { p_id: 'abc' }, T.lys.jeton);
    R.B4.sous_sans_param = await f('supprimer_sous_categorie', {}, T.lys.jeton);
    R.B4.apres_refus = { cats: (await X.cats()).length - avant.cats, sous: (await X.sous()).length - avant.sous, forge_ok: !!(await cat('Forge')), util_ok: !!(await cat('Util')), utilS_ok: (await X.sous()).some((s) => s.nom === 'UtilS'), articles_util: (await X.S(X.cfg, `/rest/v1/articles?categorie_id=eq.${ID.Util}&select=id`)).data.length };
  });
  R.erreurs = o.erreurs.filter((e) => !/rpc\/supprimer_/.test(e) && !/Failed to load resource/.test(e)); R.navigateur = o.navigateur; await o.fermer();
  r.ecrire('CT-116-120-bords-resultats.json', R);
  console.log(JSON.stringify(R, null, 0).slice(0, 6500));
})().catch((e) => { console.error(e); process.exit(1); });
