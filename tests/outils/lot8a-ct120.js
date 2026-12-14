'use strict';
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process');
const X = require('./lot8a-lib.js');
const { nouvelAchat } = require('./us2-lib.js');
const { r, attendre, aller, boutons, lignes, txt } = X;
const ecran = async (p) => lignes(await txt(p)).filter((l) => !/^(Reines Récup|Lys|Léa|Rafraîchir|Se déconnecter|Stock|Achats|Listes|Comptes|Bilan)$/.test(l));
const oui = async (p) => { const b = p.locator('#confirmation button', { hasText: /^Supprimer/ }).first(); if (await b.count()) { await b.click(); await attendre(p, 1300); return true; } return false; };
const choisir = async (p) => { await p.locator('button[data-liste=sous_categorie]').click(); await attendre(p, 500); await p.locator('select').first().selectOption({ label: 'Mère' }); await attendre(p, 600); };
const rangee = (p, id) => p.evaluate((i) => { const b = document.querySelector(`button[data-act=supprimer][data-id="${i}"]`); const row = b && b.parentElement; return row ? row.innerText.replace(/\n/g, ' / ') : null; }, id);
const sousDe = async (mid) => (await X.sous()).filter((s) => s.categorie_id === mid);
(async () => {
  const R = { dialogues: [] }; const step = async (n, f) => { try { await f(); } catch (e) { R[n + '_exception'] = String(e.message).slice(0, 300); } };
  R.restaure_b0 = X.restaurerBase('S-B0').split('\n').slice(-2)[0];
  let T = await X.jetons();
  const a = await X.achat(T, ['Vendue', 'Stockée', 'Donnée', 'Plusieurs', 'Plusieurs'].map((s) => ({ categorie: 'Mère', sous_categorie: s })));
  R.achat = [a.status, a.articles.length]; R.vendu = await X.sortie(T, a.articles[0], 'vendu'); R.donne = await X.sortie(T, a.articles[2], 'donne');
  const mere = await X.idCat('Mère'); const M = mere.id;
  for (const n of ['Jetable', 'Restaurée', 'Revenue']) R['ajout_' + n] = (await X.ajouter(T, 'sous_categorie', n, M)).status;
  // « Restaurée » et « Revenue » masquées : sauvegarde du dev, copie modifiée à la main, restauration.
  const dossier = path.join(r.RACINE, 'sauvegardes'); const avant = new Set(fs.readdirSync(dossier));
  execFileSync(process.execPath, [path.join(r.RACINE, 'outils', 'sauvegarde.js')], { stdio: 'pipe' });
  const nouveau = fs.readdirSync(dossier).filter((f) => !avant.has(f) && /^dev-.*\.json$/.test(f)); R.sauvegarde = nouveau;
  const J = JSON.parse(fs.readFileSync(path.join(dossier, nouveau[0]), 'utf8')); let n = 0;
  for (const s of J.tables.sous_categories) if (s.categorie_id === M && ['Restaurée', 'Revenue'].includes(s.nom)) { s.masque = true; n++; }
  R.marquees_dans_copie = n; fs.writeFileSync(path.join(dossier, 'lot8a-ct120.json'), JSON.stringify(J));
  R.restauration_masquees = X.restaurerBase('lot8a-ct120').split('\n').slice(-2)[0];
  const S0 = await sousDe(M); R.sous_avant = S0.map((s) => [s.id, s.nom, s.masque]);
  const SID = {}; for (const s of S0) SID[s.nom] = s.id;
  const o = await X.ouvrir('lys'); const p = o.page; p.on('dialog', (d) => { R.dialogues.push(d.message()); d.accept(); });
  await aller(p, 'Listes');
  await step('L1', async () => { await choisir(p); const b = await boutons(p); R.L1 = { rangees: {}, masquer: b.filter((x) => /Masquer|Réafficher/.test(x)).length, titres: (await ecran(p)).filter((l) => /Masqu/.test(l)) }; for (const k of Object.keys(SID)) R.L1.rangees[k] = await rangee(p, SID[k]); R.L1.ecran = (await ecran(p)).slice(0, 14); R.L1.preuve = await r.preuve(p, 'CT-120-L1'); });
  await step('L2', async () => { await aller(p, 'Achats'); await nouvelAchat(p); await p.locator('form [name=prix]').fill('4'); await p.locator('#btn-ligne').click(); await p.locator('form [name=categorie]').first().fill('Mère'); await p.locator('form [name=categorie]').first().dispatchEvent('change'); await p.locator('form [name=sous_categorie]').first().fill('Jetable'); await attendre(p, 400); await aller(p, 'Listes'); R.L2 = { bandeau: (await ecran(p)).slice(0, 2) }; });
  await step('L3', async () => {
    await choisir(p); await p.locator(`button[data-act=supprimer][data-id="${SID.Jetable}"]`).click(); await attendre(p, 500); R.L3 = { question: (await ecran(p)).filter((l) => /Supprimer la sous|^Non/.test(l)) }; R.L3.preuve = await r.preuve(p, 'CT-120-L3');
    await p.locator('#confirmation button', { hasText: /^Non/ }).click(); await attendre(p, 500); R.L3.apres_non = { en_base: (await sousDe(M)).some((s) => s.nom === 'Jetable'), rangee: await rangee(p, SID.Jetable) };
  });
  await step('L4', async () => { await p.locator(`button[data-act=supprimer][data-id="${SID.Jetable}"]`).click(); await attendre(p, 400); R.L4 = { oui: await oui(p), en_base: (await sousDe(M)).some((s) => s.nom === 'Jetable'), ecran: (await ecran(p)).filter((l) => /Jetable/.test(l)) }; R.L4.preuve = await r.preuve(p, 'CT-120-L4'); });
  await step('L5', async () => { R.L5 = {}; for (const k of ['Vendue', 'Stockée', 'Donnée', 'Plusieurs']) { await choisir(p); await p.locator(`button[data-act=supprimer][data-id="${SID[k]}"]`).click(); await attendre(p, 400); const ok = await oui(p); R.L5[k] = { oui: ok, message: (await ecran(p)).filter((l) => /article/.test(l)), en_base: (await sousDe(M)).some((s) => s.nom === k) }; await r.preuve(p, 'CT-120-L5-' + k.normalize('NFD').replace(/[̀-ͯ]/g, '')); } });
  await step('L6', async () => { const x = await X.RPC('masquer_element', { p_liste: 'sous_categorie', p_id: SID['Stockée'], p_masque: true }, T.lys.jeton); R.L6 = { status: x.status, data: x.data, masque_en_base: (await sousDe(M)).find((s) => s.nom === 'Stockée').masque }; });
  await step('L7', async () => { const x = await X.RPC('masquer_element', { p_liste: 'sous_categorie', p_id: SID.Revenue, p_masque: false }, T.lys.jeton); R.L7 = { status: x.status, data: x.data, masque_en_base: (await sousDe(M)).find((s) => s.nom === 'Revenue').masque };
    await choisir(p); await p.reload(); await attendre(p, 1500); await aller(p, 'Listes'); await choisir(p); R.L7.rangee_revenue = await rangee(p, SID.Revenue); R.L7.titres = (await ecran(p)).filter((l) => /Masqu/.test(l)); R.L7.preuve = await r.preuve(p, 'CT-120-L7'); });
  await step('L8', async () => { await p.locator(`button[data-act=supprimer][data-id="${SID['Restaurée']}"]`).click(); await attendre(p, 400); R.L8 = { oui: await oui(p), en_base: (await sousDe(M)).some((s) => s.nom === 'Restaurée'), rangee: await rangee(p, SID['Restaurée']) }; R.L8.preuve = await r.preuve(p, 'CT-120-L8'); });
  await step('L9', async () => { await p.locator('button[data-liste=categorie]').click(); await attendre(p, 600); R.L9 = { mere: (await ecran(p)).filter((l) => /Mère/.test(l)), en_base: !!(await X.idCat('Mère')) }; });
  await step('L10', async () => { await aller(p, 'Achats'); const b = p.locator('#btn-reprendre'); R.L10 = { reprendre: await b.count() }; if (R.L10.reprendre) { await b.click(); await attendre(p, 700); } R.L10.form = await p.evaluate(() => ({ cat: document.querySelector('form [name=categorie]').value, sous: document.querySelector('form [name=sous_categorie]').value }));
    await p.locator('form button[type=submit]').click(); await attendre(p, 1800); R.L10.apres = (await ecran(p)).slice(0, 5); const s = await sousDe(M); R.L10.sous_apres = s.map((x) => [x.nom, x.masque]); const j = s.find((x) => x.nom === 'Jetable'); R.L10.articles_jetable = j ? (await X.S(X.cfg, `/rest/v1/articles?sous_categorie_id=eq.${j.id}&select=id`)).data.length : null; });
  R.erreurs = o.erreurs; R.navigateur = o.navigateur; await o.fermer();
  r.ecrire('CT-120-resultats.json', R);
})().catch((e) => { console.error(e); process.exit(1); });
