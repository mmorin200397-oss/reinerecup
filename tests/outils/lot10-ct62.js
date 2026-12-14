'use strict';
// CT-62 (brouillon retrouvé) et CT-107 (brouillon et « Se déconnecter »). Départ JR-F. Même contexte = même téléphone.
const K = require('./lot10-lib.js'); const { r, ecran, aller, champs, compter, restaurer } = K;
const attendre = K.attendre;
const R = {}; const pas = async (nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 250) }; } };
(async () => {
  R.depart = restaurer('JRF-lot10-ct62-depart.json'); const o = await r.ouvrir({ compte: 'lys' }); const ctx = o.ctx; let p = o.page; o.dialogues = [];
  const equipe = (pg) => pg.on('dialog', (d) => { o.dialogues.push(d.message()); d.accept(); }); equipe(p);
  const ls = (pg) => pg.evaluate(() => Object.keys(localStorage).map((k) => { const v = localStorage.getItem(k); let f = ''; try { f = Object.keys(JSON.parse(v)).join(','); } catch (e) { f = 'non-json'; } return k.replace(/[0-9a-f-]{36}/, '<id>') + ' (' + v.length + ' car. ; ' + f.slice(0, 120) + ')'; }));
  const etat = async (pg) => ({ ecran: (await ecran(pg)).slice(0, 14), champs: await champs(pg), ls: await ls(pg) });
  const fermerRouvrir = async (horsLigne) => {
    await p.close(); p = await ctx.newPage(); equipe(p); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_INTERNET/.test(m.text())) o.erreurs.push('console: ' + m.text()); });
    let charge = true;
    if (horsLigne) { await ctx.setOffline(true); await p.goto(r.BASE).catch(() => { charge = false; }); await attendre(p, 1800); } else { await p.goto(r.BASE); await attendre(p, 1800); }
    const e1 = await etat(p).catch(() => 'illisible');
    if (horsLigne) { await ctx.setOffline(false); if (!charge) { await p.goto(r.BASE); await attendre(p, 1800); } else { await p.reload(); await attendre(p, 2000); } }
    return { horsLigneCharge: charge, e1, e2: await etat(p) };
  };
  const abandon = async () => { await p.locator('#btn-annuler').click().catch(() => {}); await attendre(p, 500); await p.locator('#conf-oui').click().catch(() => {}); await attendre(p, 800); };
  const achatSaisie = async (prix) => { await aller(p, 'Achats'); await p.locator('#btn-nouvel').click(); await attendre(p, 700); await p.locator('form [name=prix]').first().fill(prix); for (let i = 0; i < 2; i++) await p.locator('#btn-ligne').click(); await attendre(p, 300); await p.locator('form [name=categorie]').nth(0).fill('Livres'); await p.locator('form [name=categorie]').nth(1).fill('Puzzles'); await attendre(p, 600); };
  const echec = async () => { await ctx.setOffline(true); await p.locator('form button[type=submit]').first().click(); await attendre(p, 2500); };
  const venteSaisie = async (art, prix) => { await aller(p, 'Stock'); await p.locator('button', { hasText: art }).first().click(); await attendre(p, 900); await p.locator('input[name=prix]').fill(prix); await attendre(p, 600); };
  await pas('L1', async () => { await achatSaisie('10'); await echec(); const x = await fermerRouvrir(true); await abandon(); x.apresAbandon = await etat(p); return x; });
  await pas('L2', async () => { await venteSaisie('Le petit ours brun', '4,00'); await echec(); const x = await fermerRouvrir(true); await abandon(); return x; });
  await pas('L3', async () => { await aller(p, 'Achats'); await p.getByText('12/01/2026').first().click(); await attendre(p, 900); await p.locator('#btn-ajouter').click(); await attendre(p, 700); await p.locator('#btn-ligne').click(); await attendre(p, 400); await p.locator('form [name=categorie]').first().fill('Livres'); await attendre(p, 600); await echec(); const x = await fermerRouvrir(true); await abandon(); return x; });
  await pas('L4', async () => {
    await achatSaisie('7'); await aller(p, 'Stock'); await p.locator('button', { hasText: 'Le petit ours brun' }).first().click(); await attendre(p, 900); R.L4_dialogue = (await ecran(p)).slice(0, 8);
    await p.locator('button', { hasText: /Abandonner et commencer/ }).first().click().catch((e) => { R.L4_err = String(e.message).slice(0, 80); }); await attendre(p, 900); await p.locator('input[name=prix]').fill('4,50').catch(() => {}); await attendre(p, 600);
    return await fermerRouvrir(false);
  });
  await pas('L4_apres', async () => { await abandon(); return await etat(p); });
  await pas('L5', async () => { await aller(p, 'Achats'); await p.getByText('15/06/2026').first().click(); await attendre(p, 900); await p.locator('#btn-modifier').click(); await attendre(p, 800); await p.locator('form [name=prix]').first().fill('12'); await attendre(p, 600); const avant = await ls(p); const x = await fermerRouvrir(false); x.lsAvantFermeture = avant; return x; });
  await pas('L6', async () => { await achatSaisie('3'); const avant = await ls(p); await p.locator('form button[type=submit]').first().click(); await attendre(p, 3000); const x = await fermerRouvrir(false); x.lsAvantEnregistrer = avant; x.achats = (await compter()).achats; return x; });
  await pas('L7', async () => { await achatSaisie('2'); const avant = await ls(p); await abandon(); const x = await fermerRouvrir(false); x.lsAvantAnnuler = avant; return x; });
  const deco = async () => { const d = o.dialogues.length; await p.locator('#btn-deconnexion').click(); await attendre(p, 1200); const c = await p.locator('#conf-oui').count(); if (c) { R.deco_confirmation = (await ecran(p)).slice(0, 6); await p.locator('#conf-oui').click(); await attendre(p, 1200); } await p.getByLabel(/mail/i).waitFor({ timeout: 8000 }); return o.dialogues.slice(d); };
  const connecter = async (c) => { await r.seConnecter(p, c); await attendre(p, 1500); };
  const bandeau = async () => { const e = await ecran(p); return { saisieEnCours: e.some((l) => /Saisie en cours/.test(l)), prixVu: e.filter((l) => /4,00|5,50/.test(l)), tete: e.slice(0, 8) }; };
  const reprendre = async (t) => { if (t.saisieEnCours && !t.champs.length) { await p.locator('#btn-reprendre').click().catch(() => {}); await attendre(p, 900); t.apresReprendre = { champs: await champs(p), tete: (await ecran(p)).slice(0, 8) }; } };
  await pas('C107', async () => {
    const t = {}; await p.reload(); await attendre(p, 1500); await venteSaisie('Le petit ours brun', '4,00'); t.L1 = await champs(p);
    t.L2 = await deco(); await connecter('lea'); t.L3 = await bandeau(); t.L3_ls = await ls(p);
    await deco(); await connecter('lys'); t.L4 = { ...(await bandeau()), champs: await champs(p) }; await reprendre(t.L4);
    await p.locator('#btn-annuler').click(); await attendre(p, 600); t.L5 = (await ecran(p)).slice(0, 4); await p.locator('#conf-oui').click(); await attendre(p, 1000);
    t.L6 = { ...(await bandeau()), sorties: (await compter()).sorties, ls: await ls(p) }; await aller(p, 'Stock'); t.L6_stock = (await ecran(p)).filter((l) => /articles? en stock|petit ours/.test(l));
    await deco(); await connecter('lea'); await venteSaisie('Lucky Luke', '5,50'); t.L7 = await champs(p); await deco();
    await connecter('lys'); t.L8 = await bandeau(); t.L8_ls = await ls(p); await deco(); await connecter('lea'); t.L9 = { ...(await bandeau()), champs: await champs(p) }; await reprendre(t.L9);
    return t;
  });
  R.dialogues = o.dialogues; R.erreurs = o.erreurs; await o.fermer(); R.fin = restaurer('JRF-lot10-ct62-fin.json');
  console.log(r.ecrire('CT-62-107-resultats.json', R)); console.log(JSON.stringify(R).slice(0, 200));
})().catch((e) => { console.error(e); process.exit(1); });
