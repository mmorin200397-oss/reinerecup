// Bords du bloc US-8 : requêtes forgées et gestes d'interface. Part de l'état laissé par CT-59 (dette « Léa doit 0,52 € à Lys », 50 règlements).
'use strict';
const L = require('./lot6-lib.js');
const fs = require('node:fs');
const essai = async (R, nom, f) => { try { R[nom] = await f(); } catch (e) { R[nom] = { exception: String(e.message).slice(0, 300) }; } };
(async () => {
  const T = await L.jetons(); const R = { debut: L.iso() };
  // ordre des montants de CT-59, lu dans les textes de preuve
  R.ordre_ct59 = {};
  for (const f of ['CT-59-historique-50', 'CT-59-voir-plus', 'CT-59-apres-suppression']) {
    const t = fs.readFileSync(`tests/preuves-V1/campagne-1/${f}.txt`, 'utf8');
    const m = [...t.matchAll(/^(\d+),(\d\d)\s€$/gm)].map((x) => +x[1] * 100 + +x[2]);
    R.ordre_ct59[f] = { nb: m.length, premier: m[0], dernier: m[m.length - 1], strictement_decroissant: m.every((x, i) => i === 0 || m[i - 1] > x) };
  }
  L.r.ecrire('CT-59-ordre-montants.json', R.ordre_ct59);
  R.base0 = (await L.reglements()).length;
  const reg = (de, a, m, id = L.crypto.randomUUID()) => ({ p: { id, de, a, montant_centimes: m } });
  const lea = T.lea, lys = T.lys; const F = R.forge = [];
  const tente = async (nom, corps, qui) => { const x = await L.RPC('enregistrer_reglement', corps, qui); F.push({ nom, status: x.status, message: (x.data && (x.data.message || x.data.hint || x.data.code)) || x.data }); };
  const OK = lea.jeton;
  await tente('mauvais montant 53 (dette 52)', reg(lea.id, lys.id, 53), OK);
  await tente('mauvais montant 51', reg(lea.id, lys.id, 51), OK);
  await tente('montant 1', reg(lea.id, lys.id, 1), OK);
  await tente('mauvais sens (Lys à Léa, 52)', reg(lys.id, lea.id, 52), OK);
  await tente('de = a', reg(lea.id, lea.id, 52), OK);
  await tente('montant 0', reg(lea.id, lys.id, 0), OK);
  await tente('montant négatif', reg(lea.id, lys.id, -52), OK);
  await tente('montant texte', { p: { id: L.crypto.randomUUID(), de: lea.id, a: lys.id, montant_centimes: 'abc' } }, OK);
  await tente('montant script', { p: { id: L.crypto.randomUUID(), de: lea.id, a: lys.id, montant_centimes: '<script>alert(1)</script>' } }, OK);
  await tente('montant démesuré', { p: { id: L.crypto.randomUUID(), de: lea.id, a: lys.id, montant_centimes: '9'.repeat(400) } }, OK);
  await tente('montant décimal 0.52', { p: { id: L.crypto.randomUUID(), de: lea.id, a: lys.id, montant_centimes: 0.52 } }, OK);
  await tente('identifiant manquant', { p: { de: lea.id, a: lys.id, montant_centimes: 52 } }, OK);
  await tente('identifiant invalide', { p: { id: 'pas-un-uuid', de: lea.id, a: lys.id, montant_centimes: 52 } }, OK);
  await tente('profil inconnu', reg(L.crypto.randomUUID(), lys.id, 52), OK);
  await tente('sans jeton (anonyme)', reg(lea.id, lys.id, 52), 'anonyme');
  await tente('compte intrus (sans profil), bon montant', reg(lea.id, lys.id, 52), T.intrus.jeton);
  R.base_apres_refus = (await L.reglements()).length;
  // suppression forgée
  const premier = (await L.reglements())[0]; const S1 = R.suppr = [];
  const sup = async (nom, id, qui) => { const x = await L.RPC('supprimer_reglement', { p_id: id }, qui); S1.push({ nom, status: x.status, data: x.data && (x.data.message || x.data) }); };
  await sup('sans jeton', premier.id, 'anonyme');
  await sup('compte intrus', premier.id, T.intrus.jeton);
  await sup('id inventé par un membre (pas une erreur)', L.crypto.randomUUID(), lys.jeton);
  await sup('id invalide', 'abc', lys.jeton);
  R.base_apres_suppr_refusees = (await L.reglements()).length;
  // écritures et lectures directes
  const D = R.direct = [];
  const dir = async (nom, chemin, methode, corps, qui) => { const x = await L.appel(L.cfg, chemin, { qui, methode, corps }); D.push({ nom, status: x.status, extrait: JSON.stringify(x.data).slice(0, 120) }); };
  await dir('INSERT direct Lys', '/rest/v1/reglements', 'POST', { id: L.crypto.randomUUID(), date_reglement: '2026-12-14', montant_centimes: 5, de: lea.id, a: lys.id }, lys.jeton);
  await dir('DELETE direct Lys', `/rest/v1/reglements?id=eq.${premier.id}`, 'DELETE', undefined, lys.jeton);
  await dir('PATCH direct Léa', `/rest/v1/reglements?id=eq.${premier.id}`, 'PATCH', { montant_centimes: 99999 }, lea.jeton);
  await dir('lecture règlements anonyme', '/rest/v1/reglements?select=*', 'GET', undefined, 'anonyme');
  await dir('lecture règlements intrus', '/rest/v1/reglements?select=*', 'GET', undefined, T.intrus.jeton);
  await dir('lecture comptes_totaux anonyme', '/rest/v1/comptes_totaux?select=*', 'GET', undefined, 'anonyme');
  await dir('lecture comptes_totaux intrus', '/rest/v1/comptes_totaux?select=*', 'GET', undefined, T.intrus.jeton);
  await dir('lecture règlements Lys (membre)', '/rest/v1/reglements?select=id&limit=3', 'GET', undefined, lys.jeton);
  await dir('rpc _dette par un membre', '/rest/v1/rpc/_dette', 'POST', { x: {}, y: {} }, lys.jeton);
  R.base_apres_directs = (await L.reglements()).length;
  // rejeu : règlement valide, idempotence, suppression, rejeu après suppression
  const id1 = L.crypto.randomUUID(); const A = R.rejeu = {};
  A.premier = (await L.RPC('enregistrer_reglement', reg(lea.id, lys.id, 52, id1), lea.jeton)).status;
  A.meme_corps_rejoue = (await L.RPC('enregistrer_reglement', reg(lea.id, lys.id, 52, id1), lea.jeton)).status;
  A.nb_apres_rejeu = (await L.reglements()).length;
  A.suppression = (await L.RPC('supprimer_reglement', { p_id: id1 }, lys.jeton)).data;
  const rj = await L.RPC('enregistrer_reglement', reg(lea.id, lys.id, 52, id1), lea.jeton);
  A.rejeu_apres_suppression = { status: rj.status, message: rj.data && rj.data.message };
  A.nb_final = (await L.reglements()).length;
  A.suppression_id_inexistant_2e_fois = (await L.RPC('supprimer_reglement', { p_id: id1 }, lys.jeton)).data;
  // interface : double clic sur « On a fait les comptes », rechargement pendant la confirmation, rechargement juste après « Oui »
  const o = await L.ouvrir('lea'); const p = o.page; const U = R.ui = {};
  await L.allerComptes(p);
  await essai(U, 'double_clic_regler', async () => { await p.locator('#btn-regler').dblclick(); await L.attendre(p, 700); const e = await L.ecran(p); return { questions: e.filter((l) => /donné/.test(l)).length, ecran: e.slice(0, 6), nb_boutons_oui: await p.locator('#conf-oui').count() }; });
  await essai(U, 'rechargement_pendant_confirmation', async () => { await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); const e = await L.ecran(p); return { ecran: e.slice(0, 4), reglements: (await L.reglements()).length }; });
  await essai(U, 'rechargement_juste_apres_Oui', async () => {
    const avant = (await L.reglements()).length;
    await p.locator('#btn-regler').click(); await L.attendre(p, 500);
    await p.locator('#conf-oui').click(); await p.reload(); await L.attendre(p, 1500); await L.allerComptes(p);
    const e = await L.ecran(p); const rg = await L.reglements();
    return { avant, apres: rg.length, phrase: L.phrase(e), montants_recents: rg.slice(-2).map((x) => x.montant_centimes) };
  });
  await essai(U, 'attendre_et_relire', async () => { await L.attendre(p, 1500); await p.reload(); await L.attendre(p, 900); await L.allerComptes(p); return { phrase: L.phrase(await L.ecran(p)), nb_reglements: (await L.reglements()).length }; });
  U.erreurs = o.erreurs; await o.fermer(); R.fin = L.iso();
  console.log(L.r.ecrire('CT-56-59-bords-resultats.json', R));
  console.log(JSON.stringify(R, null, 1).slice(0, 9000));
})().catch((e) => { console.error(e); process.exit(1); });
