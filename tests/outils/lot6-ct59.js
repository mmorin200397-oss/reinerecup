// CT-59 : 51 cycles (achat de 0,02 + 2n centimes par Lys, puis règlement de 0,01 + n centimes de Léa à Lys), historique, « Voir plus », suppression du plus récent.
'use strict';
const L = require('./lot6-lib.js');
const { execFileSync } = require('node:child_process'); const path = require('node:path');
const b0 = () => execFileSync(process.execPath, [path.join(L.r.RACINE, 'outils', 'restauration.js'), path.join(L.r.RACINE, 'sauvegardes', 'S-B0.json'), '--ecraser-recent', '--appliquer-dev'], { stdio: 'pipe' });
const essai = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
const montants = (e) => e.filter((l) => /^\d+,\d\d €$/.test(l));
(async () => {
  const T = await L.jetons(); const R = { debut: L.iso() };
  b0(); R.cycles = [];
  for (let n = 1; n <= 51; n++) {
    const a = await L.achat(T, 'lys', 2 + 2 * n, { avecArticle: false });
    const g = await L.RPC('enregistrer_reglement', { p: { id: L.crypto.randomUUID(), de: T.lea.id, a: T.lys.id, montant_centimes: 1 + n } }, T.lea.jeton);
    if (a.status !== 200 || g.status !== 200) R.cycles.push({ n, achat: a.status, reglement: g.status, data: g.data });
  }
  R.nb_cycles_en_erreur = R.cycles.length; const rg = await L.reglements(); R.nb_reglements_base = rg.length; R.dates_base = [...new Set(rg.map((x) => x.date_reglement))];
  const o = await L.ouvrir('lys'); const p = o.page; await L.allerComptes(p);
  const e1 = await L.ecran(p); R.phrase_depart = L.phrase(e1); R.boutons_depart = await L.boutons(p);
  R.L2_lignes = (await p.locator('text=/^de Léa à Lys$/').count()); const m1 = montants(e1); R.L2_premier = m1[0]; R.L2_dernier = m1[m1.length - 1]; R.L2_nb_montants = m1.length;
  R.L2_strictement_decroissant = m1.every((x, i) => i === 0 || parseFloat(m1[i - 1].replace(',', '.')) > parseFloat(x.replace(',', '.')));
  R.L2_fin_ecran = e1.slice(-4); R.preuve_L2 = await L.r.preuve(p, 'CT-59-historique-50');
  await essai(R, 'L3_voir_plus', async () => { await p.locator('button', { hasText: /Voir plus/ }).first().click(); await L.attendre(p, 700); const e = await L.ecran(p); const m = montants(e); return { nb_lignes: await p.locator('text=/^de Léa à Lys$/').count(), dernier: m[m.length - 1], decroissant: m.every((x, i) => i === 0 || parseFloat(m[i - 1].replace(',', '.')) > parseFloat(x.replace(',', '.'))), boutons: await L.boutons(p), preuve: await L.r.preuve(p, 'CT-59-voir-plus') }; });
  await essai(R, 'L4_suppression', async () => {
    const avant = (await L.reglements()).length; await p.locator('button', { hasText: /^Supprimer$/ }).first().click(); await L.attendre(p, 600);
    const conf = await L.ecran(p); const bs = await L.boutons(p); const prem = conf.slice(0, 4);
    await p.getByRole('button', { name: /^Non/ }).first().click().catch(() => {}); await L.attendre(p, 600); const apresNon = (await L.reglements()).length;
    await p.locator('button', { hasText: /^Supprimer$/ }).first().click(); await L.attendre(p, 600);
    await p.locator('#conf-oui, button:has-text("Oui")').first().click(); await L.attendre(p, 1500);
    const e = await L.ecran(p); const rg2 = await L.reglements();
    return { avant, confirmation: prem, boutons_confirmation: bs, apres_non: apresNon, apres_oui: rg2.length, plus_de_0_52: !rg2.some((x) => x.montant_centimes === 52), phrase: L.phrase(e), premiers: montants(e).slice(0, 3), nb_lignes: await p.locator('text=/^de Léa à Lys$/').count(), boutons: await L.boutons(p), preuve: await L.r.preuve(p, 'CT-59-apres-suppression') };
  });
  await essai(R, 'L5_L6_recharge', async () => { await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); const e = await L.ecran(p); const hasModif = await p.locator('button, a', { hasText: /Modifier|Corriger|Éditer/ }).count(); return { phrase: L.phrase(e), boutons_modifier: hasModif, nb_lignes: await p.locator('text=/^de Léa à Lys$/').count(), totaux: await L.totaux() }; });
  R.erreurs = o.erreurs; await o.fermer(); R.fin = L.iso();
  console.log(L.r.ecrire('CT-59-resultats.json', R)); console.log(JSON.stringify(R, null, 1).slice(0, 7000));
})().catch((e) => { console.error(e); process.exit(1); });
