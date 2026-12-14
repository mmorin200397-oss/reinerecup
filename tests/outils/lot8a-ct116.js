'use strict';
const X = require('./lot8a-lib.js');
const { nouvelAchat } = require('./us2-lib.js');
const { r, attendre, aller, boutons, lignes, txt } = X;
const ecran = async (p) => lignes(await txt(p)).filter((l) => !/^(Reines Récup|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(l));
const oui = async (p) => { const b = p.locator('#confirmation button', { hasText: /^Supprimer/ }).first(); if (await b.count()) { await b.click(); await attendre(p, 1300); return true; } return false; };
const ligneBtn = (p, act, id) => p.locator(`button[data-act=${act}][data-id="${id}"]`).first();
const rangee = (p, id) => p.evaluate((i) => { const b = document.querySelector(`button[data-act=supprimer][data-id="${i}"]`); const row = b && b.parentElement; return row ? row.innerText.replace(/\n/g, ' / ') : null; }, id);
const marquesProposees = (p) => p.evaluate(() => { const i = document.querySelector('form [name=marque]'); return i && i.list ? [...i.list.options].map((x) => x.value).slice(0, 6) : 'pas de datalist'; });
(async () => {
  const R = { dialogues: [] }; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  R.restaure = X.restaurerBase('S-B0').split('\n').slice(-2)[0];
  R.prep = await X.prepCT116(await X.jetons());
  const C = {}; for (const c of await X.cats()) C[c.nom] = c.id;
  R.ids = C; R.etat0 = { cats: (await X.cats()).length, sous: (await X.sous()).length, mc: (await X.marquesCat()).length };
  const mj = (await X.marques()).find((m) => m.nom === 'MarqueJ'); R.marqueJ = mj && mj.id;
  R.lien_marqueJ_avant = (await X.marquesCat()).filter((x) => x.marque_id === (mj && mj.id)).length;
  const o = await X.ouvrir('lys'); const p = o.page; o.page.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
  await aller(p, 'Listes'); await p.locator('button[data-liste=categorie]').click(); await attendre(p, 700);
  await step('L1', async () => { R.L1 = { Jetable: await rangee(p, C.Jetable), Cachee: await rangee(p, C['Cachée']), masquer_present: (await boutons(p)).filter((b) => /Masquer/.test(b)).length, titres: (await ecran(p)).filter((l) => /Masqu/.test(l)) }; R.L1.preuve = await r.preuve(p, 'CT-116-L1-listes-categories'); });
  await step('L2', async () => {
    await aller(p, 'Achats'); await nouvelAchat(p); await p.locator('form [name=prix]').fill('4'); await p.locator('#btn-ligne').click();
    await p.locator('form [name=categorie]').first().fill('Jetable'); await p.locator('form [name=categorie]').first().dispatchEvent('change'); await attendre(p, 500);
    R.L2 = { marques_proposees: await marquesProposees(p) };
    R.L2.sous_proposees = await p.evaluate(() => { const i = document.querySelector('form [name=sous_categorie]'); return i && i.list ? [...i.list.options].map((x) => x.value) : null; });
    await aller(p, 'Listes'); R.L2.apres_listes = (await ecran(p)).slice(0, 6); R.L2.preuve = await r.preuve(p, 'CT-116-L2-brouillon-listes');
  });
  await p.locator('button[data-liste=categorie]').click().catch(() => {}); await attendre(p, 600);
  await step('L3', async () => {
    await ligneBtn(p, 'supprimer', C.Jetable).click(); await attendre(p, 600); R.L3 = { question: (await ecran(p)).filter((l) => /Supprimer la cat|Oui|Non/.test(l)), boutons: (await boutons(p)).filter((b) => /^(Oui|Non|Annuler)/.test(b)) }; R.L3.preuve = await r.preuve(p, 'CT-116-L3-question');
    const non = p.locator('button', { hasText: /^Non/ }).first(); R.L3.non_present = await non.count(); if (R.L3.non_present) { await non.click(); await attendre(p, 600); }
    R.L3.apres_non = { base_jetable: !!(await X.idCat('Jetable')), sous: (await X.sous()).filter((s) => s.nom === 'Jet-sous').length, rangee: await rangee(p, C.Jetable) };
  });
  await step('L4', async () => {
    await ligneBtn(p, 'supprimer', C.Jetable).click(); await attendre(p, 500); R.L4 = { oui: await oui(p) };
    R.L4.base = { jetable: !!(await X.idCat('Jetable')), jet_sous: (await X.sous()).filter((s) => s.nom === 'Jet-sous').length, marqueJ: !!(await X.marques()).find((m) => m.nom === 'MarqueJ'), liens_marqueJ: (await X.marquesCat()).filter((x) => x.marque_id === R.marqueJ).length };
    R.L4.ecran_cat = (await ecran(p)).filter((l) => /Jetable/.test(l)); R.L4.preuve_cat = await r.preuve(p, 'CT-116-L4-categories');
    await p.locator('button[data-liste=sous_categorie]').click(); await attendre(p, 600); R.L4.sous_ecran = (await ecran(p)).filter((l) => /Jet/.test(l)); R.L4.sous_texte = (await ecran(p)).slice(0, 8);
    await p.locator('button[data-liste=marque]').click(); await attendre(p, 600); R.L4.marques_ecran = (await ecran(p)).filter((l) => /MarqueJ/.test(l)); R.L4.preuve_marques = await r.preuve(p, 'CT-116-L4-marques');
  });
  await p.locator('button[data-liste=categorie]').click(); await attendre(p, 600);
  await step('L5', async () => {
    R.L5 = {}; for (const n of ['Vendue', 'Stockée', 'Donnée', 'Plusieurs']) {
      await ligneBtn(p, 'supprimer', C[n]).click(); await attendre(p, 500); const ok = await oui(p);
      const msg = (await ecran(p)).filter((l) => /article/.test(l)); R.L5[n] = { oui: ok, message: msg, encore_en_base: !!(await X.idCat(n)), encore_en_liste: !!(await rangee(p, C[n])) };
      await r.preuve(p, 'CT-116-L5-' + n.normalize('NFD').replace(/[̀-ͯ]/g, ''));
      await p.locator('button[data-liste=sous_categorie]').click(); await p.locator('button[data-liste=categorie]').click(); await attendre(p, 500);
    }
  });
  await step('L6', async () => {
    await ligneBtn(p, 'supprimer', C['Cachée']).click(); await attendre(p, 500); R.L6 = { oui: await oui(p), base: !!(await X.idCat('Cachée')), ecran: (await ecran(p)).filter((l) => /Cachée|Masqu/.test(l)) }; R.L6.preuve = await r.preuve(p, 'CT-116-L6');
  });
  await step('L7', async () => { await p.locator('button[data-liste=marque]').click(); await attendre(p, 600); const b = await boutons(p); R.L7 = { masquer: b.filter((x) => /^Masquer/.test(x)).length, supprimer: b.filter((x) => /^Supprimer/.test(x)).length, renommer: b.filter((x) => /^Renommer/.test(x)).length, preuve: await r.preuve(p, 'CT-116-L7-marques') }; });
  await step('L8', async () => {
    await aller(p, 'Achats'); R.L8 = { avant: (await ecran(p)).slice(0, 5) }; const b = p.locator('#btn-reprendre'); R.L8.reprendre_present = await b.count();
    if (R.L8.reprendre_present) { await b.click(); await attendre(p, 700); }
    R.L8.formulaire = await p.evaluate(() => ({ cat: (document.querySelector('form [name=categorie]') || {}).value, prix: (document.querySelector('form [name=prix]') || {}).value }));
    await p.locator('form button[type=submit]').click(); await attendre(p, 1800); R.L8.apres = (await ecran(p)).slice(0, 6);
    const j = await X.idCat('Jetable'); R.L8.base = { jetable: j, sous: j ? (await X.sous()).filter((s) => s.categorie_id === j.id).length : null, articles: j ? (await X.S(X.cfg, `/rest/v1/articles?categorie_id=eq.${j.id}&select=id,sous_categorie_id,marque_id`)).data : null, liens: j ? (await X.marquesCat()).filter((x) => x.categorie_id === j.id).length : null };
  });
  await step('L9', async () => {
    await aller(p, 'Achats'); await nouvelAchat(p); await p.locator('form [name=prix]').fill('4'); await p.locator('#btn-ligne').click();
    await p.locator('form [name=categorie]').first().fill('Jetable'); await p.locator('form [name=categorie]').first().dispatchEvent('change'); await attendre(p, 500);
    R.L9 = { marques_proposees: await marquesProposees(p) };
    R.L9.preuve = await r.preuve(p, 'CT-116-L9'); const a = p.locator('#btn-annuler'); if (await a.count()) { await a.click(); await attendre(p, 400); const ab = p.locator('button', { hasText: /^Abandonner/ }).first(); if (await ab.count()) await ab.click(); }
  });
  R.erreurs = o.erreurs; R.navigateur = o.navigateur; await o.fermer();
  r.ecrire('CT-116-resultats.json', R); console.log(JSON.stringify(R, null, 1).slice(0, 7500));
})().catch((e) => { console.error(e); process.exit(1); });
